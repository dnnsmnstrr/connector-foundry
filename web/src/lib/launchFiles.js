// A file handed to the app from outside it: opened with the installed web
// app from the system's file manager ("Open with", the manifest's
// file_handlers and the browser's launchQueue), opened with the desktop
// app (its main process reads the file), or shared to it from
// another app on Android (the manifest's share_target, which the service
// worker receives as a POST and keeps in a cache for the page that opens
// next). App.jsx takes what arrives here and gives it to the tab that
// imports it, the same way as a file dropped on the window.
//
// The file is untrusted, like any import: only its name is read here, to
// pick the tab, and the import flow checks what is in it.

/** The model types the import flow reads (components/bench/ImportFlow.jsx). */
export const MODEL_EXTENSIONS = [".stl", ".step", ".stp", ".3mf"];

/** A saved bench: lib/benchConfig.js's CONFIG_EXTENSION. */
const BENCH_EXTENSION = ".bench.json";

/**
 * What "Open a file…" (App.jsx's `app.openFile`, the palette's file chooser) offers: the models and
 * a bench file. ".json" too, as the bench's own import has it: a file
 * chooser that knows only the last extension greys out "x.bench.json"
 * otherwise. launchFileKind() still decides by the whole name.
 */
export const OPEN_FILE_ACCEPT = [...MODEL_EXTENSIONS, BENCH_EXTENSION, ".json", "application/json"].join(",");

/**
 * The cache the service worker (src/sw.js) puts a shared file in, and the
 * URL it is stored under, relative to the app's page. Not a `cf-` cache:
 * those are deleted when a new build's worker takes over, which can be
 * between the share and the page reading it.
 */
export const SHARE_CACHE = "foundry-shared-file";
export const SHARE_ENTRY = "shared-file";

/** The query the worker redirects to after a share: `?shared=1`. */
export const SHARE_PARAM = "shared";

/**
 * What a file from outside is, by its name: a model to import, a bench
 * file to load, or nothing the app opens.
 * @param {unknown} name
 * @returns {"model" | "bench" | null}
 */
export function launchFileKind(name) {
  if (typeof name !== "string") return null;
  const lower = name.toLowerCase();
  if (lower.endsWith(BENCH_EXTENSION)) return "bench";
  return MODEL_EXTENSIONS.some((extension) => lower.endsWith(extension)) ? "model" : null;
}

/**
 * Calls `onFile` with each file the app is opened with, now and for as
 * long as the page lives (a second file opened while it runs comes to the
 * same window: the manifest's launch_handler). Only the first of several
 * files is taken, as with a drop. Does nothing in a browser without
 * launchQueue, which is every browser but an installed Chromium app.
 *
 * In the desktop app the files come from its main process instead
 * (desktop/launch-files.cjs, through the preload): the one it was started
 * with, taken now, and any it is told of later. A file it could not read
 * goes to `onProblem` as a sentence.
 * @param {(file: File) => void} onFile
 * @param {any} [win]
 * @param {(message: string) => void} [onProblem]
 */
export function watchLaunchFiles(onFile, win = globalThis, onProblem = () => {}) {
  const desktop = win?.foundryDesktop?.launchFiles;
  if (desktop && typeof desktop.take === "function") {
    const take = async () => {
      try {
        const taken = await desktop.take();
        if (typeof taken?.error === "string") onProblem(taken.error);
        else if (typeof taken?.name === "string" && ArrayBuffer.isView(taken.bytes)) {
          onFile(new File([taken.bytes], taken.name));
        }
      } catch {
        // An older shell, or the window is closing: no file.
      }
    };
    take();
    if (typeof desktop.onFile === "function") desktop.onFile(take);
    return;
  }
  const queue = win?.launchQueue;
  if (!queue || typeof queue.setConsumer !== "function") return;
  queue.setConsumer(async (/** @type {{ files?: { getFile?: () => Promise<File> }[] }} */ params) => {
    const handle = params?.files?.[0];
    if (!handle || typeof handle.getFile !== "function") return;
    try {
      onFile(await handle.getFile());
    } catch {
      // The file went away, or permission to read it was refused: there
      // is nothing to open, and nothing the user did here to report on.
    }
  });
}

/**
 * The file another app shared, if the page was opened by a share: taken
 * out of the worker's cache (so a reload does not import it twice) and
 * given its name back. Null when there is none, or when storage fails.
 * @param {{ search: string, caches?: CacheStorage, entryUrl: string }} from the page's query,
 *   its CacheStorage, and the absolute URL of SHARE_ENTRY
 * @returns {Promise<File | null>}
 */
export async function takeSharedFile({ search, caches, entryUrl }) {
  if (!new URLSearchParams(search).has(SHARE_PARAM) || !caches) return null;
  try {
    const cache = await caches.open(SHARE_CACHE);
    const response = await cache.match(entryUrl);
    if (!response) return null;
    await cache.delete(entryUrl);
    const blob = await response.blob();
    return new File([blob], sharedFileName(response.headers.get("x-file-name")), { type: blob.type });
  } catch {
    return null;
  }
}

/**
 * The name the worker stored with a shared file, percent-encoded since a
 * header holds no other characters. A name that does not decode, or none,
 * leaves a file with no extension, which the app then says it cannot open.
 * @param {string | null} header
 */
export function sharedFileName(header) {
  if (!header) return "shared file";
  try {
    return decodeURIComponent(header).slice(0, 200) || "shared file";
  } catch {
    return "shared file";
  }
}
