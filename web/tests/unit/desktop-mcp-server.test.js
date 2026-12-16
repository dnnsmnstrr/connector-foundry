import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import http from "node:http";

const {
  CARD_PATH,
  CARD_TYPE,
  LEGACY_VERSIONS,
  MODERN_VERSION,
  PROTOCOL_VERSIONS,
  createMcpServer,
  isToken,
  newToken,
} = createRequire(import.meta.url)("../../desktop/mcp-server.cjs");

// The desktop app's MCP server (desktop/mcp-server.cjs) on a free port,
// with a stand-in for the window's tools.

const TOKEN = "a".repeat(64);
const TOOLS = [
  {
    name: "search_parts",
    title: "Search the parts catalogue",
    description: "Searches the catalogue.",
    inputSchema: { type: "object", properties: { query: { type: "string" } } },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

const SERVER_INFO = { name: "connector-foundry", title: "Connector Foundry", version: "1.2.3" };

async function start(t, options = {}) {
  const calls = [];
  const server = createMcpServer({
    token: TOKEN,
    listTools: async () => TOOLS,
    callTool: async (name, args) => {
      calls.push({ name, args });
      return { content: [{ type: "text", text: JSON.stringify({ parts: [] }) }] };
    },
    serverInfo: SERVER_INFO,
    instructions: "Drives the open Connector Foundry window.",
    card: {
      name: "org.connectorfoundry/desktop",
      description: "Works the Connector Foundry window on this computer.",
      websiteUrl: "https://connectorfoundry.org/docs/ai-agents/",
      repository: { url: "https://github.com/dnnsmnstrr/connector-foundry", source: "github" },
    },
    ...options,
  });
  const port = await server.listen(0);
  t.after(() => server.close());
  return { server, port, calls };
}

/**
 * A raw HTTP request, so the Host and Origin headers are exactly what the
 * test says (fetch sets Host itself and refuses to send some headers).
 */
function request(port, { method = "POST", path = "/mcp", headers = {}, body } = {}) {
  const text = body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        method,
        path,
        headers: {
          host: `127.0.0.1:${port}`,
          authorization: `Bearer ${TOKEN}`,
          "content-type": "application/json",
          accept: "application/json, text/event-stream",
          ...headers,
        },
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () =>
          resolve({ status: res.statusCode, headers: res.headers, body: data ? JSON.parse(data) : null }),
        );
      },
    );
    req.on("error", reject);
    if (text !== undefined) req.write(text);
    req.end();
  });
}

const rpc = (id, method, params) => ({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) });

// A request of the stateless 2026-07-28 revision: its version, the client
// and its capabilities in _meta, and the headers that repeat the body.
const META = {
  "io.modelcontextprotocol/protocolVersion": MODERN_VERSION,
  "io.modelcontextprotocol/clientInfo": { name: "test", version: "0" },
  "io.modelcontextprotocol/clientCapabilities": {},
};
function modern(port, id, method, params = {}, { headers = {}, meta = META } = {}) {
  return request(port, {
    headers: {
      "mcp-protocol-version": MODERN_VERSION,
      "mcp-method": method,
      ...(method === "tools/call" && typeof params.name === "string" ? { "mcp-name": params.name } : {}),
      ...headers,
    },
    body: rpc(id, method, { ...params, _meta: meta }),
  });
}

test("tokens are 32 random bytes as hex, and only those are accepted", () => {
  const token = newToken();
  assert.ok(isToken(token));
  assert.notEqual(newToken(), token);
  for (const bad of ["", "abc", "A".repeat(64), "g".repeat(64), 42, null]) assert.equal(isToken(bad), false);
  assert.throws(() => createMcpServer({ token: "short" }), /64 hex digits/);
});

