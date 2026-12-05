var path = require('node:path');

process.on('uncaughtException', function (err) {
  console.error(err.message || err);
  process.exit(1);
});

// catch SIGINT signal. Only a terminal can send Ctrl-C as data; listening on a
// pipe would read input meant for the adapter.
if (process.stdin.isTTY) {
  process.stdin.on('data', function (key) {
    if (key == '\u0003') {
      process.exit(130); // 128 + SIGINT
    }
  });
}

require('../dist/cli/git-cz.js').bootstrap({
  cliPath: path.join(__dirname, '../')
});
