// The application menu, and the items in it that are the app's own, under
// the keys every other app answers: Settings… under Cmd+, where Mac apps
// keep it (Ctrl+, on Windows and Linux), Open… under Cmd/Ctrl+O and
// Export STL… under Cmd/Ctrl+E in File, Find… under Cmd/Ctrl+F in Edit,
// and the three tabs under Cmd/Ctrl+1 to 3 in View, the open one ticked.
// Those chords are the browser's in a tab (its settings, its tabs, open a
// file, find in page), so the web app leaves them alone; the desktop app
// has no such owner, and a key that does nothing where every other app
// answers it is what makes a wrapped page feel like one.
//
// All but Open… run a command of the palette's (src/lib/commandCatalog.js)
// by id, so the menu can't do anything a person couldn't from Mod+K, and
// the page decides whether it applies now (src/lib/desktopMenu.js: not
// from behind an open dialog). The ids wait here until the page takes
// them, as a launch's file does (launch-files.cjs): Settings… chosen with
// no window open (macOS keeps running without one) opens a window, whose
// page asks when it starts. Open… is the main process's: a page can only
// show a file chooser from a click or a key of its own, which a menu item
// is not, so the system's dialog is opened here and the file goes the way
// one the app is opened with does.
//
// The page says which tab it shows (the preload's menu.setTab()), and
// View ticks that one. A tab's item is only ever ticked on the page's
// word: choosing one from behind a dialog switches nothing, and the tick
// goes back where it was.
//
// The page sees a keydown before the menu does, and a key it cancels never
// gets here: Cmd/Ctrl+Z stays the tab's own undo, Cmd/Ctrl+K the
// palette's, and Cmd/Ctrl+A outside a text field every hole rather than
// every word on the page, with Edit's roles for the keys the page leaves
// alone.

/**
 * The menu's items that run a command of the page's: the label, the key,
 * and the ids to try in order — the first one on offer runs. Find… is the
 * hole types' search in a Holes tab with a model open, and the Library's
 * everywhere else, as the "/" key is; Export STL… is the open tab's
 * download, as "D" is. `tab` marks the items View ticks.
 * tests/unit/desktop-menu.test.js holds every id to the palette's
 * catalogue and every key to a row of the shortcuts sheet.
 * @type {Readonly<Record<string, { label: string, accelerator: string, commands: readonly string[], tab?: string }>>}
 */
const MENU_COMMANDS = Object.freeze({
  settings: { label: "Settings…", accelerator: "CmdOrCtrl+,", commands: ["app.settings"] },
  exportStl: {
    label: "Export STL…",
    accelerator: "CmdOrCtrl+E",
    commands: ["library.downloadStl", "bench.downloadStl", "holes.downloadStl"],
  },
  find: { label: "Find…", accelerator: "CmdOrCtrl+F", commands: ["holes.searchTypes", "app.searchParts"] },
  library: { label: "Library", accelerator: "CmdOrCtrl+1", commands: ["app.library"], tab: "library" },
  bench: { label: "Bench", accelerator: "CmdOrCtrl+2", commands: ["app.bench"], tab: "bench" },
  holes: { label: "Holes", accelerator: "CmdOrCtrl+3", commands: ["app.holes"], tab: "holes" },
});

/** File > Open…, which is not a command of the page's (see above). */
const MENU_OPEN = Object.freeze({ label: "Open…", accelerator: "CmdOrCtrl+O" });

/** The tabs the page may say it shows: App.jsx's modes. */
const TABS = Object.freeze(["library", "bench", "holes"]);

/**
 * A tab's item in View, for Menu.getMenuItemById().
 * @param {string} tab
 */
const tabItemId = (tab) => `tab-${tab}`;

/**
 * The menu bar as a template for Menu.buildFromTemplate(). Edit is the
 * role's own menu, whose items differ by platform and by Electron's
 * version; Find… is appended to it once built (buildApplicationMenu()).
 * @param {{
 *   isMac: boolean,
 *   appName: string,
 *   devTools: boolean,
 *   run: (commands: readonly string[]) => void,
 *   checkForUpdates: () => void,
 *   openFile: () => void,
 *   tab?: string,
 *   syncTabs?: () => void,
 * }} options `run` sends an item's commands to the page; `openFile` shows the Open dialog;
 *   `tab` is the one to tick, and `syncTabs` puts the tick back on the tab the page shows;
 *   `devTools` adds the developer tools to View
 * @returns {any[]}
 */