test("initialize negotiates a version, and then tools are listed and called", async (t) => {
  const { port, calls } = await start(t);
  const init = await request(port, {
    body: rpc(1, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "test", version: "0" },
    }),
  });
  assert.equal(init.status, 200);
  assert.deepEqual(init.body, {
    jsonrpc: "2.0",
    id: 1,
    result: {
      protocolVersion: "2025-06-18",
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "connector-foundry", title: "Connector Foundry", version: "1.2.3" },
      instructions: "Drives the open Connector Foundry window.",
    },
  });
  // No session: nothing to send back on later requests.
  assert.equal(init.headers["mcp-session-id"], undefined);
  // A version it doesn't know gets the newest that has a handshake — and so
  // does the stateless one, which has none to negotiate.
  const future = await request(port, { body: rpc(2, "initialize", { protocolVersion: "2099-01-01" }) });
  assert.equal(future.body.result.protocolVersion, LEGACY_VERSIONS[0]);
  const stateless = await request(port, { body: rpc(2, "initialize", { protocolVersion: MODERN_VERSION }) });
  assert.equal(stateless.body.result.protocolVersion, "2025-11-25");

  const initialized = await request(port, {
    headers: { "mcp-protocol-version": "2025-06-18" },
    body: { jsonrpc: "2.0", method: "notifications/initialized" },
  });
  assert.equal(initialized.status, 202);
  assert.equal(initialized.body, null);

  const listed = await request(port, {
    headers: { "mcp-protocol-version": "2025-06-18" },
    body: rpc(3, "tools/list"),
  });
  assert.deepEqual(listed.body.result, { tools: TOOLS });

  const called = await request(port, {
    body: rpc("call-1", "tools/call", { name: "search_parts", arguments: { query: "plate" } }),
  });
  assert.deepEqual(called.body, {
    jsonrpc: "2.0",
    id: "call-1",
    result: { content: [{ type: "text", text: '{"parts":[]}' }] },
  });
  assert.deepEqual(calls, [{ name: "search_parts", args: { query: "plate" } }]);
  assert.deepEqual((await request(port, { body: rpc(4, "ping") })).body, {
    jsonrpc: "2.0",
    id: 4,
    result: {},
  });
});

test("the stateless revision: discover, list and call with no handshake, each result complete", async (t) => {
  const { port, calls } = await start(t, {
    callTool: async (name, args) => {
      calls.push({ name, args });
      return { content: [{ type: "text", text: '{"parts":[]}' }], structuredContent: { parts: [] } };
    },
  });
  assert.deepEqual(PROTOCOL_VERSIONS, [MODERN_VERSION, ...LEGACY_VERSIONS]);
  const signed = { "io.modelcontextprotocol/serverInfo": SERVER_INFO };

  const discovered = await modern(port, "discover-1", "server/discover");
  assert.equal(discovered.status, 200);
  assert.deepEqual(discovered.body, {
    jsonrpc: "2.0",
    id: "discover-1",
    result: {
      resultType: "complete",
      supportedVersions: PROTOCOL_VERSIONS,
      capabilities: { tools: {} },
      instructions: "Drives the open Connector Foundry window.",
      ttlMs: 300000,
      cacheScope: "private",
      _meta: signed,
    },
  });
  assert.equal(discovered.headers["mcp-session-id"], undefined);

  const listed = await modern(port, 2, "tools/list");
  assert.deepEqual(listed.body.result, {
    resultType: "complete",
    tools: TOOLS,
    ttlMs: 300000,
    cacheScope: "private",
    _meta: signed,
  });

  const called = await modern(port, 3, "tools/call", { name: "search_parts", arguments: { query: "plate" } });
  assert.equal(called.status, 200);
  assert.deepEqual(called.body.result, {
    resultType: "complete",
    content: [{ type: "text", text: '{"parts":[]}' }],
    structuredContent: { parts: [] },
    _meta: signed,
  });
  // The request's _meta is the protocol's: the tool gets its arguments alone.
  assert.deepEqual(calls, [{ name: "search_parts", args: { query: "plate" } }]);

  // A name that isn't plain ASCII comes wrapped; it is unwrapped before it is compared.
  const wrapped = await modern(
    port,
    4,
    "tools/call",
    { name: "search_parts", arguments: {} },
    { headers: { "mcp-name": `=?base64?${Buffer.from("search_parts").toString("base64")}?=` } },
  );
  assert.equal(wrapped.status, 200);

  // A tool's failure is still a result; a bad call still a JSON-RPC error.
  const unknown = await modern(port, 5, "tools/call", { name: "nope", arguments: {} });
  assert.equal(unknown.status, 200);
  assert.equal(unknown.body.error.code, -32602);

  // No handshake, no ping and nothing it never had: a 404 in this revision.
  for (const method of ["initialize", "ping", "subscriptions/listen", "resources/list"]) {
    const missing = await modern(port, 6, method);
    assert.equal(missing.status, 404, method);
    assert.equal(missing.body.error.code, -32601, method);
  }

  // A notification needs no answer in either era.
  const cancelled = await request(port, {
    headers: { "mcp-protocol-version": MODERN_VERSION, "mcp-method": "notifications/cancelled" },
    body: { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 3, _meta: META } },
  });
  assert.equal(cancelled.status, 202);
});

