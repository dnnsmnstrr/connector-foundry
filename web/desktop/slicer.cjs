// Opening a rendered model straight in a desktop slicer, with no Save
// dialog and no trip through the Downloads folder.
//
// Each open writes the model under its own human-readable filename inside a
// fresh directory under <temp>/connector-foundry-slicer/<stamp>-<rand>/:
// slicers name the project and plate after the file's basename, and a directory
// per open means a second open of the same part cannot overwrite the first
// while a slow-starting slicer is still reading it. Directories older than a
// day are swept up on the next open.
//
// Which program gets the file: the slicer the user picked in Settings, when
// the page names one and it is still installed. Otherwise the operating
// system's registered handler for the file (Electron's shell.openPath(), which
// resolves to "" when the file was handed over, or an error string when no
// program claims the extension), and when the system has no handler
// associated with .3mf/.stl yet, the first known slicer found in the
// platform's standard install locations.
//
// The page picks by id, from the list of what is installed
// (listInstalledSlicers()); it never names a path, so a choice that reached
// it from a shared settings file can only start a program from the tables
// below.
//
// Electron-free so it is unit-tested directly in Node
// (tests/unit/desktop-slicer.test.js); main.cjs supplies tempRoot and
// shell.openPath.

const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const TEMP_FOLDER = "connector-foundry-slicer";
const MAX_SLICER_BYTES = 256 * 1024 * 1024;
const STALE_TEMP_MS = 24 * 60 * 60 * 1000;
const SLICER_EXTENSIONS = Object.freeze([".3mf", ".stl"]);
const UNSAFE_CHARS = /[/\\:*?"<>|\p{Cc}]+/gu;

// Known desktop slicers, in the order Settings lists them and in which they
// are tried when the OS has no default handler associated with .3mf or .stl
// yet. `id` is what the page stores as the user's choice: the same on every
// platform, so a choice survives a settings file moved to another computer.
// Two rows with one id are two places the same slicer installs to.
const MAC_SLICERS = Object.freeze([
  { id: "orcaslicer", name: "OrcaSlicer", rel: "OrcaSlicer.app" },
  { id: "bambu-studio", name: "Bambu Studio", rel: "BambuStudio.app" },
  { id: "prusaslicer", name: "PrusaSlicer", rel: "PrusaSlicer.app" },
  {
    id: "prusaslicer",
    name: "PrusaSlicer",
    rel: path.posix.join("Original Prusa Drivers", "PrusaSlicer.app"),
  },
  { id: "superslicer", name: "SuperSlicer", rel: "SuperSlicer.app" },
  { id: "cura", name: "UltiMaker Cura", rel: "UltiMaker-Cura.app" },
  { id: "cura", name: "UltiMaker Cura", rel: "UltiMaker Cura.app" },
  { id: "elegooslicer", name: "ElegooSlicer", rel: "ElegooSlicer.app" },
  { id: "creality-print", name: "Creality Print", rel: "Creality Print.app" },
  { id: "anycubic-slicer-next", name: "AnycubicSlicerNext", rel: "AnycubicSlicerNext.app" },
]);

const WINDOWS_SLICERS = Object.freeze([
  { id: "orcaslicer", name: "OrcaSlicer", rel: path.win32.join("OrcaSlicer", "orca-slicer.exe") },
  { id: "bambu-studio", name: "Bambu Studio", rel: path.win32.join("Bambu Studio", "bambu-studio.exe") },
  {
    id: "prusaslicer",
    name: "PrusaSlicer",
    rel: path.win32.join("Prusa3D", "PrusaSlicer", "prusa-slicer.exe"),
  },
  { id: "superslicer", name: "SuperSlicer", rel: path.win32.join("SuperSlicer", "superslicer.exe") },
  { id: "cura", name: "UltiMaker Cura", rel: path.win32.join("UltiMaker Cura", "UltiMaker-Cura.exe") },
]);

const LINUX_SLICERS = Object.freeze([
  { id: "orcaslicer", name: "OrcaSlicer", bin: "orca-slicer" },
  { id: "bambu-studio", name: "Bambu Studio", bin: "bambu-studio" },
  { id: "prusaslicer", name: "PrusaSlicer", bin: "prusa-slicer" },
  { id: "superslicer", name: "SuperSlicer", bin: "superslicer" },
  { id: "cura", name: "UltiMaker Cura", bin: "cura" },
]);

/**
 * Checks and cleans a model filename so it is safe to write inside a temp
 * directory and ends in .3mf or .stl.
 * @param {unknown} filename
 * @returns {string}
 */
function sanitizeSlicerFilename(filename) {
  if (typeof filename !== "string" || !filename.trim()) {
    throw new Error("A model filename (.3mf or .stl) is required.");
  }
  const base = path.posix.basename(filename.trim().replace(/\\/g, "/"));
  const dot = base.lastIndexOf(".");
  const ext = dot > 0 ? base.slice(dot).toLowerCase() : "";
  if (!SLICER_EXTENSIONS.includes(ext)) {
    throw new Error("Only .3mf and .stl files can be opened in a slicer.");
  }
  const rawStem = base
    .slice(0, dot)
    .replace(UNSAFE_CHARS, "-")
    .replace(/^[.\s-]+|[.\s-]+$/g, "");
  const stem = (rawStem || "model").slice(0, 120);
  return `${stem}${ext}`;
}

/**
 * Checks the model payload and returns a Buffer over it.
 * @param {unknown} bytes
 * @returns {Buffer}
 */
function checkSlicerBytes(bytes) {
  let buf = null;
  if (Buffer.isBuffer(bytes)) {
    buf = bytes;
  } else if (bytes instanceof ArrayBuffer) {
    buf = Buffer.from(bytes);
  } else if (ArrayBuffer.isView(bytes)) {
    buf = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  if (!buf || buf.byteLength === 0) {
    throw new Error("There is no model geometry to open.");
  }
  if (buf.byteLength > MAX_SLICER_BYTES) {
    throw new Error("The model is too large to hand over to the slicer.");
  }
  return buf;
}

/**
 * An installed slicer: its id and name from the tables above, and what to start.
 * @typedef {{ id: string, name: string, target: string, kind: "mac-app" | "binary" }} InstalledSlicer
 */
/**
 * Where to look for slicers; the defaults are this computer's.
 * @typedef {{
 *   platform?: NodeJS.Platform,
 *   env?: NodeJS.ProcessEnv,
 *   homedir?: string,
 *   existsSync?: (p: string) => boolean,
 * }} SlicerLookup
 */

/**
 * Every known desktop slicer installed in a standard location on `platform`,
 * in the tables' order, each once: the first place it is found in.
 * @param {SlicerLookup} [options]
 * @returns {InstalledSlicer[]}
 */
function listInstalledSlicers({
  platform = process.platform,
  env = process.env,
  homedir = os.homedir(),
  existsSync = fs.existsSync,
} = {}) {
  /** @type {InstalledSlicer[]} */
  const found = [];
  /**
   * @param {{ id: string, name: string }[]} slicers
   * @param {(slicer: any) => string[]} places where one may be, likeliest first
   * @param {"mac-app" | "binary"} kind
   */
  const look = (slicers, places, kind) => {
    for (const slicer of slicers) {
      if (found.some((f) => f.id === slicer.id)) continue;
      const target = places(slicer).find((candidate) => existsSync(candidate));
      if (target) found.push({ id: slicer.id, name: slicer.name, target, kind });
    }
  };
  if (platform === "darwin") {
    // The paths of the platform asked about, not of the one this runs on
    // (the Windows branch does the same): the unit tests ask about every
    // platform from each, and on Windows path.join() wrote these with
    // backslashes.
    const roots = ["/Applications", homedir ? path.posix.join(homedir, "Applications") : null].filter(
      Boolean,
    );
    look(MAC_SLICERS, ({ rel }) => roots.map((root) => path.posix.join(root, rel)), "mac-app");
  } else if (platform === "win32") {
    const roots = [
      env.ProgramFiles,
      env.LOCALAPPDATA ? path.win32.join(env.LOCALAPPDATA, "Programs") : null,
      env["ProgramFiles(x86)"],
    ].filter(Boolean);
    look(WINDOWS_SLICERS, ({ rel }) => roots.map((root) => path.win32.join(root, rel)), "binary");
  } else {
    const pathDirs = (env.PATH ?? "").split(path.delimiter).filter(Boolean);
    look(LINUX_SLICERS, ({ bin }) => pathDirs.map((dir) => path.join(dir, bin)), "binary");
  }
  return found;
}

/**
 * Finds the first installed desktop slicer in standard locations on `platform`.
 * @param {SlicerLookup} [options]
 * @returns {InstalledSlicer | null}
 */
function findInstalledSlicer(options) {
  return listInstalledSlicers(options)[0] ?? null;
}

/**
 * Launches a found slicer with `filePath`.
 * @param {InstalledSlicer} slicer
 * @param {string} filePath
 * @returns {Promise<void>}
 */
function launchInstalledSlicer(slicer, filePath) {
  return new Promise((resolve, reject) => {
    const command = slicer.kind === "mac-app" ? "open" : slicer.target;
    const args = slicer.kind === "mac-app" ? ["-a", slicer.target, filePath] : [filePath];
    const child = spawn(command, args, { detached: true, stdio: "ignore", windowsHide: false });
    child.once("error", reject);
    child.once("spawn", () => {
      child.unref();
      resolve();
    });
  });
}

/**
 * Removes temp directories under `root` older than `STALE_TEMP_MS`.
 * Best-effort: a locked file on Windows or a missing directory is ignored.
 * @param {string} root
 * @param {number} now
 */
function pruneStaleTempDirs(root, now) {
  let entries;
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = path.join(root, entry.name);
    try {
      const stat = fs.statSync(dir);
      if (now - stat.mtimeMs >= STALE_TEMP_MS) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    } catch {
      /* Still open in a slicer, or already gone. */
    }
  }
}

/**
 * Writes `bytes` to a fresh temporary directory under `filename` and hands it
 * to the user's slicer. Resolves to `{ ok: true, path, slicer? }` or
 * `{ ok: false, error }` — never rejects, so the renderer always receives a
 * structured answer over IPC.
 *
 * `slicer` is the id of the one the user picked in Settings, from the page
 * and so unchecked: anything that is not the id of an installed slicer
 * (none picked, one since removed, a made-up value) means the system's own
 * handler, as does a picked slicer that will not start.
 * @param {{
 *   bytes: unknown,
 *   filename: unknown,
 *   slicer?: unknown,
 *   tempRoot?: string,
 *   openPath: (filePath: string) => Promise<string>,
 *   listSlicers?: () => InstalledSlicer[],
 *   launchSlicer?: (slicer: InstalledSlicer, filePath: string) => Promise<void>,
 *   now?: number,
 * }} options
 * @returns {Promise<{ ok: true, path: string, slicer?: string } | { ok: false, error: string }>}
 */
async function openModelInSlicer({
  bytes,
  filename,
  slicer,
  tempRoot = os.tmpdir(),
  openPath,
  listSlicers = listInstalledSlicers,
  launchSlicer = launchInstalledSlicer,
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

  // Looked up once per open, and only when needed: the user may have
  // installed or removed a slicer since the last one.
  let installed = null;
  const slicers = () => (installed ??= listSlicers());

  const chosen = typeof slicer === "string" ? slicers().find((s) => s.id === slicer) : undefined;
  if (chosen) {
    try {
      await launchSlicer(chosen, filePath);
      return { ok: true, path: filePath, slicer: chosen.name };
    } catch {
      /* It would not start: the system's own handler is the next best. */
    }
  }

  let openError = "";
  try {
    openError = (await openPath(filePath)) || "";
  } catch (err) {
    openError = String(err?.message ?? err);
  }
  if (!openError) {
    return { ok: true, path: filePath };
  }

  // Not the chosen one again: it has just failed to start.
  const fallback = slicers().find((s) => s !== chosen);
  if (fallback) {
    try {
      await launchSlicer(fallback, filePath);
      return { ok: true, path: filePath, slicer: fallback.name };
    } catch {
      /* Fall through to the user-facing error below. */
    }
  }

  return {
    ok: false,
    error:
      "Couldn't open a slicer. Install PrusaSlicer, OrcaSlicer, Bambu Studio or Cura, or associate .3mf files with your slicer.",
  };
}

module.exports = {
  MAX_SLICER_BYTES,
  SLICER_EXTENSIONS,
  STALE_TEMP_MS,
  TEMP_FOLDER,
  checkSlicerBytes,
  findInstalledSlicer,
  launchInstalledSlicer,
  listInstalledSlicers,
  openModelInSlicer,
  pruneStaleTempDirs,
  sanitizeSlicerFilename,
};
