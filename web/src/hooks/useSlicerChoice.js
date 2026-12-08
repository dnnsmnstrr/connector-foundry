import { useEffect, useState, useSyncExternalStore } from "react";
import { hasDesktopSlicerChoice, listDesktopSlicers } from "../lib/desktopBridge.js";
import { getDefaultSlicer, setDefaultSlicer, subscribeDefaultSlicer } from "../lib/uiPrefs.js";

/** @typedef {import("../lib/desktopBridge.js").InstalledSlicer} InstalledSlicer */

/**
 * Whether two lists name the same slicers in the same order.
 * @param {InstalledSlicer[] | null} a
 * @param {InstalledSlicer[]} b
 */
function sameSlicers(a, b) {
  return !!a && a.length === b.length && a.every((s, i) => s.id === b[i].id && s.name === b[i].name);
}

/**
 * The desktop app's choice of slicer for "Open in slicer", for Settings'
 * row and the palette's Default slicer page: the slicers installed on this
 * computer (desktop/slicer.cjs) and which of them is chosen.
 *
 * The list is asked for again each time the window is focused: installing
 * or removing a slicer means leaving the app, and the lookup is a handful
 * of file checks. `chosen` is null for the system's own program, which is
 * also what a stored choice that is not installed (any more, or on this
 * computer) comes to; the stored id is kept, so the slicer is chosen again
 * once it is back.
 * @returns {{
 *   available: boolean,
 *   slicers: InstalledSlicer[] | null,
 *   chosen: InstalledSlicer | null,
 *   choose: (id: string | null) => void,
 * }} `available`: whether this app can open a chosen slicer at all (false in a browser and in
 *   an app from before the choice); `slicers`: null until the first answer
 */
export function useSlicerChoice() {
  const available = hasDesktopSlicerChoice();
  const stored = useSyncExternalStore(subscribeDefaultSlicer, getDefaultSlicer, getDefaultSlicer);
  const [slicers, setSlicers] = useState(/** @type {InstalledSlicer[] | null} */ (null));

  useEffect(() => {
    if (!available) return undefined;
    // Only the newest answer counts, and none after the unmount.
    let asked = 0;
    const load = () => {
      const mine = ++asked;
      listDesktopSlicers().then((list) => {
        // The same list again keeps its identity: a focus must not re-render the app.
        if (mine === asked) setSlicers((previous) => (sameSlicers(previous, list) ? previous : list));
      });
    };
    load();
    window.addEventListener("focus", load);
    return () => {
      asked = Infinity;
      window.removeEventListener("focus", load);
    };
  }, [available]);

  return {
    available,
    slicers,
    chosen: slicers?.find((s) => s.id === stored) ?? null,
    choose: setDefaultSlicer,
  };
}
