import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Each test run gets its own scratch directory outside the repo, so concurrent
// runs can't clobber each other and the end-user repos never pick up this
// repo's package.json (its commitizen config or its packageManager field).
// realpath: on macOS os.tmpdir() is a symlink, and git reports real paths.
const runDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'cz-cli-test-')));

/**
 * Modify the testConfig to your liking
 */
let config = {
  paths: {
    /**
     * Scratch space for this test run. Archived artifacts (see
     * `preserve`) are written next to it, in <runDir>/artifacts.
     */
    tmp: path.join(runDir, '.tmp'),

    /**
     * Where to temporarily store the artifacts for the end
     * user repo.
     */
    endUserRepo: path.join(runDir, '.tmp', 'enduser-app')
  },

  /**
   * This should be set to a large enough timeout that it is
   * longer than the longest test.
   *
   * Usage (in a given test):
   *   this.timeout = config.maxTimeout;
   *
   * Note that only certain long tests should use this
   * max timeout value (such as installing packages).
   *
   * Most tests should use the default timeout.
   */
  maxTimeout: 240000,

  /**
   * Whether or not to keep the artifacts of the tests after
   * they've run.
   *
   * Possible options:
   *    Positive integer    Keeps latests (n) run artifacts
   *    false (default)     Keeps no artifacts
   *    true | 'all'        Keeps all artifacts, Warning. See below.
   *
   * Artifacts are stored in the artifacts folder of this run's
   * cz-cli-test-<random> directory under os.tmpdir().
   *
   * Each run of the test suite is given a unique id and each
   * test is given a unique id.
   *
   * WARNING:
   * 'all' or true may be useful for debugging but you should have
   * the value set to false or a positive integer by default as the
   * artifacts folder will continue to grow unless you manually clear
   * it. Use at your own risk.
   */
  preserve: 1
};

export { config };
