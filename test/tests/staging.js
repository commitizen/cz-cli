import { expect } from 'chai';
import { execFileSync } from 'node:child_process';

// Bootstrap our tester
import { bootstrap } from '../tester';

// Get our source files
import { init as gitInit, addPath as gitAdd } from '../../src/git';
import { staging } from '../../src/commitizen';

// Destructure some things for cleaner tests
let { config, repo, clean, files } = bootstrap();
let { writeFilesToPath } = files;

before(function () {
  // Creates the temp path
  clean.before(config.paths.tmp);
});

beforeEach(function () {
  this.timeout(config.maxTimeout); // this could take a while
  repo.createEndUser(config.paths.endUserRepo);
});

describe('staging', function () {

  it('detects a pending merge even when there are no staged changes', function () {
    this.timeout(config.maxTimeout);
    const cwd = config.paths.endUserRepo;
    const git = (...args) => execFileSync('git', args, { cwd, stdio: 'pipe' });

    git('init', '-b', 'main');
    git('commit', '--allow-empty', '-m', 'base');
    git('checkout', '-b', 'topic');
    git('commit', '--allow-empty', '-m', 'topic');
    git('checkout', 'main');
    expect(staging.isMerging(cwd)).to.be.false;

    git('merge', '--no-ff', '--no-commit', 'topic');
    git('diff', '--cached', '--quiet');
    expect(staging.isMerging(cwd)).to.be.true;
  });

  it('should determine if a repo is clean', function (done) {

    this.timeout(config.maxTimeout); // this could take a while

    // SETUP

    // Describe a repo and some files to add and commit
    let repoConfig = {
      path: config.paths.endUserRepo,
      files: {
        dummyfile: {
            contents: `duck-duck-goose`,
            filename: `mydummyfile.txt`,
        },
        gitignore: {
          contents: `node_modules/`,
          filename: `.gitignore`
        }
      }
    };

    gitInit(repoConfig.path);

    staging.isClean('./@this-actually-does-not-exist', function (stagingError) {
      expect(stagingError).to.be.an.instanceof(Error);

      staging.isClean(repoConfig.path, function (stagingIsCleanError, stagingIsClean) {
        expect(stagingIsCleanError).to.be.null;
        expect(stagingIsClean).to.be.true;

        writeFilesToPath(repoConfig.files, repoConfig.path);

        gitAdd(repoConfig.path);

        staging.isClean(repoConfig.path, function (afterWriteStagingIsCleanError, afterWriteStagingIsClean) {
          expect(afterWriteStagingIsCleanError).to.be.null;
          expect(afterWriteStagingIsClean).to.be.false;

          writeFilesToPath({
            dummymodified: {
              contents: repoConfig.files.dummyfile.contents + '-modified',
              filename: repoConfig.files.dummyfile.filename,
            }
          }, repoConfig.path);

          staging.isClean(repoConfig.path, function (afterWriteStagingIsCleanError, afterWriteStagingIsClean) {
            expect(afterWriteStagingIsCleanError).to.be.null;
            expect(afterWriteStagingIsClean).to.be.false;
            done();
          });
        });
      });
    });
  });

  it('should determine if --all flag adds files to staging area', function (done) {

    this.timeout(config.maxTimeout); // this could take a while

    // SETUP

    // Describe a repo and some files to add and commit
    let repoConfig = {
      path: config.paths.endUserRepo,
      files: {
        dummyfile: {
          contents: `duck-duck-gray-duck`,
          filename: `mydummiestfile.txt`,
        },
        gitignore: {
          contents: `node_modules/`,
          filename: `.gitignore`
        }
      }
    };

    gitInit(repoConfig.path);

    staging.isClean(repoConfig.path, function (stagingIsCleanError, stagingIsClean) {
      expect(stagingIsCleanError).to.be.null;
      expect(stagingIsClean).to.be.true;

      writeFilesToPath(repoConfig.files, repoConfig.path);

      staging.isClean(repoConfig.path, function (afterWriteStagingIsCleanError, afterWriteStagingIsClean) {
        expect(afterWriteStagingIsCleanError).to.be.null;
        expect(afterWriteStagingIsClean).to.be.true;

        done();
      });
    }, true);
  });
});

afterEach(function () {
  this.timeout(config.maxTimeout); // this could take a while
  // All this should do is archive the tmp path to the artifacts
  clean.afterEach(config.paths.tmp, config.preserve);
});

after(function () {
  this.timeout(config.maxTimeout); // this could take a while
  // Once everything is done, the artifacts should be cleaned up based on
  // the preserve setting in the config
  clean.after(config.paths.tmp, config.preserve);
});
