# Security

## Reporting a problem

Please report it privately:
[open a security advisory](https://github.com/dnnsmnstrr/connector-foundry/security/advisories/new)
(the repository's **Security** tab, **Report a vulnerability**). Only the maintainer sees it. Do
not open a public issue for something that could be used against other people before it is fixed.

Say what you found, how to reproduce it, and which version or which address you tried it on. You
can expect an answer within a week. This is a one-person project run in spare time, so a fix may
take longer than that, but you will be told where it stands, and you will be credited in the
release notes unless you would rather not be.

## What is supported

The website always runs the latest `main`. Of the desktop and mobile apps, only the latest
release gets fixes; the desktop app updates itself.

## What counts

Connector Foundry has no server and no accounts, so the things worth reporting are the ones where
content somebody else wrote can do something on your device:

- **A shared bench link, a `.bench.json` or `.settings.json` file, or an imported model** that
  makes the app run script, write outside the folder you chose, or generate OpenSCAD source the
  author controls. Everything that reaches generated `.scad` is meant to pass through
  `web/src/lib/scadLiteral.js` (`openscad_value()` in the CLI).
- **The desktop app's update path**: installing something that did not come from this
  repository's releases.
- **The desktop app's MCP server** (off by default, bound to `127.0.0.1`): reaching it from a web
  page or another machine, or using its tools to read or write files the user did not point it at.
  Its server card (`/mcp/server-card`) is answered without the token, to programs on the computer
  only; a web page reading it, or the token appearing in it, is a vulnerability.
- **The app's tools for AI agents** (WebMCP, `web/src/lib/webmcp.js`): a tool doing what no click
  in the app could, or acting on input its checks should have refused.
- **A user's saved command or hotkey** (`web/src/lib/userCommands.js`) doing something its
  checks should have refused.
- **The service worker** serving one site's content as another's, or keeping a compromised copy
  alive.
- **A dependency** shipped in the app with a known vulnerability that can be reached from it.

Not security problems, though bug reports are welcome: a part that renders wrong, a render that
is slow or runs out of memory on a file you wrote yourself, and the unsigned desktop builds'
first-launch warnings, which [the desktop guide](docs/DESKTOP.md) explains.
