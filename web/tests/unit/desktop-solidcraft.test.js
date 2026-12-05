import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  DEFAULT_PORT,
  MAX_REPLY_BYTES,
  NOT_RUNNING,
  TEMP_FOLDER,
  controlDirs,
  controlRequest,
  findSolidCraft,
  sendModelToSolidCraft,
} = require("../../desktop/solidcraft.cjs");

const TOKEN = "0123456789abcdef".repeat(4);

// A stand-in for SolidCraft's control channel: one JSON line in, whatever
// `answer(request)` returns out (a string is written as it is, null hangs
// up without a word).
async function fakeSolidCraft(t, answer) {
  const requests = [];
  const server = net.createServer((socket) => {
    socket.setEncoding("utf8");
    let received = "";
    socket.on("data", (chunk) => {
      received += chunk;
      const end = received.indexOf("\n");
      if (end < 0) return;
      const request = JSON.parse(received.slice(0, end));
      requests.push(request);
      const reply = answer(request);
      if (reply === null) return socket.destroy();
      socket.write(typeof reply === "string" ? reply : `${JSON.stringify(reply)}\n`);
    });
    socket.on("error", () => {});
  });
  await once(server.listen(0, "127.0.0.1"), "listening");
  t.after(() => server.close());
  return { port: /** @type {net.AddressInfo} */ (server.address()).port, requests };
}

function controlFolder(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf-solidcraft-control-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
  return dir;
}

test("controlDirs names SolidCraft's control folder on each system, a set folder first", () => {
  assert.deepEqual(controlDirs({ platform: "darwin", env: {}, homedir: "/Users/alice" }), [
    "/Users/alice/Library/Application Support/SolidCraft/control",
  ]);
  assert.deepEqual(
    controlDirs({
      platform: "win32",
      env: { LOCALAPPDATA: "C:\\Users\\alice\\AppData\\Local" },
      homedir: "",
    }),
    ["C:\\Users\\alice\\AppData\\Local\\SolidCraft\\control"],
  );
  assert.deepEqual(controlDirs({ platform: "linux", env: {}, homedir: "/home/alice" }), [
    "/home/alice/.local/share/solidcraft/control",
  ]);
  assert.deepEqual(
    controlDirs({
      platform: "linux",
      env: { XDG_DATA_HOME: "/data", SOLIDCRAFT_CONTROL_DIR: "/custom" },
      homedir: "/home/alice",
    }),
    ["/custom", "/data/solidcraft/control"],
  );
  assert.deepEqual(controlDirs({ platform: "win32", env: {}, homedir: "" }), []);
});

test("findSolidCraft reads the port and that port's token, and refuses what SolidCraft would not write", (t) => {
  const good = controlFolder(t, { "current.port": "27880\n", "27880.token": `${TOKEN}\n` });
  assert.deepEqual(findSolidCraft({ dirs: [good] }), { port: 27880, token: TOKEN });

  // No discovery file: the default port's token is tried.
  const old = controlFolder(t, { [`${DEFAULT_PORT}.token`]: TOKEN });
  assert.deepEqual(findSolidCraft({ dirs: [old] }), { port: DEFAULT_PORT, token: TOKEN });

  // A later folder is used when the first has nothing.
  const empty = controlFolder(t, {});
  assert.deepEqual(findSolidCraft({ dirs: [empty, good] }), { port: 27880, token: TOKEN });

  for (const files of [
    {},
    { "current.port": "27880" },
    { "current.port": "0", "0.token": TOKEN },
    { "current.port": "99999", "99999.token": TOKEN },
    { "current.port": "27880", "27880.token": "not hex at all, and long enough to count" },
    { "current.port": "27880", "27880.token": "abc123" },
    { "current.port": "27880", "27880.token": "a".repeat(5000) },
  ]) {
    assert.equal(
      findSolidCraft({ dirs: [controlFolder(t, files)] }),
      null,
      JSON.stringify(Object.keys(files)),
    );
  }
  assert.equal(findSolidCraft({ dirs: [path.join(good, "missing")] }), null);
});

test("controlRequest sends one line with the token and resolves to the reply's result", async (t) => {
  const app = await fakeSolidCraft(t, (request) => ({
    id: request.id,
    ok: true,
    result: { component_name: "bin" },
  }));
  const result = await controlRequest({
    port: app.port,
    token: TOKEN,
    method: "engine.execute",
    params: { command: "file.insert_mesh", params: { path: "/tmp/bin.3mf" } },
  });
  assert.deepEqual(result, { component_name: "bin" });
  assert.deepEqual(app.requests, [
    {
      id: 1,
      method: "engine.execute",
      params: { command: "file.insert_mesh", params: { path: "/tmp/bin.3mf" } },
      token: TOKEN,
    },
  ]);
});

