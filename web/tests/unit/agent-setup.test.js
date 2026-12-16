import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { REPO_ROOT } from "../../scripts/build-docs.mjs";
import {
  AGENTS_GUIDE_URL,
  MCP_CLIENTS,
  WEBMCP_FLAG_URL,
  canSetUp,
  devtoolsClaudeCommand,
  devtoolsJsonConfig,
  devtoolsPrompt,
  mcpSetup,
} from "../../src/lib/agentSetup.js";
import { guideUrl, GUIDES } from "../../src/lib/commandCatalog.js";

const TOKEN = "ab".repeat(32);
const STATUS = {
  enabled: true,
  listening: true,
  url: "http://127.0.0.1:47811/mcp",
  token: TOKEN,
  exportFolder: "/tmp/exports",
  error: null,
};

test("a setup is written only for the server's own kind of address and token", () => {
  assert.equal(canSetUp(STATUS), true);
  assert.equal(canSetUp({ ...STATUS, url: "http://localhost:5000/mcp" }), true);
  for (const status of [
    null,
    undefined,
    { ...STATUS, token: null },
    { ...STATUS, token: "short" },
    // A token that would end the command's quoted header and start another command.
    { ...STATUS, token: `${"a".repeat(60)}";rm` },
    { ...STATUS, token: TOKEN.toUpperCase() },
    { ...STATUS, url: "https://example.com/mcp" },
    { ...STATUS, url: "http://127.0.0.1.example.com/mcp" },
    { ...STATUS, url: "file:///mcp" },
    { ...STATUS, url: "not a url" },
  ]) {
    assert.equal(canSetUp(/** @type {any} */ (status)), false, JSON.stringify(status));
    for (const client of MCP_CLIENTS) assert.equal(mcpSetup(client.id, /** @type {any} */ (status)), null);
  }
  assert.equal(mcpSetup("no-such-agent", STATUS), null);
});

test("every listed agent gets a setup with the address and the token in its own format", () => {
  assert.deepEqual(
    MCP_CLIENTS.map((client) => client.id),
    ["claude-code", "codex", "gemini", "json"],
  );
  for (const client of MCP_CLIENTS) {
    const text = mcpSetup(client.id, STATUS);
    assert.ok(text?.includes(STATUS.url), client.id);
    assert.ok(text?.includes(`Bearer ${TOKEN}`), client.id);
    assert.ok(client.label && client.where && client.copied, client.id);
  }

  assert.equal(
    mcpSetup("claude-code", STATUS),
    `claude mcp add --scope user --transport http connector-foundry ${STATUS.url} --header "Authorization: Bearer ${TOKEN}"`,
  );
  assert.equal(
    mcpSetup("gemini", STATUS),
    `gemini mcp add --scope user --transport http --header "Authorization: Bearer ${TOKEN}" connector-foundry ${STATUS.url}`,
  );
  assert.equal(
    mcpSetup("codex", STATUS),
    [
      "[mcp_servers.connector-foundry]",
      `url = "${STATUS.url}"`,
      `http_headers = { "Authorization" = "Bearer ${TOKEN}" }`,
    ].join("\n"),
  );
  assert.deepEqual(JSON.parse(mcpSetup("json", STATUS) ?? ""), {
    mcpServers: {
      "connector-foundry": {
        type: "http",
        url: STATUS.url,
        headers: { Authorization: `Bearer ${TOKEN}` },
      },
    },
  });
});

test("the browser setup starts Chrome DevTools for agents with WebMCP on, as a command and as JSON", () => {
  const { mcpServers } = JSON.parse(devtoolsJsonConfig());
  assert.deepEqual(Object.keys(mcpServers), ["chrome-devtools"]);
  const { command, args } = mcpServers["chrome-devtools"];
  assert.equal(command, "npx");
  assert.ok(args.includes("chrome-devtools-mcp@latest"));
  // The two that matter: the server's WebMCP tools, and WebMCP in the Chrome it starts.
  assert.ok(args.includes("--categoryExperimentalWebmcp"));
  assert.ok(args.includes("--chromeArg=--enable-features=WebMCP"));
  assert.equal(
    devtoolsClaudeCommand(),
    `claude mcp add --scope user chrome-devtools -- npx ${args.join(" ")}`,
  );

  const prompt = devtoolsPrompt("https://example.com/app/");
  assert.match(prompt, /https:\/\/example\.com\/app\//);
  assert.match(prompt, /list_webmcp_tools/);
  assert.match(prompt, /execute_webmcp_tool/);
});

test("the guide and the landing page give the same setup the app copies", () => {
  const guide = fs.readFileSync(path.join(REPO_ROOT, "docs", "AI_AGENTS.md"), "utf8");
  const landing = fs.readFileSync(path.join(REPO_ROOT, "web", "index.html"), "utf8");
  assert.ok(guide.includes(devtoolsClaudeCommand()), "the guide's Claude Code command");
  assert.ok(landing.includes(devtoolsClaudeCommand()), "the landing page's Claude Code command");
  // The guide's JSON block, whatever its line breaks: a Windows checkout
  // has CRLF, and inside the block JSON.parse() takes either.
  const block = guide.match(/```json\r?\n([\s\S]*?)```/);
  assert.ok(block, "the guide has a JSON block");
  assert.deepEqual(JSON.parse(block[1]), JSON.parse(devtoolsJsonConfig()));
  assert.ok(guide.includes(WEBMCP_FLAG_URL), "the guide names Chrome's switch");
  for (const client of MCP_CLIENTS)
    assert.ok(guide.includes(client.label), `the guide lists ${client.label}`);
});

test("the guide the app links to is one the website publishes", () => {
  assert.ok(GUIDES.some((guide) => guideUrl(guide.slug) === AGENTS_GUIDE_URL));
});
