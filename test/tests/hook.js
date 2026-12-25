import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { expect } from 'chai';
import proxyquire from 'proxyquire';
import sinon from 'sinon';

// Bootstrap our tester
import { bootstrap } from '../tester';

// Get our source files
import { init as gitInit, runHook } from '../../src/git';

// Destructure some things for cleaner tests
let { config, repo, clean } = bootstrap();
let repoPath = config.paths.endUserRepo;

describe('runHook', function () {

  before(function () {
    clean.before(config.paths.tmp);
  });

  beforeEach(function () {
    this.timeout(config.maxTimeout); // this could take a while
    repo.createEndUser(repoPath);
    gitInit(repoPath);
  });

  afterEach(function () {
    this.timeout(config.maxTimeout); // this could take a while
    clean.afterEach(config.paths.tmp, config.preserve);
  });

  after(function () {
    this.timeout(config.maxTimeout); // this could take a while
    clean.after(config.paths.tmp, config.preserve);
  });

  function writeHook (directory, script) {
    fs.mkdirSync(path.join(repoPath, directory), { recursive: true });
    fs.writeFileSync(path.join(repoPath, directory, 'pre-commit'), `#!/bin/sh\n${script}\n`, { mode: 0o755 });
  }

  it('runs the hook in the repository', function () {
    writeHook('.git/hooks', 'touch hook-ran');

    runHook(repoPath, 'pre-commit');

    expect(fs.existsSync(path.join(repoPath, 'hook-ran'))).to.equal(true);
  });

  it('throws when the hook fails', function () {
    writeHook('.git/hooks', 'exit 3');

    expect(() => runHook(repoPath, 'pre-commit')).to.throw(/pre-commit hook failed/);
  });

  it('finds the hook through core.hooksPath', function () {
    execFileSync('git', ['config', 'core.hooksPath', '.husky'], { cwd: repoPath });
    writeHook('.husky', 'exit 1');

    expect(() => runHook(repoPath, 'pre-commit')).to.throw(/pre-commit hook failed/);
  });

  it('does nothing when there is no such hook', function () {
    expect(() => runHook(repoPath, 'pre-commit')).to.not.throw();
  });

  [
    ['git version 1.9.5', false],
    ['git version 2.35.8', false],
    ['git version 2.36.0', true],
    ['git version 2.39.5 (Apple Git-154)', true],
    ['git version 2.51.0.windows.1', true],
    ['git version 3.0.0', true]
  ].forEach(function ([version, supported]) {
    it(`${supported ? 'runs' : 'only warns about'} the hook with ${version}`, function () {
      let execFileSync = sinon.stub().returns(`${version}\n`);
      let warnStub = sinon.stub(console, 'warn');

      try {
        proxyquire('../../src/git/hook', { 'node:child_process': { execFileSync } }).runHook('/repo', 'pre-commit');

        expect(execFileSync.callCount).to.equal(supported ? 2 : 1);
        expect(warnStub.called).to.equal(!supported);
      } finally {
        warnStub.restore();
      }
    });
  });
});