test("controlRequest turns every refusal into a message that can be shown", async (t) => {
  const call = (port, extra = {}) =>
    controlRequest({ port, token: TOKEN, method: "engine.execute", params: {}, ...extra });

  const refused = await fakeSolidCraft(t, () => ({
    ok: false,
    error: `no active design ${"x".repeat(1000)}`,
  }));
  await assert.rejects(call(refused.port), (err) => {
    assert.equal(err.code, "refused");
    assert.match(err.message, /^SolidCraft couldn't insert the model: no active design x+$/);
    assert.ok(err.message.length < 400, "a long reason is cut short");
    return true;
  });

  const stale = await fakeSolidCraft(t, () => ({ ok: false, error: "unauthorized: wrong token" }));
  await assert.rejects(call(stale.port), { code: "unauthorized", message: /Restart SolidCraft/ });

  const garbled = await fakeSolidCraft(t, () => "this is not JSON\n");
  await assert.rejects(call(garbled.port), { code: "protocol" });

  const flood = await fakeSolidCraft(t, () => "x".repeat(MAX_REPLY_BYTES + 10));
  await assert.rejects(call(flood.port), { code: "protocol", message: /too long/ });

  const hangsUp = await fakeSolidCraft(t, () => null);
  await assert.rejects(call(hangsUp.port), { code: "unreachable", message: NOT_RUNNING });

  const silent = await fakeSolidCraft(t, () => "");
  await assert.rejects(call(silent.port, { timeoutMs: 50 }), { code: "timeout" });

  // Nothing listens where a closed server was.
  const gone = net.createServer();
  await once(gone.listen(0, "127.0.0.1"), "listening");
  const { port } = /** @type {net.AddressInfo} */ (gone.address());
  await once(gone.close(), "close");
  await assert.rejects(call(port), { code: "unreachable", message: NOT_RUNNING });
});

test("sendModelToSolidCraft writes the model to a fresh temp directory and has SolidCraft insert that file", async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-solidcraft-test-"));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  let inserted;
  const app = await fakeSolidCraft(t, (request) => {
    // The file is complete by the time SolidCraft is told about it.
    inserted = fs.readFileSync(request.params.params.path);
    return { id: request.id, ok: true, result: { component: 7, component_name: "gridfinity_bin" } };
  });

  const result = await sendModelToSolidCraft({
    bytes: new Uint8Array([1, 2, 3, 4]),
    filename: "../gridfinity_bin.3mf",
    tempRoot,
    find: () => ({ port: app.port, token: TOKEN }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.component, "gridfinity_bin");
  assert.equal(path.basename(result.path), "gridfinity_bin.3mf");
  assert.equal(path.dirname(path.dirname(result.path)), path.join(tempRoot, TEMP_FOLDER));
  assert.deepEqual([...inserted], [1, 2, 3, 4]);
  assert.deepEqual(app.requests[0].params, { command: "file.insert_mesh", params: { path: result.path } });
  assert.equal(app.requests[0].token, TOKEN);
});

test("sendModelToSolidCraft answers with an error, and writes nothing, when it cannot send", async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-solidcraft-none-"));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));
  const bytes = new Uint8Array([1]);

  const none = await sendModelToSolidCraft({ bytes, filename: "part.3mf", tempRoot, find: () => null });
  assert.deepEqual(none, { ok: false, error: NOT_RUNNING });
  assert.equal(fs.existsSync(path.join(tempRoot, TEMP_FOLDER)), false);

  const request = () => assert.fail("nothing is sent for a bad payload");
  const find = () => assert.fail("SolidCraft is not looked for with a bad payload");
  for (const bad of [
    { bytes, filename: "part.step" },
    { bytes, filename: "" },
    { bytes: new Uint8Array(0), filename: "part.3mf" },
    { bytes: "not bytes", filename: "part.3mf" },
  ]) {
    const result = await sendModelToSolidCraft({ ...bad, tempRoot, find, request });
    assert.equal(result.ok, false);
    assert.equal(typeof result.error, "string");
  }

  // SolidCraft's refusal comes back as the answer, not as a throw.
  const refused = await sendModelToSolidCraft({
    bytes,
    filename: "part.3mf",
    tempRoot,
    find: () => ({ port: 1, token: TOKEN }),
    request: async () => {
      throw new Error("SolidCraft couldn't insert the model: no active design");
    },
  });
  assert.deepEqual(refused, { ok: false, error: "SolidCraft couldn't insert the model: no active design" });
});
