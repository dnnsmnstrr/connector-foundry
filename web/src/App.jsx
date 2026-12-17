import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Bench from "./Bench.jsx";
import Holes from "./Holes.jsx";
import Library from "./Library.jsx";
import CommandPalette, { CommandPaletteBoundary } from "./components/CommandPalette.jsx";
import GitHubMark from "./components/GitHubMark.jsx";
import ModeErrorBoundary from "./components/ModeErrorBoundary.jsx";
import RenderActivity from "./components/RenderActivity.jsx";
import InstallSheet from "./components/InstallSheet.jsx";
import UpdateNotice from "./components/UpdateNotice.jsx";
import SettingsModal from "./components/SettingsModal.jsx";
import SettingsIcon from "./components/SettingsIcon.jsx";
import ShortcutsModal from "./components/ShortcutsModal.jsx";
import { useBenchSession } from "./hooks/useBenchSession.js";
import { useCatalogue, useGlobalDefaults } from "./hooks/useCatalogue.js";
import { useCommands, usePaletteShortcut, useSelectAllShortcut } from "./hooks/useCommands.js";
import { useDesktopMcp } from "./hooks/useDesktopMcp.js";
import { useSlicerChoice } from "./hooks/useSlicerChoice.js";
import { useUserCommands } from "./hooks/useUserCommands.js";
import { useWebApp } from "./hooks/useWebApp.js";
import iconUrl from "../desktop/icon.svg";
import { useWebMcp } from "./hooks/useWebMcp.js";
import { useGlobalOverrides } from "./hooks/useGlobalOverrides.js";
import { createAssembly } from "./lib/assembly.js";
import { getPreset as getBenchPreset } from "./lib/benchPresets.js";
import {
  clearBenchHistory,
  getBenchSession,
  loadBenchConfig,
  replaceBenchSession,
} from "./lib/benchSession.js";
import {
  clearHolesHistory,
  getHolesSession,
  replaceHolesSession,
  setHolesDoc,
  subscribeHolesSession,
} from "./lib/holesSession.js";
import { recordLibrary, requestLibrarySelection } from "./lib/librarySession.js";
import { createHolesDoc, setNextSpec } from "./lib/screwHoles.js";
import { getPreset as getHolePreset, presetSpecFor } from "./lib/screwPresets.js";
import { readUrlState, restoreBenchFromUrl, writeUrlState } from "./lib/benchUrlState.js";
import {
  flushWorkspace,
  restoreWorkspaceBench,
  restoreWorkspaceHoles,
  restoreWorkspaceView,
  saveWorkspaceImports,
  scheduleWorkspaceBench,
  scheduleWorkspaceHoles,
  scheduleWorkspaceView,
} from "./lib/workspace.js";
import { listedParts } from "./lib/catalogueUtils.js";
import {
  benchShortLink,
  isAssemblyPreset,
  listedPresets,
  presetAssembly,
  presetParams,
  usablePresets,
} from "./lib/cataloguePresets.js";
import {
  GUIDES_URL,
  ISSUES_URL,
  LAYERLING_URL,
  RELEASES_URL,
  REPO_URL,
  SITE_URL,
  builtin,
  copyLink,
  copyText,
  guideCommands,
  linkActions,
  openLink,
  partCommand,
  presetCommand,
} from "./lib/commandCatalog.js";
import { getCommandHud, showCommandHud, subscribeCommandHud } from "./lib/commandHud.js";
import { EASYPRINT_URL, shareableAppLink } from "./lib/share.js";
import {
  MCP_CLIENTS,
  canSetUp,
  devtoolsClaudeCommand,
  devtoolsJsonConfig,
  mcpSetup,
} from "./lib/agentSetup.js";
import { commandRegistry } from "./lib/commands.js";
import { HOLES_SEARCH_EVENT } from "./lib/shortcuts.js";
import { isDrawerLayout, setDrawerTab } from "./lib/drawer.js";
import { hasCommandModifier, ignoresShortcut, isEditableTarget } from "./lib/isEditableTarget.js";
import { cancelRenders, getRenderActivity } from "./lib/openscad-client.js";
import { SETTINGS_EXTENSION, downloadSettings, importSettingsFile } from "./lib/settingsBackup.js";
import { chordText } from "./lib/shortcuts.js";
import { isNativeApp, onNativeBack } from "./lib/nativeApp.js";
import {
  OPEN_FILE_ACCEPT,
  SHARE_ENTRY,
  SHARE_PARAM,
  launchFileKind,
  takeSharedFile,
  watchLaunchFiles,
} from "./lib/launchFiles.js";
import { reportDesktopTab, runMenuCommands, watchDesktopMenu } from "./lib/desktopMenu.js";
import { promptInstall } from "./lib/webApp.js";
import { tabBridge } from "./lib/webmcp.js";
import {
  GRID_SNAP_OPTIONS,
  getBenchFollowsLibrary,
  getOpenAppDirectly,
  hasFrontPage,
  setOpenAppDirectly,
  getGridSnap,
  getHiddenLibrary,
  getSidebarCollapsed,
  getSidebarWidth,
  getTheme,
  setBenchFollowsLibrary,
  setGridSnap,
  setSidebarCollapsed,
  subscribeSidebarWidth,
  subscribeTheme,
  toggleTheme,
} from "./lib/uiPrefs.js";
import { CIRCLE_DETAILS, getGlobalOverrides, resolveParams, setCircleDetail } from "./lib/userOverrides.js";
import { askConfirm } from "./lib/confirm.js";
import ConfirmDialog from "./components/ConfirmDialog.jsx";

// Between the last bench edit and the URL catching up with it — typing a
// parameter value shouldn't rewrite the address bar once per keystroke.
const URL_MIRROR_DEBOUNCE_MS = 300;

// For the error boundary's "Something went wrong in …".
const MODE_LABELS = { library: "the Library", bench: "the Bench", holes: "Holes" };

// The palette's Mod+K, as the nav button's hint shows it: ⌘K on a Mac.
const PALETTE_KEYS = chordText(["Mod", "K"]);

/**
 * Catalogue geometry metadata that mirrors the two overridable system
 * pitches. Rendered geometry uses the same values as global -D overrides.
 * @param {any[]} parts
 * @param {Record<string, any>} overrides
 */
