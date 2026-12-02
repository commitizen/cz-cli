import fs from 'node:fs';
import path from 'node:path';

export {
  createEmpty,
  createEndUser
};

/**
 * Create an empty repo
 */
function createEmpty (repoPath) {
  fs.mkdirSync(repoPath, { recursive: true });
  // Equivalent of `npm init --yes`, written directly so setup doesn't depend on
  // a package manager (a missing npm used to fail silently here).
  const packageJson = {
    name: path.basename(repoPath),
    version: '1.0.0',
    description: '',
    main: 'index.js',
    scripts: { test: 'echo "Error: no test specified" && exit 1' },
    keywords: [],
    author: '',
    license: 'ISC'
  };
  fs.writeFileSync(path.join(repoPath, 'package.json'), JSON.stringify(packageJson, null, 2) + '\n');
}

/**
 * Create a new repo to hold an end user app
 */
function createEndUser (path) {
  createEmpty(path);
}
