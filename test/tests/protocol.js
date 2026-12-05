import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from 'chai';
import sinon from 'sinon';

import * as adapter from '../../src/commitizen/adapter';
import commit from '../../src/commitizen/commit';
import {
  SUPPORTED_PROTOCOLS,
  chooseProtocol,
  createProtocolPrompter,
  getProtocolDeclaration
} from '../../src/commitizen/protocol';

const fixtures = path.resolve(__dirname, '..', 'fixtures');
const protocolAdapter = path.join(fixtures, 'protocol-adapter');
// A local legacy adapter. Loading a real one (cz-conventional-changelog 3.3.0)
// would also load commitizen 4.3.2, whose published dist contains coverage
// counters for /home/runner/work/cz-cli/cz-cli/src, which on GitHub's Ubuntu
// runners is this checkout, and would corrupt the coverage report.
const legacyAdapter = path.join(fixtures, 'legacy-adapter');

// Runs the fixture adapter in the given FAKE_ADAPTER mode. Resolves with the
// messages passed to commit() and the exit code commitizen would use.
function runFixture (mode, config) {
  const committed = [];
  const previousMode = process.env.FAKE_ADAPTER;
  process.env.FAKE_ADAPTER = mode;
  const prompter = createProtocolPrompter(
    getProtocolDeclaration(path.join(protocolAdapter, 'bin.js')),
    config,
    '/the/git/root'
  );
  return prompter(undefined, (message) => committed.push(message)).then(() => {
    const exitCode = process.exitCode;
    process.exitCode = undefined;
    if (previousMode === undefined) {
      delete process.env.FAKE_ADAPTER;
    } else {
      process.env.FAKE_ADAPTER = previousMode;
    }
    return { committed, exitCode };
  });
}

