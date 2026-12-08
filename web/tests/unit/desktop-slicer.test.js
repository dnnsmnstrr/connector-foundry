import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  MAX_SLICER_BYTES,
  STALE_TEMP_MS,
  TEMP_FOLDER,
  checkSlicerBytes,
  findInstalledSlicer,
  listInstalledSlicers,
  openModelInSlicer,
  pruneStaleTempDirs,
  sanitizeSlicerFilename,
} = require("../../desktop/slicer.cjs");

test("sanitizeSlicerFilename keeps a clean .3mf or .stl basename and refuses other extensions", () => {
  assert.equal(sanitizeSlicerFilename("gridfinity_bin.3mf"), "gridfinity_bin.3mf");
  assert.equal(sanitizeSlicerFilename("Flat-plate_holes.STL"), "Flat-plate_holes.stl");
  assert.equal(sanitizeSlicerFilename("../nested/dir/bench:part?.3mf"), "bench-part.3mf");
  assert.equal(sanitizeSlicerFilename("C:\\Users\\me\\Downloads\\part.stl"), "part.stl");
  assert.equal(sanitizeSlicerFilename("....3mf"), "model.3mf");

  for (const bad of ["", "   ", null, 42, "part.scad", "part.exe", "part", ".3mf"]) {
    assert.throws(() => sanitizeSlicerFilename(bad));
  }
});

test("checkSlicerBytes accepts Buffer, Uint8Array and ArrayBuffer and rejects empty or oversized payloads", () => {
  const bytes = new Uint8Array([1, 2, 3, 4]);
  assert.deepEqual([...checkSlicerBytes(bytes)], [1, 2, 3, 4]);
  assert.deepEqual([...checkSlicerBytes(bytes.buffer)], [1, 2, 3, 4]);
  assert.deepEqual([...checkSlicerBytes(Buffer.from([9, 8]))], [9, 8]);

  assert.throws(() => checkSlicerBytes(new Uint8Array(0)), /no model geometry/);
  assert.throws(() => checkSlicerBytes(null), /no model geometry/);
  assert.throws(() => checkSlicerBytes({ byteLength: MAX_SLICER_BYTES + 1 }), /no model geometry/);
});

test("findInstalledSlicer checks standard macOS, Windows and Linux locations in priority order", () => {
  // The macOS lookup writes its paths with "/" wherever it runs
  // (path.posix, as the Windows one uses path.win32), so the expected path
  // is written out; the Linux case below joins with the host's separator,
  // as its lookup does.
  const macApp = "/Users/alice/Applications/PrusaSlicer.app";
  const macFound = findInstalledSlicer({
    platform: "darwin",
    homedir: "/Users/alice",
    existsSync: (p) => p === macApp,
  });
  assert.deepEqual(macFound, { id: "prusaslicer", name: "PrusaSlicer", target: macApp, kind: "mac-app" });

  const winFound = findInstalledSlicer({
    platform: "win32",
    env: {
      ProgramFiles: "C:\\Program Files",
      LOCALAPPDATA: "C:\\Users\\alice\\AppData\\Local",
    },
    existsSync: (p) => p === "C:\\Users\\alice\\AppData\\Local\\Programs\\OrcaSlicer\\orca-slicer.exe",
  });
  assert.deepEqual(winFound, {
    id: "orcaslicer",
    name: "OrcaSlicer",
    target: "C:\\Users\\alice\\AppData\\Local\\Programs\\OrcaSlicer\\orca-slicer.exe",
    kind: "binary",
  });

  const linuxFound = findInstalledSlicer({
    platform: "linux",
    env: { PATH: `/usr/local/bin${path.delimiter}/usr/bin` },
    existsSync: (p) => p === path.join("/usr/bin", "bambu-studio"),
  });
  assert.deepEqual(linuxFound, {
    id: "bambu-studio",
    name: "Bambu Studio",
    target: path.join("/usr/bin", "bambu-studio"),
    kind: "binary",
  });

  assert.equal(
    findInstalledSlicer({
      platform: "darwin",
      homedir: "/Users/alice",
      existsSync: () => false,
    }),
    null,
  );
});