function partsWithSystemPitches(parts, overrides) {
  return parts.map((part) => {
    const pitch =
      part.system === "Gridfinity"
        ? (overrides.GRIDFINITY_PITCH ?? 42)
        : part.system === "MOD-GRID"
          ? (overrides.MODGRID_PITCH ?? 8)
          : null;
    if (pitch === null) return part;
    const slots = part.slots
      ? { ...part.slots, pitch: part.system === "Gridfinity" ? pitch / 3 : pitch }
      : part.slots;
    const resize = part.resize
      ? Object.fromEntries(
          Object.entries(part.resize).map(([axis, entry]) => [
            axis,
            entry &&
            typeof entry === "object" &&
            (entry.param === "gx" ||
              entry.param === "gy" ||
              (part.system === "MOD-GRID" && ["cols", "rows"].includes(entry.param)))
              ? { ...entry, per: pitch }
              : entry,
          ]),
        )
      : part.resize;
    return { ...part, slots, resize };
  });
}

// The global palette's list: every command the mounted sources offer
// (hooks/useCommands.js), recent ones first; a model file dropped on it goes
// to the mounted tab (useCommandDrop() — the Bench and Holes), or nowhere.
/** @type {import("./lib/commands.js").CommandPage} */
const ROOT_PAGE = {
  id: "root",
  title: "Commands",
  searchLabel: "Search commands",
  placeholder: "Search for a command, a part, a setting…",
  browse: "recent",
  items: () => commandRegistry.collect(),
  drop: () => commandRegistry.dropTarget(),
};

// The palette has closed by the time a command runs, so a problem it
// reports has nowhere else to go.
function report(problem) {
  if (problem) window.alert(problem);
}

// What a command that leaves nothing else to see says it did ("Link
// copied", lib/commandHud.js), for a moment at the foot of the window.
// Always mounted, so the live region is there before it has news; hidden
// (not unmounted) between messages.
function CommandHud() {
  const hud = useSyncExternalStore(subscribeCommandHud, getCommandHud);
  return (
    <div className="command-hud" role="status" aria-live="polite" hidden={!hud}>
      {hud?.text}
    </div>
  );
}

function SearchIcon() {
  return (
    <svg
      className="nav-link-icon"
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx="6.5" cy="6.5" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.75" />
      <path d="M10.2 10.2 14 14" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
    </svg>
  );
}

// The workspace under the nav. The sidebar's width (dragged on its edge,
// components/SidebarResizer.jsx) goes onto it as --sidebar-width straight
// from the store, through a ref, not through React state: a drag changes it
// on every pointer move, and as App state each of those re-rendered the
// active mode — the Bench's tree, the Holes sidebar, the viewer's props —
// for a value only the stylesheet reads. A layout effect, so the first
// paint already has the stored width rather than the default's.
/**
 * @param {{ children: import("react").ReactNode }} props
 */
function ShellBody({ children }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const apply = () => el.style.setProperty("--sidebar-width", `${getSidebarWidth()}px`);
    apply();
    const unsubscribe = subscribeSidebarWidth(apply);
    return () => {
      unsubscribe();
    };
  }, []);
  return (
    <div ref={ref} className="shell-body">
      {children}
    </div>
  );
}

// Every single-key shortcut below checks ignoresShortcut() first (a
// keystroke in a search box or param field means "type a character", not
// "trigger a shortcut", and one under an open dialog is the dialog's);
// Escape doesn't need to, since "close the dialog"
// is expected to work from inside a focused field too (native <dialog>
// behaves the same way).

