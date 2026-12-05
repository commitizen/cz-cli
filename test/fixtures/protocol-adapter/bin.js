// Scripted protocol adapter for tests. FAKE_ADAPTER picks what it does.
const fs = require('node:fs');

switch (process.env.FAKE_ADAPTER) {
  case 'echo':
    // Commit a message that reports what commitizen passed in.
    fs.writeFileSync(
      process.env.CZ_MESSAGE_FILE,
      JSON.stringify({
        protocol: process.env.CZ_PROTOCOL,
        gitRoot: process.env.CZ_GIT_ROOT,
        config: JSON.parse(fs.readFileSync(process.env.CZ_CONFIG_FILE, 'utf8')),
        messageFile: process.env.CZ_MESSAGE_FILE
      })
    );
    break;
  case 'cancel':
    break;
  case 'fail':
    process.exit(3);
    break;
  default:
    fs.writeFileSync(process.env.CZ_MESSAGE_FILE, 'feat: from a protocol adapter\n');
}
