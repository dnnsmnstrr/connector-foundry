// What the built-in commands are called, where they are listed and which
// key does the same outside the palette — data only. The behaviour is
// bound where the state lives (hooks/useCommands.js, in App, the tabs and
// the viewer) through builtin(), which takes the id: tsc checks the id
// against this table at every call site, and a unit test holds every key
// hint here to a row of the shortcuts sheet (shortcuts.js), so the
// palette can't advertise a key that does something else.

import { presetKeywords, presetParts, presetSubtitle } from "./cataloguePresets.js";
import { showCommandHud } from "./commandHud.js";

/** @typedef {import("./commands.js").Command} Command */
/** @typedef {import("./commands.js").CommandAction} CommandAction */

export const REPO_URL = "https://github.com/dnnsmnstrr/connector-foundry";
export const ISSUES_URL = `${REPO_URL}/issues/new`;
export const RELEASES_URL = `${REPO_URL}/releases/latest`;
// The website: its landing page, and its guides, rendered from docs/*.md
// (scripts/build-docs.mjs). Whole addresses, not paths beside the app's:
// the desktop app is served from foundry://app/, which has neither.
export const SITE_URL = "https://connectorfoundry.org/";
export const GUIDES_URL = `${SITE_URL}docs/`;
// Layerling, where "Copy for Layerling" pastes (lib/layerlingClipboard.js).
export const LAYERLING_URL = "https://layerling.com/";

// The order sections are listed in on an empty query, after "Recent"
// (commands.js's browseSections()). Only the tab in use has commands, so
// its section is the first of the three. The sections at the end are
// search-only: a part, a hole type, a camera view is found by typing.
export const SECTION_ORDER = Object.freeze([
  "Your commands",
  "General",
  "Library",
  "Bench",
  "Holes",
  "3D view",
  "Go to",
  "Settings",
  "Help",
  "Parts",
  "Presets",
  "Hole types",
  "Saved presets",
  "Views",
]);

/**
 * @typedef {object} BuiltinMeta
 * @property {string} title
 * @property {string} section
 * @property {readonly string[]} [keywords]
 * @property {readonly (readonly string[])[]} [keys] shortcuts.js tokens, a chord per alternative
 * @property {string} [action] what Enter does, for the footer ("Open", "Download"); "Run" otherwise
 */