// The shell: nav bar, the Library/Bench/Holes mode switch, the Settings and
// keyboard-shortcuts dialogs, the sidebar-collapsed preference both modes
// share, and the URL mirror of the bench (lib/benchUrlState.js) so a reload
// comes back to it.
export default function App() {
  // Re-read so the palette's toggle names the theme it is in.
  const theme = useSyncExternalStore(subscribeTheme, getTheme);
  const { parts, presets: cataloguePresets, error } = useCatalogue();
  const globalDefaults = useGlobalDefaults();
  const globalOverrides = useGlobalOverrides();
  const partsForModes = useMemo(
    () => (parts ? partsWithSystemPitches(parts, globalOverrides) : parts),
    [parts, globalOverrides],
  );
  // "library" | "bench" | "holes" — from the URL hash on first load, so a
  // reload lands on the tab that was showing.
  const [mode, setMode] = useState(() => readUrlState().mode ?? "library");
  // Whether the workspace stored from last time (and any bench in the
  // URL) has been read back into the stores. The app shows its boot splash
  // until it has, so no mode renders against half-restored state.
  const [restored, setRestored] = useState(false);
  // false, or the section it opens on (true: the first, General).
  const [settingsOpen, setSettingsOpen] = useState(/** @type {boolean | string} */ (false));
  // The "?" sheet (components/ShortcutsModal.jsx).
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  // How to install the app, where the browser has no dialog of its own for
  // it (components/InstallSheet.jsx): the platform's steps, or null.
  const [installSheet, setInstallSheet] = useState(/** @type {"ios" | "android" | null} */ (null));
  const webApp = useWebApp();
  // The command palette (components/CommandPalette.jsx): null when closed,
  // else the ids of the command pages to open it on (none: the full list).
  const [palette, setPalette] = useState(/** @type {{ path: string[] } | null} */ (null));
  // On a phone the sidebar is a sheet over the 3D view (SidebarToggle.jsx):
  // closed until it has been opened once, so a first visit sees the part.
  const [sidebarCollapsed, setSidebarCollapsedState] = useState(() => getSidebarCollapsed(isDrawerLayout()));
  // The live bench (lib/benchSession.js) — read here only to mirror it
  // into the URL and to decide whether a switch may seed it.
  const { assembly, importedParts } = useBenchSession();
  // The desktop app's MCP server for coding agents; null in a browser.
  const desktopMcp = useDesktopMcp();
  // The desktop app's choice of slicer, for the palette's Default slicer page.
  const slicerChoice = useSlicerChoice();
  // Library's current { part, params }, kept in a ref (it changes on
  // every parameter keystroke; nothing here needs to re-render for it).
  // Read by switchToBench() when the "Bench follows Library" setting is
  // on — the same hand-over "Open in Bench" does, just on a plain switch.
  // Also persisted as part of the workspace (lib/workspace.js), so the
  // part and parameters are still there next launch.
  const librarySelection = useRef(null);
  // Read by the selection callback below, which is stable so Library
  // doesn't re-subscribe on every tab switch.
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const restoredRef = useRef(false);
  restoredRef.current = restored;
  const onLibrarySelectionChange = useCallback((selection) => {
    librarySelection.current = selection;
    if (restoredRef.current) {
      scheduleWorkspaceView({ mode: modeRef.current, library: selection });
    }
  }, []);

  // The bench in the URL -> the session. A link that can't be restored
  // (cut short, or naming an imported mesh this browser never had) leaves
  // an empty bench with a note for its start screen rather than failing
  // silently. With no bench in the URL, the one stored from last launch
  // comes back instead — a link always wins over the workspace, since
  // following a link is a request to see that bench. `keepCurrent`: on
  // first load there is nothing to replace, so a URL with no bench leaves
  // the session alone; on a later external hash change (the user navigated
  // to "no bench") it clears the session.
  //
  // Not an undoable step, and the bench's undo history goes with it: a
  // link opened or a hash typed is navigation to another bench, not an
  // edit of this one. Undo would otherwise bring back the previous bench
  // and then step back through its edits, none of which the user made to
  // this one. (Open in Bench and the other replacements made inside the
  // app do record a step.)
  const catalogueById = useMemo(() => (parts ? new Map(parts.map((p) => [p.id, p])) : null), [parts]);
  // The catalogue's presets (lib/cataloguePresets.js): named setups of its
  // parts, found by name in the palette and the Library's search, each with
  // a short link — as every part has one (/app/#gridfinity-base).
  const presets = useMemo(
    () => (catalogueById ? usablePresets(cataloguePresets, catalogueById) : []),
    [cataloguePresets, catalogueById],
  );
  const restoreFromUrl = useCallback(
    (keepCurrent) => {
      let fromUrl = true;
      try {
        let session = restoreBenchFromUrl(catalogueById, presets);
        if (!session && keepCurrent) {
          fromUrl = false;
          session = restoreWorkspaceBench(catalogueById);
        }
        if (session) replaceBenchSession(session, { record: false });
        else if (!keepCurrent) {
          replaceBenchSession({ assembly: null, importedParts: new Map() }, { record: false });
        }
      } catch (err) {
        replaceBenchSession(
          {
            assembly: null,
            importedParts: new Map(),
            notice: `Couldn't restore the bench ${fromUrl ? "from this link" : "from this browser"}: ${err.message}`,
          },
          { record: false },
        );
      }
      clearBenchHistory();
    },
    [catalogueById, presets],
  );

  // Once, before showing either mode, as soon as the catalogue the tree
  // has to be checked against is here. Gates the URL mirror and every
  // workspace write below too: writing before restoring would wipe the
  // very state being restored.
  useEffect(() => {
    if (!catalogueById || restored) return;
    const url = readUrlState();
    const stored = restoreWorkspaceView(catalogueById);
    if (stored?.library) librarySelection.current = stored.library;
    if (!url.mode && stored?.mode) setMode(stored.mode);
    restoreFromUrl(true);
    replaceHolesSession(restoreWorkspaceHoles(catalogueById));
    clearHolesHistory();
    setRestored(true);
  }, [catalogueById, restored, restoreFromUrl]);

  // And again whenever the hash changes from OUTSIDE — a bench link
  // pasted into this tab's address bar, or the hash edited by hand.
  // replaceState (the mirror below) never fires hashchange, so every
  // event here is external and means "load this instead".
  useEffect(() => {
    if (!restored) return;
    function onHashChange() {
      // The restored tab may open a part picker of its own: never two
      // palettes at once.
      setPalette(null);
      restoreFromUrl(false);
      setMode(readUrlState().mode ?? "library");
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [restored, restoreFromUrl]);

  // Mode and tree -> URL hash. replaceState, so the back button still
  // leaves the app rather than stepping through edits. A mode switch is
  // written at once (a reload right after switching tabs should land on
  // the new tab); tree edits are debounced, since a parameter being typed
  // changes the tree once per keystroke. A bench that is exactly what a
  // short link stands for is written as that link (benchShortLink()).
  const mirrorUrl = () =>
    writeUrlState({ mode, assembly, alias: benchShortLink(assembly, catalogueById, presets) });
  useEffect(() => {
    if (!restored) return;
    mirrorUrl();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, mode]);
  // (`mode` is a dependency here too, so a pending write can't fire with
  // the mode of the render it was scheduled in.)
  useEffect(() => {
    if (!restored) return;
    const timer = setTimeout(mirrorUrl, URL_MIRROR_DEBOUNCE_MS);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, mode, assembly, catalogueById, presets]);

  // The workspace — the tab and the Library's selection, the Bench, the
  // Holes document — -> localStorage, so the next launch (or a reload)
  // comes back to it. lib/workspace.js debounces the writes; the pagehide
  // listener below flushes them when the window goes away.
  useEffect(() => {
    if (!restored) return;
    scheduleWorkspaceView({ mode, library: librarySelection.current });
  }, [restored, mode]);
  useEffect(() => {
    if (!restored) return;
    scheduleWorkspaceBench(assembly);
  }, [restored, assembly]);

  // Imported meshes -> localStorage (they are far too big for the URL),
  // shared by the URL's bench and the saved one. Keyed on which meshes the
  // tree references, not on every edit, since serialising a mesh is the
  // one expensive part of this. Written at once, not debounced: a bench
  // tree that names a mesh must never be stored before its bytes.
  const referencedImports = assembly
    ? [assembly.root.partId, ...assembly.nodes.map((n) => n.partId)]
        .filter((id) => importedParts.has(id))
        .join(",")
    : "";
  useEffect(() => {
    if (!restored || !catalogueById) return;
    saveWorkspaceImports(assembly, new Map([...catalogueById, ...importedParts]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restored, catalogueById, importedParts, referencedImports, assembly === null]);

  // The Holes document changes on every hole drag, which shouldn't
  // re-render App (and with it the whole tab) — subscribe to its store
  // instead of reading it through a hook here.
  useEffect(() => {
    if (!restored) return;
    const save = () => scheduleWorkspaceHoles(getHolesSession().doc);
    save();
    const unsubscribe = subscribeHolesSession(save);
    return () => {
      unsubscribe();
    };
  }, [restored]);

  // Whatever is still waiting for the debounce when the page goes away
  // (a reload, the window closing, a phone backgrounding the app) is
  // written now. `pagehide` covers a normal close; visibility covers a
  // mobile OS that may kill a hidden app without one.
  useEffect(() => {
    const flush = () => {
      flushWorkspace();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Library's selection (with its current parameters) becomes the root of
  // a fresh bench — "Open in Bench" and, with the setting on, a plain
  // switch. The button asks first when there is a bench to lose; the
  // setting never replaces one (a tab switch is not a request to reset).
  // An undo step, named like the Bench's own ("Undo open in bench").
  function seedBench(part, params) {
    replaceBenchSession(
      { assembly: createAssembly(part.id, params), importedParts: new Map() },
      { label: "open in bench" },
    );
  }

  // The one path for switching to the Bench (tab and `2` shortcut both
  // use it). Only on an actual switch — from inside the Bench, `2` is a
  // no-op, not "reset my bench".
  function switchToBench() {
    if (mode === "bench") return;
    if (!assembly && getBenchFollowsLibrary() && librarySelection.current) {
      seedBench(librarySelection.current.part, librarySelection.current.params);
    }
    setMode("bench");
  }

  // A file from outside the app (lib/launchFiles.js): opened with the
  // installed app from the file manager, or shared to it. It goes where a
  // file dropped on the window goes, the mounted tab's drop target: a
  // model to Holes when that is the open tab and to the Bench otherwise, a
  // bench file to the Bench. Held here until the workspace is restored and
  // that tab has mounted.
  const [launchFile, setLaunchFile] = useState(/** @type {File | null} */ (null));
  useEffect(() => {
    let stale = false;
    watchLaunchFiles(
      (file) => !stale && setLaunchFile(file),
      window,
      (message) => !stale && showCommandHud(message),
    );
    takeSharedFile({
      search: window.location.search,
      caches: globalThis.caches,
      entryUrl: new URL(SHARE_ENTRY, window.location.href).href,
    }).then((file) => {
      if (stale) return;
      // The query has done its work: a reload must not look again, and a
      // copied link must not carry it.
      const url = new URL(window.location.href);
      if (url.searchParams.has(SHARE_PARAM)) {
        url.searchParams.delete(SHARE_PARAM);
        window.history.replaceState(window.history.state, "", url);
      }
      if (file) setLaunchFile(file);
    });
    return () => {
      stale = true;
    };
  }, []);
  useEffect(() => {
    if (!launchFile || !restored) return undefined;
    const kind = launchFileKind(launchFile.name);
    if (!kind) {
      setLaunchFile(null);
      showCommandHud(`Can't open "${launchFile.name}": not an STL, STEP, 3MF or bench file`);
      return undefined;
    }
    const wanted = kind === "model" && mode === "holes" ? "holes" : "bench";
    if (mode !== wanted) {
      setMode(wanted);
      return undefined;
    }
    // The tab sets its drop target in an effect of its own, which has run
    // by now unless the tab is still loading: look again until it has.
    const deliver = () => {
      const target = commandRegistry.dropTarget();
      if (!target) return false;
      setLaunchFile(null);
      // Never two dialogs at once: the import flow opens next.
      setPalette(null);
      target.onFile(launchFile);
      return true;
    };
    if (deliver()) return undefined;
    const timer = window.setInterval(() => deliver() && window.clearInterval(timer), 100);
    return () => window.clearInterval(timer);
  }, [launchFile, restored, mode]);

  function toggleSidebar() {
    setSidebarCollapsedState((collapsed) => {
      const next = !collapsed;
      setSidebarCollapsed(next);
      return next;
    });
  }

  // Android's back gesture with the drawer open puts the drawer away, as
  // it does a phone's own sheet, rather than leaving the app: an
  // installed app with no history to go back to quits on back. In Chrome
  // a CloseWatcher (Chromium 120 on) hears it; a dialog opened over the
  // drawer has a newer one of its own, which back closes first. Touch
  // screens only: with a keyboard the watcher takes Escape as well, which
  // the tabs use for their own things. The Android store app's web view
  // sends back to the shell instead, which asks lib/nativeApp.js.
  useEffect(() => {
    if (sidebarCollapsed || !isDrawerLayout()) return undefined;
    const close = () => {
      setSidebarCollapsedState(true);
      setSidebarCollapsed(true);
    };
    if (isNativeApp()) return onNativeBack(close);
    const Watcher = /** @type {any} */ (window).CloseWatcher;
    if (typeof Watcher !== "function" || !window.matchMedia("(pointer: coarse)").matches) return undefined;
    const watcher = new Watcher();
    watcher.onclose = close;
    return () => watcher.destroy();
  }, [sidebarCollapsed]);

  // "/": the Library, its sidebar open, the search box focused with its
  // text selected to type over. From another mode, or with the sidebar
  // collapsed, the box only exists once the Library has rendered with it,
  // so keep looking for half a second.
  function jumpToLibrarySearch() {
    const switching = mode !== "library" || sidebarCollapsed;
    setMode("library");
    // On a phone the list shares the drawer with the form, on a tab.
    setDrawerTab("parts");
    if (isDrawerLayout()) window.dispatchEvent(new Event("sidebar-drawer-full"));
    if (sidebarCollapsed) toggleSidebar();
    let tries = 0;
    const focus = () => {
      const box =
        !switching || tries > 0
          ? /** @type {HTMLInputElement | null} */ (document.querySelector(".sidebar .search-input"))
          : null;
      if (box) {
        box.focus();
        box.select();
      } else if (++tries < 30) {
        setTimeout(focus, 16);
      }
    };
    focus();
  }

  // Global shortcuts: 1/2/3 switch mode, s opens Settings, [ toggles the
  // sidebar, / jumps to the Library's part search (in Holes, to the hole
  // types' search), ? opens the shortcuts sheet, Escape closes Settings or
  // the sheet. Bench's own modals
  // (attach-a-part, STL import) and the Holes tab's import close on Escape
  // too, but that's handled locally in Bench.jsx / Holes.jsx — they own
  // that state, App doesn't need to reach into it.
  //
  // "/" and "?" share a key on a US layout; they are told apart by e.key,
  // which is the character typed ("?" with Shift, "/" without) on every
  // layout — a German one types "/" with Shift+7 and "?" with Shift+ß, and
  // e.key is still "/" and "?". hasCommandModifier() leaves Shift alone,
  // so both get here.
  useEffect(() => {
    function onKeyDown(e) {
      if (e.repeat || hasCommandModifier(e)) return;
      if (e.key === "Escape") {
        if (settingsOpen) setSettingsOpen(false);
        if (shortcutsOpen) setShortcutsOpen(false);
        return;
      }
      // "?" again puts the sheet away, as in most apps with one. It comes
      // before the check below because that one ignores every key while a
      // dialog — this one — is open; but not from the sheet's search box,
      // where it is a character (ShortcutsModal takes its own "?" there
      // while the box is empty).
      if (e.key === "?" && shortcutsOpen && !isEditableTarget(e.target)) {
        e.preventDefault();
        setShortcutsOpen(false);
        return;
      }
      // Not while typing, and nothing from under an open dialog (Settings,
      // an attach-a-part picker): 1/2/3 would switch mode out from behind
      // it, unmounting the Bench mid-attach.
      if (ignoresShortcut(e)) return;
      switch (e.key) {
        case "1":
          setMode("library");
          break;
        case "2":
          switchToBench();
          break;
        case "3":
          setMode("holes");
          break;
        case "s":
          setSettingsOpen(true);
          break;
        case "[":
          toggleSidebar();
          break;
        case "/":
          // In Holes with a model open, the search is the hole types'
          // (Holes.jsx takes the event); anywhere else, the Library's.
          if (mode !== "holes" || window.dispatchEvent(new Event(HOLES_SEARCH_EVENT, { cancelable: true })))
            jumpToLibrarySearch();
          break;
        case "?":
          setShortcutsOpen(true);
          break;
        default:
          return;
      }
      e.preventDefault();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // switchToBench() reads `mode` and `assembly`, jumpToLibrarySearch()
    // `sidebarCollapsed`, so the listener is re-bound with them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsOpen, shortcutsOpen, mode, assembly, sidebarCollapsed]);

  // Each of these resolves to whether it opened the part: false when the
  // user chose to keep what was there (an agent's tool reports it,
  // webmcp.js).
  async function openInBench(part, params) {
    if (
      assembly &&
      !(await askConfirm(`Replace the current bench with a new one on ${part.name}?`, {
        detail: "Undo brings the bench back.",
        confirmLabel: "Replace",
      }))
    )
      return false;
    seedBench(part, params);
    setMode("bench");
    return true;
  }

  // Library's "Add Holes": the selected part, with its current parameters,
  // as the Holes tab's base. Asks first only when there are holes to lose;
  // a base with none drilled yet is just replaced. An undo step, named
  // like the Holes tab's own ("Undo add holes").
  async function openInHoles(part, params) {
    const current = getHolesSession().doc;
    if (
      current?.holes.length &&
      !(await askConfirm(`Replace the holes you've placed with a new start on ${part.name}?`, {
        detail: "Undo brings them back.",
        confirmLabel: "Replace",
      }))
    )
      return false;
    setHolesDoc(createHolesDoc({ kind: "catalogue", partId: part.id, params }), { label: "add holes" });
    setMode("holes");
    return true;
  }

  // Mod+K: the palette, or an empty tab's own part picker (the home
  // override, useCommandHome()). And how a command that opens a list of
  // its own (Grid step…) is run from outside the palette — a user hotkey.
  const openPalette = () => (commandRegistry.home() ?? (() => setPalette({ path: [] })))();
  usePaletteShortcut(() => setPalette({ path: [] }));
  useEffect(() => commandRegistry.setOpener((id) => setPalette({ path: [id] })), []);
  // The desktop app's menu bar (lib/desktopMenu.js): Settings… under
  // Cmd/Ctrl+, Export STL… under Mod+E, Find… under Mod+F and the tabs
  // under Mod+1 to 3 run the commands below, and the tabs', by id. An item
  // chosen with no window open is taken once this one has mounted, by
  // when those commands are on offer. View ticks the tab it is told of.
  useEffect(() => watchDesktopMenu((ids) => runMenuCommands(ids, commandRegistry)), []);
  useEffect(() => reportDesktopTab(mode), [mode]);
  // Mod+A outside a text field: every hole, never the page's text.
  useSelectAllShortcut();

  // A part in the Library — from the palette on another tab, where the
  // Library's own part commands aren't mounted, or a user's command with
  // parameters of its own. A mounted Library takes it as a pick in its
  // list (librarySession.js's requestLibrarySelection()); otherwise its
  // next mount starts on the part (initialSelection), and the switch is
  // an undo step in its history all the same.
  function showInLibrary(part, params = resolveParams(part, {})) {
    if (!requestLibrarySelection(part.id, params)) {
      const previous = librarySelection.current;
      if (previous)
        recordLibrary({ partId: previous.part.id, params: previous.params }, { label: "switch part" });
      librarySelection.current = { part, params };
    }
    setMode("library");
  }

  // A part, with parameters over its defaults, in a tab — a user's command
  // or an agent's (webmcp.js's open_part). Resolves to false when the user
  // chose to keep the bench or holes it would replace.
  async function openPart(part, params, target = "library") {
    const full = { ...resolveParams(part, {}), ...params };
    if (target === "bench") return openInBench(part, full);
    if (target === "holes") return openInHoles(part, full);
    showInLibrary(part, full);
    return true;
  }

  // A catalogue preset (lib/cataloguePresets.js), from the palette or the
  // Library's search. One part with parameters goes where a part goes —
  // the Library, the Bench or Holes; an assembly is a bench, and asks
  // before it replaces one, as Open in Bench does. Each resolves to
  // whether it opened.
  async function openPreset(preset, target = "library") {
    const part = catalogueById?.get(preset.part);
    if (!part) return false;
    if (isAssemblyPreset(preset) || target === "bench") return openPresetOnBench(preset);
    return openPart(part, presetParams(preset, part), target);
  }
  async function openPresetOnBench(preset) {
    const built = catalogueById && presetAssembly(preset, catalogueById);
    if (!built) return false;
    if (
      assembly &&
      !(await askConfirm(`Replace the current bench with ${preset.name}?`, {
        detail: "Undo brings the bench back.",
        confirmLabel: "Replace",
      }))
    )
      return false;
    replaceBenchSession({ assembly: built, importedParts: new Map() }, { label: "open in bench" });
    setMode("bench");
    return true;
  }
  // A preset's short link, for the clipboard: this page's own address with
  // the preset's id as the hash; from the desktop app and the store apps,
  // whose addresses open nowhere else, the website's app.
  const presetLink = (preset) =>
    shareableAppLink(new URL(`#${preset.id}`, window.location.href).href, {
      desktop: document.documentElement.classList.contains("desktop") || isNativeApp(),
      siteUrl: SITE_URL,
    });
  // The palette's rows for them, found by typing. Enter opens a preset in
  // the tab that is up (an assembly always on the Bench); the other tabs
  // are its other actions, and its link the last.
  function presetCommands() {
    if (!catalogueById) return [];
    const copy = (preset) => ({ title: "Copy link", run: () => copyLink(presetLink(preset)) });
    const targets = {
      library: { title: "Show in the Library", target: "library" },
      bench: { title: "Open in Bench", target: "bench" },
      holes: { title: "Add holes", target: "holes" },
    };
    const order = [targets[mode], ...Object.values(targets).filter((t) => t !== targets[mode])];
    return listedPresets(presets, catalogueById, getHiddenLibrary()).map((preset) =>
      presetCommand(preset, catalogueById, {
        actions: isAssemblyPreset(preset)
          ? [{ title: "Open in Bench", run: () => openPresetOnBench(preset) }, copy(preset)]
          : [
              ...order.map(({ title, target }) => ({ title, run: () => openPreset(preset, target) })),
              copy(preset),
            ],
      }),
    );
  }

  // A user's command for a bench preset: the Bench's own presets list does
  // the same, asking before it replaces a bench.
  async function loadBenchPreset(name) {
    const preset = getBenchPreset(name);
    if (!preset) return report(`There is no bench preset called "${name}".`);
    if (
      assembly &&
      !(await askConfirm(`Replace the current bench with the preset "${name}"?`, {
        detail: "Undo brings the bench back.",
        confirmLabel: "Replace",
      }))
    )
      return;
    try {
      loadBenchConfig(preset.config, catalogueById, "load preset");
    } catch (err) {
      return report(`Couldn't load the preset "${name}": ${err.message}`);
    }
    setMode("bench");
  }

  // A user's command for a hole type: on the Holes tab, its own command
  // (the selected holes, or the next ones); from elsewhere, the next holes'
  // type in the Holes document, which needs a model to belong to.
  function applyHolePreset(presetId) {
    if (mode === "holes" && commandRegistry.run(`holes.preset:${presetId}`)) return;
    const preset = getHolePreset(presetId);
    setMode("holes");
    if (!getHolesSession().doc) return report(`Pick a model in Holes first, then ${preset.name}.`);
    setHolesDoc((d) => setNextSpec(d, presetSpecFor(d.nextSpec, preset.spec), preset.id), {
      label: `pick ${preset.name}`,
    });
  }

  // The user's own commands (lib/userCommands.js): one runner per kind of
  // action, each the same path a button or the palette takes.
  useUserCommands({
    "open-part": ({ partId, params, target = "library" }) => {
      const part = catalogueById?.get(partId);
      if (!part) return report(`There is no part "${partId}" in the catalogue.`);
      openPart(part, params, target);
    },
    "bench-preset": ({ name }) => loadBenchPreset(name),
    "hole-preset": ({ presetId }) => applyHolePreset(presetId),
    link: ({ url }) => openLink(url),
    view: ({ mode: next }) => (next === "bench" ? switchToBench() : setMode(next)),
    command: ({ id }) => {
      if (!commandRegistry.run(id)) report(`"${id}" isn't something that can run here.`);
    },
  });

  // Settings > AI agents, from the palette: the section itself, and in a
  // browser the setup that gives a coding agent a Chrome it can work the
  // app in (components/AgentSettings.jsx has the same buttons). Not in the
  // store apps, which have no way in for an agent.
  function agentCommands() {
    if (isNativeApp()) return [];
    return [
      builtin("app.agents", { run: () => setSettingsOpen("agents") }),
      builtin("app.agentsBrowserSetup", {
        when: !desktopMcp,
        actions: [
          {
            title: "Copy Claude Code command",
            run: () => copyText(devtoolsClaudeCommand(), "Claude Code command copied"),
          },
          { title: "Copy JSON config", run: () => copyText(devtoolsJsonConfig(), "MCP config copied") },
        ],
      }),
    ];
  }

  // Settings > AI agents' switch, copy button, New token… and Change…, in the
  // desktop app (components/McpSettings.jsx does the same in Settings).
  function mcpCommands() {
    const status = desktopMcp?.status;
    if (!desktopMcp || !status) return [];
    const ready = status.enabled && canSetUp(status);
    return [
      builtin("app.mcp", {
        checked: status.enabled,
        subtitle: !status.enabled ? "Off" : status.listening ? "On" : "On, not connected",
        run: () => desktopMcp.setEnabled(!status.enabled),
      }),
      builtin("app.mcpSetup", {
        when: ready,
        // One action an agent the setup is written out for (lib/agentSetup.js), Claude Code's first.
        actions: MCP_CLIENTS.map((client) => ({
          title: `Copy for ${client.label}`,
          run: () => copyText(mcpSetup(client.id, status) ?? "", client.copied),
        })),
      }),
      builtin("app.mcpNewToken", {
        when: ready,
        run: async () => {
          if (
            await askConfirm("Make a new token?", {
              detail: "Coding agents set up with the old one can't connect until they have the new one.",
              confirmLabel: "Make a new token",
            })
          )
            desktopMcp.newToken();
        },
      }),
      builtin("app.mcpExportFolder", {
        when: ready,
        subtitle: status.exportFolder,
        run: () => desktopMcp.chooseExportFolder(),
      }),
    ];
  }

  // "Install the app": the browser's own dialog where it offered one
  // (Chromium), else the sheet with the platform's steps. Nothing to offer
  // when the app already runs installed, or on a desktop browser with no
  // prompt (the desktop app is the offer there).
  function installApp() {
    if (webApp.install === "prompt") {
      promptInstall().then((installed) => {
        if (installed) showCommandHud("Installed. Open it from its own icon.");
      });
    } else if (webApp.install) setInstallSheet(webApp.install);
  }

  // The shell's commands: the tabs, Settings and its quick settings, help
  // and links, the catalogue's presets, and — off the Library, which
  // offers its own — every part.
  // Each tab and the viewer add their own while mounted.
  useCommands("app", () => {
    const detailDefault = globalDefaults?.CIRCLE_DETAIL ?? "normal";
    const detail = () => getGlobalOverrides().CIRCLE_DETAIL ?? detailDefault;
    const gridLabel = (mm) => (mm === 0 ? "Off" : `${mm} mm`);
    const benchFollows = getBenchFollowsLibrary();
    const openDirectly = getOpenAppDirectly();
    return [
      builtin("app.library", { when: mode !== "library", run: () => setMode("library") }),
      builtin("app.bench", { when: mode !== "bench", run: switchToBench }),
      builtin("app.holes", { when: mode !== "holes", run: () => setMode("holes") }),
      builtin("app.searchParts", { run: jumpToLibrarySearch }),
      builtin("app.sidebar", {
        title: isDrawerLayout()
          ? sidebarCollapsed
            ? "Open the drawer"
            : "Close the drawer"
          : sidebarCollapsed
            ? "Show the sidebar"
            : "Hide the sidebar",
        run: toggleSidebar,
      }),
      builtin("app.cancelRenders", { when: getRenderActivity() > 0, run: cancelRenders }),
      // The palette's own file chooser (a page may only open one from a
      // click or a key of the user's): what is chosen goes the way a file
      // the app is opened with does. The desktop app's File > Open… asks
      // in the main process instead (desktop/menu.cjs).
      builtin("app.openFile", {
        actions: [{ title: "Choose a file", file: { accept: OPEN_FILE_ACCEPT, onFile: setLaunchFile } }],
      }),
      builtin("app.settings", { run: () => setSettingsOpen(true) }),
      builtin("app.theme", {
        subtitle: theme === "dark" ? "Dark, switch to light" : "Light, switch to dark",
        run: toggleTheme,
      }),
      builtin("app.grid", {
        subtitle: gridLabel(getGridSnap()),
        page: () => ({
          id: "grid",
          title: "Grid step",
          searchLabel: "Search grid steps",
          note: "What handle drags snap to, and how far lengths and hole nudges step.",
          items: () =>
            GRID_SNAP_OPTIONS.map((mm) => ({
              id: `app.grid:${mm}`,
              title: gridLabel(mm),
              section: "Grid step",
              checked: getGridSnap() === mm,
              actions: [{ title: "Use", run: () => setGridSnap(mm) }],
            })),
        }),
      }),
      builtin("app.circleDetail", {
        subtitle: capitalize(detail()),
        page: () => ({
          id: "circle-detail",
          title: "Circle detail",
          searchLabel: "Search circle details",
          note: "How smooth holes and curves come out. Draft renders faster, fine is rounder and slower.",
          items: () =>
            CIRCLE_DETAILS.map((value) => ({
              id: `app.circleDetail:${value}`,
              title: capitalize(value),
              section: "Circle detail",
              checked: detail() === value,
              actions: [{ title: "Use", run: () => setCircleDetail(value, detailDefault) }],
            })),
        }),
      }),
      builtin("app.defaultSlicer", {
        when: slicerChoice.available,
        subtitle: slicerChoice.chosen?.name ?? "System default",
        page: () => ({
          id: "default-slicer",
          title: "Default slicer",
          searchLabel: "Search slicers",
          note: "The program Open in slicer hands a model to. System default is the one your computer opens 3MF files with.",
          items: () =>
            [{ id: null, name: "System default" }, ...(slicerChoice.slicers ?? [])].map((slicer) => ({
              id: `app.defaultSlicer:${slicer.id ?? "system"}`,
              title: slicer.name,
              section: "Default slicer",
              checked: (slicerChoice.chosen?.id ?? null) === slicer.id,
              actions: [{ title: "Use", run: () => slicerChoice.choose(slicer.id) }],
            })),
        }),
      }),
      builtin("app.benchFollowsLibrary", {
        checked: benchFollows,
        subtitle: benchFollows ? "On" : "Off",
        run: () => setBenchFollowsLibrary(!benchFollows),
      }),
      builtin("app.openAppDirectly", {
        when: hasFrontPage(),
        checked: openDirectly,
        subtitle: openDirectly ? "On" : "Off",
        run: () => setOpenAppDirectly(!openDirectly),
      }),
      builtin("app.exportSettings", { run: (save) => report(downloadSettings(save)) }),
      builtin("app.importSettings", {
        actions: [
          {
            title: "Choose a file",
            file: {
              accept: `${SETTINGS_EXTENSION},.json,application/json`,
              onFile: async (file) => report(await importSettingsFile(file)),
            },
          },
        ],
      }),
      // The desktop app's switch for coding agents, as Settings has it.
      ...agentCommands(),
      ...mcpCommands(),
      builtin("app.shortcuts", { run: () => setShortcutsOpen(true) }),
      // Links: Enter opens them, Mod+Enter copies them.
      builtin("app.guides", { actions: linkActions(GUIDES_URL) }),
      // With Open the app directly on, the front page would send this
      // visit back to the app: ?home asks for the page itself.
      builtin("app.website", { actions: linkActions(openDirectly ? `${SITE_URL}?home` : SITE_URL) }),
      builtin("app.github", { actions: linkActions(REPO_URL) }),
      builtin("app.issue", { actions: linkActions(ISSUES_URL) }),
      builtin("app.layerling", { subtitle: "layerling.com", actions: linkActions(LAYERLING_URL) }),
      builtin("app.easyprint", { subtitle: "printables.com/slice", actions: linkActions(EASYPRINT_URL) }),
      builtin("app.install", { when: webApp.install !== null, run: installApp }),
      // The desktop app knows where it came from, and the store apps are
      // not where to send someone for a desktop download.
      builtin("app.releases", {
        when: !document.documentElement.classList.contains("desktop") && !isNativeApp(),
        actions: linkActions(RELEASES_URL),
      }),
      // After the rest: a guide ties with the command of its name ("bench"),
      // and a tie goes to the one listed first.
      ...guideCommands(),
      ...presetCommands(),
      ...(mode === "library" || !parts
        ? []
        : listedParts(parts, getHiddenLibrary()).map((part) =>
            partCommand(part, {
              id: `part:${part.id}`,
              searchOnly: true,
              actions: [
                { title: "Show in the Library", run: () => showInLibrary(part) },
                { title: "Open in Bench", run: () => openInBench(part, resolveParams(part, {})) },
                { title: "Add holes", run: () => openInHoles(part, resolveParams(part, {})) },
              ],
            }),
          )),
    ];
  });

  // The same, for the browser's AI agent where it has WebMCP
  // (lib/webmcp.js): the palette's commands, and what the palette has no
  // rows for — parts with parameters, the state of each tab, a bench
  // config loaded whole (an undo step, as Import bench file… is).
  useWebMcp({
    registry: commandRegistry,
    parts,
    catalogueById,
    tab: mode,
    librarySelection: () => librarySelection.current,
    benchSession: getBenchSession,
    holesSession: getHolesSession,
    renders: getRenderActivity,
    openPart,
    loadBench: (doc) => {
      loadBenchConfig(doc, catalogueById, "load bench");
      setMode("bench");
    },
    mounted: tabBridge.get,
  });

  if (error) return <div className="error-screen">Failed to load catalogue: {error}</div>;
  // The page's boot splash (app/index.html) carried on, with word of what
  // is being waited for: one picture from the launch screen to the app.
  if (!parts || !restored)
    return (
      <div className="boot-splash" role="status">
        <img src={iconUrl} alt="" />
        <span className="boot-splash-text">Loading catalogue&hellip;</span>
      </div>
    );
  if (parts.length === 0) return <div className="error-screen">The catalogue is empty.</div>;

  return (
    <div className="shell">
      <nav className="mode-tabs" aria-label="Main">
        <button
          type="button"
          className={mode === "library" ? "mode-tab active" : "mode-tab"}
          aria-current={mode === "library" ? "page" : undefined}
          onClick={() => setMode("library")}
          title="Library (1)"
        >
          Library<kbd className="shortcut-hint">1</kbd>
        </button>
        <button
          type="button"
          className={mode === "bench" ? "mode-tab active" : "mode-tab"}
          aria-current={mode === "bench" ? "page" : undefined}
          onClick={switchToBench}
          title="Bench (2)"
        >
          Bench<kbd className="shortcut-hint">2</kbd>
        </button>
        <button
          type="button"
          className={mode === "holes" ? "mode-tab active" : "mode-tab"}
          aria-current={mode === "holes" ? "page" : undefined}
          onClick={() => setMode("holes")}
          title="Holes (3)"
        >
          Holes<kbd className="shortcut-hint">3</kbd>
        </button>
        <div className="nav-end">
          <button
            type="button"
            className="mode-tab palette-tab"
            onClick={openPalette}
            aria-label="Search commands and parts"
            aria-haspopup="dialog"
            title={`Command palette (${PALETTE_KEYS})`}
          >
            <SearchIcon />
            <span className="palette-label">Search</span>
            <kbd className="shortcut-hint">{PALETTE_KEYS}</kbd>
          </button>
          <RenderActivity />
          <UpdateNotice />
          {/* The desktop app's header is its title bar, with the window's
              controls in it: there the link is in Settings, beside Guides
              (SettingsModal.jsx). */}
          {!document.documentElement.classList.contains("desktop") && (
            <a
              className="mode-tab nav-link"
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Source code and desktop apps on GitHub"
              aria-label="GitHub"
            >
              <GitHubMark />
            </a>
          )}
          <button
            type="button"
            className="mode-tab settings-tab"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            aria-haspopup="dialog"
            title="Settings (S)"
          >
            <SettingsIcon />
            <span className="settings-label"> Settings</span>
          </button>
        </div>
      </nav>
      <ShellBody>
        {/* Keyed by mode: a switch to another tab starts with a fresh
            boundary rather than the last mode's error. */}
        <ModeErrorBoundary key={mode} label={MODE_LABELS[mode]}>
          {mode === "library" ? (
            <Library
              parts={partsForModes}
              presets={presets}
              onOpenInBench={openInBench}
              onAddHoles={openInHoles}
              onOpenPreset={openPresetOnBench}
              onSelectionChange={onLibrarySelectionChange}
              initialSelection={librarySelection.current}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={toggleSidebar}
              onFindPart={jumpToLibrarySearch}
            />
          ) : mode === "holes" ? (
            <Holes
              parts={partsForModes}
              cataloguePresets={presets}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={toggleSidebar}
              librarySelection={librarySelection.current}
            />
          ) : (
            <Bench
              parts={partsForModes}
              cataloguePresets={presets}
              sidebarCollapsed={sidebarCollapsed}
              onToggleSidebar={toggleSidebar}
            />
          )}
        </ModeErrorBoundary>
      </ShellBody>
      {settingsOpen && (
        <SettingsModal
          parts={partsForModes}
          globalDefaults={globalDefaults}
          initialSection={typeof settingsOpen === "string" ? settingsOpen : undefined}
          onClose={() => setSettingsOpen(false)}
          onShowShortcuts={() => {
            setSettingsOpen(false);
            setShortcutsOpen(true);
          }}
          onInstall={
            webApp.install
              ? () => {
                  setSettingsOpen(false);
                  installApp();
                }
              : undefined
          }
        />
      )}
      {installSheet && <InstallSheet method={installSheet} onClose={() => setInstallSheet(null)} />}
      {shortcutsOpen && <ShortcutsModal onClose={() => setShortcutsOpen(false)} />}
      {/* The app's yes-or-no questions (lib/confirm.js), over whatever asked. */}
      <ConfirmDialog />
      <CommandHud />
      {palette && (
        <CommandPaletteBoundary onError={() => setPalette(null)}>
          <CommandPalette
            page={ROOT_PAGE}
            initialPath={palette.path}
            closeOnRun
            onClose={() => setPalette(null)}
          />
        </CommandPaletteBoundary>
      )}
    </div>
  );
}

/** @param {string} text */
function capitalize(text) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
