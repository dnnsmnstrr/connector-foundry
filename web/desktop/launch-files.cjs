// A model or bench file the desktop app is opened with: from Finder's
// "Open With" or a file dropped on the Dock icon (macOS sends open-file),
// or as a command-line argument (Windows' and Linux's "Open with", and
// `Connector Foundry bracket.stl` in a terminal). The main process reads
// the file and the page takes it through the preload, then imports it as
// it would a file dropped on the window (src/lib/launchFiles.js).
//
// File > Open… (menu.cjs) ends in the same place: the system's dialog
// names the file, and from there it is a launch's.
//
// Only one file waits at a time, the latest: the page imports one model
// at a time too. Only the types the app imports are read, and only up to
// MAX_BYTES, so an argument can't make the app read an arbitrary file
// into the page: a second launch's arguments come from whatever started
// it.

const fs = require("node:fs/promises");
const path = require("node:path");

/** What the page imports: lib/launchFiles.js's launchFileKind(). */
const LAUNCH_EXTENSIONS = [".bench.json", ".stl", ".step", ".stp", ".3mf"];
// File > Open…'s dialog. One filter: macOS greys out what matches none,
// and a bench file's two-part extension is no extension to it, so every
// .json can be picked and one that is no bench file is refused by name.
const OPEN_DIALOG = Object.freeze({
  title: "Open",
  properties: ["openFile"],
  filters: [{ name: "Models and bench files", extensions: ["stl", "step", "stp", "3mf", "json"] }],
});
/** Larger than any model the browser's importer finishes with. */
const MAX_BYTES = 256 * 1024 * 1024;

/** @param {unknown} file */
function isLaunchPath(file) {
  if (typeof file !== "string" || !file) return false;
  const lower = file.toLowerCase();
  return LAUNCH_EXTENSIONS.some((extension) => lower.endsWith(extension) && lower.length > extension.length);
}

/**
 * The file a launch names, as an absolute path: the last argument that is
 * not a switch and has one of the extensions. The first argument is the
 * executable, and the development launcher's second is the app's folder;
 * neither has such an extension. Null when there is none.
 * @param {unknown} argv
 * @param {string} cwd what a relative argument is relative to
 */
function launchPathFromArgv(argv, cwd) {
  if (!Array.isArray(argv)) return null;
  const named = argv
    .slice(1)
    .filter((arg) => typeof arg === "string" && !arg.startsWith("-") && isLaunchPath(arg));
  return named.length ? path.resolve(cwd || ".", named[named.length - 1]) : null;
}

/**
 * The file's name and bytes for the page, or why it can't be opened.
 * @param {string} file
 * @param {{ maxBytes?: number }} [options]
 * @returns {Promise<{ name: string, bytes: Uint8Array } | { error: string }>}
 */
async function readLaunchFile(file, { maxBytes = MAX_BYTES } = {}) {
  const name = path.basename(String(file));
  if (!isLaunchPath(file)) return { error: `"${name}" is not an STL, STEP, 3MF or bench file.` };
  try {
    const stat = await fs.stat(file);
    if (!stat.isFile()) return { error: `"${name}" is not a file.` };
    if (stat.size > maxBytes) return { error: `"${name}" is too large to open.` };
    return { name, bytes: new Uint8Array(await fs.readFile(file)) };
  } catch {
    return { error: `"${name}" couldn't be read.` };
  }
}

/**
 * Keeps the file a launch named until the page takes it.
 * @param {{
 *   ipcMain: { handle: (channel: string, listener: Function) => void },
 *   getWindow: () => any,
 *   openWindow: () => void,
 *   isAppURL: (url: string) => boolean,
 * }} host `openWindow` shows the window, creating it when it was closed
 */
function setupLaunchFiles({ ipcMain, getWindow, openWindow, isAppURL }) {
  /** @type {string | null} */
  let pending = null;

  // The page asks when it starts, and again whenever it is told a file
  // came in: a file that arrived before the page was listening is not lost.
  ipcMain.handle("launch:take", async (/** @type {any} */ event) => {
    const window = getWindow();
    if (!window || event.sender !== window.webContents || !isAppURL(event.senderFrame?.url ?? ""))
      return null;
    const file = pending;
    pending = null;
    return file ? readLaunchFile(file) : null;
  });

  return {
    /** A file to open: from open-file, or from a launch's arguments. */
    open(/** @type {string | null} */ file) {
      if (!file || !isLaunchPath(file)) return;
      pending = file;
      openWindow();
      const window = getWindow();
      if (window && !window.webContents.isLoading()) window.webContents.send("launch:file");
    },
    // File > Open…: asks for a file with the system's dialog (a sheet on
    // the window, when there is one) and opens it. `dialog` is Electron's.
    async choose(/** @type {any} */ dialog) {
      const window = getWindow();
      const { canceled, filePaths } = await (window
        ? dialog.showOpenDialog(window, OPEN_DIALOG)
        : dialog.showOpenDialog(OPEN_DIALOG));
      const file = canceled ? null : filePaths?.[0];
      if (!file) return;
      if (!isLaunchPath(file)) {
        await dialog.showMessageBox({
          type: "warning",
          message: `"${path.basename(file)}" is not an STL, STEP, 3MF or bench file.`,
        });
        return;
      }
      this.open(file);
    },
    /** For tests: the path that is waiting. */
    pending: () => pending,
  };
}

module.exports = {
  LAUNCH_EXTENSIONS,
  MAX_BYTES,
  OPEN_DIALOG,
  isLaunchPath,
  launchPathFromArgv,
  readLaunchFile,
  setupLaunchFiles,
};
