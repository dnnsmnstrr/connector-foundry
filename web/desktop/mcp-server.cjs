// The desktop app's MCP server: the app's WebMCP tools (src/lib/webmcp.js)
// for coding agents on this computer — Claude Code and the like — over
// MCP's Streamable HTTP transport. Plain Node (no Electron here), so the
// unit tests can drive it; main.cjs starts it when the user turns it on in
// Settings and answers its tool calls from the window (preload.cjs).
//
// What it speaks: both eras of the protocol, on the one endpoint. A
// request that says `MCP-Protocol-Version: 2026-07-28` is served as that
// revision has it — stateless: no `initialize`, the version and the
// client's capabilities in each request's `_meta`, the `Mcp-Method` and
// `Mcp-Name` headers held to the body, `server/discover`, and every result
// marked `resultType: "complete"`. Any other request is one of the
// initialize-based revisions, 2025-03-26 to 2025-11-25, which most clients
// still open with. A version it has never heard of gets that revision's
// own error, with the ones it speaks. No sessions (neither era needs
// them here), no GET stream and no `subscriptions/listen` (nothing is ever
// pushed: the tool list doesn't change while the app runs), one JSON
// response per request.
//
// Beside the endpoint, `GET /mcp/server-card` answers with the server's
// card (the Server Cards extension, SEP-2127): who this is, where to
// connect and that a token is needed, for a client to read before it
// connects. No token for that; it says nothing the app's website doesn't.
//
// Who may talk to it: a program on this computer that has the token. It
// listens on 127.0.0.1 only; a request needs `Authorization: Bearer
// <token>`; and, against DNS rebinding — a web page whose host name points
// at 127.0.0.1 — a request with an Origin header (every browser request
// across origins has one) or a Host other than 127.0.0.1 or localhost on
// this port is refused before the token is looked at. The card is held to
// the same two: the extension wants a card readable from any web page
// (`Access-Control-Allow-Origin: *`), which is right for a public server
// and would tell every site a person opens that this app is running here.

const crypto = require("node:crypto");
const http = require("node:http");

// The stateless revision, and the initialize-based ones before it.
const MODERN_VERSION = "2026-07-28";
const LEGACY_VERSIONS = Object.freeze(["2025-11-25", "2025-06-18", "2025-03-26"]);
const PROTOCOL_VERSIONS = Object.freeze([MODERN_VERSION, ...LEGACY_VERSIONS]);
const ENDPOINT = "/mcp";
const CARD_PATH = `${ENDPOINT}/server-card`;
const CARD_SCHEMA = "https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json";
const CARD_TYPE = "application/mcp-server-card+json";
// The 2026-07-28 revision's keys in a request's and a result's `_meta`.
const META_VERSION = "io.modelcontextprotocol/protocolVersion";
const META_SERVER = "io.modelcontextprotocol/serverInfo";
// Its errors, each a 400: a header that is missing or disagrees with the
// body, and a version this server doesn't speak.
const HEADER_MISMATCH = -32020;
const UNSUPPORTED_VERSION = -32022;
// How long a client may keep what it read, which that revision has every
// list say: the tools are the same until the app is updated, so minutes;
// "private", since the answer is behind a token.
const CACHE = Object.freeze({ ttlMs: 300_000, cacheScope: "private" });
// A bench config is the largest thing a tool takes, and imported meshes
// stay behind in the app (load_bench's "(left out)"): a megabyte is plenty.
const BODY_LIMIT = 1024 * 1024;
const TOKEN = /^[0-9a-f]{64}$/;

/** A fresh token: 32 random bytes, as hex. */
function newToken() {
  return crypto.randomBytes(32).toString("hex");
}

/** @param {unknown} token */
function isToken(token) {
  return typeof token === "string" && TOKEN.test(token);
}

/**
 * @typedef {object} McpTool what tools/list says about a tool (MCP's Tool)
 * @property {string} name
 * @property {string} [title]
 * @property {string} description
 * @property {object} inputSchema
 * @property {object} [outputSchema]
 * @property {object} [annotations]
 */
