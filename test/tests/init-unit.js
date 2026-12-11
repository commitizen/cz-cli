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

  // A spawnSync stub that succeeds, like a package manager that installed
  // everything.
  const okSpawnSync = () => sinon.stub().returns({ status: 0, signal: null });

  const loadInit = (spawnSync, adapterStubs = { addPathToAdapterConfig: sinon.stub() }) =>
    proxyquire('../../src/commitizen/init', {
      'node:child_process': { spawnSync },
      './adapter': adapterStubs
    }).default;

  // Runs fn with process.platform set to `platform`.
  const onPlatform = (platform, fn) => {
    const original = Object.getOwnPropertyDescriptor(process, 'platform');
    Object.defineProperty(process, 'platform', { ...original, value: platform });
    try {
      return fn();
    } finally {
      Object.defineProperty(process, 'platform', original);
    }
  };

  it('throws when the repo path or adapter name is missing', () => {
    const init = loadInit(sinon.stub());

    expect(() => init()).to.throw(/Path is required/);
    expect(() => init(dir)).to.throw(/adapter's npm name is required/);
  });

  describe('adapter name check', () => {
    const tryInit = (name) => {
      const spawnSync = okSpawnSync();
      const addPathToAdapterConfig = sinon.stub();
      const init = loadInit(spawnSync, { addPathToAdapterConfig });
      let error;
      try {
        // Linux, so the arguments arrive unquoted (Windows quotes them).
        onPlatform('linux', () => init(dir, name, {}));
      } catch (e) {
        error = e;
      }
      return { error, spawnSync, addPathToAdapterConfig };
    };

    [
      ['cz-conventional-changelog', 'cz-conventional-changelog'],
      ['@commitizen/cz-conventional-changelog', '@commitizen/cz-conventional-changelog'],
      ['cz.adapter_2~x', 'cz.adapter_2~x'],
      ['CZ-Legacy-Uppercase', 'CZ-Legacy-Uppercase'],
      ['a'.repeat(214), 'a'.repeat(214)],
      ['cz-foo@1.2.3', 'cz-foo'],
      ['cz-foo@^6.0.0', 'cz-foo'],
      ['cz-foo@~6.1', 'cz-foo'],
      ['cz-foo@6.x', 'cz-foo'],
      ['cz-foo@*', 'cz-foo'],
      ['cz-foo@latest', 'cz-foo'],
      ['cz-foo@1.0.0-beta.1+build.5', 'cz-foo'],
      ['@scope/cz-foo@^2.0.0', '@scope/cz-foo'],
      ['cz-foo@' + '1'.repeat(100), 'cz-foo']
    ].forEach(([specifier, name]) => {
      const label = specifier.length > 40 ? `a ${specifier.length}-character specifier` : specifier;
      it(`installs ${label} and configures ${name.length > 40 ? 'its name' : name}`, () => {
        const { error, spawnSync, addPathToAdapterConfig } = tryInit(specifier);
        expect(error).to.equal(undefined);
        expect(spawnSync.calledOnce).to.equal(true);
        expect(spawnSync.args[0][1]).to.include(specifier);
        expect(addPathToAdapterConfig.args[0][2]).to.equal(name);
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
      ['a path', './adapters/cz-foo'],
      ['a URL', 'https://example.com/cz-foo.tgz'],
      ['a scope without a name', '@scope/'],
      ['too many slashes', '@scope/a/b'],
      ['a name longer than 214 characters', 'a'.repeat(215)],
      ['a version longer than 100 characters', 'cz-foo@' + '1'.repeat(101)],
      ['an empty version', 'cz-foo@'],
      ['two versions', 'cz-foo@1@2'],
      ['a range with spaces', 'cz-foo@>=1.0.0 <2.0.0'],
      ['a range with ||', 'cz-foo@1||2'],
      ['a comparison range', 'cz-foo@>=1.0.0'],
      ['a quote in the version', 'cz-foo@1"&calc&"'],
      ['a percent sign in the version', 'cz-foo@%PATH%'],
      ['an exclamation mark in the version', 'cz-foo@!x!'],
      ['shell characters in the version', 'cz-foo@1;touch pwned'],
      ['a git specifier', 'cz-foo@github:user/repo'],
      ['a non-string', { toString: () => 'cz-foo' }]
    ].forEach(([description, name]) => {
      it(`rejects a name with ${description} before running anything`, () => {
        const { error, spawnSync, addPathToAdapterConfig } = tryInit(name);
        expect(error).to.be.instanceOf(Error);
        expect(error.message).to.match(/isn't an npm package name/);
        expect(spawnSync.called).to.equal(false);
        expect(addPathToAdapterConfig.called).to.equal(false);
      });
    });
  });

  describe('running the package manager', () => {
    it('passes the arguments as an array, without a shell', () => {
      const spawnSync = okSpawnSync();
      onPlatform('linux', () => loadInit(spawnSync)(dir, 'cz-foo@^1.0.0', {}));

      const [command, args, options] = spawnSync.args[0];
      expect(command).to.equal('npm');
      expect(args).to.deep.equal(['install', 'cz-foo@^1.0.0', '--save-dev']);
      expect(options).to.include({ cwd: dir, shell: false });
    });

    it('quotes each argument for cmd.exe on Windows', () => {
      const spawnSync = okSpawnSync();
      onPlatform('win32', () => loadInit(spawnSync)(dir, 'cz-foo@^1.0.0', {}));

      const [command, args, options] = spawnSync.args[0];
      expect(command).to.equal('npm');
      expect(args).to.deep.equal(['"install"', '"cz-foo@^1.0.0"', '"--save-dev"']);
      expect(options).to.include({ cwd: dir, shell: true });
    });

    it('logs and does not configure the adapter when the install exits non-zero', () => {
      const errorStub = sinon.stub(console, 'error');
      try {
        const spawnSync = sinon.stub().returns({ status: 1, signal: null });
        const addPathToAdapterConfig = sinon.stub();
        const init = loadInit(spawnSync, { addPathToAdapterConfig });

        expect(() => init(dir, 'cz-foo', {})).to.not.throw();
        expect(addPathToAdapterConfig.called).to.equal(false);
        expect(errorStub.args[0][0].message).to.equal('npm install cz-foo --save-dev failed with exit code 1');
      } finally {
        errorStub.restore();
      }
    });

    it('reports a signal when the install is killed', () => {
      const errorStub = sinon.stub(console, 'error');
      try {
        const spawnSync = sinon.stub().returns({ status: null, signal: 'SIGTERM' });
        loadInit(spawnSync)(dir, 'cz-foo', {});
        expect(errorStub.args[0][0].message).to.match(/failed with signal SIGTERM$/);
      } finally {
        errorStub.restore();
      }
    });

    it('logs and does not configure the adapter when the package manager cannot start', () => {
      const errorStub = sinon.stub(console, 'error');
      try {
        const spawnError = Object.assign(new Error('spawnSync npm ENOENT'), { code: 'ENOENT' });
        const spawnSync = sinon.stub().returns({ error: spawnError, status: null, signal: null });
        const addPathToAdapterConfig = sinon.stub();
        loadInit(spawnSync, { addPathToAdapterConfig })(dir, 'cz-foo', {});

        expect(addPathToAdapterConfig.called).to.equal(false);
        expect(errorStub.args[0][0]).to.equal(spawnError);
      } finally {
        errorStub.restore();
      }
    });
  });

  describe('install arguments built from real CLI arguments', () => {
    const run = (argv) => {
      const spawnSync = okSpawnSync();
      onPlatform('linux', () => loadInit(spawnSync)(dir, 'cz-foo', commitizenParser.parse(argv)));
      const [command, args] = spawnSync.args[0];
      return [command, ...args].join(' ');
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
    const spawnSync = okSpawnSync();
    const addPathToAdapterConfig = sinon.stub();
    onPlatform('linux', () =>
      loadInit(spawnSync, { addPathToAdapterConfig })(dir, 'cz-foo@1.0.0', { includeCommitizen: true }));

    expect(spawnSync.args.map((a) => a[1][1])).to.deep.equal(['cz-foo@1.0.0', 'commitizen']);
    expect(addPathToAdapterConfig.calledWith(sinon.match.string, dir, 'cz-foo')).to.equal(true);
  });
});
