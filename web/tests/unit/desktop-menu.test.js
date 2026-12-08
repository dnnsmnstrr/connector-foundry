import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { BUILTIN_COMMANDS } from "../../src/lib/commandCatalog.js";
import { runMenuCommands, watchDesktopMenu } from "../../src/lib/desktopMenu.js";
import { SHORTCUT_SECTIONS } from "../../src/lib/shortcuts.js";

const require = createRequire(import.meta.url);
const { MENU_COMMANDS, buildApplicationMenu, menuTemplate, setupMenu } = require("../../desktop/menu.cjs");

// Lets the promises a call started settle.
const tick = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

const APP_URL = "foundry://app/app/";

/** The template for one platform, and what its items asked the page to run. */
function template(isMac, { devTools = false } = {}) {
  const ran = [];
  const checks = [];
  const menus = menuTemplate({
    isMac,
    appName: "Connector Foundry",
    devTools,
    run: (commands) => ran.push(commands),
    checkForUpdates: () => checks.push(true),
  });
  return { menus, ran, checks };
}

const labelled = (items, label) => items.find((item) => item.label === label);

test("every menu command is one of the palette's, under a key the shortcuts sheet lists", () => {
  const sheet = new Set(
    SHORTCUT_SECTIONS.flatMap((s) => s.rows.flatMap((r) => r.keys)).map((c) => c.join("+")),
  );
  const keys = new Set();
  for (const [name, item] of Object.entries(MENU_COMMANDS)) {
    assert.ok(item.label, name);
    assert.ok(item.commands.length > 0, name);
    for (const id of item.commands)
      assert.ok(Object.hasOwn(BUILTIN_COMMANDS, id), `${name}: no command "${id}"`);
    // Cmd on a Mac and Ctrl elsewhere, with one key: the sheet's "Mod".
    const key = /^CmdOrCtrl\+(.)$/.exec(item.accelerator)?.[1];
    assert.ok(key, `${name}: ${item.accelerator}`);
    assert.ok(sheet.has(`Mod+${key}`), `${name}: Mod+${key} is not on the shortcuts sheet`);
    assert.ok(!keys.has(key), `${name}: ${item.accelerator} is taken twice`);
    keys.add(key);
  }
  // The keys the page takes for itself before the menu sees them, and the
  // roles' own: none of them is given away.
  for (const taken of ["Z", "K", "C", "V", "X", "A", "Q", "W", "M", "H", "0"])
    assert.ok(!keys.has(taken), taken);
});

test("on a Mac, Settings… is in the app menu under Cmd+comma, after Check for Updates…", () => {
  const { menus, ran, checks } = template(true);
  assert.deepEqual(
    menus.map((menu) => menu.label ?? menu.role),
    ["Connector Foundry", "File", "editMenu", "View", "windowMenu"],
  );
  const app = menus[0].submenu;
  assert.deepEqual(
    app.map((item) => item.label ?? item.role ?? item.type),
    [
      "about",
      "Check for Updates…",
      "separator",
      "Settings…",
      "separator",
      "services",
      "separator",
      "hide",
      "hideOthers",
      "unhide",
      "separator",
      "quit",
    ],
  );
  const settings = labelled(app, "Settings…");
  assert.equal(settings.accelerator, "CmdOrCtrl+,");
  settings.click();
  assert.deepEqual(ran, [["app.settings"]]);
  labelled(app, "Check for Updates…").click();
  assert.deepEqual(checks, [true]);
  // File keeps to Close: Quit and Settings… are the app menu's.
  assert.deepEqual(labelled(menus, "File").submenu, [{ role: "close" }]);
});

test("off the Mac, Settings… is in File under Ctrl+comma", () => {
  const { menus, ran } = template(false);
  assert.deepEqual(
    menus.map((menu) => menu.label ?? menu.role),
    ["File", "editMenu", "View", "windowMenu"],
  );
  const file = labelled(menus, "File").submenu;
  assert.deepEqual(
    file.map((item) => item.label ?? item.role ?? item.type),
    ["Settings…", "separator", "close", "separator", "quit"],
  );
  assert.equal(file[0].accelerator, "CmdOrCtrl+,");
  file[0].click();
  assert.deepEqual(ran, [["app.settings"]]);
});

