import childProcess from 'node:child_process';

export default git;

// We don't have a config, so either we use raw args to try to commit
// or if debug is enabled then we do a strict check for a config file.
function git (rawGitArgs, environment) {
  if (environment.debug === true) {
    console.error('COMMITIZEN DEBUG: No cz friendly config was detected. I looked for .czrc, .cz.json, or czConfig in package.json.');
  } else {
    var vanillaGitArgs = ["commit"].concat(rawGitArgs);

    // git, or the editor it opens, owns the terminal while it runs. Stop this
    // process reading stdin (bin/git-cz listens for Ctrl-C) so it doesn't take
    // the input.
    process.stdin.pause();

    var child = childProcess.spawn('git', vanillaGitArgs, {
      stdio: 'inherit'
    });

    child.on('error', function (e, code) {
      console.error(e);
      throw e;
    });

    child.on('exit', function (code) {
      // code is null when a signal ended git
      process.exit(code ?? 1);
    });
  }
}
