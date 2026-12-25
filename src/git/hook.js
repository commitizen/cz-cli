import { execFileSync } from 'node:child_process';

export { runHook };

/**
 * Runs one of the repository's git hooks and throws if it fails. Going through
 * `git hook run` respects core.hooksPath, which husky uses. A hook that is not
 * installed counts as passed.
 */
function runHook (repoPath, name) {
  let [major, minor] = execFileSync('git', ['version'], { encoding: 'utf8' }).match(/\d+/g).map(Number);

  if (major < 2 || (major === 2 && minor < 36)) {
    console.warn(`Can't run the ${name} hook before the prompt: that needs git 2.36 or newer.`);
    return;
  }

  try {
    execFileSync('git', ['hook', 'run', '--ignore-missing', name], { cwd: repoPath, stdio: 'inherit' });
  } catch (error) {
    throw new Error(`The ${name} hook failed, nothing was committed.`, { cause: error });
  }
}
