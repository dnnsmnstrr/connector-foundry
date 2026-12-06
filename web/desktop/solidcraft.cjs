// "Send to SolidCraft": inserting a rendered model into the design open in
// a running SolidCraft (https://github.com/tangency-labs/solidcraft), with
// no Save dialog and no drag from the Downloads folder.
//
// SolidCraft's desktop app has a control channel (its
// docs/control-protocol.md): a TCP socket on 127.0.0.1 that takes one JSON
// request per line and answers with one JSON line. It is how its own MCP
// server drives the window. Two files in its per-user data folder say how
// to reach it, both readable by the user only:
//   control/current.port   the port of the most recently started window
//   control/<port>.token   that launch's token, one line of hex
// The first request on a connection must carry the token; SolidCraft closes
// a connection that sends nothing within five seconds, so the socket is
// opened only once the request is ready to write.
//
// The model is written as a temporary file first (the channel takes paths,
// not bytes), in a directory per send as slicer.cjs does and for the same
// reasons: SolidCraft names the component it makes after the file's
// basename, and a second send must not overwrite a file the first is still
// being read from. `file.insert_mesh` then puts it into the active design
// as a new component, one mesh body per object in the 3MF. No `allow_paths`
// is sent with it: that would limit the request to the temporary folder,
// and SolidCraft then refuses to touch a design saved anywhere else.
//
// The channel is another program's: what comes back is checked like any
// input (a reply longer than MAX_REPLY_BYTES is dropped, its error text is
// cut short before it is shown), and every failure is an answer, never a
// throw, so the page always gets a message it can show.
//
// Electron-free so it is unit-tested directly in Node
// (tests/unit/desktop-solidcraft.test.js) against a socket of its own;
// main.cjs supplies tempRoot.

const crypto = require("node:crypto");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { checkSlicerBytes, pruneStaleTempDirs, sanitizeSlicerFilename } = require("./slicer.cjs");

const TEMP_FOLDER = "connector-foundry-solidcraft";
// SolidCraft's default port, tried when there is no discovery file (a
// version from before it wrote one).
const DEFAULT_PORT = 27878;
// SolidCraft answers a request its window has not finished within 60 s
// with a "still running" line; a little longer here, so that answer is the
// one the user sees and not this side's timeout.
const REPLY_TIMEOUT_MS = 65_000;
const CONNECT_TIMEOUT_MS = 3_000;
// An insert's reply is a few hundred bytes (the new component's id and
// name); 1 MiB is far more than any reply this sends for.
const MAX_REPLY_BYTES = 1024 * 1024;
const MAX_ERROR_CHARS = 300;

const NOT_RUNNING =
  "Couldn't reach SolidCraft. Start the SolidCraft desktop app and turn on Preferences > Assistant > " +
  '"Let AI agents connect", then try again.';

/**
 * The folders SolidCraft may keep its control files in on `platform`, most
 * specific first.
 * @param {{ platform?: NodeJS.Platform, env?: NodeJS.ProcessEnv, homedir?: string }} [options]
 * @returns {string[]}
 */
function controlDirs({ platform = process.platform, env = process.env, homedir = os.homedir() } = {}) {
  const dirs = [];
  if (env.SOLIDCRAFT_CONTROL_DIR) dirs.push(env.SOLIDCRAFT_CONTROL_DIR);
  if (platform === "darwin") {
    // path.posix and path.win32 by the platform asked about, so the answer
    // is the same wherever this runs (the unit tests ask from each).
    if (homedir)
      dirs.push(path.posix.join(homedir, "Library", "Application Support", "SolidCraft", "control"));
  } else if (platform === "win32") {
    if (env.LOCALAPPDATA) dirs.push(path.win32.join(env.LOCALAPPDATA, "SolidCraft", "control"));
  } else {
    const data = env.XDG_DATA_HOME || (homedir ? path.posix.join(homedir, ".local", "share") : "");
    if (data) dirs.push(path.posix.join(data, "solidcraft", "control"));
  }
  return dirs;
}

function readLine(file) {
  try {
    // Both files are one short line; anything longer is not what
    // SolidCraft wrote.
    if (fs.statSync(file).size > 4096) return null;
    return fs.readFileSync(file, "utf8").trim();
  } catch {
    return null;
  }
}

/**
 * Where a running SolidCraft listens and the token it wants, read from its
 * control folder, or null when there is none to find.
 * @param {{ dirs?: string[] }} [options]
 * @returns {{ port: number, token: string } | null}
 */
function findSolidCraft({ dirs = controlDirs() } = {}) {
  for (const dir of dirs) {
    const written = readLine(path.join(dir, "current.port"));
    const port = written && /^\d{1,5}$/.test(written) ? Number(written) : DEFAULT_PORT;
    if (port < 1 || port > 65535) continue;
    const token = readLine(path.join(dir, `${port}.token`));
    if (token && /^[0-9a-f]{32,128}$/i.test(token)) return { port, token };
  }
  return null;
}

