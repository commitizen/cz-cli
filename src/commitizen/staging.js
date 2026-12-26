import { exec, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export { isClean, isMerging };

// A merge can need a commit even when its tree is identical to HEAD.
function isMerging (repoPath) {
  const mergeHead = execFileSync('git', ['rev-parse', '--git-path', 'MERGE_HEAD'], {
    cwd: repoPath,
    encoding: 'utf8'
  }).trimEnd();
  return existsSync(path.resolve(repoPath, mergeHead));
}

/**
 * Asynchrounously determines if the staging area is clean
 */
function isClean (repoPath, done, stageAllFiles) {
  exec(`git diff --cached --no-ext-diff --name-only ${!!stageAllFiles ? '&& git diff --no-ext-diff --name-only' : ''}`, {
    maxBuffer: Infinity,
    cwd: repoPath
  }, function (error, stdout) {
    if (error) {
      return done(error);
    }
    let output = stdout || '';
    done(null, output.trim().length === 0);
  });
}