test("the stateless revision's headers have to say what the body says", async (t) => {
  const { port, calls } = await start(t);
  const mismatch = (reply, pattern) => {
    assert.equal(reply.status, 400);
    assert.equal(reply.body.error.code, -32020);
    assert.match(reply.body.error.message, pattern);
  };
  // The version: in the header and in _meta, and the same in both.
  mismatch(
    await request(port, {
      headers: { "mcp-method": "tools/list" },
      body: rpc(1, "tools/list", { _meta: META }),
    }),
    /MCP-Protocol-Version header is missing/,
  );
  mismatch(
    await request(port, {
      headers: { "mcp-protocol-version": "2025-11-25", "mcp-method": "tools/list" },
      body: rpc(1, "tools/list", { _meta: META }),
    }),
    /header says 2025-11-25, the request's _meta says "2026-07-28"/,
  );
  mismatch(await modern(port, 1, "tools/list", {}, { meta: {} }), /_meta names no version/);
  // The method and the tool's name.
  mismatch(
    await modern(port, 1, "tools/list", {}, { headers: { "mcp-method": "tools/call" } }),
    /Mcp-Method header value 'tools\/call' does not match body value 'tools\/list'/,
  );
  mismatch(
    await request(port, {
      headers: { "mcp-protocol-version": MODERN_VERSION },
      body: rpc(1, "tools/list", { _meta: META }),
    }),
    /Mcp-Method header is missing/,
  );
  mismatch(
    await modern(
      port,
      1,
      "tools/call",
      { name: "search_parts", arguments: {} },
      { headers: { "mcp-name": "load_bench" } },
    ),
    /Mcp-Name header value 'load_bench' does not match body value 'search_parts'/,
  );
  // None of them reached a tool.
  assert.deepEqual(calls, []);

  // A version nobody speaks, in the header or in the body: that revision's
  // own error, with the ones this server does speak to pick from.
  for (const reply of [
    await request(port, { headers: { "mcp-protocol-version": "1900-01-01" }, body: rpc(1, "tools/list") }),
    await modern(
      port,
      1,
      "tools/list",
      {},
      { meta: { ...META, "io.modelcontextprotocol/protocolVersion": "1900-01-01" } },
    ),
  ]) {
    assert.equal(reply.status, 400);
    assert.deepEqual(reply.body.error, {
      code: -32022,
      message: "Unsupported protocol version",
      data: { supported: PROTOCOL_VERSIONS, requested: "1900-01-01" },
    });
  }
});