export const BUILTIN_COMMANDS = Object.freeze({
  // --- Go to
  "app.library": {
    title: "Go to the Library",
    section: "Go to",
    keywords: ["switch", "tab", "parts"],
    keys: [["1"]],
    action: "Go",
  },
  "app.bench": {
    title: "Go to the Bench",
    section: "Go to",
    keywords: ["switch", "tab", "assembly"],
    keys: [["2"]],
    action: "Go",
  },
  "app.holes": {
    title: "Go to Holes",
    section: "Go to",
    keywords: ["switch", "tab", "screw", "drill"],
    keys: [["3"]],
    action: "Go",
  },
  "app.searchParts": {
    title: "Search the Library's parts",
    section: "Go to",
    keywords: ["find", "part", "filter"],
    keys: [["/"]],
  },
  "app.sidebar": {
    title: "Show or hide the sidebar",
    section: "Go to",
    keywords: ["toggle", "panel", "collapse", "drawer", "sheet", "open", "close"],
    keys: [["["]],
  },
  // --- General
  "app.cancelRenders": {
    title: "Cancel renders",
    section: "General",
    keywords: ["stop", "abort", "rendering"],
  },
  // No key hint: Mod+O is the desktop app's menu's (desktop/menu.cjs),
  // which asks for the file itself; in a browser the chord is the browser's.
  "app.openFile": {
    title: "Open a file…",
    section: "General",
    keywords: ["import", "load", "model", "stl", "step", "3mf", "bench file", "bench.json"],
  },
  // --- Settings
  "app.settings": {
    title: "Open Settings",
    section: "Settings",
    keywords: ["preferences", "options", "configure"],
    keys: [["S"]],
    action: "Open",
  },
  "app.theme": {
    title: "Toggle dark / light mode",
    section: "Settings",
    keywords: ["theme", "dark", "light", "appearance", "night", "colour", "color"],
  },
  "app.grid": { title: "Grid step…", section: "Settings", keywords: ["snap", "nudge", "mm"] },
  "app.circleDetail": {
    title: "Circle detail…",
    section: "Settings",
    keywords: ["$fn", "resolution", "quality", "facets", "smooth"],
  },
  // The desktop app's: which program Open in slicer starts.
  "app.defaultSlicer": {
    title: "Default slicer…",
    section: "Settings",
    keywords: ["open in slicer", "prusaslicer", "orcaslicer", "bambu", "cura", "3mf", "print", "program"],
  },
  "app.benchFollowsLibrary": {
    title: "Start an empty Bench with the Library's part",
    section: "Settings",
    keywords: ["bench follows library"],
    action: "Toggle",
  },
  "app.openAppDirectly": {
    // Not "website" in the title: a search for that is for Open the website.
    title: "Open the app directly",
    section: "Settings",
    keywords: ["launch", "start", "front page", "landing page", "home page", "skip", "startup"],
    action: "Toggle",
  },
  "app.exportSettings": {
    title: "Export settings…",
    section: "Settings",
    keywords: ["backup", "download", "save"],
    action: "Export",
  },
  "app.importSettings": {
    title: "Import settings…",
    section: "Settings",
    keywords: ["backup", "restore", "load"],
    action: "Choose a file",
  },
  // Settings > AI agents: the ways in for an AI agent (lib/webmcp.js,
  // lib/agentSetup.js), in a browser and in the desktop app.
  "app.agents": {
    title: "AI agents…",
    section: "Settings",
    keywords: [
      "mcp",
      "webmcp",
      "agent",
      "claude",
      "codex",
      "cursor",
      "gemini",
      "assistant",
      "automation",
      "connect",
    ],
    action: "Open",
  },
  "app.agentsBrowserSetup": {
    title: "Copy the coding-agent setup for the browser",
    section: "Settings",
    keywords: ["mcp", "webmcp", "chrome devtools", "claude code", "agent", "config", "json", "connect"],
    action: "Copy command",
  },
  // The desktop app's MCP server for coding agents (desktop/mcp.cjs).
  "app.mcp": {
    title: "Let coding agents use the app",
    section: "Settings",
    keywords: ["mcp", "claude code", "agent", "server", "automation", "api"],
    action: "Toggle",
  },
  "app.mcpSetup": {
    title: "Copy the coding-agent setup",
    section: "Settings",
    keywords: ["mcp", "claude code", "codex", "gemini", "cursor", "token", "config", "json", "connect"],
    action: "Copy command",
  },
  "app.mcpNewToken": {
    title: "Make a new coding-agent token",
    section: "Settings",
    keywords: ["mcp", "token", "revoke", "reset"],
    action: "Replace",
  },
  "app.mcpExportFolder": {
    title: "Choose the folder for coding agents' exports",
    section: "Settings",
    keywords: ["mcp", "agent", "export", "download", "save", "folder", "directory"],
    action: "Choose",
  },
  // The desktop app's updater (desktop/updates.cjs).
  "app.autoUpdate": {
    title: "Check for updates automatically",
    section: "Settings",
    keywords: ["update", "upgrade", "version", "release", "auto"],
    action: "Toggle",
  },
  "app.keepUpdated": {
    title: "Update the interface without reinstalling",
    section: "Settings",
    keywords: ["update", "interface", "web", "bundle", "reload", "keep updated"],
    action: "Toggle",
  },
  // --- Library
  "library.openInBench": {
    title: "Open in Bench",
    section: "Library",
    keywords: ["bench", "assemble", "root", "base"],
    action: "Open",
  },
  "library.addHoles": {
    title: "Add holes to this part",
    section: "Library",
    keywords: ["drill", "screw", "holes"],
    action: "Open",
  },
  "library.render": {
    title: "Retry the preview",
    section: "Library",
    keywords: ["preview", "refresh", "retry", "render"],
  },
  "library.downloadStl": {
    title: "Download STL",
    section: "Library",
    keywords: ["export", "save", "print"],
    action: "Download",
    keys: [["D"]],
  },
  "library.download3mf": {
    title: "Download 3MF",
    section: "Library",
    keywords: ["export", "save", "print", "slicer"],
    action: "Download",
  },
  "library.downloadProject": {
    title: "Download OpenSCAD project",
    section: "Library",
    keywords: ["openscad", "scad", "zip", "source", "export", "cad", "edit", "standalone"],
    action: "Download",
  },
  "library.openInSlicer": {
    title: "Open in slicer",
    section: "Library",
    keywords: ["slice", "prusaslicer", "orcaslicer", "bambu", "cura", "3mf", "print"],
    action: "Open",
  },
  "library.print": {
    title: "Print with EasyPrint…",
    section: "Library",
    keywords: ["prusa", "easyprint", "slice", "share", "phone", "tablet", "3mf", "stl", "print"],
    action: "Open",
  },
  "library.layerling": {
    title: "Copy for Layerling",
    section: "Library",
    keywords: ["clipboard", "slicer"],
    action: "Copy",
  },
  "library.solidcraft": {
    title: "Send to SolidCraft",
    section: "Library",
    keywords: ["cad", "insert", "mesh", "3mf", "export"],
    action: "Send",
  },
  "library.parameters": {
    title: "Show the parameters",
    section: "Library",
    keywords: ["form", "settings", "size", "drawer", "edit"],
  },
  "library.resetParams": {
    title: "Reset the parameters",
    section: "Library",
    keywords: ["catalogue", "defaults", "reset all"],
    action: "Reset",
  },
  "library.source": {
    title: "Open the part's source",
    section: "Library",
    keywords: ["upstream", "licence", "license", "original"],
    action: "Open",
  },
  "library.undo": { title: "Undo", section: "Library", keywords: ["back"], keys: [["Mod", "Z"]] },
  "library.redo": { title: "Redo", section: "Library", keywords: ["again"], keys: [["Mod", "Shift", "Z"]] },
  // --- Bench
  "bench.attach": { title: "Attach a part…", section: "Bench", keywords: ["add", "slot", "place"] },
  "bench.selectRoot": {
    title: "Select the base part",
    section: "Bench",
    keywords: ["root", "handles", "resize"],
    action: "Select",
    keys: [["B"]],
  },
  "bench.deselect": { title: "Deselect", section: "Bench", keywords: ["clear selection"], keys: [["Esc"]] },
  "bench.move": {
    title: "Move the selected part",
    section: "Bench",
    keywords: ["slot", "reseat"],
    keys: [["M"]],
    action: "Move",
  },
  "bench.remove": {
    title: "Remove the selected part",
    section: "Bench",
    keywords: ["delete"],
    keys: [["Delete"]],
    action: "Remove",
  },
  "bench.turnLeft": {
    title: "Turn the selected part counter-clockwise",
    section: "Bench",
    keywords: ["rotate", "spin", "90"],
    action: "Turn",
    keys: [["Shift", "R"]],
  },
  "bench.turnRight": {
    title: "Turn the selected part clockwise",
    section: "Bench",
    keywords: ["rotate", "spin", "90"],
    action: "Turn",
    keys: [["R"]],
  },
  "bench.measure": {
    title: "Measure distances",
    section: "Bench",
    keywords: ["ruler", "dimensions", "distance", "edges", "clearance", "pin", "exact", "position"],
    keys: [["E"]],
    action: "Toggle",
  },
  "bench.crop": {
    title: "Crop to the selected part",
    section: "Bench",
    keywords: ["isolate", "only", "section"],
    action: "Toggle",
  },
  "bench.fold": {
    title: "Fold for printing",
    section: "Bench",
    keywords: ["openconnect", "print", "side", "hinge", "strength", "layers", "folded"],
    action: "Toggle",
  },
  "bench.foldSplit": {
    title: "Split for printing",
    section: "Bench",
    keywords: ["fold", "openconnect", "print", "side", "glue", "halves", "strength", "layers"],
    action: "Toggle",
  },
  "bench.printLayout": {
    title: "Show it folded for printing",
    section: "Bench",
    keywords: ["fold", "folded", "split", "preview", "print", "layout", "openconnect"],
    action: "Toggle",
  },
  "bench.startOver": {
    title: "Start over",
    section: "Bench",
    keywords: ["new", "clear", "reset", "empty"],
  },
  "bench.downloadStl": {
    title: "Download STL",
    section: "Bench",
    keywords: ["export", "save", "print", "body"],
    action: "Download",
    keys: [["D"]],
  },
  "bench.download3mf": {
    title: "Download 3MF",
    section: "Bench",
    keywords: ["export", "save", "print", "slicer", "bodies"],
    action: "Download",
  },
  "bench.openInSlicer": {
    title: "Open in slicer",
    section: "Bench",
    keywords: ["slice", "prusaslicer", "orcaslicer", "bambu", "cura", "3mf", "print", "bodies"],
    action: "Open",
  },
  "bench.downloadScad": {
    title: "Download .scad",
    section: "Bench",
    keywords: ["openscad", "source", "export"],
    action: "Download",
  },
  "bench.downloadProject": {
    title: "Download OpenSCAD project",
    section: "Bench",
    keywords: ["openscad", "scad", "zip", "source", "export", "cad", "edit", "standalone"],
    action: "Download",
  },
  "bench.downloadConfig": {
    title: "Download bench file",
    section: "Bench",
    keywords: ["config", "bench.json", "save", "export", "share"],
    action: "Download",
  },
  "bench.print": {
    title: "Print with EasyPrint…",
    section: "Bench",
    keywords: ["prusa", "easyprint", "slice", "share", "phone", "tablet", "3mf", "stl", "print", "bodies"],
    action: "Open",
  },
  "bench.shareLink": {
    title: "Send this bench to another device",
    section: "Bench",
    keywords: ["share", "link", "url", "phone", "copy", "airdrop", "address"],
    action: "Share",
  },
  "bench.layerling": {
    title: "Copy for Layerling",
    section: "Bench",
    keywords: ["clipboard", "slicer"],
    action: "Copy",
  },
  "bench.solidcraft": {
    title: "Send to SolidCraft",
    section: "Bench",
    keywords: ["cad", "insert", "mesh", "3mf", "export", "bodies"],
    action: "Send",
  },
  "bench.importConfig": {
    title: "Import bench file…",
    section: "Bench",
    keywords: ["config", "load", "open", "bench.json"],
    action: "Choose a file",
  },
  "bench.loadPreset": { title: "Load a saved preset…", section: "Bench", keywords: ["preset", "saved"] },
  "bench.retry": { title: "Retry the preview", section: "Bench", keywords: ["render", "again"] },
  "bench.undo": { title: "Undo", section: "Bench", keywords: ["back"], keys: [["Mod", "Z"]] },
  "bench.redo": { title: "Redo", section: "Bench", keywords: ["again"], keys: [["Mod", "Shift", "Z"]] },
  // --- Holes
  "holes.holeType": {
    title: "Hole type…",
    section: "Holes",
    keywords: ["preset", "screw", "insert", "nut", "magnet", "slot"],
  },
  "holes.selectAll": {
    title: "Select all holes",
    section: "Holes",
    keywords: ["every"],
    action: "Select",
    keys: [["A"]],
  },
  "holes.deselect": { title: "Deselect", section: "Holes", keywords: ["clear selection"], keys: [["Esc"]] },
  "holes.delete": {
    title: "Delete the selected holes",
    section: "Holes",
    keywords: ["remove"],
    keys: [["Delete"]],
    action: "Delete",
  },
  "holes.searchTypes": {
    title: "Search the hole types",
    section: "Holes",
    keywords: ["find", "preset", "screw", "filter"],
    keys: [["/"]],
  },
  "holes.invertSlice": {
    title: "Cut off the other side",
    section: "Holes",
    keywords: ["slice", "invert", "flip", "swap", "plane", "keep"],
  },
  "holes.repeat": {
    title: "Repeat the selected hole…",
    section: "Holes",
    keywords: ["pattern", "array", "row", "grid", "circle", "copies"],
    action: "Open",
    keys: [["R"]],
  },
  "holes.snap": {
    title: "Snap to the face's points and lines",
    section: "Holes",
    keywords: ["snapping", "guides"],
    action: "Toggle",
  },
  "holes.measure": {
    title: "Measure distances",
    section: "Holes",
    keywords: ["ruler", "dimensions", "distance", "edges", "center", "option", "alt"],
    keys: [["M"]],
    action: "Toggle",
  },
  "holes.pitch": {
    title: "Measure spacing…",
    section: "Holes",
    keywords: [
      "pitch",
      "gridfinity",
      "magnet",
      "skadis",
      "skådis",
      "mod-grid",
      "modgrid",
      "opengrid",
      "molle",
    ],
  },
  "holes.flip": {
    title: "Flip the model upside down",
    section: "Holes",
    keywords: ["turn over", "invert"],
    action: "Toggle",
  },
  "holes.pickAnother": {
    title: "Pick another model",
    section: "Holes",
    keywords: ["change", "base", "start over", "new"],
  },
  "holes.downloadStl": {
    title: "Download STL",
    section: "Holes",
    keywords: ["export", "save", "print"],
    action: "Download",
    keys: [["D"]],
  },
  "holes.download3mf": {
    title: "Download 3MF",
    section: "Holes",
    keywords: ["export", "save", "print", "slicer"],
    action: "Download",
  },
  "holes.openInSlicer": {
    title: "Open in slicer",
    section: "Holes",
    keywords: ["slice", "prusaslicer", "orcaslicer", "bambu", "cura", "3mf", "print"],
    action: "Open",
  },
  "holes.downloadScad": {
    title: "Download .scad",
    section: "Holes",
    keywords: ["openscad", "source", "export"],
    action: "Download",
  },
  "holes.downloadProject": {
    title: "Download OpenSCAD project",
    section: "Holes",
    keywords: ["openscad", "scad", "zip", "source", "export", "cad", "edit", "standalone"],
    action: "Download",
  },
  "holes.print": {
    title: "Print with EasyPrint…",
    section: "Holes",
    keywords: ["prusa", "easyprint", "slice", "share", "phone", "tablet", "3mf", "stl", "print"],
    action: "Open",
  },
  "holes.layerling": {
    title: "Copy for Layerling",
    section: "Holes",
    keywords: ["clipboard", "slicer"],
    action: "Copy",
  },
  "holes.solidcraft": {
    title: "Send to SolidCraft",
    section: "Holes",
    keywords: ["cad", "insert", "mesh", "3mf", "export"],
    action: "Send",
  },
  "holes.retry": { title: "Retry the preview", section: "Holes", keywords: ["render", "again"] },
  "holes.undo": { title: "Undo", section: "Holes", keywords: ["back"], keys: [["Mod", "Z"]] },
  "holes.redo": { title: "Redo", section: "Holes", keywords: ["again"], keys: [["Mod", "Shift", "Z"]] },
  // --- 3D view
  "view.fit": {
    title: "Fit the view",
    section: "3D view",
    keywords: ["zoom", "frame", "centre", "center"],
    keys: [["F"]],
  },
  "view.helpers": {
    title: "Show or hide the helpers",
    section: "3D view",
    keywords: ["grid", "markers", "labels", "handles"],
    keys: [["H"]],
    action: "Toggle",
  },
  "view.camera": {
    title: "View from…",
    section: "3D view",
    keywords: ["camera", "angle", "home", "top", "front", "right"],
  },
  // --- Help
  "app.shortcuts": {
    title: "Keyboard shortcuts",
    section: "Help",
    keywords: ["keys", "help", "cheat sheet"],
    keys: [["?"]],
    action: "Show",
  },
  "app.guides": {
    title: "Open the guides",
    section: "Help",
    keywords: ["docs", "documentation", "help", "manual", "getting started", "tutorial"],
    action: "Open",
  },
  "app.website": {
    title: "Open the website",
    section: "Help",
    keywords: ["home", "homepage", "landing page", "site", "connector foundry"],
    action: "Open",
  },
  "app.github": {
    title: "Open the GitHub repository",
    section: "Help",
    keywords: ["source", "code", "repo"],
    action: "Open",
  },
  "app.issue": {
    title: "Report an issue",
    section: "Help",
    keywords: ["bug", "github", "feedback", "problem"],
    action: "Open",
  },
  "app.easyprint": {
    title: "Open Prusa EasyPrint",
    section: "Help",
    keywords: ["printables", "slice", "prusa", "print", "cloud", "phone"],
    action: "Open",
  },
  "app.layerling": {
    title: "Open Layerling",
    section: "Help",
    keywords: ["layerling.com", "slicer", "editor", "paste", "bookmark"],
    action: "Open",
  },
  "app.releases": {
    title: "Download the desktop app",
    section: "Help",
    keywords: ["mac", "windows", "electron", "release"],
    action: "Open",
  },
  "app.install": {
    title: "Install the app",
    section: "Help",
    keywords: ["home screen", "add to home screen", "pwa", "phone", "tablet", "offline", "icon"],
    action: "Install",
  },
  "app.checkUpdates": {
    title: "Check for updates",
    section: "Help",
    keywords: ["update", "upgrade", "new version", "release", "download"],
    action: "Check",
  },
  "app.restartToUpdate": {
    title: "Restart to update",
    section: "Help",
    keywords: ["update", "upgrade", "install", "relaunch", "new version"],
    action: "Restart",
  },
});

