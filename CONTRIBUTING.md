# Contribution guide

Thanks for considering a contribution to commitizen!

## Prerequisites

* **The latest Node.js 22, 24 or 26**, at least 22.23.5, 24.22.3 or 26.13.1
  (the November 2026 security releases). This is also what Babel 8 needs.
  The supported development range is declared in `devEngines.runtime` in
  `package.json`, and pnpm refuses to install with a Node.js outside it. If your
  `node` is managed by pnpm, pnpm picks a matching version for this repository
  automatically.
* **pnpm 12.** Install it with the [pnpm installation guide](https://pnpm.io/installation).
  The exact version is pinned in the `packageManager` field of `package.json`.

You don't need npm or yarn installed. The tests that exercise
`commitizen init --npm/--yarn/--pnpm` use the npm and yarn versions pinned in
`devDependencies` (`npm-cli` and `yarn-cli`).

## Developing commitizen

```sh
pnpm install          # also builds dist/ and installs the git hooks
pnpm build            # rebuild dist/ from src/
pnpm test             # full test suite with coverage
pnpm run check-coverage
pnpm run test:watch   # re-run the tests when src/ or test/ changes (no coverage)
```

* The test suite runs real `npm`, `yarn` and `pnpm` installs, so it needs
  network access. Each run works in its own temporary directory under your OS
  temp folder (`cz-cli-test-*`), so test runs can't interfere with each other or
  with your checkout.
* Coverage must stay at 100% for statements, branches, functions and lines.
  The pre-commit hook and CI both run `pnpm test && pnpm run check-coverage`.
* To make commits with commitizen itself, run `pnpm commit`.

## Code guidelines

* Commits follow [Conventional Commits](https://www.conventionalcommits.org/).
* Source in `src/` is modern JavaScript using ES module syntax. Babel compiles
  it to **CommonJS** in `dist/`, and it has to stay CommonJS: adapters and other
  consumers load commitizen with `require('commitizen')`.
* Import Node.js built-ins with the `node:` prefix (`import fs from 'node:fs'`).
* Prefer Node.js built-ins over adding a dependency.
* 2 spaces indentation.
* Features and bug fixes should be covered by tests.

## Creating releases

commitizen uses [semantic-release](https://github.com/semantic-release/semantic-release)
to release new versions automatically. The release workflow runs on Node.js 26,
which semantic-release requires.

* Commits of type `fix` will trigger bugfix releases, think `0.0.1`
* Commits of type `feat` will trigger feature releases, think `0.1.0`
* Commits with `BREAKING CHANGE` in body or footer will trigger breaking releases, think `1.0.0`

All other commit types will trigger no new release.

Releases are staged, not published straight to npm. When a release commit lands
on `master`, the release workflow tags the version, runs `npm stage publish`
(signed in through npm trusted publishing) and creates a draft GitHub release.
Nothing reaches npm until a maintainer with publish rights approves it with 2FA,
using npm 12 or newer:

```sh
npm stage list commitizen
npm stage download <stage-id>   # optional: inspect the tarball
npm stage approve <stage-id>
```

You don't need to publish the draft GitHub release yourself. The "Publish
approved releases" workflow checks npm every 15 minutes and publishes the draft
once its version is on npm. To publish it right away, run
`gh workflow run publish-approved-releases.yml -R commitizen/cz-cli`.

To abandon a staged version instead, run `npm stage reject <stage-id>`,
delete the draft release, and delete its tag (`git push origin :refs/tags/vX.Y.Z`)
so the next release can reuse the version.

## Gotchas

### Editors that strip trailing whitespace can break tests

Some tests deliberately contain lines with only whitespace, to check how
multiline commit messages behave across operating systems. If your editor
strips trailing whitespace on save, turn that off for `test/` before editing
those files, or the tests will change in ways you didn't intend.

### A commitizen config in your home directory can change test results

Config loading comes from `@commitizen/config`, which falls back to `.czrc`,
`.cz.json` or `package.json` in your home directory when a project has none.
Unlike commitizen's old built-in loader, it doesn't skip that step while tests
run. If you have one of those files in your home directory, the `init` tests
may see an adapter as already configured. Rename the file while you run the
tests.