test("the server's card: who this is and where to connect, with no token and no secret in it", async (t) => {
  const { port } = await start(t);
  const card = await request(port, { method: "GET", path: CARD_PATH, headers: { authorization: "" } });
  assert.equal(card.status, 200);
  assert.equal(card.headers["content-type"], CARD_TYPE);
  assert.equal(card.headers["cache-control"], "no-cache");
  assert.deepEqual(card.body, {
    $schema: "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json",
    name: "org.connectorfoundry/desktop",
    version: "1.2.3",
    description: "Works the Connector Foundry window on this computer.",
    title: "Connector Foundry",
    websiteUrl: "https://connectorfoundry.org/docs/ai-agents/",
    repository: { url: "https://github.com/dnnsmnstrr/connector-foundry", source: "github" },
    remotes: [
      {
        type: "streamable-http",
        url: `http://127.0.0.1:${port}/mcp`,
        headers: [
          {
            name: "Authorization",
            description: card.body.remotes[0].headers[0].description,
            isRequired: true,
            isSecret: true,
            value: "Bearer {token}",
            variables: {
              token: { description: "The token from the app's Settings.", isRequired: true, isSecret: true },
            },
          },
        ],
        supportedProtocolVersions: PROTOCOL_VERSIONS,
      },
    ],
  });
  // What the extension's schema holds a card to.
  assert.match(card.body.name, /^[a-zA-Z0-9.-]+\/[a-zA-Z0-9._-]+$/);
  assert.ok(card.body.description.length <= 100);
  assert.ok(!JSON.stringify(card.body).includes(TOKEN));

  // A client that has it is told so.
  const again = await request(port, {
    method: "GET",
    path: CARD_PATH,
    headers: { authorization: "", "if-none-match": card.headers.etag },
  });
  assert.equal(again.status, 304);
  assert.equal(again.body, null);
  const head = await request(port, { method: "HEAD", path: CARD_PATH, headers: { authorization: "" } });
  assert.equal(head.status, 200);
  assert.equal(head.body, null);
  const post = await request(port, { path: CARD_PATH, body: rpc(1, "ping") });
  assert.equal(post.status, 405);
  assert.equal(post.headers.allow, "GET, HEAD");

  // Not for web pages, which would learn from it that the app is running here.
  const page = await request(port, {
    method: "GET",
    path: CARD_PATH,
    headers: { authorization: "", origin: "https://example.com" },
  });
  assert.equal(page.status, 403);
  assert.equal(page.headers["access-control-allow-origin"], undefined);
  const rebound = await request(port, {
    method: "GET",
    path: CARD_PATH,
    headers: { authorization: "", host: `evil.example:${port}` },
  });
  assert.equal(rebound.status, 403);

  // A server set up without one has none.
  const bare = await start(t, { card: undefined });
  assert.equal((await request(bare.port, { method: "GET", path: CARD_PATH })).status, 404);
});

test("a tool's failure is a failed call; a bad call is a JSON-RPC error", async (t) => {
  const { port } = await start(t, {
    callTool: async () => {
      throw new Error("The app didn't answer in time.");
    },
  });
  const failed = await request(port, { body: rpc(1, "tools/call", { name: "search_parts" }) });
  assert.deepEqual(failed.body.result, {
    content: [{ type: "text", text: "The app didn't answer in time." }],
    isError: true,
  });
  const unknown = await request(port, { body: rpc(2, "tools/call", { name: "rm_rf" }) });
  assert.deepEqual(unknown.body.error, { code: -32602, message: "Unknown tool: rm_rf" });
  const noName = await request(port, { body: rpc(3, "tools/call", {}) });
  assert.equal(noName.body.error.code, -32602);
  const badArgs = await request(port, {
    body: rpc(4, "tools/call", { name: "search_parts", arguments: [1] }),
  });
  assert.equal(badArgs.body.error.code, -32602);
  const method = await request(port, { body: rpc(5, "resources/list") });
  assert.deepEqual(method.body.error, { code: -32601, message: "Method not found: resources/list" });
});