/** @typedef {keyof typeof BUILTIN_COMMANDS} BuiltinCommandId */

/**
 * @typedef {object} BuiltinBinding
 * @property {boolean} [when] false leaves the command out (nothing selected, nothing to undo)
 * @property {string} [id] a different id for one of several (a body's STL download)
 * @property {string} [title] a title that says more ("Undo choose base part")
 * @property {string} [section] another heading, on a page of its own (a picker's "History")
 * @property {string} [subtitle]
 * @property {string[]} [keywords] added to the catalogue's
 * @property {(save?: import("./download.js").SaveFile) => void} [run] the whole behaviour, as its only
 *   action; a download's takes the save function its file goes to (CommandAction)
 * @property {CommandAction[]} [actions]
 * @property {() => import("./commands.js").CommandPage} [page]
 * @property {boolean} [checked]
 * @property {false | string} [disabled]
 * @property {boolean} [searchOnly]
 * @property {string} [alias]
 * @property {string} [hotkey]
 * @property {any} [icon]
 */

/**
 * A built-in command with its behaviour bound, or null when `when` is false.
 * @param {BuiltinCommandId} id
 * @param {BuiltinBinding} [binding]
 * @returns {Command | null}
 */
export function builtin(id, binding = {}) {
  const { when = true, run, keywords, ...rest } = binding;
  if (!when) return null;
  /** @type {BuiltinMeta} */
  const meta = BUILTIN_COMMANDS[id];
  /** @type {Command} */
  const command = {
    id,
    title: meta.title,
    section: meta.section,
    keywords: [...(meta.keywords ?? []), ...(keywords ?? [])],
    keys: meta.keys?.map((chord) => [...chord]),
  };
  // A binding left undefined (`title: moving ? "Stop moving…" : undefined`)
  // keeps the catalogue's value rather than blanking it.
  for (const [key, value] of Object.entries(rest)) if (value !== undefined) command[key] = value;
  if (run) command.actions = [{ title: meta.action ?? "Run", run }];
  return command;
}

