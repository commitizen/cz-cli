import inquirer from 'inquirer';
import { findPackageRoot, getParsedPackageJsonFromPath } from '../../common/util';
import { gitCz as gitCzParser, commitizen as commitizenParser } from '../parsers';
import { commit, staging, adapter } from '../../commitizen';
import * as gitStrategy from './git';

// destructure for shorter apis
let { parse } = gitCzParser;

let { getPrompter, resolveAdapterPath, getGitRootPath } = adapter;
let { isClean } = staging;

export default gitCz;

// Short `git commit` options that take a value. In a cluster such as `-am` or
// `-uall`, everything after one of these is its value, not more options.
const shortOptionsWithValue = 'CcFmStu';

// The ones among them that also take their value from the next argument when
// nothing follows them in the cluster (`-m msg`). `-S` and `-u` don't.
const shortOptionsWithSeparateValue = 'CcFmt';

/**
 * Whether git will stage all tracked files for this commit, i.e. whether the
 * args contain `--all` or `-a`, including in a cluster of short options like
 * `-am` or `-an`.
 */
function stagesAllFiles (rawGitArgs) {
  for (let i = 0; i < rawGitArgs.length; i++) {
    const arg = rawGitArgs[i];

    if (arg === '--') {
      return false;
    }

    if (arg === '--all') {
      return true;
    }

    if (!/^-[^-]/.test(arg)) {
      continue;
    }

    for (let j = 1; j < arg.length; j++) {
      if (arg[j] === 'a') {
        return true;
      }

      if (shortOptionsWithValue.includes(arg[j])) {
        if (j === arg.length - 1 && shortOptionsWithSeparateValue.includes(arg[j])) {
          i++;
        }
        break;
      }
    }
  }

  return false;
}

function gitCz (rawGitArgs, environment, adapterConfig) {

  // See if any override conditions exist.

  // In these very specific scenarios we may want to use a different
  // commit strategy than git-cz. For example, in the case of --amend
  let parsedCommitizenArgs = commitizenParser.parse(rawGitArgs);

  if (parsedCommitizenArgs.amend) {
    // console.log('override --amend in place');
    gitStrategy.default(rawGitArgs, environment);
    return;
  }

  // Now, if we've made it past overrides, proceed with the git-cz strategy
  let parsedGitCzArgs = parse(rawGitArgs);

  // Determine if we need to process this commit as a retry instead of a
  // normal commit.
  let retryLastCommit = rawGitArgs && rawGitArgs[0] === '--retry';

  // Determine if we need to process this commit using interactive hook mode
  // for husky prepare-commit-message
  let hookMode = !(typeof parsedCommitizenArgs.hook === 'undefined');

  let resolvedAdapterConfigPath = resolveAdapterPath(adapterConfig.path);
  let resolvedAdapterRootPath = findPackageRoot(resolvedAdapterConfigPath);
  let prompter = getPrompter(adapterConfig.path, adapterConfig);
  let shouldStageAllFiles = stagesAllFiles(rawGitArgs);

  isClean(process.cwd(), function (error, stagingIsClean) {
    if (error) {
      throw error;
    }

    if (stagingIsClean && !parsedGitCzArgs.includes('--allow-empty')) {
      throw new Error('No files added to staging! Did you forget to run git add?');
    }

    // OH GOD IM SORRY FOR THIS SECTION
    let adapterPackageJson = getParsedPackageJsonFromPath(resolvedAdapterRootPath);
    let cliPackageJson = getParsedPackageJsonFromPath(environment.cliPath);
    console.log(`cz-cli@${cliPackageJson.version}, ${adapterPackageJson.name}@${adapterPackageJson.version}\n`);
    commit(inquirer, getGitRootPath(), prompter, {
      args: parsedGitCzArgs,
      disableAppendPaths: true,
      emitData: true,
      quiet: false,
      retryLastCommit,
      hookMode
    }, function (error) {
      if (error) {
        throw error;
      }
      process.exit(0);
    });
  }, shouldStageAllFiles);

}
