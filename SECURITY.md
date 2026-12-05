# Security policy

## Reporting a vulnerability

Please report security problems privately through [GitHub's private vulnerability reporting](https://github.com/commitizen/cz-cli/security/advisories/new), not in a public issue or pull request.

Include what you found, the commitizen version, and steps to reproduce it if you can. We'll reply in the advisory, and credit you when the fix is published unless you'd rather not be named.

## Supported versions

Fixes are released for the latest major version only. Please upgrade before reporting a problem in an older version.

## What counts as a vulnerability

Commitizen runs the adapter your project configures, with your permissions, so an adapter doing something harmful isn't a vulnerability in commitizen itself. Report those to the adapter's maintainers. See [Security: risks and how to reduce them](README.md#security-risks-and-how-to-reduce-them) for what commitizen does and doesn't protect against.

Problems in commitizen's own code, such as running code or commands it shouldn't, are in scope.
