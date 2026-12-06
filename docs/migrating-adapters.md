# Migration guide for adapter maintainers

Commitizen changed a lot between 4.3 and 6.0. This guide is for people who
publish a commitizen adapter. It covers what changed, what still works, and
what we recommend doing.

**Short version:** an adapter that works with commitizen 4 still works with
commitizen 5 and 6, without changes, as long as it runs on a supported Node.js
version. Everything below is optional, but it makes your adapter smaller and
easier to maintain.

## What changed

| Version | Change | Affects you if |
|---|---|---|
| commitizen 5.0 | Requires Node.js 22.23.5+, 24.22.3+ or 26.13.1+. | Your adapter, or a dependency of it, doesn't run on those versions. |
| `@commitizen/config` 1.0 | The config loader is now its own package. | You call `require('commitizen').configLoader.load()`. |
| cz-conventional-changelog 5.0 | Published as an ES module. `require()` still returns `{ prompter }`. | You import it from code that runs on an unsupported Node.js version. |
| cz-conventional-changelog 6.0 | No longer depends on commitizen, so installing it no longer installs the `cz` command. | Your docs tell users to install only your adapter. |
| commitizen 5.1 | Adapters can run as their own programs ([adapter protocol](#adopting-the-adapter-protocol)). | You want a newer prompt library, ES modules or top-level `await`. |
| commitizen 6.0 | No longer installs cz-conventional-changelog. | You `require('cz-conventional-changelog')` without depending on it. |

## What keeps working

The original adapter contract hasn't changed and isn't deprecated:

- commitizen loads `config.commitizen.path` with `require()`. ES modules load
  too, because supported Node.js versions can `require()` them, as long as
  they have no top-level `await`.
- It calls `prompter(cz, commit)`, or `default.prompter(cz, commit)`.
- `cz` is commitizen's Inquirer.js 8 instance. It stays on major version 8, so
  custom prompts that subclass Inquirer.js 8 keep working.
- `commit(message)` takes one string. commitizen never passes a third argument
  to `prompter`. Some adapters rely on that.
- `require('commitizen').configLoader.load()` still exists and returns the same
  object as before.
- Config is still read from `config.commitizen` in `package.json`, `.czrc` or
  `.cz.json`. The search starts in the current directory, walks up, and then
  checks the home directory.

## Reading config without depending on commitizen

Many adapters depend on `commitizen` only to call `configLoader.load()`. That
has two costs. Every install of your adapter also installs a copy of
commitizen. And when a project's commitizen version differs from the one your
adapter asks for, users end up with two copies.

Use [`@commitizen/config`](https://github.com/commitizen/config) instead. It is
the same loader, published on its own:

```diff
- const { configLoader } = require('commitizen');
- const config = configLoader.load() || {};
+ const { load } = require('@commitizen/config');
+ const config = load() || {};
```

or, in an ES module:

```js
import { load } from '@commitizen/config';
const config = load() || {};
```

`load(configPath?, cwd?)` behaves exactly like `configLoader.load()`. It's an
ES module without top-level `await`, so `require()` works on every Node.js
version commitizen supports.

Then remove `commitizen` from your `dependencies`.

**If users relied on your adapter for the `cz` command.** npm links the bins of
dependencies, so `npm install your-adapter` used to give users `cz` and
`git-cz` too. Once you drop the dependency, tell them to install commitizen
themselves:

```sh
npm install --save-dev commitizen your-adapter
```

This is a breaking change for those users, so release it as a major version.
cz-conventional-changelog did this in 6.0.0. If you want npm to install
commitizen alongside your adapter, list it in `peerDependencies` rather than
`dependencies`. It won't create a second copy.

## If your adapter uses cz-conventional-changelog

Before commitizen 6, every commitizen install also put cz-conventional-changelog
in `node_modules`, so code that called `require('cz-conventional-changelog')`
or `require('cz-conventional-changelog/engine')` could work without depending
on it. From commitizen 6 that is no longer true. If you import it, list it in
your own `dependencies`.

cz-conventional-changelog 5 and later are ES modules, but `require()` still
works:

- `require('cz-conventional-changelog')` returns `{ prompter }`.
- `require('cz-conventional-changelog/engine')` returns the engine function.

## Adopting the adapter protocol

commitizen 5.1 can run an adapter as its own program instead of loading it into
the commitizen process. A protocol adapter:

- uses any prompt library or version, such as `@inquirer/prompts`,
  `@clack/prompts` or `node:readline`, instead of commitizen's Inquirer.js 8;
- can be an ES module with top-level `await`;
- gets its config from commitizen, so it doesn't need `@commitizen/config`
  either (unless you also want it to run on its own).

### The contract

Declare the protocol in `package.json`:

```json
{
  "main": "./index.js",
  "commitizenAdapter": {
    "protocol": [1],
    "bin": "./bin.js"
  }
}
```

- `protocol` lists the protocol versions your adapter supports. commitizen picks
  the highest version both support. It's an array so a future protocol 2 can be
  added without dropping 1.
- `bin` is the program commitizen runs, relative to the package root. It runs
  with the same Node.js as commitizen and with the user's terminal attached.
- `main` must point to a file that exists. commitizen finds every adapter with
  `require.resolve()` before it reads `commitizenAdapter`. It never loads that
  file for a protocol adapter.

commitizen sets these environment variables:

| Variable | Meaning |
|---|---|
| `CZ_PROTOCOL` | The protocol version commitizen chose, currently `1`. |
| `CZ_MESSAGE_FILE` | An empty file. Write the commit message to it. |
| `CZ_CONFIG_FILE` | A JSON file with the commitizen config, the same object `load()` returns, or `{}` if there is none. |
| `CZ_GIT_ROOT` | The repository root. |

How the program ends tells commitizen what to do:

| Exit status | Message file | commitizen |
|---|---|---|
| 0 | has a message | Commits it, including `--hook` and `--retry` support. |
| 0 | empty | Commits nothing and exits with 0 (the user cancelled). |
| not 0 | anything | Commits nothing and exits with the same status. Print your own error first. |

For Ctrl-C, exit with 130.

### Supporting old and new commitizen in one package

Keep `prompter` as the package's `main` export and add `commitizenAdapter`.
commitizen 5.1 and later run `bin`. Older versions ignore the field and call
`prompter`, as before. You don't need a major release for this.

If your prompts are written for Inquirer.js 8, you don't have to write them
twice. cz-conventional-changelog keeps its questions in the Inquirer.js 8
format. Its legacy `prompter` passes them to `cz.prompt()`, and its protocol
program asks the same questions with `@inquirer/prompts` through a small
function that maps each question onto `select`, `input` or `confirm`. See
[`protocol.js`](https://github.com/commitizen/cz-conventional-changelog/blob/master/protocol.js).

Expect some visible differences when you switch prompt libraries. For example,
`@inquirer/prompts` asks you to press Enter after answering a yes/no question.

### A minimal protocol adapter

[examples/protocol-adapter](../examples/protocol-adapter) is a complete
protocol adapter with no dependencies. Here is its core:

```js
import fs from 'node:fs';

const config = process.env.CZ_CONFIG_FILE
  ? JSON.parse(fs.readFileSync(process.env.CZ_CONFIG_FILE, 'utf8'))
  : {};

const message = await askQuestions(config); // your prompts

if (process.env.CZ_MESSAGE_FILE) {
  fs.writeFileSync(process.env.CZ_MESSAGE_FILE, message);
} else {
  // Run on its own: print the message.
  process.stdout.write(message + '\n');
}
```

### Testing

- Test the program as a child process. Set `CZ_MESSAGE_FILE` and
  `CZ_CONFIG_FILE` to temporary files, then check the message file and the exit
  status.
- Move the logic into functions you can import and pass fake prompts to them.
  Prompt libraries usually need a real terminal.
- To try it with commitizen, set `"path"` in a test repository's `.czrc` to
  your adapter's directory, stage a file and run `npx --no -- cz`.

## Checklist

- [ ] Runs on Node.js 22, 24 and 26.
- [ ] Reads config with `@commitizen/config` (or from `CZ_CONFIG_FILE`), not
      `require('commitizen')`.
- [ ] `commitizen` is not in `dependencies`. The README tells users to install
      it.
- [ ] Anything you `require()` or `import` is in your own `dependencies`,
      including cz-conventional-changelog.
- [ ] Optional: `commitizenAdapter` added, with `prompter` kept for commitizen
      5.0 and earlier.

Questions or problems: [open an issue](https://github.com/commitizen/cz-cli/issues).