test("View has the three tabs under Mod+1 to 3, and the developer tools only when asked", () => {
  for (const isMac of [true, false]) {
    const { menus, ran } = template(isMac);
    const view = labelled(menus, "View").submenu;
    assert.deepEqual(
      view.map((item) => item.label ?? item.role ?? item.type),
      [
        "Library",
        "Bench",
        "Holes",
        "separator",
        "resetZoom",
        "zoomIn",
        "zoomOut",
        "separator",
        "togglefullscreen",
      ],
    );
    assert.deepEqual(
      view.slice(0, 3).map((item) => item.accelerator),
      ["CmdOrCtrl+1", "CmdOrCtrl+2", "CmdOrCtrl+3"],
    );
    for (const item of view.slice(0, 3)) item.click();
    assert.deepEqual(ran, [["app.library"], ["app.bench"], ["app.holes"]]);
  }
  const dev = labelled(template(true, { devTools: true }).menus, "View").submenu;
  assert.equal(dev.at(-1).role, "toggleDevTools");
});

test("Find… is appended to the role's Edit menu, whatever that holds", () => {
  // Electron as buildApplicationMenu() uses it: a built menu's items, and
  // a submenu to append to.
  class MenuItem {
    constructor(options) {
      Object.assign(this, options);
    }
  }
  const build = (items) => ({
    items: items.map((item) => ({
      ...item,
      // A role's menu comes with the role's own items.
      submenu:
        item.role === "editMenu"
          ? {
              items: [{ role: "undo" }],
              append(i) {
                this.items.push(i);
              },
            }
          : item.submenu,
    })),
  });
  const ran = [];
  const menu = buildApplicationMenu(
    { Menu: { buildFromTemplate: build }, MenuItem },
    {
      isMac: true,
      appName: "Connector Foundry",
      devTools: false,
      run: (c) => ran.push(c),
      checkForUpdates() {},
    },
  );
  const edit = menu.items.find((item) => item.role === "editMenu").submenu.items;
  assert.deepEqual(
    edit.map((item) => item.label ?? item.role ?? item.type),
    ["undo", "separator", "Find…"],
  );
  assert.ok(edit[2] instanceof MenuItem);
  assert.equal(edit[2].accelerator, "CmdOrCtrl+F");
  edit[2].click();
  // The hole types' search where a Holes tab has one, else the Library's.
  assert.deepEqual(ran, [["holes.searchTypes", "app.searchParts"]]);
});

// The main process as menu.cjs sees it: the handler it registers, a window
// whose page may be loading, and what was sent to that page.
function host({ loading = false, open = true } = {}) {
  const sent = [];
  const handlers = {};
  const webContents = { isLoading: () => loading, send: (channel) => sent.push(channel) };
  const state = { window: open ? { webContents } : null, opened: 0 };
  const menu = setupMenu({
    ipcMain: { handle: (channel, listener) => (handlers[channel] = listener) },
    getWindow: () => state.window,
    openWindow: () => {
      state.opened += 1;
      state.window ??= { webContents };
    },
    isAppURL: (url) => url.startsWith("foundry://app/"),
  });
  const take = (event = { sender: webContents, senderFrame: { url: APP_URL } }) =>
    handlers["menu:take"](event);
  return { menu, sent, state, take, webContents };
}

test("a chosen item waits for the page, which is told and takes it once", () => {
  const { menu, sent, state, take } = host();
  assert.equal(take(), null);
  menu.run(MENU_COMMANDS.settings.commands);
  assert.equal(state.opened, 1);
  assert.deepEqual(sent, ["menu:command"]);
  assert.deepEqual(take(), ["app.settings"]);
  assert.equal(take(), null);
  // The latest wins, as the latest key would.
  menu.run(["app.library"]);
  menu.run(["app.holes"]);
  assert.deepEqual(take(), ["app.holes"]);
});

test("with no window open, or a page still loading, the item is kept for the page's first ask", () => {
  const closed = host({ open: false });
  closed.menu.run(["app.settings"]);
  assert.equal(closed.state.opened, 1);
  assert.deepEqual(closed.menu.pending(), ["app.settings"]);

  const loading = host({ loading: true });
  loading.menu.run(["app.settings"]);
  // Nobody is listening yet: the page asks when it starts.
  assert.deepEqual(loading.sent, []);
  assert.deepEqual(loading.take(), ["app.settings"]);
});