/**
 * @typedef {object} McpCard what the server card says beside serverInfo's title and version
 * @property {string} name reverse-DNS, one slash: "org.example/server"
 * @property {string} description at most 100 characters
 * @property {string} [websiteUrl]
 * @property {{ url: string, source: string }} [repository]
 */
/**
 * @typedef {object} McpServerOptions
 * @property {string} token the bearer token a request must carry
 * @property {() => Promise<McpTool[]>} listTools
 * @property {(name: string, args: Record<string, unknown>) => Promise<object>} callTool
 *   resolves with an MCP CallToolResult ({ content, structuredContent?, isError? }); a rejection is
 *   reported as a failed call with its message
 * @property {{ name: string, title?: string, version: string, websiteUrl?: string }} serverInfo
 * @property {string} [instructions] what the server is for, for the agent
 * @property {McpCard} [card] no card is served without it
 */

/**
 * @param {McpServerOptions} options
 */
function createMcpServer({ token, listTools, callTool, serverInfo, instructions, card }) {
  if (!isToken(token)) throw new Error("The MCP token has to be 64 hex digits.");
  let expected = Buffer.from(token);
  /** @type {number | null} */
  let port = null;

  const server = http.createServer((req, res) => {
    handle(req, res).catch((err) => {
      if (!res.headersSent) send(res, 500, rpcError(null, -32603, `Internal error: ${err.message}`));
      else res.destroy();
    });
  });
  // An agent's HTTP client keeps connections open between calls; nothing
  // here needs more than a request's worth of time, except a tool call
  // waiting on a dialog the user has to answer.
  server.keepAliveTimeout = 5_000;
  server.requestTimeout = 0;

  /** @param {http.IncomingMessage} req @param {http.ServerResponse} res */
  async function handle(req, res) {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const forCard = Boolean(card) && url.pathname === CARD_PATH;
    if (url.pathname !== ENDPOINT && !forCard)
      return send(res, 404, rpcError(null, -32000, `Not found: the endpoint is ${ENDPOINT}.`));
    if (req.headers.origin !== undefined) {
      return send(res, 403, rpcError(null, -32000, "Forbidden: web pages may not use this server."));
    }
    if (!hostAllowed(req.headers.host))
      return send(res, 403, rpcError(null, -32000, "Forbidden: unexpected Host."));
    if (forCard) return sendCard(req, res);
    if (!authorized(req.headers.authorization)) {
      return send(
        res,
        401,
        rpcError(
          null,
          -32000,
          "Unauthorized: send the token from Connector Foundry's Settings as a Bearer token.",
        ),
        // What a 401 owes its reader (RFC 9110): which scheme gets in.
        { "WWW-Authenticate": 'Bearer realm="Connector Foundry"' },
      );
    }
    if (req.method !== "POST") {
      // No server-to-client stream (GET) and no sessions to end (DELETE).
      res.setHeader("Allow", "POST");
      return send(res, 405, rpcError(null, -32000, "Method not allowed: send JSON-RPC messages with POST."));
    }
    if (!/^application\/json\b/i.test(req.headers["content-type"] ?? "")) {
      return send(res, 415, rpcError(null, -32000, "Unsupported media type: send application/json."));
    }
    const version = req.headers["mcp-protocol-version"];
    if (version !== undefined && !PROTOCOL_VERSIONS.includes(String(version))) {
      return send(res, 400, unsupportedVersion(null, String(version)));
    }

    let text;
    try {
      text = await readBody(req);
    } catch (err) {
      return send(res, 413, rpcError(null, -32000, err.message));
    }
    let message;
    try {
      message = JSON.parse(text);
    } catch {
      return send(res, 400, rpcError(null, -32700, "Parse error: the body isn't JSON."));
    }
    if (Array.isArray(message)) {
      return send(
        res,
        400,
        rpcError(null, -32600, "Invalid request: send one JSON-RPC message per request."),
      );
    }
    if (!isObject(message) || message.jsonrpc !== "2.0") {
      return send(res, 400, rpcError(null, -32600, "Invalid request: not a JSON-RPC 2.0 message."));
    }
    // A notification (notifications/initialized, a cancellation) or a
    // response to a request this server never sends: accepted, no body.
    if (!("id" in message) || typeof message.method !== "string") {
      res.writeHead(202).end();
      return;
    }
    const { id } = message;
    if (!(typeof id === "string" || (typeof id === "number" && Number.isFinite(id)))) {
      return send(
        res,
        400,
        rpcError(null, -32600, "Invalid request: the id has to be a string or a number."),
      );
    }
    const params = isObject(message.params) ? message.params : {};
    // The version in the body is the 2026-07-28 revision's way of saying
    // it; an initialize-based request has none there.
    const claimed = isObject(params._meta) ? params._meta[META_VERSION] : undefined;
    if (version !== MODERN_VERSION && claimed === undefined) {
      return send(res, 200, await answer(id, message.method, params));
    }
    // That revision from here on: the headers have to say what the body does.
    if (typeof claimed === "string" && !PROTOCOL_VERSIONS.includes(claimed)) {
      return send(res, 400, unsupportedVersion(id, claimed));
    }
    if (claimed !== version) {
      const said = claimed === undefined ? "names no version" : `says ${JSON.stringify(claimed)}`;
      return send(
        res,
        400,
        rpcError(
          id,
          HEADER_MISMATCH,
          version === undefined
            ? "Header mismatch: the MCP-Protocol-Version header is missing."
            : `Header mismatch: the MCP-Protocol-Version header says ${version}, the request's _meta ${said}.`,
        ),
      );
    }
    const mismatch =
      headerMismatch(req, "mcp-method", "Mcp-Method", message.method) ??
      (message.method === "tools/call" && typeof params.name === "string"
        ? headerMismatch(req, "mcp-name", "Mcp-Name", params.name)
        : null);
    if (mismatch) return send(res, 400, rpcError(id, HEADER_MISMATCH, mismatch));
    const reply = await answerModern(id, message.method, params);
    // An unknown method is a 404 in this revision; its other errors keep the 200.
    send(res, reply.error?.code === -32601 ? 404 : 200, reply);
  }

  /**
   * The initialize-based revisions' answers.
   * @param {string | number} id
   * @param {string} method
   * @param {Record<string, any>} params
   */
  async function answer(id, method, params) {
    switch (method) {
      case "initialize": {
        const requested = params.protocolVersion;
        return rpcResult(id, {
          // A client that asks for the stateless revision here, or for one
          // this server doesn't know, gets the newest that has a handshake.
          protocolVersion: LEGACY_VERSIONS.includes(requested) ? requested : LEGACY_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo,
          ...(instructions ? { instructions } : {}),
        });
      }
      case "ping":
        return rpcResult(id, {});
      case "tools/list":
        try {
          return rpcResult(id, { tools: await listTools() });
        } catch (err) {
          return rpcError(id, -32603, err.message);
        }
      case "tools/call":
        return call(id, params);
      default:
        return rpcError(id, -32601, `Method not found: ${method}`);
    }
  }

  /**
   * The 2026-07-28 revision's answers: no initialize and no ping, every
   * result complete and signed with who answered.
   * @param {string | number} id
   * @param {string} method
   * @param {Record<string, any>} params
   */
  async function answerModern(id, method, params) {
    const complete = (/** @type {Record<string, unknown>} */ result) =>
      rpcResult(id, { resultType: "complete", ...result, _meta: { [META_SERVER]: serverInfo } });
    switch (method) {
      case "server/discover":
        return complete({
          supportedVersions: PROTOCOL_VERSIONS,
          capabilities: { tools: {} },
          ...(instructions ? { instructions } : {}),
          ...CACHE,
        });
      case "tools/list":
        try {
          return complete({ tools: await listTools(), ...CACHE });
        } catch (err) {
          return rpcError(id, -32603, err.message);
        }
      case "tools/call": {
        const called = await call(id, params);
        return called.result ? complete(called.result) : called;
      }
      default:
        return rpcError(id, -32601, `Method not found: ${method}`);
    }
  }

  /**
   * tools/call, the same in both eras: the answer as a JSON-RPC response.
   * @param {string | number} id
   * @param {Record<string, any>} params
   * @returns {Promise<Record<string, any>>}
   */
  async function call(id, params) {
    const { name } = params;
    const args = params.arguments ?? {};
    if (typeof name !== "string") return rpcError(id, -32602, "Invalid params: the tool's name is missing.");
    if (!isObject(args)) return rpcError(id, -32602, "Invalid params: arguments have to be an object.");
    let tools;
    try {
      tools = await listTools();
    } catch (err) {
      return rpcError(id, -32603, err.message);
    }
    if (!tools.some((t) => t.name === name)) return rpcError(id, -32602, `Unknown tool: ${name}`);
    try {
      return rpcResult(id, callResult(await callTool(name, args)));
    } catch (err) {
      return rpcResult(id, { content: [{ type: "text", text: err.message }], isError: true });
    }
  }

  /**
   * The server's card, to anyone on this computer who asks: GET, with an
   * ETag so a client that has it is told so.
   * @param {http.IncomingMessage} req
   * @param {http.ServerResponse} res
   */
  function sendCard(req, res) {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.setHeader("Allow", "GET, HEAD");
      return send(res, 405, rpcError(null, -32000, "Method not allowed: the card is read with GET."));
    }
    const text = JSON.stringify(serverCard({ serverInfo, card, port }));
    const etag = `"${crypto.createHash("sha256").update(text).digest("hex").slice(0, 32)}"`;
    // Checked again each time (it costs nothing here): the version and the
    // port change with an update or an edited mcp.json.
    const headers = { ETag: etag, "Cache-Control": "no-cache" };
    if (req.headers["if-none-match"] === etag) {
      res.writeHead(304, headers).end();
      return;
    }
    res.writeHead(200, {
      ...headers,
      "Content-Type": CARD_TYPE,
      "Content-Length": Buffer.byteLength(text),
    });
    res.end(req.method === "HEAD" ? undefined : text);
  }

  /** @param {string | string[] | undefined} host */
  function hostAllowed(host) {
    return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
  }

  /** @param {string | undefined} header */
  function authorized(header) {
    const match = /^Bearer (\S+)$/.exec(header ?? "");
    if (!match) return false;
    const given = Buffer.from(match[1]);
    return given.length === expected.length && crypto.timingSafeEqual(given, expected);
  }

  return {
    /**
     * Listens on 127.0.0.1 only. Rejects with the server's error — EADDRINUSE
     * when another program has the port.
     * @param {number} wanted 0 for any free port (the tests)
     * @returns {Promise<number>} the port
     */
    listen(wanted) {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(wanted, "127.0.0.1", () => {
          server.off("error", reject);
          const address = server.address();
          port = typeof address === "object" && address ? address.port : wanted;
          resolve(port);
        });
      });
    },
    /** Stops listening and drops open connections. */
    close() {
      return new Promise((resolve) => {
        server.close(() => resolve(undefined));
        server.closeAllConnections();
      });
    },
    /** @param {string} next a new token; the old one stops working at once */
    setToken(next) {
      if (!isToken(next)) throw new Error("The MCP token has to be 64 hex digits.");
      expected = Buffer.from(next);
    },
  };
}