test("listInstalledSlicers lists every installed slicer once, in the tables' order", () => {
  // PrusaSlicer in both of its macOS places is one entry, at the first of them.
  const macApps = new Set([
    "/Applications/UltiMaker Cura.app",
    "/Applications/Original Prusa Drivers/PrusaSlicer.app",
    "/Users/alice/Applications/PrusaSlicer.app",
    "/Applications/OrcaSlicer.app",
  ]);
  assert.deepEqual(
    listInstalledSlicers({ platform: "darwin", homedir: "/Users/alice", existsSync: (p) => macApps.has(p) }),
    [
      { id: "orcaslicer", name: "OrcaSlicer", target: "/Applications/OrcaSlicer.app", kind: "mac-app" },
      {
        id: "prusaslicer",
        name: "PrusaSlicer",
        target: "/Users/alice/Applications/PrusaSlicer.app",
        kind: "mac-app",
      },
      { id: "cura", name: "UltiMaker Cura", target: "/Applications/UltiMaker Cura.app", kind: "mac-app" },
    ],
  );

  const winFound = listInstalledSlicers({
    platform: "win32",
    env: { ProgramFiles: "C:\\Program Files" },
    existsSync: (p) => p.endsWith("prusa-slicer.exe") || p.endsWith("UltiMaker-Cura.exe"),
  });
  assert.deepEqual(
    winFound.map((s) => [s.id, s.target]),
    [
      ["prusaslicer", "C:\\Program Files\\Prusa3D\\PrusaSlicer\\prusa-slicer.exe"],
      ["cura", "C:\\Program Files\\UltiMaker Cura\\UltiMaker-Cura.exe"],
    ],
  );

  const linuxFound = listInstalledSlicers({
    platform: "linux",
    env: { PATH: `/usr/local/bin${path.delimiter}/usr/bin` },
    existsSync: (p) => path.basename(p) === "cura" || p === path.join("/usr/bin", "orca-slicer"),
  });
  assert.deepEqual(
    linuxFound.map((s) => [s.id, s.target]),
    [
      ["orcaslicer", path.join("/usr/bin", "orca-slicer")],
      ["cura", path.join("/usr/local/bin", "cura")],
    ],
  );

  assert.deepEqual(listInstalledSlicers({ platform: "darwin", homedir: "", existsSync: () => false }), []);
  assert.deepEqual(listInstalledSlicers({ platform: "linux", env: {}, existsSync: () => true }), []);
});

test("openModelInSlicer writes the model into a fresh temp directory, prunes stale ones, and opens it", async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-slicer-test-"));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));

  const baseDir = path.join(tempRoot, TEMP_FOLDER);
  const staleDir = path.join(baseDir, "old-run");
  const recentDir = path.join(baseDir, "recent-run");
  fs.mkdirSync(staleDir, { recursive: true });
  fs.mkdirSync(recentDir, { recursive: true });
  const now = 2_000_000_000_000;
  const oldTime = new Date(now - STALE_TEMP_MS - 10_000);
  const recentTime = new Date(now - 5_000);
  fs.utimesSync(staleDir, oldTime, oldTime);
  fs.utimesSync(recentDir, recentTime, recentTime);

  const opened = [];
  const result = await openModelInSlicer({
    bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04]),
    filename: "gridfinity_bin.3mf",
    tempRoot,
    now,
    openPath: async (filePath) => {
      opened.push(filePath);
      return "";
    },
  });

  assert.equal(result.ok, true);
  assert.equal(opened.length, 1);
  assert.equal(path.basename(result.path), "gridfinity_bin.3mf");
  assert.deepEqual([...fs.readFileSync(result.path)], [0x50, 0x4b, 0x03, 0x04]);
  assert.equal(fs.existsSync(staleDir), false, "stale temp directory was pruned");
  assert.equal(fs.existsSync(recentDir), true, "recent temp directory was kept");
});

const ORCA = {
  id: "orcaslicer",
  name: "OrcaSlicer",
  target: "/Applications/OrcaSlicer.app",
  kind: "mac-app",
};
const PRUSA = {
  id: "prusaslicer",
  name: "PrusaSlicer",
  target: "/Applications/PrusaSlicer.app",
  kind: "mac-app",
};

