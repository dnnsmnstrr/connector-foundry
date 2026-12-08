import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { MODEL_EXTENSIONS, launchFileKind, watchLaunchFiles } from "../../src/lib/launchFiles.js";

const require = createRequire(import.meta.url);
const {
  LAUNCH_EXTENSIONS,
  OPEN_DIALOG,
  isLaunchPath,
  launchPathFromArgv,
  readLaunchFile,
  setupLaunchFiles,
} = require("../../desktop/launch-files.cjs");

// Lets the promises a call started settle.
const tick = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

const APP_URL = "foundry://app/app/";

// The main process as launch-files.cjs sees it: the handler it registers,
// a window whose page may be loading, and what was sent to that page.
function host({ loading = false, open = true } = {}) {
  const sent = [];
  const handlers = {};
  const webContents = { isLoading: () => loading, send: (channel) => sent.push(channel) };
  const state = { window: open ? { webContents } : null, opened: 0 };
  const files = setupLaunchFiles({
    ipcMain: { handle: (channel, listener) => (handlers[channel] = listener) },
    getWindow: () => state.window,
    openWindow: () => {
      state.opened += 1;
      state.window ??= { webContents };
    },
    isAppURL: (url) => url.startsWith("foundry://app/"),
  });
  const take = (sender = webContents, url = APP_URL) =>
    handlers["launch:take"]({ sender, senderFrame: { url } });
  return { files, sent, state, take, webContents };
}

test("the shell and the page agree on what a launch file is", () => {
  for (const extension of LAUNCH_EXTENSIONS) {
    assert.ok(isLaunchPath(`/tmp/model${extension}`), extension);
    assert.notEqual(launchFileKind(`model${extension}`), null, extension);
  }
  for (const extension of MODEL_EXTENSIONS) assert.ok(LAUNCH_EXTENSIONS.includes(extension), extension);
  for (const bad of ["", ".stl", "/tmp/notes.json", "/tmp/model.stl.exe", "/tmp/model", null, 7, {}]) {
    assert.equal(isLaunchPath(bad), false, String(bad));
  }
});

test("a launch's file is its last argument with a model's extension, made absolute", () => {
  const cwd = path.resolve("/work/dir");
  assert.equal(launchPathFromArgv(["app.exe", "bracket.STL"], cwd), path.join(cwd, "bracket.STL"));
  assert.equal(
    launchPathFromArgv(["electron", ".", "--user-data-dir=/p", path.resolve("/models/a.3mf")], cwd),
    path.resolve("/models/a.3mf"),
  );
  assert.equal(launchPathFromArgv(["app", "a.stl", "b.bench.json"], cwd), path.join(cwd, "b.bench.json"));
  // The executable itself, switches and other arguments are never taken.
  assert.equal(launchPathFromArgv(["/apps/viewer.stl"], cwd), null);
  assert.equal(launchPathFromArgv(["app", "--open=x.stl", "-x.stl", ".", "notes.txt"], cwd), null);
  assert.equal(launchPathFromArgv(["app", 5, null, { a: 1 }], cwd), null);
  assert.equal(launchPathFromArgv(undefined, cwd), null);
});

