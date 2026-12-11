import childProcess from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import detectIndent from 'detect-indent';

import { findNearestNodeModules, isFunction } from '../common/util';
import { createProtocolPrompter, getProtocolDeclaration } from './protocol';

export {
  addPathToAdapterConfig,
  getNearestNodeModulesDirectory,
  getNearestProjectRootDirectory,
  getInstallCommand,
  getInstallStringMappings,
  getPrompter,
  generateInstallAdapterCommand,
  resolveAdapterPath,
  getGitRootPath,
};

/**
 * ADAPTER
 *
 * Adapter is generally responsible for actually installing adapters to an
 * end user's project. It does not perform checks to determine if there is
 * a previous commitizen adapter installed or if the proper fields were
 * provided. It defers that responsibility to init.
 */

/**
 * Modifies the package.json, sets config.commitizen.path to the path of the adapter
 * Must be passed an absolute path to the cli's root
 */
function addPathToAdapterConfig (cliPath, repoPath, adapterNpmName) {

  let commitizenAdapterConfig = {
    config: {
      commitizen: {
        path: `./node_modules/${adapterNpmName}`
      }
    }
  };

  let packageJsonPath = path.join(getNearestProjectRootDirectory(repoPath), 'package.json');
  let packageJsonString = fs.readFileSync(packageJsonPath, 'utf-8');
  // tries to detect the indentation and falls back to a default if it can't
  let indent = detectIndent(packageJsonString).indent || '  ';
  let packageJsonContent = JSON.parse(packageJsonString);
  let currentAdapterPath = packageJsonContent.config?.commitizen?.path;

  // Already pointing at this adapter (bare name or ./node_modules path): leave
  // package.json untouched.
  if (currentAdapterPath === adapterNpmName || currentAdapterPath === commitizenAdapterConfig.config.commitizen.path) {
    return;
  }

  // Set config.commitizen.path, keeping any other config / commitizen keys.
  packageJsonContent.config = {
    ...packageJsonContent.config,
    commitizen: {
      ...packageJsonContent.config?.commitizen,
      path: commitizenAdapterConfig.config.commitizen.path
    }
  };
  fs.writeFileSync(packageJsonPath, JSON.stringify(packageJsonContent, null, indent) + '\n');
}

/*
 * Get additional options for install command
 */
function getInstallOptions(stringMappings) {
  return Array.from(stringMappings.values()).filter(Boolean).join(" ")
}

/*
 * Get specific install command for passed package manager
 */
function getInstallCommand(packageManager) {
  const fallbackCommand = 'install';
  const commandByPackageManager = {
    npm: 'install',
    yarn: 'add',
    pnpm: 'add',
  };

  return commandByPackageManager[packageManager] || fallbackCommand;
}

/**
 * Generates an npm install command given a map of strings and a package name.
 *
 * init no longer uses this: it runs the package manager with an argument
 * array instead of a shell command string. It stays exported because it is
 * part of require('commitizen').adapter. Don't pass the result to a shell with
 * a package name you haven't validated.
 */
function generateInstallAdapterCommand(stringMappings, adapterNpmName, packageManager = "npm") {
  return `${packageManager} ${getInstallCommand(packageManager)} ${adapterNpmName} ${getInstallOptions(stringMappings)}`;
}

/**
 * Gets the nearest npm_modules directory
 */
function getNearestNodeModulesDirectory (options) {

  // Get the nearest node_modules directory to the current working directory
  // (or options / options.cwd), relative to that directory
  let cwd = typeof options === 'string' ? options : options?.cwd;
  let nodeModulesDirectory = findNearestNodeModules(cwd);

  // Make sure we find a node_modules folder

  /* istanbul ignore else */
  if (nodeModulesDirectory !== undefined) {
    return nodeModulesDirectory;
  } else {
    console.error(`Error: Could not locate node_modules in your project's root directory. Did you forget to npm init or npm install?`)
  }
}

/**
 * Gets the nearest project root directory
 */