/** @param {unknown} v @returns {v is Record<string, any>} */
function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/**
 * A tool's answer as MCP's CallToolResult: whatever came back that isn't
 * one is reported as text, so a client never gets a malformed result. The
 * result as data rides along (structuredContent), which a tool listed
 * with an output schema owes its caller; not with a failure, which is its
 * message alone.
 * @param {any} result
 */
function callResult(result) {
  if (isObject(result) && Array.isArray(result.content)) {
    if (result.isError) return { content: result.content, isError: true };
    return {
      content: result.content,
      ...(isObject(result.structuredContent) ? { structuredContent: result.structuredContent } : {}),
    };
  }
  return { content: [{ type: "text", text: JSON.stringify(result ?? null) }] };
}

/**
 * What a header of the 2026-07-28 revision has to say, against what the
 * body says: a message for the client when it is missing or differs, null
 * when they agree. A value that isn't plain ASCII comes wrapped, as
 * `=?base64?…?=`.
 * @param {http.IncomingMessage} req
 * @param {string} key the header's name as Node has it, lowercase
 * @param {string} label the name as the client wrote it
 * @param {string} expected
 * @returns {string | null}
 */
function headerMismatch(req, key, label, expected) {
  const raw = req.headers[key];
  if (typeof raw !== "string") return `Header mismatch: the ${label} header is missing.`;
  const wrapped = /^=\?base64\?([A-Za-z0-9+/=_-]*)\?=$/.exec(raw.trim());
  const given = wrapped ? Buffer.from(wrapped[1], "base64").toString("utf8") : raw.trim();
  return given === expected
    ? null
    : `Header mismatch: ${label} header value '${given}' does not match body value '${expected}'`;
}

