// The desktop app's menu bar, from the page's side. Its Settings… (Cmd+,
// on a Mac, Ctrl+, elsewhere), its Export STL… (Mod+E), its Find… (Mod+F)
// and its three tabs (Mod+1 to 3) are commands of the palette's: the main
// process names them by id (desktop/menu.cjs, through the preload) and the
// page runs them here as Enter in the palette would. The page says which
// tab it shows, and View ticks that one. Nothing in a browser, where those
// chords are the browser's own.

import { desktopBridge } from "./desktopBridge.js";

/**
 * Runs the first of `ids` that is on offer now, as a menu item names them
 * (Find… is the hole types' search where there is one, else the
 * Library's). Nothing from behind an open dialog: the menu bar stays live
 * over a modal dialog, and Settings… over a part picker would be two
 * modal dialogs at once, a tab switched from under Settings a Bench
 * unmounted mid-attach — the rule every key follows
 * (isEditableTarget.js's isBehindOpenDialog()). With Settings open, its
 * own key has nothing left to do.
 *
 * The ids come from the main process, which is the app's own; they are
 * still only ever looked up in the registry, never run as anything else.
 * @param {unknown} ids
 * @param {{ run: (id: string) => boolean }} registry
 * @param {{ querySelector: (selector: string) => unknown } | null} [doc]
 * @returns {boolean} whether a command ran
 */
export function runMenuCommands(ids, registry, doc = globalThis.document ?? null) {
  if (!Array.isArray(ids)) return false;
  if (doc?.querySelector("dialog[open]")) return false;
  return ids.some((id) => typeof id === "string" && registry.run(id));
}

/**
 * Tells the menu bar which tab the page shows ("library", "bench" or
 * "holes"), for View's tick. Does nothing outside the desktop app.
 * @param {string} tab
 * @param {import("./desktopBridge.js").DesktopBridge | null} [bridge]
 */
export function reportDesktopTab(tab, bridge = desktopBridge()) {
  const setTab = bridge?.menu?.setTab;
  if (typeof setTab !== "function") return;
  try {
    setTab(tab);
  } catch {
    // The window is closing: nobody to tell.
  }
}

/**
 * Calls `onCommands` with the ids of each menu item chosen, now (one
 * chosen with no window open, which opened this one) and for as long as
 * the page lives. Does nothing outside the desktop app, or in one from
 * before its menu had such items.
 * @param {(ids: unknown) => void} onCommands
 * @param {import("./desktopBridge.js").DesktopBridge | null} [bridge]
 * @returns {() => void} stops it
 */
export function watchDesktopMenu(onCommands, bridge = desktopBridge()) {
  const menu = bridge?.menu;
  if (!menu || typeof menu.take !== "function") return () => {};
  let stopped = false;
  const take = async () => {
    try {
      const ids = await menu.take();
      if (!stopped && ids) onCommands(ids);
    } catch {
      // The window is closing: nothing to run.
    }
  };
  take();
  const off = typeof menu.onCommand === "function" ? menu.onCommand(take) : null;
  return () => {
    stopped = true;
    off?.();
  };
}