test("only the app's own page takes a command", () => {
  const { menu, take, webContents } = host();
  menu.run(["app.settings"]);
  assert.equal(take({ sender: {}, senderFrame: { url: APP_URL } }), null);
  assert.equal(take({ sender: webContents, senderFrame: { url: "https://example.com/" } }), null);
  assert.equal(take({ sender: webContents }), null);
  assert.deepEqual(take(), ["app.settings"]);
});

/** A registry on which only `offered` can run, recording what did. */
function registry(offered) {
  const ran = [];
  return {
    ran,
    run(id) {
      if (!offered.includes(id)) return false;
      ran.push(id);
      return true;
    },
  };
}

const noDialog = { querySelector: () => null };

test("the page runs the first of an item's commands that is on offer", () => {
  const holes = registry(["holes.searchTypes", "app.searchParts"]);
  assert.equal(runMenuCommands(["holes.searchTypes", "app.searchParts"], holes, noDialog), true);
  assert.deepEqual(holes.ran, ["holes.searchTypes"]);

  const library = registry(["app.searchParts"]);
  assert.equal(runMenuCommands(["holes.searchTypes", "app.searchParts"], library, noDialog), true);
  assert.deepEqual(library.ran, ["app.searchParts"]);

  // Already on that tab: the command is not on offer, and nothing runs.
  assert.equal(runMenuCommands(["app.library"], registry([]), noDialog), false);
});

test("nothing runs from behind an open dialog, and nothing that is not a list of ids", () => {
  const settings = registry(["app.settings"]);
  const asked = [];
  const dialogOpen = {
    querySelector(selector) {
      asked.push(selector);
      return {};
    },
  };
  assert.equal(runMenuCommands(["app.settings"], settings, dialogOpen), false);
  assert.deepEqual(asked, ["dialog[open]"]);
  for (const ids of [null, undefined, "app.settings", { 0: "app.settings" }, [42, null, {}]]) {
    assert.equal(runMenuCommands(ids, settings, noDialog), false);
  }
  assert.deepEqual(settings.ran, []);
  // No document at all (a test, a worker): no dialog to be behind.
  assert.equal(runMenuCommands(["app.settings"], settings, null), true);
});

test("the page takes what waits when it starts, and again each time it is told", async () => {
  const waiting = [["app.settings"], null, ["app.holes"]];
  const listeners = new Set();
  const bridge = {
    menu: {
      take: async () => waiting.shift() ?? null,
      onCommand(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
  };
  const got = [];
  const stop = watchDesktopMenu((ids) => got.push(ids), bridge);
  await tick();
  assert.deepEqual(got, [["app.settings"]]);
  for (const listener of listeners) listener();
  await tick();
  // Told, but someone else took it: nothing to run.
  assert.deepEqual(got, [["app.settings"]]);
  for (const listener of listeners) listener();
  await tick();
  assert.deepEqual(got, [["app.settings"], ["app.holes"]]);
  stop();
  assert.equal(listeners.size, 0);
});

test("a take that answers after the page stopped watching runs nothing", async () => {
  const { promise, resolve: answer } = Promise.withResolvers();
  const bridge = { menu: { take: () => promise, onCommand: () => () => {} } };
  const got = [];
  const stop = watchDesktopMenu((ids) => got.push(ids), bridge);
  stop();
  answer(["app.settings"]);
  await tick();
  assert.deepEqual(got, []);
});

test("outside the desktop app, or in one whose menu has no commands, nothing is watched", async () => {
  const got = [];
  assert.doesNotThrow(() => watchDesktopMenu((ids) => got.push(ids), null)());
  assert.doesNotThrow(() => watchDesktopMenu((ids) => got.push(ids), /** @type {any} */ ({ updates: {} }))());
  // A take that fails (the window closing) is not an error.
  const failing = { menu: { take: () => Promise.reject(new Error("closed")) } };
  assert.doesNotThrow(() => watchDesktopMenu((ids) => got.push(ids), /** @type {any} */ (failing)));
  await tick();
  assert.deepEqual(got, []);
});
