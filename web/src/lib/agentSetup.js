// What a person pastes into an AI agent's setup to connect it to the app,
// as text: Settings' AI agents section (components/AgentSettings.jsx,
// McpSettings.jsx) and the palette's commands (App.jsx) copy these.
//
// Two ways in. The desktop app serves its tools over MCP on this computer
// (desktop/mcp.cjs): a coding agent needs the address and the token, each
// in its own config's terms — MCP_CLIENTS lists the ones written out here.
// A browser tab has no server to connect to; a coding agent reaches its
// WebMCP tools (lib/webmcp.js) through Chrome DevTools for agents, the
// chrome-devtools-mcp server, whose WebMCP tools (list_webmcp_tools,
// execute_webmcp_tool) are off unless asked for.
//
// Every value put into a command or a config goes through JSON.stringify
// (a TOML basic string is written the same way) or is checked first: the
// address and the token come from the desktop shell, which may be older
// or newer than this page.

import { claudeCodeCommand, mcpJsonConfig } from "./desktopBridge.js";
import { GUIDES_URL } from "./commandCatalog.js";

/** @typedef {import("./desktopBridge.js").DesktopMcpStatus} DesktopMcpStatus */

/** The guide that says all of this in full (docs/AI_AGENTS.md). */
export const AGENTS_GUIDE_URL = `${GUIDES_URL}ai-agents/`;

/** Chrome's switch for WebMCP, until it is on for everyone: typed into the address bar. */
export const WEBMCP_FLAG_URL = "chrome://flags/#enable-webmcp-testing";

// The name the server goes by in an agent's config.
const SERVER_NAME = "connector-foundry";
const TOKEN = /^[0-9a-f]{64}$/;

/**
 * A coding agent the desktop app's setup is written out for.
 * @typedef {object} McpClient
 * @property {string} id
 * @property {string} label
 * @property {string} where what to do with the text, as a sentence
 * @property {string} copied what the palette says once it is copied
 */

/** @type {McpClient[]} */
export const MCP_CLIENTS = [
  {
    id: "claude-code",
    label: "Claude Code",
    where: "Run it in a terminal. It adds the app to Claude Code for every project.",
    copied: "Claude Code command copied",
  },
  {
    id: "codex",
    label: "Codex",
    where: "Add it to ~/.codex/config.toml.",
    copied: "Codex config copied",
  },
  {
    id: "gemini",
    label: "Gemini CLI",
    where: "Run it in a terminal. It adds the app to Gemini CLI for every project.",
    copied: "Gemini CLI command copied",
  },
  {
    id: "json",
    label: "Other agents (JSON)",
    where:
      "An mcpServers entry for the agent's MCP config file: Cursor, VS Code, Windsurf and most others take it.",
    copied: "MCP config copied",
  },
];

/**
 * Whether the status has what a setup needs, in the shape it is written
 * with: an http address on this computer and the server's kind of token.
 * @param {DesktopMcpStatus | null | undefined} status
 * @returns {status is DesktopMcpStatus & { token: string }}
 */
export function canSetUp(status) {
  if (!status || typeof status.token !== "string" || !TOKEN.test(status.token)) return false;
  try {
    const url = new URL(status.url);
    return url.protocol === "http:" && (url.hostname === "127.0.0.1" || url.hostname === "localhost");
  } catch {
    return false;
  }
}

/**
 * The desktop app's server in one agent's terms: a command to run or a
 * piece of its config file. Null for an agent not listed, or a status
 * that can't be written out (canSetUp()).
 * @param {string} clientId one of MCP_CLIENTS' ids
 * @param {DesktopMcpStatus | null | undefined} status
 * @returns {string | null}
 */
export function mcpSetup(clientId, status) {
  if (!canSetUp(status)) return null;
  const bearer = `Bearer ${status.token}`;
  switch (clientId) {
    case "claude-code":
      return claudeCodeCommand(status);
    case "codex":
      // Codex's own table: a streamable HTTP server by its url, a header by name.
      return [
        `[mcp_servers.${SERVER_NAME}]`,
        `url = ${JSON.stringify(status.url)}`,
        `http_headers = { "Authorization" = ${JSON.stringify(bearer)} }`,
      ].join("\n");
    case "gemini":
      return `gemini mcp add --scope user --transport http --header "Authorization: ${bearer}" ${SERVER_NAME} ${status.url}`;
    case "json":
      return mcpJsonConfig(status);
    default:
      return null;
  }
}

// Chrome DevTools for agents with its WebMCP tools on, in a Chrome it
// starts itself with WebMCP on too — so nobody has to find a flag first.
// (Its own help: the WebMCP category "requires Chrome 150+ with the
// following flag: --enable-features=WebMCP".)
const DEVTOOLS_ARGS = [
  "-y",
  "chrome-devtools-mcp@latest",
  "--categoryExperimentalWebmcp",
  "--chromeArg=--enable-features=WebMCP",
];

/**
 * An mcpServers entry that gives a coding agent a Chrome whose pages'
 * WebMCP tools it can list and run: the way into the app in a browser.
 */
export function devtoolsJsonConfig() {
  return JSON.stringify(
    { mcpServers: { "chrome-devtools": { command: "npx", args: DEVTOOLS_ARGS } } },
    null,
    2,
  );
}

/** The same for Claude Code's terminal, user-wide. */
export function devtoolsClaudeCommand() {
  return `claude mcp add --scope user chrome-devtools -- npx ${DEVTOOLS_ARGS.join(" ")}`;
}

/**
 * What to tell the agent once it has that browser, as a first prompt: the
 * page to open and the two tools that reach the app's own.
 * @param {string} appUrl the app's address
 */
export function devtoolsPrompt(appUrl) {
  return (
    `Open ${appUrl} in the browser, list the page's WebMCP tools with list_webmcp_tools, ` +
    "and use them (execute_webmcp_tool) to make me a 3 by 2 Gridfinity bin."
  );
}