/**
 * A catalogue part as a row: its name, its confidence as the badge (the
 * accessible name reads "Flat plate exact", as in every part list), its
 * system, its gallery thumbnail when the build found one (sync-scad.mjs).
 * An imported mesh has no system.
 * @param {any} part a catalogue.json entry
 * @param {{ id: string, actions: CommandAction[], section?: string, searchOnly?: boolean,
 *   checked?: boolean }} options
 * @returns {Command}
 */
export function partCommand(part, { id, actions, section = "Parts", searchOnly = false, checked }) {
  return {
    id,
    title: part.name,
    badge: part.confidence,
    subtitle: part.system ?? "Imported",
    section,
    keywords: [part.id, part.system ?? "imported", ...(part.keywords ?? [])],
    thumbnail: part.thumbnail,
    actions,
    searchOnly,
    checked,
  };
}

/**
 * A catalogue preset (cataloguePresets.js) as a row, found by typing: its
 * name, what it is a setup of, its first part's thumbnail — and that
 * part's confidence as the badge when it is the only one.
 * @param {import("./cataloguePresets.js").Preset} preset
 * @param {Map<string, any>} partsById
 * @param {{ actions: CommandAction[] }} options
 * @returns {Command}
 */
export function presetCommand(preset, partsById, { actions }) {
  const parts = presetParts(preset, partsById) ?? [];
  return {
    id: `preset:${preset.id}`,
    title: preset.name,
    badge: parts.length === 1 ? parts[0].confidence : undefined,
    subtitle: presetSubtitle(preset, partsById),
    section: "Presets",
    keywords: presetKeywords(preset, partsById),
    thumbnail: parts[0]?.thumbnail,
    actions,
    searchOnly: true,
  };
}