test("a result that isn't MCP's shape is passed on as text", async (t) => {
  const { port } = await start(t, { callTool: async () => ({ ok: true }) });
  const called = await request(port, { body: rpc(1, "tools/call", { name: "search_parts" }) });
  assert.deepEqual(called.body.result, { content: [{ type: "text", text: '{"ok":true}' }] });
});

test("nobody without the token, no web page, no other host name", async (t) => {
  const { port, calls } = await start(t);
  const body = rpc(1, "tools/call", { name: "search_parts" });
  const noToken = await request(port, { headers: { authorization: "" }, body });
  assert.equal(noToken.status, 401);
  assert.match(noToken.body.error.message, /Unauthorized/);
  assert.equal(
    (await request(port, { headers: { authorization: `Bearer ${"b".repeat(64)}` }, body })).status,
    401,
  );
  assert.equal((await request(port, { headers: { authorization: `Basic ${TOKEN}` }, body })).status, 401);
  assert.equal((await request(port, { headers: { authorization: `Bearer ${TOKEN}x` }, body })).status, 401);
  // A browser's request across origins carries an Origin; a rebinding
  // page's carries its own host name. Either is refused, token or not.
  assert.equal((await request(port, { headers: { origin: "https://evil.example" }, body })).status, 403);
  assert.equal((await request(port, { headers: { origin: "null" }, body })).status, 403);
  assert.equal((await request(port, { headers: { host: `evil.example:${port}` }, body })).status, 403);
  assert.equal((await request(port, { headers: { host: "127.0.0.1:1" }, body })).status, 403);
  // localhost is the same computer.
  assert.equal((await request(port, { headers: { host: `localhost:${port}` }, body })).status, 200);
  assert.equal(calls.length, 1);
});

test("one endpoint, POST only, JSON only, one message at a time, in a version it speaks", async (t) => {
  const { port } = await start(t);
  assert.equal((await request(port, { path: "/", body: rpc(1, "ping") })).status, 404);
  const get = await request(port, { method: "GET" });
  assert.equal(get.status, 405);
  assert.equal(get.headers.allow, "POST");
  assert.equal((await request(port, { method: "DELETE" })).status, 405);
  assert.equal(
    (await request(port, { headers: { "content-type": "text/plain" }, body: rpc(1, "ping") })).status,
    415,
  );
  const garbled = await request(port, { body: "{not json" });
  assert.equal(garbled.status, 400);
  assert.equal(garbled.body.error.code, -32700);
  const batch = await request(port, { body: [rpc(1, "ping"), rpc(2, "ping")] });
  assert.equal(batch.status, 400);
  assert.equal(batch.body.error.code, -32600);
  assert.equal((await request(port, { body: { id: 1, method: "ping" } })).status, 400);
  assert.equal((await request(port, { body: rpc({ an: "object" }, "ping") })).status, 400);
  const huge = await request(port, {
    body: rpc(1, "tools/call", { name: "x", arguments: { a: "x".repeat(1100000) } }),
  });
  assert.equal(huge.status, 413);
});

test("a new token takes effect at once, and the old one stops working", async (t) => {
  const { server, port } = await start(t);
  const next = newToken();
  server.setToken(next);
  assert.equal((await request(port, { body: rpc(1, "ping") })).status, 401);
  assert.equal(
    (await request(port, { headers: { authorization: `Bearer ${next}` }, body: rpc(1, "ping") })).status,
    200,
  );
  assert.throws(() => server.setToken("nope"), /64 hex digits/);
});

test("a port in use is an error for the caller, not a crash", async (t) => {
  const { port } = await start(t);
  const second = createMcpServer({
    token: TOKEN,
    listTools: async () => [],
    callTool: async () => ({}),
    serverInfo: { name: "x", version: "0" },
  });
  await assert.rejects(second.listen(port), { code: "EADDRINUSE" });
});
