# AI agents

Letting an AI agent work Connector Foundry for you: a browser's own agent, a coding agent in a browser, and a coding agent with the desktop app. Back to the [README](../README.md).

Connector Foundry tells an AI agent what it can do, as tools the agent calls: ask for "a 3 by 2
Gridfinity bin with magnets", "attach a flat plate to this board's corner slot" or "four M3 holes in
the corners of this plate", and the agent works the app as you would. What it does happens in the
window in front of you, and **Cmd/Ctrl+Z** takes it back. There are three ways in, and
**Settings → AI agents** in the app shows which of them is open and writes out the setup for each:

| You have | The agent reaches the app through | Set up |
| --- | --- | --- |
| A browser with an AI agent built in | [WebMCP](https://webmachinelearning.github.io/webmcp/), in the page | [A browser's own agent](#a-browsers-own-agent) |
| A coding agent (Claude Code, Codex, Cursor, …) and Chrome | Chrome DevTools for agents, which reads the page's WebMCP tools | [A coding agent, in a browser](#a-coding-agent-in-a-browser) |
| A coding agent and the [desktop app](DESKTOP.md) | The app's own [MCP](https://modelcontextprotocol.io/) server | [A coding agent, with the desktop app](#a-coding-agent-with-the-desktop-app) |

The tools are the same in all three. The desktop app adds one thing: an agent's downloads are saved
to a folder with no dialog, so it can hand you the STL.

## A browser's own agent

WebMCP is a web standard in the making: a page offers tools, and the browser's AI agent calls them
instead of clicking through the page. The [web app](https://connectorfoundry.org/app/) offers its
tools to any browser that takes them, and **Settings → AI agents** says whether yours does.

As of December 2026, Chrome 150 and newer has WebMCP behind a switch: open
`chrome://flags/#enable-webmcp-testing`, choose **Enabled** and relaunch. Then ask Chrome's agent
for a part, a bench or holes while the app is open. In a browser without WebMCP the app works as it
always did, and nothing is offered to anyone.

The tools run in the page. The app sends nothing about you or your parts anywhere for it; what the
agent itself sends to its maker is between you and your browser.

## A coding agent, in a browser

A coding agent on your computer has no browser of its own, so it borrows one:
[Chrome DevTools for agents](https://github.com/ChromeDevTools/chrome-devtools-mcp), an MCP server
from the Chrome team, opens a Chrome the agent controls and passes it the WebMCP tools of the page
it has open. No desktop app is needed.

1. Add the server to your agent. For Claude Code, run this in a terminal:

   ```bash
   claude mcp add --scope user chrome-devtools -- npx -y chrome-devtools-mcp@latest --categoryExperimentalWebmcp --chromeArg=--enable-features=WebMCP
   ```

   Other agents take the same as an `mcpServers` entry in their MCP config file:

   ```json
   {
     "mcpServers": {
       "chrome-devtools": {
         "command": "npx",
         "args": [
           "-y",
           "chrome-devtools-mcp@latest",
           "--categoryExperimentalWebmcp",
           "--chromeArg=--enable-features=WebMCP"
         ]
       }
     }
   }
   ```

   **Settings → AI agents** has both behind a **Copy** button, and the command palette has
   **Copy the coding-agent setup for the browser**.

2. Ask the agent to open the app and use its tools, for example: "Open
   https://connectorfoundry.org/app/ in the browser, list the page's WebMCP tools with
   `list_webmcp_tools`, and use them (`execute_webmcp_tool`) to make me a 3 by 2 Gridfinity bin."

`--categoryExperimentalWebmcp` adds those two tools to the server, and
`--chromeArg=--enable-features=WebMCP` switches WebMCP on in the Chrome it starts (Chrome 150 or
newer). The agent sees the app in that Chrome, not in a window you already have open. A download
there goes to that Chrome's downloads folder; for files saved where the agent says, use the desktop
app.

## A coding agent, with the desktop app

The [desktop app](DESKTOP.md) has an MCP server built in, so a coding agent works the open window
directly: no browser, and exports saved where the agent names.

1. In **Settings → AI agents**, tick **Let coding agents use the app (MCP)**.
2. Under **Set up**, choose your agent and click **Copy**:

   | Agent | What you get | Where it goes |
   | --- | --- | --- |
   | Claude Code | a `claude mcp add` command | a terminal; it adds the app for every project |
   | Codex | an `[mcp_servers.connector-foundry]` table | `~/.codex/config.toml` |
   | Gemini CLI | a `gemini mcp add` command | a terminal; it adds the app for every project |
   | Other agents (JSON) | an `mcpServers` entry | the agent's MCP config file: Cursor, VS Code, Windsurf and most others |

   Each carries the app's address (`http://127.0.0.1:47811/mcp`) and its token. The command
   palette's **Copy the coding-agent setup** has the same four.

3. Ask the agent for a part or a bench while the app is open. If the window is closed, the agent's
   first request opens it.

Where an agent's exports go, the token and the port are in the desktop guide:
[Let coding agents use it](DESKTOP.md#let-coding-agents-use-it).

## What an agent can do

| Tool | What it does |
| --- | --- |
| `list_commands` | Lists the command palette's commands that apply right now, with their ids. |
| `run_command` | Runs one of them: switch tabs, export, undo, change a setting, pick a hole type, open a guide. |
| `search_parts` | Searches the parts catalogue, with each part's parameters, their ranges and defaults. |
| `open_part` | Opens a part with parameters in the Library, on the Bench or in Holes. |
| `attach_part` | Attaches a part to an open slot of the bench, with a joint. |
| `add_holes` | Drills holes by side and position in the Holes tab's model. |
| `get_app_state` | Reads what each tab shows: the part, the bench's parts and open slots, the holes, and how the last render went. |
| `load_bench` | Loads a whole bench from its config, the same one **Export bench file…** saves. |

A new command in the palette reaches agents on its own, through `list_commands` and `run_command`.
[Holes](HOLES.md) says how an agent places holes, and
[Bench](BENCH.md) what a slot and a joint are.

## What an agent can't do

- **Nothing you can't see or undo.** Every tool does what a click or a command does, in the open
  window. Opening a part over your bench or your holes asks you first, and anything done to a bench
  or to holes is one **Cmd/Ctrl+Z** away.
- **Nothing off this page.** The tools don't read your files, your other tabs or your settings'
  export. In a browser a download is the browser's own, saved where you let it.
- **Nothing it makes up.** Every value an agent sends is checked like a shared link's: a part that
  doesn't exist, a parameter out of range or a hole off the model is refused, and the agent is told
  why.
- **Nobody else.** The desktop app's server is off until you turn it on, answers only programs on
  this computer that have the token, and refuses web pages. **New token…** locks out every agent
  set up with the old one.

## For people building agents

- **WebMCP.** The page registers its tools with `window.toolManager.registerTool()` where the
  browser has it (the current draft), and with `document.modelContext.registerTool()` in Chrome 150
  to 159. Each tool has a title, a description, an input schema, an output schema and
  `readOnlyHint` where it changes nothing. A failure comes back as `{ "error": "…" }` saying what
  to do instead, never as an exception.
- **MCP.** The desktop app's server is Streamable HTTP at `http://127.0.0.1:47811/mcp`, with
  `Authorization: Bearer <token>`. It speaks the stateless 2026-07-28 revision (`server/discover`,
  the `MCP-Protocol-Version`, `Mcp-Method` and `Mcp-Name` headers) and, for older clients,
  2025-03-26 to 2025-11-25 through `initialize`. Tools carry `outputSchema` and the
  `readOnlyHint`, `destructiveHint` and `idempotentHint` annotations, and results carry
  `structuredContent`.
- **Finding it.** `GET http://127.0.0.1:47811/mcp/server-card` answers with the server's
  [MCP Server Card](https://modelcontextprotocol.io/) (`application/mcp-server-card+json`) while
  the server is on, without the token and never to a web page. The website lists the same card in
  [`/.well-known/ai-catalog.json`](https://connectorfoundry.org/.well-known/ai-catalog.json), and
  [`/llms.txt`](https://connectorfoundry.org/llms.txt) points an agent that reads the site to this
  page.
