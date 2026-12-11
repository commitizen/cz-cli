import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from 'chai';
import proxyquire from 'proxyquire';
import sinon from 'sinon';

import { commitizen as commitizenParser } from '../../src/cli/parsers';

describe('commitizen init (unit)', () => {

  let dir;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cz-init-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('throws when the repo path or adapter name is missing', () => {
    const init = proxyquire('../../src/commitizen/init', {
      'node:child_process': { execSync: sinon.stub() }
    }).default;

    expect(() => init()).to.throw(/Path is required/);
    expect(() => init(dir)).to.throw(/adapter's npm name is required/);
  });

  describe('adapter name check', () => {
    const tryInit = (name) => {
      const execSync = sinon.stub();
      const addPathToAdapterConfig = sinon.stub();
      const init = proxyquire('../../src/commitizen/init', {
        'node:child_process': { execSync },
        './adapter': { addPathToAdapterConfig }
      }).default;
      let error;
      try {
        init(dir, name, {});
      } catch (e) {
        error = e;
      }
      return { error, execSync, addPathToAdapterConfig };
    };

    [
      'cz-conventional-changelog',
      '@commitizen/cz-conventional-changelog',
      'cz.adapter_2~x',
      'CZ-Legacy-Uppercase',
      'a'.repeat(214)
    ].forEach((name) => {
      it(`installs ${name.length > 40 ? 'a 214-character name' : name}`, () => {
        const { error, execSync } = tryInit(name);
        expect(error).to.equal(undefined);
        expect(execSync.calledOnce).to.equal(true);
      });
    });

    [
      ['a shell command', 'cz-foo; touch pwned'],
      ['command substitution', 'cz-foo$(touch pwned)'],
      ['backticks', 'cz-foo`touch pwned`'],
      ['a pipe', 'cz-foo|sh'],
      ['an ampersand', 'cz-foo&calc'],
      ['a redirect', 'cz-foo>out'],
      ['a space', 'cz-foo --registry=https://evil.example'],
      ['a newline', 'cz-foo\ntouch pwned'],
      ['quotes', 'cz-foo"x"'],
      ['a leading dash', '--ignore-scripts=false'],
      ['a single leading dash', '-g'],
      ['a leading tilde', '~/adapter'],
      ['a leading dot', '.hidden'],
      ['a version', 'cz-foo@1.0.0'],
      ['a path', './adapters/cz-foo'],
      ['a URL', 'https://example.com/cz-foo.tgz'],
      ['a scope without a name', '@scope/'],
      ['too many slashes', '@scope/a/b'],
      ['a name longer than 214 characters', 'a'.repeat(215)],
      ['a non-string', { toString: () => 'cz-foo' }]
    ].forEach(([description, name]) => {
      it(`rejects a name with ${description} before running anything`, () => {
        const { error, execSync, addPathToAdapterConfig } = tryInit(name);
        expect(error).to.be.instanceOf(Error);
        expect(error.message).to.match(/isn't an npm package name/);
        expect(execSync.called).to.equal(false);
        expect(addPathToAdapterConfig.called).to.equal(false);
      });
    });
  });

  it('swallows and logs an install failure instead of throwing', () => {
    const errorStub = sinon.stub(console, 'error');
    try {
      const execSync = sinon.stub().throws(new Error('EACCES: install failed'));
      const init = proxyquire('../../src/commitizen/init', {
        'node:child_process': { execSync }
      }).default;

      expect(() => init(dir, 'cz-foo', {})).to.not.throw();
      expect(execSync.called).to.equal(true);
      expect(errorStub.calledOnce).to.equal(true);
      expect(errorStub.args[0][0]).to.be.instanceOf(Error);
    } finally {
      errorStub.restore();
    }
  });

  describe('install command built from real CLI arguments', () => {
    const run = (argv) => {
      const execSync = sinon.stub();
      const init = proxyquire('../../src/commitizen/init', {
        'node:child_process': { execSync },
        './adapter': { addPathToAdapterConfig: sinon.stub() }
      }).default;
      init(dir, 'cz-foo', commitizenParser.parse(argv));
      return execSync.args[0][0];
    };

    it('defaults to a dev install', () => {
      expect(run([])).to.equal('npm install cz-foo --save-dev');
    });

    it('--save installs to dependencies, not devDependencies', () => {
      expect(run(['--save'])).to.equal('npm install cz-foo --save');
    });

    it('--save-dev --save-exact pins an exact dev install with npm', () => {
      expect(run(['--save-dev', '--save-exact'])).to.equal('npm install cz-foo --save-dev --save-exact');
    });

    it('--pnpm --save-dev --save-exact pins an exact dev install with pnpm', () => {
      expect(run(['--pnpm', '--save-dev', '--save-exact']))
        .to.equal('pnpm add cz-foo --save-dev --save-exact --ignore-scripts');
    });

    it('--yarn --dev --exact pins an exact dev install with yarn', () => {
      expect(run(['--yarn', '--dev', '--exact'])).to.equal('yarn add cz-foo --dev --exact');
    });
  });

  it('also installs commitizen when includeCommitizen is set', () => {
    const execSync = sinon.stub();
    const addPathToAdapterConfig = sinon.stub();
    const init = proxyquire('../../src/commitizen/init', {
      'node:child_process': { execSync },
      './adapter': {
        addPathToAdapterConfig,
        getInstallStringMappings: () => new Map(),
        generateInstallAdapterCommand: (m, name, pm) => `${pm} add ${name}`
      }
    }).default;

    init(dir, 'cz-foo', { includeCommitizen: true });

    const commands = execSync.args.map((a) => a[0]);
    expect(commands.some((c) => c.includes('cz-foo'))).to.equal(true);
    expect(commands.some((c) => c.includes('commitizen'))).to.equal(true);
    expect(addPathToAdapterConfig.calledWith(sinon.match.string, dir, 'cz-foo')).to.equal(true);
  });
});