function menuTemplate({
  isMac,
  appName,
  devTools,
  run,
  checkForUpdates,
  openFile,
  tab = TABS[0],
  syncTabs = () => {},
}) {
  /** @param {keyof typeof MENU_COMMANDS} key */
  const command = (key) => {
    const { label, accelerator, commands } = MENU_COMMANDS[key];
    return { label, accelerator, click: () => run(commands) };
  };
  // A radio item ticks itself when chosen, before the page has switched
  // or refused to: the tick is put back, and moves on the page's word.
  /** @param {keyof typeof MENU_COMMANDS} key */
  const tabItem = (key) => {
    const { label, accelerator, commands, tab: name = "" } = MENU_COMMANDS[key];
    return {
      id: tabItemId(name),
      type: "radio",
      checked: name === tab,
      label,
      accelerator,
      click: () => {
        run(commands);
        syncTabs();
      },
    };
  };
  const files = [
    { ...MENU_OPEN, click: () => openFile() },
    { type: "separator" },
    command("exportStl"),
    { type: "separator" },
  ];
  return [
    // The standard app menu, with Check for Updates… and Settings… where
    // Mac apps keep them.
    ...(isMac
      ? [
          {
            label: appName,
            submenu: [
              { role: "about" },
              { label: "Check for Updates…", click: () => checkForUpdates() },
              { type: "separator" },
              command("settings"),
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      // Off the Mac there is no app menu: Settings… goes where Windows and
      // Linux apps without an Edit > Preferences keep it.
      submenu: isMac
        ? [...files, { role: "close" }]
        : [
            ...files,
            command("settings"),
            { type: "separator" },
            { role: "close" },
            { type: "separator" },
            { role: "quit" },
          ],
    },
    { role: "editMenu" },
    {
      label: "View",
      submenu: [
        tabItem("library"),
        tabItem("bench"),
        tabItem("holes"),
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
        ...(devTools ? [{ role: "toggleDevTools" }] : []),
      ],
    },
    { role: "windowMenu" },
  ];
}

/**
 * The built menu: the template, and Find… at the end of Edit.
 * @param {{ Menu: any, MenuItem: any }} electron
 * @param {Parameters<typeof menuTemplate>[0]} options
 */
function buildApplicationMenu({ Menu, MenuItem }, options) {
  const menu = Menu.buildFromTemplate(menuTemplate(options));
  const edit = menu.items.find((/** @type {any} */ item) => String(item.role).toLowerCase() === "editmenu");
  if (edit?.submenu) {
    const { label, accelerator, commands } = MENU_COMMANDS.find;
    edit.submenu.append(new MenuItem({ type: "separator" }));
    edit.submenu.append(new MenuItem({ label, accelerator, click: () => options.run(commands) }));
  }
  return menu;
}

/**
 * Keeps the commands a menu item asked for until the page takes them, and
 * the tab the page says it shows.
 * @param {{
 *   ipcMain: { handle: (channel: string, listener: Function) => void, on: (channel: string, listener: Function) => void },
 *   getWindow: () => any,
 *   openWindow: () => void,
 *   isAppURL: (url: string) => boolean,
 *   getMenu: () => any,
 * }} host `openWindow` shows the window, creating it when it was closed; `getMenu` is the
 *   application menu once it is set
 */
function setupMenu({ ipcMain, getWindow, openWindow, isAppURL, getMenu }) {
  /** @type {readonly string[] | null} */
  let pending = null;
  let tab = TABS[0];

  /** Whether an IPC message is from the window's own page. @param {any} event */
  const fromPage = (event) => {
    const window = getWindow();
    return Boolean(window && event.sender === window.webContents && isAppURL(event.senderFrame?.url ?? ""));
  };

  // Setting a radio item's `checked` ticks it and unticks the others.
  function syncTabs() {
    const item = getMenu()?.getMenuItemById(tabItemId(tab));
    if (item) item.checked = true;
  }

  // The page asks when it starts, and again whenever it is told an item
  // was chosen: one chosen before the page was listening is not lost.
  ipcMain.handle("menu:take", (/** @type {any} */ event) => {
    if (!fromPage(event)) return null;
    const commands = pending;
    pending = null;
    return commands ? [...commands] : null;
  });

  // The page's tab, when it starts and whenever it switches. Only a name
  // from the list: it picks a menu item by id.
  ipcMain.on("menu:tab", (/** @type {any} */ event, /** @type {unknown} */ name) => {
    if (!fromPage(event) || typeof name !== "string" || !TABS.includes(name)) return;
    tab = name;
    syncTabs();
  });

  return {
    /** A menu item was chosen: the latest wins, as the latest key would. */
    run(/** @type {readonly string[]} */ commands) {
      pending = commands;
      openWindow();
      const window = getWindow();
      if (window && !window.webContents.isLoading()) window.webContents.send("menu:command");
    },
    syncTabs,
    /** The tab the page last said it shows. */
    tab: () => tab,
    /** For tests: the commands that are waiting. */
    pending: () => pending,
  };
}

module.exports = { MENU_COMMANDS, MENU_OPEN, TABS, buildApplicationMenu, menuTemplate, setupMenu };
