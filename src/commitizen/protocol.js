import childProcess from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { findPackageRoot } from '../common/util';

export {
  SUPPORTED_PROTOCOLS,
  chooseProtocol,
  createProtocolPrompter,
  getProtocolDeclaration
};

/**
 * ADAPTER PROTOCOL
 *
 * A protocol adapter is a program, not a module commitizen loads. Its
 * package.json declares:
 *
 *   "commitizenAdapter": { "protocol": [1], "bin": "./bin.js" }
 *
 * commitizen runs `bin` with the same Node.js, with the terminal inherited, and
 * these environment variables:
 *
 *   CZ_PROTOCOL      the protocol version commitizen chose
 *   CZ_MESSAGE_FILE  an empty file; the adapter writes the commit message here
 *   CZ_CONFIG_FILE   JSON of the commitizen config (what configLoader.load() returns)
 *   CZ_GIT_ROOT      the repository root
 *
 * Exit 0 with a message commits it. Exit 0 with an empty message cancels.
 * Any other exit aborts with that exit status.
 *
 * Adapters without the declaration are loaded with require() and called as
 * prompter(inquirer, commit), exactly as before.
 */

// Protocol versions this version of commitizen can run, oldest first.
const SUPPORTED_PROTOCOLS = [1];

/**
 * Returns the adapter's protocol declaration ({ protocol, bin, root }), or
 * undefined for a legacy adapter. `resolvedAdapterPath` is the file that
 * resolveAdapterPath() found.
 */
function getProtocolDeclaration (resolvedAdapterPath) {
  let root;
  let packageJson;
  try {
    root = findPackageRoot(path.dirname(resolvedAdapterPath));
    packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  } catch (error) {
    // No readable package.json: a legacy adapter such as a single local file.
    return undefined;
  }

  let declaration = packageJson.commitizenAdapter;
  if (!declaration || typeof declaration !== 'object') {
    return undefined;
  }

  let name = packageJson.name || root;
  if (!Array.isArray(declaration.protocol) || typeof declaration.bin !== 'string') {
    throw new Error(
      `The adapter ${name} has an invalid "commitizenAdapter" field in its package.json. ` +
      'It needs "protocol" (an array of versions) and "bin" (a path to the adapter program).'
    );
  }

  return { name, root, protocol: declaration.protocol, bin: declaration.bin };
}

/**
 * Picks the highest protocol version both commitizen and the adapter support,
 * or throws if there is none.
 */
function chooseProtocol (declaration) {
  let shared = SUPPORTED_PROTOCOLS.filter(function (version) {
    return declaration.protocol.includes(version);
  });

  if (shared.length === 0) {
    throw new Error(
      `The adapter ${declaration.name} speaks protocol version(s) ${declaration.protocol.join(', ')}, ` +
      `but this version of commitizen supports ${SUPPORTED_PROTOCOLS.join(', ')}. ` +
      'Upgrade whichever of the two is older.'
    );
  }

  return shared[shared.length - 1];
}

/**
 * Returns a prompter(inquirer, commit) that runs a protocol adapter's program.
 * Because it has the legacy prompter shape, commit, --hook and --retry work the
 * same for both kinds of adapter. The prompter returns a promise that resolves
 * once the adapter has finished (commitizen itself ignores it).
 */
function createProtocolPrompter (declaration, config, gitRootPath) {
  let version = chooseProtocol(declaration);
  let binPath = path.resolve(declaration.root, declaration.bin);

  function prompter (inquirer, commit) {
    return new Promise(function (resolve) {
      run(commit, resolve);
    });
  }

  function run (commit, resolve) {
    let workDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'commitizen-'));
    let messageFile = path.join(workDirectory, 'COMMIT_MESSAGE');
    let configFile = path.join(workDirectory, 'config.json');
    fs.writeFileSync(messageFile, '');
    fs.writeFileSync(configFile, JSON.stringify(config || {}));

    // The adapter owns the terminal while it runs. Stop this process reading
    // stdin (bin/git-cz listens for Ctrl-C) so it doesn't take the input.
    process.stdin.pause();

    let child = childProcess.spawn(process.execPath, [binPath], {
      stdio: 'inherit',
      env: {
        ...process.env,
        CZ_PROTOCOL: String(version),
        CZ_MESSAGE_FILE: messageFile,
        CZ_CONFIG_FILE: configFile,
        CZ_GIT_ROOT: gitRootPath
      }
    });

    let finished = false;

    function finish (status, message) {
      finished = true;
      fs.rmSync(workDirectory, { recursive: true, force: true });

      if (status !== 0) {
        // The adapter has already reported its own error.
        process.exitCode = status;
      } else if (message.trim() === '') {
        console.log('No commit message from the adapter; nothing was committed.');
      } else {
        commit(message);
      }
      resolve();
    }

    child.on('error', function (error) {
      console.error(`Could not run the adapter ${declaration.name} (${binPath}): ${error.message}`);
      finish(1);
    });

    child.on('close', function (code, signal) {
      // A child that fails to start emits 'error' and may then emit 'close'.
      if (finished) {
        return;
      }
      if (signal || code !== 0) {
        finish(code || 1);
      } else {
        finish(0, fs.readFileSync(messageFile, 'utf8'));
      }
    });
  }

  prompter.protocol = version;
  return prompter;
}
