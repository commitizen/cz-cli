# Example protocol adapter

A complete commitizen adapter using the adapter protocol, with no dependencies.
It asks for a type and a subject and writes `type: subject` as the commit
message. If the project's commitizen config has a `types` array, it offers
those types instead of the defaults.

- [package.json](package.json) declares the protocol in `commitizenAdapter`.
- [bin.js](bin.js) is the whole adapter. Under commitizen it writes the message
  to `CZ_MESSAGE_FILE`; run on its own (`node bin.js`) it prints it.

To try it in a repository, point the commitizen config at this directory:

```json
{
  "config": {
    "commitizen": {
      "path": "/absolute/path/to/cz-cli/examples/protocol-adapter"
    }
  }
}
```

then stage a change and run `git cz`.