test("openModelInSlicer opens the chosen slicer rather than the system's, while it is installed", async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-slicer-chosen-"));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));

  /** One open with `slicer` chosen: what it answered, and who was handed the file. */
  async function openWith(slicer, { installed = [ORCA, PRUSA], launchFails = [] } = {}) {
    const calls = [];
    const result = await openModelInSlicer({
      bytes: new Uint8Array([1, 2, 3]),
      filename: "desk.3mf",
      slicer,
      tempRoot,
      openPath: async () => {
        calls.push("system");
        return "";
      },
      listSlicers: () => installed,
      launchSlicer: async (found, filePath) => {
        calls.push(found.id);
        assert.equal(path.basename(filePath), "desk.3mf");
        if (launchFails.includes(found.id)) throw new Error("spawn failed");
      },
    });
    return { result, calls };
  }

  // The second in the list, so this is the choice and not the fallback's first.
  const chosen = await openWith("prusaslicer");
  assert.deepEqual(chosen.calls, ["prusaslicer"]);
  assert.equal(chosen.result.ok, true);
  assert.equal(chosen.result.slicer, "PrusaSlicer");
  assert.deepEqual([...fs.readFileSync(chosen.result.path)], [1, 2, 3]);

  // Not installed (any more, or a choice from another computer): the system's own, unnamed.
  const gone = await openWith("prusaslicer", { installed: [ORCA] });
  assert.deepEqual(gone.calls, ["system"]);
  assert.deepEqual(Object.keys(gone.result).sort(), ["ok", "path"]);

  // What the page sends is unchecked: only an installed slicer's id picks one.
  for (const bad of [
    undefined,
    null,
    "",
    "system",
    "/Applications/PrusaSlicer.app",
    7,
    ["prusaslicer"],
    PRUSA,
  ]) {
    assert.deepEqual((await openWith(bad)).calls, ["system"], JSON.stringify(bad));
  }

  // It would not start: the system's own handler takes the file.
  const failed = await openWith("prusaslicer", { launchFails: ["prusaslicer"] });
  assert.deepEqual(failed.calls, ["prusaslicer", "system"]);
  assert.equal(failed.result.ok, true);
});

test("openModelInSlicer does not try a chosen slicer twice when nothing else opens the file", async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-slicer-chosen-fails-"));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));

  const launched = [];
  const result = await openModelInSlicer({
    bytes: new Uint8Array([1, 2, 3]),
    filename: "desk.3mf",
    slicer: "orcaslicer",
    tempRoot,
    openPath: async () => "No application is associated",
    listSlicers: () => [ORCA, PRUSA],
    launchSlicer: async (found) => {
      launched.push(found.id);
      if (found.id === "orcaslicer") throw new Error("spawn failed");
    },
  });
  assert.deepEqual(launched, ["orcaslicer", "prusaslicer"]);
  assert.equal(result.slicer, "PrusaSlicer");
});

test("openModelInSlicer falls back to an installed slicer when the OS has no default handler", async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "cf-slicer-fallback-"));
  t.after(() => fs.rmSync(tempRoot, { recursive: true, force: true }));

  const launched = [];
  const fallback = await openModelInSlicer({
    bytes: new Uint8Array([1, 2, 3]),
    filename: "desk.3mf",
    tempRoot,
    openPath: async () => "No application is associated with the specified file",
    listSlicers: () => [ORCA, PRUSA],
    launchSlicer: async (slicer, filePath) => {
      launched.push({ slicer, filePath });
    },
  });

  assert.equal(fallback.ok, true);
  assert.equal(fallback.slicer, "OrcaSlicer");
  assert.equal(launched.length, 1);
  assert.equal(path.basename(launched[0].filePath), "desk.3mf");

  // Neither a default association nor an installed slicer: returns a structured error.
  const none = await openModelInSlicer({
    bytes: new Uint8Array([1, 2, 3]),
    filename: "desk.3mf",
    tempRoot,
    openPath: async () => "No application is associated",
    listSlicers: () => [],
  });
  assert.equal(none.ok, false);
  assert.match(none.error, /Install PrusaSlicer, OrcaSlicer, Bambu Studio or Cura/);

  // Bad filename or empty bytes: returns { ok: false, error } without writing anything.
  const bad = await openModelInSlicer({
    bytes: new Uint8Array(0),
    filename: "desk.3mf",
    tempRoot,
    openPath: async () => "",
  });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /no model geometry/);

  // pruneStaleTempDirs ignores a missing folder.
  pruneStaleTempDirs(path.join(tempRoot, "does-not-exist"), Date.now());
});
