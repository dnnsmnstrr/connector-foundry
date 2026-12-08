// The application menu, and the items in it that are the page's own
// commands: Settings… under Cmd+, where every Mac app keeps it (Ctrl+, on
// Windows and Linux), the three tabs under Cmd/Ctrl+1 to 3 in View, and
// Find… under Cmd/Ctrl+F in Edit. Those chords are the browser's in a tab
// (its settings, its tabs, find in page), so the web app leaves them
// alone; the desktop app has no such owner, and a key that does nothing
// where every other app answers it is what makes a wrapped page feel like
// one.
//
// An item runs a command of the palette's (src/lib/commandCatalog.js) by
// id, so the menu can't do anything a person couldn't from Mod+K, and the
// page decides whether it applies now (src/lib/desktopMenu.js: not from
// behind an open dialog). The ids wait here until the page takes them, as
// a launch's file does (launch-files.cjs): Settings… chosen with no window
// open (macOS keeps running without one) opens a window, whose page asks
// when it starts.
//
// The page sees a keydown before the menu does, and a key it cancels never
// gets here: Cmd/Ctrl+Z stays the tab's own undo, and Cmd/Ctrl+K the
// palette's, with Edit's Undo for the keys the page leaves alone.

/**
 * The menu's items that run a command of the page's: the label, the key,
 * and the ids to try in order — the first one on offer runs. Find… is the
 * hole types' search in a Holes tab with a model open, and the Library's
 * everywhere else, as the "/" key is.
 * tests/unit/desktop-menu.test.js holds every id to the palette's
 * catalogue and every key to a row of the shortcuts sheet.
 * @type {Readonly<Record<string, { label: string, accelerator: string, commands: readonly string[] }>>}
 */
const MENU_COMMANDS = Object.freeze({
  settings: { label: "Settings…", accelerator: "CmdOrCtrl+,", commands: ["app.settings"] },
  library: { label: "Library", accelerator: "CmdOrCtrl+1", commands: ["app.library"] },
  bench: { label: "Bench", accelerator: "CmdOrCtrl+2", commands: ["app.bench"] },
  holes: { label: "Holes", accelerator: "CmdOrCtrl+3", commands: ["app.holes"] },
  find: { label: "Find…", accelerator: "CmdOrCtrl+F", commands: ["holes.searchTypes", "app.searchParts"] },
});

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
 * }} options `run` sends an item's commands to the page; `devTools` adds the developer tools to View
 * @returns {any[]}
 */
function menuTemplate({ isMac, appName, devTools, run, checkForUpdates }) {
  /** @param {keyof typeof MENU_COMMANDS} key */
  const command = (key) => {
    const { label, accelerator, commands } = MENU_COMMANDS[key];
    return { label, accelerator, click: () => run(commands) };
  };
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
        ? [{ role: "close" }]
        : [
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
        command("library"),
        command("bench"),
        command("holes"),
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
 * Keeps the commands a menu item asked for until the page takes them.
 * @param {{
 *   ipcMain: { handle: (channel: string, listener: Function) => void },
 *   getWindow: () => any,
 *   openWindow: () => void,
 *   isAppURL: (url: string) => boolean,
 * }} host `openWindow` shows the window, creating it when it was closed
 */
function setupMenu({ ipcMain, getWindow, openWindow, isAppURL }) {
  /** @type {readonly string[] | null} */
  let pending = null;

  // The page asks when it starts, and again whenever it is told an item
  // was chosen: one chosen before the page was listening is not lost.
  ipcMain.handle("menu:take", (/** @type {any} */ event) => {
    const window = getWindow();
    if (!window || event.sender !== window.webContents || !isAppURL(event.senderFrame?.url ?? ""))
      return null;
    const commands = pending;
    pending = null;
    return commands ? [...commands] : null;
  });

  return {
    /** A menu item was chosen: the latest wins, as the latest key would. */
    run(/** @type {readonly string[]} */ commands) {
      pending = commands;
      openWindow();
      const window = getWindow();
      if (window && !window.webContents.isLoading()) window.webContents.send("menu:command");
    },
    /** For tests: the commands that are waiting. */
    pending: () => pending,
  };
}

module.exports = { MENU_COMMANDS, buildApplicationMenu, menuTemplate, setupMenu };