function getNearestProjectRootDirectory (repoPath, options) {
  return path.join(repoPath, getNearestNodeModulesDirectory(options), '/../');
}

/**
 * Gets a map of arguments where the value is the corresponding (to passed package manager) string
 */
function getInstallStringMappings({ save, dev, saveDev, exact, saveExact, force }, packageManager) {
  const npm = new Map()
    .set('save', save && !saveDev ? '--save' : undefined)
    .set('saveDev', saveDev ? '--save-dev' : undefined)
    .set('saveExact', saveExact ? '--save-exact' : undefined)
    .set('force', force ? '--force' : undefined);

  const yarn = new Map()
    .set('dev', dev ? '--dev' : undefined)
    .set('exact', exact ? '--exact' : undefined)
    .set('force', force ? '--force' : undefined);

  const pnpm = new Map()
    .set('save', save && !saveDev ? '--save-prod' : undefined)
    .set('dev', saveDev ? '--save-dev' : undefined)
    .set('exact', exact || saveExact ? '--save-exact' : undefined)
    // pnpm >= 10 turns "ignored build scripts" into a hard error; commitizen
    // adapters never need their dependencies' install scripts to run.
    .set('ignoreScripts', '--ignore-scripts');

  const map = { npm, yarn, pnpm };

  return map[packageManager] || npm;
}

/**
 * Gets the prompter from an adapter given an adapter path.
 *
 * For an adapter that declares the adapter protocol in its package.json, the
 * prompter runs the adapter's program and `config` (the commitizen config) is
 * passed to it. Other adapters are loaded with require(), as always.
 */
function getPrompter (adapterPath, config) {
  // Resolve the adapter path
  let resolvedAdapterPath = resolveAdapterPath(adapterPath);

  let declaration = getProtocolDeclaration(resolvedAdapterPath);
  if (declaration) {
    return createProtocolPrompter(declaration, config, getGitRootPath());
  }

  // Load the adapter
  let adapter = require(resolvedAdapterPath);

  /* istanbul ignore next */
  if (adapter && adapter.prompter && isFunction(adapter.prompter)) {
     return adapter.prompter;
  } else if (adapter && adapter.default && adapter.default.prompter && isFunction(adapter.default.prompter)) {
     return adapter.default.prompter;
  } else {
    throw new Error(`Could not find prompter method in the provided adapter module: ${adapterPath}`);
  }
}

/**
 * Given a resolvable module name or path, which can be a directory or file, will
 * return a located adapter path or will throw.
 */
function resolveAdapterPath (inboundAdapterPath) {
  // Check if inboundAdapterPath is a path or node module name
  let parsed = path.parse(inboundAdapterPath);
  let isPath = parsed.dir.length > 0 && parsed.dir.charAt(0) !== "@";

  // Resolve from the root of the git repo if inboundAdapterPath is a path
  let absoluteAdapterPath = isPath ?
    path.resolve(getGitRootPath(), inboundAdapterPath) :
    inboundAdapterPath;

  try {
    // try to resolve the given path
    return require.resolve(absoluteAdapterPath);
  } catch (error) {
    error.message = "Could not resolve " + absoluteAdapterPath + ". " +
      installHint(inboundAdapterPath, isPath) + error.message;
    throw error;
  }
}

/**
 * Suggests installing the adapter's package when the configured path points
 * into node_modules or is a package name. Since commitizen 6,
 * installing commitizen no longer installs cz-conventional-changelog.
 */
function installHint (adapterPath, isPath) {
  let normalized = adapterPath.split(path.sep).join('/');
  let match = isPath ?
    /(?:^|\/)node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(normalized) :
    /^((?:@[^/]+\/)?[^/]+)/.exec(normalized);
  if (!match) {
    return '';
  }
  return `Is ${match[1]} installed? Install it in your project with: npm install --save-dev ${match[1]}\n`;
}

function getGitRootPath () {
  return childProcess.spawnSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).stdout.trim();
}