/**
 * The 2026-07-28 revision's answer to a version this server doesn't speak,
 * with the ones it does: what a client picks its next try from.
 * @param {string | number | null} id
 * @param {string} requested
 */
function unsupportedVersion(id, requested) {
  return rpcError(id, UNSUPPORTED_VERSION, "Unsupported protocol version", {
    supported: PROTOCOL_VERSIONS,
    requested,
  });
}

/** @param {string | number} id @param {unknown} result */
function rpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

/**
 * @param {string | number | null} id
 * @param {number} code
 * @param {string} message
 * @param {unknown} [data]
 * @returns {Record<string, any>}
 */
function rpcError(id, code, message, data) {
  return { jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } };
}

/**
 * @param {http.ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 * @param {Record<string, string>} [headers]
 */
function send(res, status, body, headers = {}) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(text),
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(text);
}

/** @param {http.IncomingMessage} req @returns {Promise<string>} */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    const onData = (chunk) => {
      size += chunk.length;
      if (size <= BODY_LIMIT) return void chunks.push(chunk);
      // Answered at once; the rest is read and dropped, so the client
      // gets the 413 rather than a reset connection.
      req.off("data", onData);
      req.resume();
      reject(new Error(`Payload too large: at most ${BODY_LIMIT} bytes.`));
    };
    req.on("data", onData);
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

