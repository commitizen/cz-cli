import childProcess from 'node:child_process';
import path from 'node:path';
import * as configLoader from './configLoader';
import * as adapter from './adapter';

let {
  addPathToAdapterConfig,
  getInstallCommand,
  getInstallStringMappings,
} = adapter;

export default init;

const CLI_PATH = path.normalize(path.join(__dirname, '../../'));

/**
 * CZ INIT
 *
 * Init is generally responsible for initializing an adapter in
 * a user's project. The goal is to be able to run
 * `commitizen init` and be prompted for certain fields which
 * will help you install the proper adapter for your project.
 *
 * Init does not actually create the adapter (it defers to adapter
 * for this). Instead, it is specifically designed to help gather
 * and validate the information needed to install the adapter
 * properly without interfering with a previous adapter config.
 */

/**
 * The defaults for init
 */
const defaultInitOptions = {
  save: false,
  saveDev: true,
  saveExact: false,
  force: false,

  // for --yarn use
  // @see https://github.com/commitizen/cz-cli/issues/527#issuecomment-392653897
  yarn: false,
  dev: true,
  exact: false, // should add trailing comma, thus next developer doesn't got blamed for this line

  pnpm: false, // reuses `save`, `saveDev`, `saveExact`
};

/**
 * Runs npm install for the adapter then modifies the config.commitizen as needed
 */
function init (repoPath, adapterNpmName, {
  save = false,
  saveDev = !save,
  saveExact = false,
  force = false,
  yarn = false,
  dev = false,
  exact = false,
  pnpm = false,
  includeCommitizen = false
} = defaultInitOptions) {

  // Don't let things move forward if required args are missing
  checkRequiredArguments(repoPath, adapterNpmName);
  let { name: adapterName } = parseAdapterSpecifier(adapterNpmName);

  // Load the current adapter config
  let adapterConfig = loadAdapterConfig(repoPath);

  const packageManager = yarn ? 'yarn' : pnpm ? 'pnpm' : 'npm';

  // Get the npm string mappings based on the arguments provided
  const stringMappings = getInstallStringMappings({ save, dev, saveDev, exact, saveExact, force }, packageManager);
  const options = Array.from(stringMappings.values()).filter(Boolean);
  const installCommand = getInstallCommand(packageManager);

  const installAdapterArgs = [installCommand, adapterNpmName, ...options];
  const installCommitizenArgs = [installCommand, 'commitizen', ...options];

  // Check for previously installed adapters
  if (adapterConfig && adapterConfig.path && adapterConfig.path.length > 0 && !force) {
    throw new Error(`A previous adapter is already configured. Use --force to override
    adapterConfig.path: ${adapterConfig.path}
    repoPath: ${repoPath}
    CLI_PATH: ${CLI_PATH}
    installAdapterCommand: ${packageManager} ${installAdapterArgs.join(' ')}
    adapterNpmName: ${adapterNpmName}
    `);
  }

  try {
    runPackageManager(packageManager, installAdapterArgs, repoPath);
    if(includeCommitizen) {
      runPackageManager(packageManager, installCommitizenArgs, repoPath);
    }
    // The config points at the installed package, so drop any version.
    addPathToAdapterConfig(CLI_PATH, repoPath, adapterName);
  } catch (e) {
    console.error(e);
  }
}

/**
 * Runs the package manager with an argument array, so nothing in the
 * arguments is interpreted by a shell.
 *
 * Windows is the exception: npm, yarn and pnpm are .cmd files there, and
 * Node.js only runs those through cmd.exe. Each argument is then wrapped in
 * double quotes, where cmd.exe treats & | < > ^ ( ) literally.
 * parseAdapterSpecifier() never lets through " % or !, the only characters
 * that still mean something inside double quotes.
 *
 * Throws when the package manager can't be started or exits non-zero.
 */
function runPackageManager (packageManager, args, cwd) {
  let isWindows = process.platform === 'win32';
  let result = childProcess.spawnSync(
    packageManager,
    isWindows ? args.map((arg) => `"${arg}"`) : args,
    {
      cwd,
      // Like the execSync() this replaces: hide the install output, show errors.
      stdio: ['ignore', 'ignore', 'inherit'],
      shell: isWindows
    }
  );
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(
      `${packageManager} ${args.join(' ')} failed ` +
      (result.signal ? `with signal ${result.signal}` : `with exit code ${result.status}`)
    );
  }
}

/**
 * Checks to make sure that the required arguments are passed
 * Throws an exception if any are not.
 */
function checkRequiredArguments (path, adapterNpmName) {
  if (!path) {
    throw new Error("Path is required when running init.");
  }
  if (!adapterNpmName) {
    throw new Error("The adapter's npm name is required when running init.");
  }
  if (!parseAdapterSpecifier(adapterNpmName)) {
    throw new Error(
      `"${adapterNpmName}" isn't an npm package name with an optional version. ` +
      'Pass a name like cz-conventional-changelog or @scope/adapter, optionally ' +
      'with a version, range or tag such as @6.1.0, @^6.0.0 or @latest. ' +
      'Paths and URLs aren\'t supported.'
    );
  }
}

/**
 * Splits an adapter specifier into its package name and optional version, or
 * returns undefined if it isn't one.
 *
 * - The name is an npm package name, such as cz-conventional-changelog or
 *   @scope/adapter: letters, digits and - . _ ~, starting with a letter or
 *   digit, at most 214 characters.
 * - The version, after "@", is a version, a tag or a simple range: letters,
 *   digits and . _ + ~ ^ * -, at most 100 characters. That covers 6.1.0,
 *   ^6.0.0, ~6.1, 6.x and latest. Ranges with spaces, < > = or || aren't
 *   supported.
 *
 * Shell characters, spaces, quotes, % and !, a leading "-" and paths or URLs
 * are rejected. Even though the package manager runs without a shell (see
 * runPackageManager), this keeps the Windows cmd.exe fallback safe and turns
 * mistakes into a clear error.
 */
function parseAdapterSpecifier (specifier) {
  if (typeof specifier !== 'string') {
    return undefined;
  }
  let match = /^((?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*)(?:@([a-z0-9._+~^*-]+))?$/i.exec(specifier);
  if (!match || match[1].length > 214 || (match[2] && match[2].length > 100)) {
    return undefined;
  }
  return { name: match[1], version: match[2] };
}

/**
 * CONFIG
 * Loads and returns the adapter config at key config.commitizen, if it exists
 */
function loadAdapterConfig (cwd) {
  let config = configLoader.load(null, cwd);
  if (config) {
    return config;
  } else {

  }
}