describe('adapter protocol', function () {

  describe('getProtocolDeclaration', function () {
    it('reads the declaration from the adapter package.json', function () {
      expect(getProtocolDeclaration(path.join(protocolAdapter, 'bin.js'))).to.deep.equal({
        name: 'cz-test-protocol-adapter',
        root: protocolAdapter,
        protocol: [1],
        bin: './bin.js'
      });
    });

    it('returns undefined for a legacy adapter', function () {
      expect(getProtocolDeclaration(path.join(legacyAdapter, 'index.js'))).to.equal(undefined);
    });

    it('returns undefined when there is no package.json', function () {
      const existsSync = sinon.stub(fs, 'existsSync').returns(false);
      try {
        expect(getProtocolDeclaration(path.join(protocolAdapter, 'bin.js'))).to.equal(undefined);
      } finally {
        existsSync.restore();
      }
    });

    it('ignores a commitizenAdapter field that is not an object', function () {
      const readFileSync = sinon.stub(fs, 'readFileSync')
        .returns(JSON.stringify({ name: 'x', commitizenAdapter: true }));
      try {
        expect(getProtocolDeclaration(path.join(protocolAdapter, 'bin.js'))).to.equal(undefined);
      } finally {
        readFileSync.restore();
      }
    });

    it('throws for an invalid declaration', function () {
      expect(() => getProtocolDeclaration(path.join(fixtures, 'protocol-adapter-invalid', 'index.js')))
        .to.throw(/cz-test-protocol-adapter-invalid has an invalid "commitizenAdapter" field/);
    });

    it('names the adapter by its directory when package.json has no name', function () {
      const readFileSync = sinon.stub(fs, 'readFileSync')
        .returns(JSON.stringify({ commitizenAdapter: { protocol: 1 } }));
      try {
        expect(() => getProtocolDeclaration(path.join(protocolAdapter, 'bin.js')))
          .to.throw(`The adapter ${protocolAdapter} has an invalid`);
      } finally {
        readFileSync.restore();
      }
    });
  });

  describe('chooseProtocol', function () {
    it('supports protocol 1', function () {
      expect(SUPPORTED_PROTOCOLS).to.deep.equal([1]);
    });

    it('picks the highest version both sides support', function () {
      expect(chooseProtocol({ name: 'a', protocol: [1, 2] })).to.equal(1);
    });

    it('throws when there is no shared version', function () {
      expect(() => chooseProtocol({ name: 'cz-future', protocol: [2, 3] }))
        .to.throw('The adapter cz-future speaks protocol version(s) 2, 3, but this version of commitizen supports 1.');
    });
  });

  describe('createProtocolPrompter', function () {
    this.timeout(10000);

    it('commits the message the adapter writes', function () {
      return runFixture('commit').then(({ committed, exitCode }) => {
        expect(committed).to.deep.equal(['feat: from a protocol adapter\n']);
        expect(exitCode).to.equal(undefined);
      });
    });

    it('passes the protocol version, git root and config, and cleans up', function () {
      const config = { path: './adapter', maxHeaderWidth: 72 };
      return runFixture('echo', config).then(({ committed }) => {
        const received = JSON.parse(committed[0]);
        expect(received).to.include({ protocol: '1', gitRoot: '/the/git/root' });
        expect(received.config).to.deep.equal(config);
        expect(fs.existsSync(path.dirname(received.messageFile))).to.equal(false);
      });
    });

    it('passes an empty config when there is none', function () {
      return runFixture('echo').then(({ committed }) => {
        expect(JSON.parse(committed[0]).config).to.deep.equal({});
      });
    });

    it('commits nothing when the adapter writes no message', function () {
      const log = sinon.stub(console, 'log');
      return runFixture('cancel').then(({ committed, exitCode }) => {
        log.restore();
        expect(committed).to.deep.equal([]);
        expect(exitCode).to.equal(undefined);
        expect(log.calledWithMatch(/nothing was committed/)).to.equal(true);
      }, (error) => {
        log.restore();
        throw error;
      });
    });

    it('exits with the adapter exit status when it fails', function () {
      return runFixture('fail').then(({ committed, exitCode }) => {
        expect(committed).to.deep.equal([]);
        expect(exitCode).to.equal(3);
      });
    });

    it('exits with 1 when the adapter is killed by a signal', function () {
      // A fake child: real signal delivery differs on Windows and under nyc,
      // which wraps child Node.js processes.
      const child = new EventEmitter();
      const spawn = sinon.stub(childProcess, 'spawn').returns(child);
      const committed = [];
      const prompter = createProtocolPrompter(
        getProtocolDeclaration(path.join(protocolAdapter, 'bin.js')),
        {},
        '/the/git/root'
      );
      const done = prompter(undefined, (message) => committed.push(message));
      spawn.restore();
      child.emit('close', null, 'SIGTERM');
      return done.then(() => {
        const exitCode = process.exitCode;
        process.exitCode = undefined;
        expect(exitCode).to.equal(1);
        expect(committed).to.deep.equal([]);
      });
    });

    it('reports an adapter that cannot be started, once', function () {
      const child = new EventEmitter();
      const spawn = sinon.stub(childProcess, 'spawn').returns(child);
      const error = sinon.stub(console, 'error');
      const committed = [];
      const prompter = createProtocolPrompter(
        { name: 'cz-broken', root: '/nowhere', protocol: [1], bin: './bin.js' },
        {},
        '/the/git/root'
      );
      const done = prompter(undefined, (message) => committed.push(message));
      child.emit('error', new Error('spawn failed'));
      child.emit('close', 0, null);
      return done.then(() => {
        spawn.restore();
        error.restore();
        const exitCode = process.exitCode;
        process.exitCode = undefined;
        expect(exitCode).to.equal(1);
        expect(committed).to.deep.equal([]);
        expect(error.calledOnceWithMatch(/Could not run the adapter cz-broken/)).to.equal(true);
      }, (failure) => {
        spawn.restore();
        error.restore();
        throw failure;
      });
    });

    it('throws for an adapter whose protocol commitizen does not support', function () {
      const declaration = getProtocolDeclaration(path.join(fixtures, 'protocol-adapter-v99', 'bin.js'));
      expect(() => createProtocolPrompter(declaration, {}, '/')).to.throw(/speaks protocol version\(s\) 99/);
    });
  });

  describe('getPrompter', function () {
    it('returns a protocol prompter for a protocol adapter', function () {
      const prompter = adapter.getPrompter(protocolAdapter, {});
      expect(prompter).to.be.a('function');
      expect(prompter.protocol).to.equal(1);
    });

    it('still loads legacy adapters with require()', function () {
      const prompter = adapter.getPrompter(legacyAdapter);
      expect(prompter).to.be.a('function');
      expect(prompter.protocol).to.equal(undefined);
      const committed = [];
      prompter(undefined, (message) => committed.push(message));
      expect(committed).to.deep.equal(['feat: from a legacy adapter']);
    });
  });

  describe('committing through commitizen', function () {
    this.timeout(20000);
    let repoPath;

    beforeEach(function () {
      repoPath = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cz-protocol-')));
      childProcess.execSync('git init --quiet', { cwd: repoPath });
      fs.writeFileSync(path.join(repoPath, 'file.txt'), 'hello');
      childProcess.execSync('git add file.txt', { cwd: repoPath });
    });

    afterEach(function () {
      fs.rmSync(repoPath, { recursive: true, force: true });
    });

    it('makes a git commit with the adapter message', function (done) {
      const prompter = createProtocolPrompter(
        getProtocolDeclaration(path.join(protocolAdapter, 'bin.js')),
        {},
        repoPath
      );
      commit(undefined, repoPath, prompter, { disableAppendPaths: true, quiet: true, emitData: false }, function (error) {
        if (error) {
          return done(error);
        }
        const message = childProcess.execSync('git log -1 --format=%B', { cwd: repoPath, encoding: 'utf8' });
        expect(message.trim()).to.equal('feat: from a protocol adapter');
        done();
      });
    });
  });
});
