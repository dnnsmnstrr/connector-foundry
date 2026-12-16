// Who the desktop app's MCP server says it is: its names, where it
// listens unless mcp.json says otherwise, and what its server card
// carries (mcp-server.cjs builds the card).
//
// On its own, without Electron, because two things read it: mcp.cjs for
// the running server, and the website's build (scripts/site-meta.mjs),
// which lists the same card in /.well-known/ai-catalog.json so that an
// agent reading the site can find the server the app would start.

// The website and the source, for the server to say where it is from
// (src/lib/commandCatalog.js has the same two for the page).
const WEBSITE = "https://connectorfoundry.org/";
const REPOSITORY = "https://github.com/dnnsmnstrr/connector-foundry";

// mcp.json's "port" unless edited there. Fixed, so that an agent set up
// once still finds the app after a relaunch.
const DEFAULT_PORT = 47811;

/** What `serverInfo` says, but for the version, which is the app's. */
const SERVER = Object.freeze({
  name: "connector-foundry",
  title: "Connector Foundry",
  websiteUrl: WEBSITE,
});

/** @type {import("./mcp-server.cjs").McpCard} */
const CARD = Object.freeze({
  name: "org.connectorfoundry/desktop",
  description: "Works the Connector Foundry window on this computer: parts, benches, holes, exports.",
  websiteUrl: `${WEBSITE}docs/ai-agents/`,
  repository: Object.freeze({ url: REPOSITORY, source: "github" }),
});

module.exports = { CARD, DEFAULT_PORT, REPOSITORY, SERVER, WEBSITE };