// --- Links ---------------------------------------------------------------
// A command that is a web page: Enter opens it, Mod+Enter copies it.

/**
 * Opens a page in a new tab — in the desktop app, the system browser, which
 * every window.open() is handed to (web/desktop/main.cjs).
 * @param {string} url
 */
export function openLink(url) {
  window.open(url, "_blank", "noopener,noreferrer");
}

/**
 * Puts a link on the clipboard and says so (commandHud.js). Called straight
 * from the key or the click: browsers let a page write the clipboard only
 * while handling the user's gesture.
 * @param {string} url
 */
export function copyLink(url) {
  copyText(url, "Link copied", "The browser didn't let the app copy the link");
}

/**
 * Puts text on the clipboard and says so, or says it couldn't — under the
 * same rule as copyLink(): straight from the key or the click.
 * @param {string} text
 * @param {string} done what the HUD says once it is copied
 * @param {string} [failure] what it says when the browser refuses
 */
export function copyText(text, done, failure = "The app couldn't copy that") {
  const failed = () => showCommandHud(failure);
  if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return failed();
  navigator.clipboard.writeText(text).then(() => showCommandHud(done), failed);
}

/**
 * A link command's actions: open it (Enter), copy it (Mod+Enter).
 * @param {string} url
 * @returns {CommandAction[]}
 */