/**
 * The server's card as the extension's schema has it: identity, where to
 * connect, what to send. A function of its own, so the website's build
 * can list the card the app would serve (scripts/site-meta.mjs).
 * @param {{ serverInfo: McpServerOptions["serverInfo"], card: McpCard, port: number }} options
 */
function serverCard({ serverInfo, card, port }) {
  return {
    $schema: CARD_SCHEMA,
    name: card.name,
    version: serverInfo.version,
    description: card.description,
    ...(serverInfo.title ? { title: serverInfo.title } : {}),
    ...(card.websiteUrl ? { websiteUrl: card.websiteUrl } : {}),
    ...(card.repository ? { repository: card.repository } : {}),
    remotes: [
      {
        type: "streamable-http",
        url: `http://127.0.0.1:${port}${ENDPOINT}`,
        headers: [
          {
            name: "Authorization",
            description: "The token the app's Settings show under AI agents, once coding agents are let in.",
            isRequired: true,
            isSecret: true,
            value: "Bearer {token}",
            variables: {
              token: {
                description: "The token from the app's Settings.",
                isRequired: true,
                isSecret: true,
              },
            },
          },
        ],
        supportedProtocolVersions: PROTOCOL_VERSIONS,
      },
    ],
  };
}

module.exports = {
  CARD_PATH,
  CARD_TYPE,
  ENDPOINT,
  LEGACY_VERSIONS,
  MODERN_VERSION,
  PROTOCOL_VERSIONS,
  createMcpServer,
  isToken,
  newToken,
  serverCard,
};
