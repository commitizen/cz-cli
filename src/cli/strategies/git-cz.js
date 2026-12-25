import inquirer from 'inquirer';
import { findPackageRoot, getParsedPackageJsonFromPath } from '../../common/util';
import { gitCz as gitCzParser, commitizen as commitizenParser } from '../parsers';
import { commit, staging, adapter } from '../../commitizen';
import { runHook } from '../../git';
import * as gitStrategy from './git';

// destructure for shorter apis
let { parse } = gitCzParser;

let { getPrompter, resolveAdapterPath, getGitRootPath } = adapter;
let { isClean } = staging;

export default gitCz;

// Options and paths that make git skip the pre-commit hook (-n) or pick what to
// commit later (-a, -p, paths), when what is staged now is not what the hook
// should check. In a group like -qa, only options without a value come first.
// The separate value of an option (--author "A U Thor") counts as a path too.
const reNotYet = /^(--(no-verify|all|patch|interactive|include|only|pathspec-from-file(=.*)?)|-[eqsvz]*[naiop].*|[^-].*)$/;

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
  let shouldStageAllFiles = rawGitArgs.includes('-a') || rawGitArgs.includes('--all');

  isClean(process.cwd(), function (error, stagingIsClean) {
    if (error) {
      throw error;
    }

    if (stagingIsClean && !parsedGitCzArgs.includes('--allow-empty')) {
      throw new Error('No files added to staging! Did you forget to run git add?');
    }

    // With --retry there is no prompt, and with --hook git has already run it.
    if (adapterConfig.preCommitBeforePrompt && !retryLastCommit && !hookMode &&
        !parsedGitCzArgs.some(arg => reNotYet.test(arg))) {
      runHook(getGitRootPath(), 'pre-commit');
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