export function linkActions(url) {
  return [
    { title: "Open", run: () => openLink(url) },
    { title: "Copy link", run: () => copyLink(url) },
  ];
}

// --- Guides --------------------------------------------------------------
// Every guide the website publishes, each a link of its own. Which guides
// there are is scripts/build-docs.mjs's DOC_GROUPS, in its order; a unit
// test holds this list to it, so no row leads to a page that isn't there.
// `name` goes into the title: "Open the Holes guide", not "Holes guide",
// which would outrank Go to Holes when someone types `holes`.
export const GUIDES = Object.freeze([
  { slug: "getting-started", name: "getting started", keywords: ["tutorial", "introduction", "first steps"] },
  { slug: "desktop", name: "desktop app", keywords: ["install", "mac", "macos", "windows", "electron"] },
  { slug: "cli", name: "command line", keywords: ["cli", "terminal", "foundry", "python"] },
  { slug: "bench", name: "Bench", keywords: ["assembly", "combine"] },
  { slug: "holes", name: "Holes", keywords: ["drill", "screw holes", "magnets"] },
  { slug: "joints", name: "joints", keywords: ["flange", "fused", "bolted", "connection"] },
  { slug: "overrides", name: "user overrides", keywords: ["saved defaults", "parameters"] },
  {
    slug: "interop",
    name: "other tools",
    keywords: ["slicer", "cad", "openscad", "fusion", "freecad", "step", "3mf", "stl", "export", "import"],
  },
  {
    slug: "ai-agents",
    name: "AI agents",
    keywords: ["mcp", "webmcp", "claude", "codex", "cursor", "gemini", "chrome devtools", "assistant"],
  },
  {
    slug: "systems",
    name: "systems",
    keywords: ["gridfinity", "opengrid", "skadis", "bitbeam", "lego", "community", "links", "pitch"],
  },
  {
    slug: "licences",
    name: "licences",
    keywords: ["license", "commercial", "sell", "attribution", "creative commons", "cc", "mit"],
  },
  { slug: "accuracy", name: "accuracy", keywords: ["references", "verify", "exact", "fit"] },
  {
    slug: "legal",
    name: "legal and privacy",
    keywords: ["trademark", "disclaimer", "warranty", "data", "cookies", "affiliation"],
  },
]);

/**
 * A guide's page on the website.
 * @param {string} slug
 */
export function guideUrl(slug) {
  return `${GUIDES_URL}${slug}/`;
}

/**
 * A row per guide, found by typing, as the parts are: on an empty query
 * Help lists the guides' index (app.guides) and not nine rows more.
 * @returns {Command[]}
 */
export function guideCommands() {
  return GUIDES.map(({ slug, name, keywords }) => ({
    id: `guide:${slug}`,
    title: `Open the ${name} guide`,
    section: "Help",
    keywords: ["docs", "documentation", "manual", ...keywords],
    searchOnly: true,
    actions: linkActions(guideUrl(slug)),
  }));
}