test("a launch file is read with its name; anything else is refused with a reason", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "foundry-launch-"));
  try {
    const model = path.join(directory, "bracket.stl");
    fs.writeFileSync(model, Buffer.from([1, 2, 3]));
    const read = await readLaunchFile(model);
    assert.equal(read.name, "bracket.stl");
    assert.deepEqual([...read.bytes], [1, 2, 3]);

    assert.match((await readLaunchFile(model, { maxBytes: 2 })).error, /too large/);
    assert.match((await readLaunchFile(path.join(directory, "missing.stl"))).error, /couldn't be read/);
    const folder = path.join(directory, "folder.stl");
    fs.mkdirSync(folder);
    assert.match((await readLaunchFile(folder)).error, /not a file/);
    const other = path.join(directory, "secrets.txt");
    fs.writeFileSync(other, "x");
    assert.match((await readLaunchFile(other)).error, /not an STL, STEP, 3MF or bench file/);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("a file waits for the page, is handed over once, and only to the app's own page", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "foundry-launch-"));
  try {
    const model = path.join(directory, "bracket.stl");
    fs.writeFileSync(model, Buffer.from([4, 5]));
    const { files, sent, take, webContents } = host();
    assert.equal(await take(), null, "nothing waits at first");

    files.open(model);
    assert.deepEqual(sent, ["launch:file"], "a loaded page is told");
    assert.equal(await take({ other: true }), null, "another sender gets nothing");
    assert.equal(await take(webContents, "https://example.test/"), null, "nor another page in the window");
    assert.equal(files.pending(), model, "and the file still waits");
    assert.deepEqual([...(await take()).bytes], [4, 5]);
    assert.equal(await take(), null, "taken once");
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("a file opens the window when there is none, and a loading page is left to ask", () => {
  const closed = host({ open: false });
  closed.files.open("/models/a.stl");
  assert.equal(closed.state.opened, 1);
  assert.equal(closed.files.pending(), "/models/a.stl");

  const loading = host({ loading: true });
  loading.files.open("/models/a.stl");
  assert.deepEqual(loading.sent, [], "it takes the file when it starts");

  // Not a launch file: nothing waits and the window is left alone.
  const idle = host();
  for (const bad of [null, "", "/models/readme.txt"]) idle.files.open(bad);
  assert.equal(idle.files.pending(), null);
  assert.equal(idle.state.opened, 0);
  // The latest of two wins.
  idle.files.open("/models/a.stl");
  idle.files.open("/models/b.3mf");
  assert.equal(idle.files.pending(), "/models/b.3mf");
});

test("in the desktop app the page takes the waiting file at once, and each later one", async () => {
  const seen = [];
  const problems = [];
  const queue = [{ name: "first.stl", bytes: new Uint8Array([1]) }];
  let notify = null;
  const win = {
    // The browser's own queue is not used beside the shell's.
    launchQueue: { setConsumer: () => assert.fail("the launch queue is not consulted") },
    foundryDesktop: {
      launchFiles: {
        take: async () => queue.shift() ?? null,
        onFile: (listener) => (notify = listener),
      },
    },
  };
  watchLaunchFiles(
    (file) => seen.push(file.name),
    win,
    (message) => problems.push(message),
  );
  await tick();
  assert.deepEqual(seen, ["first.stl"]);

  queue.push(
    { error: '"big.stl" is too large to open.' },
    { name: 7, bytes: "x" },
    { name: "second.3mf", bytes: new Uint8Array([2]) },
  );
  for (let i = 0; i < 4; i++) {
    notify();
    await tick();
  }
  assert.deepEqual(seen, ["first.stl", "second.3mf"]);
  assert.deepEqual(problems, ['"big.stl" is too large to open.']);
});

test("an older shell without launch files, or a take that fails, opens nothing", async () => {
  watchLaunchFiles(() => assert.fail("called"), { foundryDesktop: {} });
  watchLaunchFiles(() => assert.fail("called"), {
    foundryDesktop: {
      launchFiles: {
        take: async () => {
          throw new Error("closing");
        },
      },
    },
  });
  await tick();
});

// Electron's dialog as choose() uses it: what the user picked, and what it was asked and told.
function fakeDialog(result) {
  const asked = [];
  const told = [];
  return {
    asked,
    told,
    showOpenDialog: async (...args) => {
      asked.push(args);
      return result;
    },
    showMessageBox: async (options) => {
      told.push(options);
      return { response: 0 };
    },
  };
}

test("File > Open… asks with the system's dialog and opens what was chosen as a launch's file", async () => {
  // Every type the page imports can be picked; a bench file by its last extension.
  const offered = OPEN_DIALOG.filters.flatMap((filter) =>
    filter.extensions.map((extension) => `.${extension}`),
  );
  for (const extension of LAUNCH_EXTENSIONS) {
    assert.ok(offered.includes(`.${extension.split(".").at(-1)}`), extension);
  }
  assert.deepEqual(OPEN_DIALOG.properties, ["openFile"]);

  const { files, sent, state } = host();
  const model = path.resolve("/models/bracket.stl");
  const dialog = fakeDialog({ canceled: false, filePaths: [model] });
  await files.choose(dialog);
  // A sheet on the window that is open.
  assert.deepEqual(dialog.asked, [[state.window, OPEN_DIALOG]]);
  assert.equal(files.pending(), model);
  assert.deepEqual(sent, ["launch:file"]);
  assert.deepEqual(dialog.told, []);
});

test("File > Open… with no window open asks without one, then opens a window for the file", async () => {
  const { files, state } = host({ open: false });
  const bench = path.resolve("/benches/shelf.bench.json");
  const dialog = fakeDialog({ canceled: false, filePaths: [bench] });
  await files.choose(dialog);
  assert.deepEqual(dialog.asked, [[OPEN_DIALOG]]);
  assert.equal(files.pending(), bench);
  assert.equal(state.opened, 1);
});

test("File > Open… cancelled opens nothing; a file of another kind is refused by name", async () => {
  const { files, sent, state } = host();
  for (const result of [
    { canceled: true, filePaths: [] },
    { canceled: false, filePaths: [] },
    { canceled: false },
  ]) {
    await files.choose(fakeDialog(result));
  }
  assert.equal(files.pending(), null);

  // The filter lets every .json through: one that is no bench file is not opened.
  const dialog = fakeDialog({ canceled: false, filePaths: [path.resolve("/tmp/package.json")] });
  await files.choose(dialog);
  assert.equal(files.pending(), null);
  assert.deepEqual(sent, []);
  assert.equal(state.opened, 0);
  assert.deepEqual(dialog.told, [
    { type: "warning", message: '"package.json" is not an STL, STEP, 3MF or bench file.' },
  ]);
});