/**
 * Sends one request to SolidCraft's control channel and resolves to its
 * reply's `result`. Rejects with an Error whose message can be shown; its
 * `code` is "unreachable" when nothing answered at that port.
 * @param {{
 *   port: number,
 *   token: string,
 *   method: string,
 *   params: object,
 *   host?: string,
 *   timeoutMs?: number,
 *   connectTimeoutMs?: number,
 * }} options
 * @returns {Promise<unknown>}
 */
function controlRequest({
  port,
  token,
  method,
  params,
  host = "127.0.0.1",
  timeoutMs = REPLY_TIMEOUT_MS,
  connectTimeoutMs = CONNECT_TIMEOUT_MS,
}) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    let received = "";
    let settled = false;
    let timer = setTimeout(() => fail("unreachable", NOT_RUNNING), connectTimeoutMs);

    function finish(settle, value) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      settle(value);
    }
    function fail(code, message) {
      finish(reject, Object.assign(new Error(message), { code }));
    }

    socket.setEncoding("utf8");
    socket.once("connect", () => {
      clearTimeout(timer);
      timer = setTimeout(
        () =>
          fail("timeout", "SolidCraft didn't answer in time. Check its window: the model may still arrive."),
        timeoutMs,
      );
      socket.write(`${JSON.stringify({ id: 1, method, params, token })}\n`);
    });
    socket.on("data", (chunk) => {
      received += chunk;
      if (received.length > MAX_REPLY_BYTES)
        return fail("protocol", "SolidCraft sent an answer that is too long.");
      // Nothing is subscribed to on this connection, so the first full line
      // is the reply (or a refusal, which has no id).
      const end = received.indexOf("\n");
      if (end < 0) return;
      let reply;
      try {
        reply = JSON.parse(received.slice(0, end));
      } catch {
        return fail("protocol", "SolidCraft sent an answer that couldn't be read.");
      }
      if (reply && typeof reply === "object" && reply.ok === true) return finish(resolve, reply.result);
      const error =
        typeof reply?.error === "string" ? reply.error.slice(0, MAX_ERROR_CHARS) : "no reason given";
      if (/^unauthorized/i.test(error)) {
        return fail("unauthorized", "SolidCraft refused the connection. Restart SolidCraft and try again.");
      }
      fail("refused", `SolidCraft couldn't insert the model: ${error}`);
    });
    socket.once("error", (err) => {
      const down = ["ECONNREFUSED", "ECONNRESET", "EHOSTUNREACH", "ETIMEDOUT"].includes(String(err?.code));
      fail(
        down ? "unreachable" : "socket",
        down ? NOT_RUNNING : `Couldn't talk to SolidCraft: ${err.message}`,
      );
    });
    socket.once("close", () => fail("unreachable", NOT_RUNNING));
  });
}

/**
 * Writes `bytes` to a fresh temporary directory under `filename` and has
 * the running SolidCraft insert it into its active design. Resolves to
 * `{ ok: true, path, component? }` or `{ ok: false, error }` — never
 * rejects, so the renderer always receives a structured answer over IPC.
 * @param {{
 *   bytes: unknown,
 *   filename: unknown,
 *   tempRoot?: string,
 *   find?: () => { port: number, token: string } | null,
 *   request?: typeof controlRequest,
 *   now?: number,
 * }} options
 * @returns {Promise<{ ok: true, path: string, component?: string } | { ok: false, error: string }>}
 */
async function sendModelToSolidCraft({
  bytes,
  filename,
  tempRoot = os.tmpdir(),
  find = findSolidCraft,
  request = controlRequest,
  now = Date.now(),
}) {
  let safeName;
  let buffer;
  try {
    safeName = sanitizeSlicerFilename(filename);
    buffer = checkSlicerBytes(bytes);
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err) };
  }

  // Before anything is written: with no SolidCraft to read it, a temporary
  // file would only wait for the sweep.
  const target = find();
  if (!target) return { ok: false, error: NOT_RUNNING };

  const baseDir = path.join(tempRoot, TEMP_FOLDER);
  pruneStaleTempDirs(baseDir, now);
  const runDir = path.join(baseDir, `${now}-${crypto.randomBytes(4).toString("hex")}`);
  const filePath = path.join(runDir, safeName);
  try {
    fs.mkdirSync(runDir, { recursive: true });
    fs.writeFileSync(filePath, buffer);
  } catch (err) {
    return { ok: false, error: `Couldn't write the temporary model file: ${err.message}` };
  }

  try {
    const result = await request({
      ...target,
      method: "engine.execute",
      params: { command: "file.insert_mesh", params: { path: filePath } },
    });
    const component = /** @type {any} */ (result)?.component_name;
    return {
      ok: true,
      path: filePath,
      ...(typeof component === "string" && component ? { component: component.slice(0, 120) } : {}),
    };
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err) };
  }
}

module.exports = {
  DEFAULT_PORT,
  MAX_REPLY_BYTES,
  NOT_RUNNING,
  TEMP_FOLDER,
  controlDirs,
  controlRequest,
  findSolidCraft,
  sendModelToSolidCraft,
};
