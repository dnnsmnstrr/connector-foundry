import test from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { _electron as electron, expect } from "@playwright/test";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

// DESKTOP_EXECUTABLE selects a packaged build instead of the development
// launcher. It may be relative to web/, which is what CI passes.
const executable = process.env.DESKTOP_EXECUTABLE ? path.resolve(process.env.DESKTOP_EXECUTABLE) : null;
// Screenshots of the real window, kept as CI artifacts, are the only look
// at a platform's title bar this repository's maintainer may ever get.
const screenshots = fileURLToPath(
  new URL(`../../test-results/desktop/${process.platform}-${process.arch}/`, import.meta.url),
);

// A fresh profile with the updater's automatic checks off (desktop/updates.cjs):
// a test must never reach GitHub, let alone download a release.
async function newProfile(directory) {
  const profile = path.join(directory, "profile");
  await mkdir(profile, { recursive: true });
  await writeFile(path.join(profile, "updates.json"), JSON.stringify({ autoCheck: false }));
  return profile;
}

test(
  "bundled desktop renders offline and imports/exports files through Chromium",
  { timeout: 180_000 },
  async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "foundry-desktop-"));
    const profile = await newProfile(directory);
    await mkdir(screenshots, { recursive: true });
    let app;
    try {
      app = await electron.launch({
        ...(executable ? { executablePath: executable } : {}),
        args: [...(executable ? [] : ["."]), `--user-data-dir=${profile}`],
      });
      const page = await app.firstWindow();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      // The first render includes WASM engine startup; on slow CI VMs (Intel)
      // that outlasts expect's 5 s default, like the render waits below.
      await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeVisible({
        timeout: 90_000,
      });
      await page.screenshot({ path: path.join(screenshots, "library.png") });
      assert.equal(new URL(page.url()).protocol, "foundry:");
      // "Copy for Layerling" reaches the system clipboard: the one permission
      // main.cjs grants the app. Read back from the main process.
      await page.getByRole("button", { name: "Copy for Layerling" }).click();
      await expect(page.getByRole("button", { name: "Copied — paste in Layerling" })).toBeVisible();
      // Windows' clipboard hands text back with CRLF line endings here, in
      // the main process; Layerling reads it through the same Chromium
      // clipboard API it writes with, which is what the app uses too.
      const copied = (await app.evaluate(({ clipboard }) => clipboard.readText())).replace(/\r\n/g, "\n");
      assert.ok(copied.startsWith("LAYERLING/1\n"), JSON.stringify(copied.slice(0, 40)));
      assert.equal(JSON.parse(copied.slice("LAYERLING/1\n".length)).shapes[0].kind, "mesh");
      // The window is titled like the app, and the header row doubles as its
      // title bar on both desktops: the stylesheet picks the platform's class
      // and keeps the row clear of the native window controls Electron
      // overlays, whose bounds the renderer can read back.
      assert.equal(
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle()),
        "Connector Foundry",
      );
      const shell = await page.evaluate(() => {
        const header = document.querySelector(".mode-tabs");
        const style = getComputedStyle(header);
        const overlay = navigator.windowControlsOverlay;
        const rect = overlay?.visible ? overlay.getTitlebarAreaRect() : null;
        return {
          classes: [...document.documentElement.classList].sort(),
          header: header.getBoundingClientRect().toJSON(),
          paddingLeft: parseFloat(style.paddingLeft),
          paddingRight: parseFloat(style.paddingRight),
          width: window.innerWidth,
          overlay: rect && { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        };
      });
      const platformClass = { darwin: "desktop-mac", win32: "desktop-win" }[process.platform];
      assert.deepEqual(shell.classes, ["desktop", ...(platformClass ? [platformClass] : [])]);
      if (platformClass) {
        assert.ok(shell.overlay, `window controls overlay is active: ${JSON.stringify(shell)}`);
        assert.ok(
          shell.header.height >= shell.overlay.height,
          `header covers the title bar height: ${JSON.stringify(shell)}`,
        );
        // Whatever the overlay leaves of the row's width is where the controls
        // are; the padding must reach past them on that side.
        const controls = shell.width - shell.overlay.width;
        assert.ok(controls > 0, `window controls take some width: ${JSON.stringify(shell)}`);
        if (process.platform === "darwin")
          assert.ok(
            shell.paddingLeft >= shell.overlay.x,
            `header starts after the traffic lights: ${JSON.stringify(shell)}`,
          );
        else
          assert.ok(
            shell.paddingRight >= controls,
            `header ends before the window controls: ${JSON.stringify(shell)}`,
          );
      }
      assert.equal(await page.evaluate(() => typeof window.require), "undefined");
      const prefs = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences(),
      );
      assert.equal(prefs.sandbox, true);
      assert.equal(prefs.nodeIntegration, false);
      await app.evaluate(({ session }) => {
        session.defaultSession.webRequest.onBeforeRequest(
          { urls: ["http://*/*", "https://*/*"] },
          (_details, callback) => callback({ cancel: true }),
        );
      });
      // Only the test chooses a path automatically; production uses the native
      // Save dialog. Exercise the actual DownloadItem and disk write unchanged.
      await app.evaluate(({ session }, directory) => {
        globalThis.saved = [];
        session.defaultSession.on("will-download", (_event, item) => {
          const options = item.getSaveDialogOptions();
          item.setSavePath(`${directory}/${item.getFilename()}`);
          item.once("done", (_event, state) =>
            globalThis.saved.push({ state, path: item.getSavePath(), options }),
          );
        });
      }, directory);
      async function exportFile(button) {
        const count = await app.evaluate(() => globalThis.saved.length);
        await button.click();
        await expect
          .poll(() => app.evaluate(() => globalThis.saved.length), { timeout: 90_000 })
          .toBe(count + 1);
        const result = await app.evaluate(() => globalThis.saved.at(-1));
        assert.equal(result.state, "completed");
        assert.equal(result.options.buttonLabel, "Export");
        return readFile(result.path);
      }
      await page.getByRole("button", { name: "Flat plate exact", exact: true }).click();
      const download = page.getByRole("button", { name: "Download STL", exact: true });
      await expect(download).toBeEnabled({ timeout: 90_000 });
      const stl = await exportFile(download);
      const geometry = new STLLoader().parse(
        stl.buffer.slice(stl.byteOffset, stl.byteOffset + stl.byteLength),
      );
      geometry.computeBoundingBox();
      assert.ok(geometry.boundingBox.max.z > geometry.boundingBox.min.z);
      await page.getByTitle("Bench (2)").click();
      // Named, so exports start at once: an unnamed bench asks for a name first.
      const doc = {
        format: "connector-foundry/bench",
        version: 1,
        name: "test",
        root: { partId: "basics/plate", params: { w: 43, d: 31, t: 4, r: 0 } },
        nodes: [],
        imports: [],
      };
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("option", { name: "Import bench file…", exact: true }).click();
      await (
        await chooser
      ).setFiles({
        name: "test.bench.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(doc)),
      });
      const config = JSON.parse(
        await exportFile(page.getByRole("button", { name: "Download bench file", exact: true })),
      );
      assert.equal(config.root.params.w, 43);
      const body = await exportFile(
        page.locator(".bench-export").getByRole("button", { name: "Download STL", exact: true }),
      );
      const benchGeometry = new STLLoader().parse(
        body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
      );
      benchGeometry.computeBoundingBox();
      const { min, max } = benchGeometry.boundingBox;
      assert.deepEqual([max.x - min.x, max.y - min.y, max.z - min.z], [43, 31, 4]);
      const scad = await exportFile(page.getByRole("button", { name: /Download .scad/ }));
      assert.match(scad.toString(), /basics_plate/);
      await page.getByRole("button", { name: "Start over", exact: true }).click();
      await page.getByRole("option", { name: "Import STL / STEP / 3MF…", exact: true }).click();
      const meshChooser = page.waitForEvent("filechooser");
      await page.locator('input[type=file][accept=".stl,.step,.stp,.3mf"]').click();
      await (await meshChooser).setFiles({ name: "exported-plate.stl", mimeType: "model/stl", buffer: body });
      const usePart = page.getByRole("button", { name: "Use as base part", exact: true });
      await expect(usePart).toBeVisible();
      // Slots are placed by clicking the 3D preview. GPU-less CI VMs (the Intel
      // runners) have no WebGL, and Electron on macOS has no working software
      // fallback, so only there may the test stop at the viewer's notice.
      const webgl = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl"));
      if (webgl) {
        await page.getByRole("dialog").locator("canvas").click();
        await expect(usePart).toBeEnabled();
        await usePart.click();
        // A fresh bench has no name yet and would ask for one before exporting.
        await page.getByRole("textbox", { name: "Name", exact: true }).fill("imported plate");
        const importedConfig = JSON.parse(
          await exportFile(page.getByRole("button", { name: "Download bench file", exact: true })),
        );
        assert.equal(importedConfig.imports.length, 1);
        assert.ok(importedConfig.imports[0].stl.length > 0);
        // Exports are named after the bench, through the Save dialog's default.
        assert.equal(
          path.basename(await app.evaluate(() => globalThis.saved.at(-1).path)),
          "imported-plate.bench.json",
        );
      } else {
        assert.equal(
          process.env.DESKTOP_ALLOW_NO_WEBGL,
          "1",
          "WebGL is unavailable; set DESKTOP_ALLOW_NO_WEBGL=1 only on GPU-less CI",
        );
        await expect(page.getByRole("dialog").getByText("WebGL is unavailable")).toBeVisible();
      }
      await page.screenshot({ path: path.join(screenshots, "bench-import.png") });
      assert.deepEqual(errors, []);
      console.log(
        JSON.stringify({
          exportedSTLBytes: body.length,
          dimensions: [43, 31, 4],
          protocol: "foundry:",
          sandbox: true,
          webgl,
          shell,
        }),
      );
    } finally {
      await app?.close();
      // Windows may still hold the profile's lock files for a moment after exit.
      await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  },
);

// The lock is only taken where a launch starts a new process (Windows,
// Linux); macOS activates the running app itself.
test(
  "a second launch hands over to the running instance instead of opening another window",
  { timeout: 120_000, skip: process.platform === "darwin" && "macOS launches are single-instance already" },
  async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "foundry-desktop-"));
    const profile = await newProfile(directory);
    const args = (extra) => [...(executable ? [] : ["."]), `--user-data-dir=${profile}`, ...extra];
    let first;
    let child;
    try {
      first = await electron.launch({
        ...(executable ? { executablePath: executable } : {}),
        args: args([]),
      });
      await first.firstWindow();
      // The window shows once the page is ready; minimising it before that
      // is a no-op. Minimised, the handover has something visible to do.
      await expect
        .poll(() => first.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), {
          timeout: 30_000,
        })
        .toBe(true);
      await first.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].minimize());
      await expect
        .poll(() => first.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized()))
        .toBe(true);
      // The second process must quit on its own without ever showing a window.
      // Playwright would wait for one, so launch it as a plain child process.
      const { spawn } = await import("node:child_process");
      child = spawn(executable ?? (await import("electron")).default, args([]), {
        stdio: "ignore",
        windowsHide: true,
      });
      const exit = await Promise.race([
        new Promise((resolve, reject) => {
          child.once("exit", (code, signal) => resolve({ code, signal }));
          child.once("error", reject);
        }),
        new Promise((_resolve, reject) => {
          setTimeout(() => reject(new Error("the second instance did not quit within 60 s")), 60_000).unref();
        }),
      ]);
      assert.deepEqual(exit, { code: 0, signal: null });
      assert.equal(await first.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);
      await expect
        .poll(() => first.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized()))
        .toBe(false);
    } finally {
      if (child && child.exitCode === null) child.kill();
      await first?.close();
      await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  },
);

// The menu bar's own items (desktop/menu.cjs): read from the real menu,
// so the Edit role's own menu is what Find… was appended to, and chosen as
// their keys choose them. The keys themselves are the system's to deliver;
// a synthesised keydown never reaches a menu.
test(
  "the menu bar's items run the page's commands, tick its tab and open a file",
  { timeout: 180_000 },
  async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "foundry-desktop-"));
    const profile = await newProfile(directory);
    const { BoxGeometry, Mesh } = await import("three");
    const { STLExporter } = await import("three/examples/jsm/exporters/STLExporter.js");
    const cube = new STLExporter().parse(new Mesh(new BoxGeometry(10, 10, 4)), { binary: true });
    const model = path.join(directory, "chosen bracket.stl");
    await writeFile(model, new Uint8Array(cube.buffer, cube.byteOffset, cube.byteLength));
    let app;
    try {
      app = await electron.launch({
        ...(executable ? { executablePath: executable } : {}),
        args: [...(executable ? [] : ["."]), `--user-data-dir=${profile}`],
      });
      const page = await app.firstWindow();
      const tab = (name) => page.locator(".mode-tabs").getByRole("button", { name, exact: false }).first();
      await expect(tab("Library")).toHaveAttribute("aria-current", "page", { timeout: 90_000 });
      // View's ticked tab, as the menu shows it.
      const ticked = () =>
        app.evaluate(({ Menu }) =>
          Menu.getApplicationMenu()
            .items.find((menu) => menu.label === "View")
            .submenu.items.filter((item) => item.type === "radio" && item.checked)
            .map((item) => item.label),
        );
      await expect.poll(ticked).toEqual(["Library"]);

      // Every item of the app's own with a key (a role brings its own), by the menu it is in.
      const keyed = await app.evaluate(({ Menu }) =>
        Menu.getApplicationMenu().items.flatMap((menu) =>
          (menu.submenu?.items ?? [])
            .filter((item) => item.accelerator && !item.role)
            .map((item) => ({ menu: menu.label, label: item.label, accelerator: item.accelerator })),
        ),
      );
      const mac = process.platform === "darwin";
      const settingsItem = { label: "Settings…", accelerator: "CmdOrCtrl+," };
      assert.deepEqual(keyed, [
        ...(mac ? [{ menu: "Connector Foundry", ...settingsItem }] : []),
        { menu: "File", label: "Open…", accelerator: "CmdOrCtrl+O" },
        { menu: "File", label: "Export STL…", accelerator: "CmdOrCtrl+E" },
        ...(mac ? [] : [{ menu: "File", ...settingsItem }]),
        { menu: "Edit", label: "Find…", accelerator: "CmdOrCtrl+F" },
        { menu: "View", label: "Library", accelerator: "CmdOrCtrl+1" },
        { menu: "View", label: "Bench", accelerator: "CmdOrCtrl+2" },
        { menu: "View", label: "Holes", accelerator: "CmdOrCtrl+3" },
      ]);
      const choose = (label) =>
        app.evaluate(({ Menu }, label) => {
          const item = Menu.getApplicationMenu()
            .items.flatMap((menu) => menu.submenu?.items ?? [])
            .find((candidate) => candidate.label === label);
          item.click();
        }, label);

      // Export STL…: the Library's own download, through the real
      // DownloadItem. Only the test chooses a path; production asks.
      await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled({
        timeout: 90_000,
      });
      await app.evaluate(({ session }, directory) => {
        globalThis.exported = [];
        session.defaultSession.on("will-download", (_event, item) => {
          item.setSavePath(`${directory}/${item.getFilename()}`);
          item.once("done", (_event, state) => globalThis.exported.push({ state, path: item.getSavePath() }));
        });
      }, directory);
      await choose("Export STL…");
      await expect.poll(() => app.evaluate(() => globalThis.exported.length), { timeout: 90_000 }).toBe(1);
      const exported = await app.evaluate(() => globalThis.exported[0]);
      assert.equal(exported.state, "completed");
      assert.match(exported.path, /\.stl$/);
      assert.ok((await readFile(exported.path)).byteLength > 84);

      // Mod+A outside a text field never selects the page's text.
      await page.locator("body").click({ position: { x: 5, y: 300 } });
      await page.keyboard.press("ControlOrMeta+a");
      assert.equal(await page.evaluate(() => String(window.getSelection())), "");
      // In a text field it is still the field's own.
      const search = page.locator(".sidebar .search-input");
      await search.fill("rail");
      await page.keyboard.press("ControlOrMeta+a");
      assert.deepEqual(await search.evaluate((el) => [el.selectionStart, el.selectionEnd]), [0, 4]);
      await search.fill("");

      await choose("Holes");
      await expect(tab("Holes")).toHaveAttribute("aria-current", "page");
      await expect.poll(ticked).toEqual(["Holes"]);
      // The empty Holes tab opens on its model picker, a dialog: put away,
      // the menu's items apply again.
      await page.keyboard.press("Escape");
      await expect(page.locator("dialog[open]")).toHaveCount(0);

      const settings = page.getByRole("dialog", { name: "Settings" });
      await choose("Settings…");
      await expect(settings).toBeVisible();
      // The header is the window's title bar here and has no GitHub link:
      // Settings has it, beside Guides. Not clicked, since a click is the
      // system's browser on the real site.
      const repo = settings.getByRole("link", { name: "GitHub" });
      await expect(repo).toHaveAttribute("href", "https://github.com/dnnsmnstrr/connector-foundry");
      await expect(repo).toHaveAttribute("target", "_blank");
      await expect(settings.getByRole("link", { name: "Guides" })).toBeVisible();
      await expect(
        page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "GitHub" }),
      ).toHaveCount(0);
      // Printer offers the slicers installed on this computer, by id and
      // name and nothing else (which, depends on the machine), after the
      // system's own, which is the choice until another is made.
      const installed = await page.evaluate(() => window.foundryDesktop.slicer.list());
      assert.ok(Array.isArray(installed));
      for (const slicer of installed) {
        assert.deepEqual(Object.keys(slicer).sort(), ["id", "name"]);
        assert.match(slicer.id, /^[a-z0-9-]+$/);
      }
      await settings.getByRole("tab", { name: "Printer" }).click();
      const slicerRow = settings.getByRole("combobox", { name: "Default slicer" });
      await expect(slicerRow).toHaveValue("");
      await expect(slicerRow.locator("option")).toHaveText([
        "System default",
        ...installed.map((slicer) => slicer.name),
      ]);
      await expect(settings.getByText("No slicer was found in the usual places")).toHaveCount(
        installed.length ? 0 : 1,
      );
      // Nothing from behind it: the tab stays, and Settings… again is not a second dialog.
      await choose("Library");
      await choose("Settings…");
      await expect(page.locator("dialog[open]")).toHaveCount(1);
      await expect(tab("Holes")).toHaveAttribute("aria-current", "page");
      // The radio item ticked itself when chosen; the tick is back on the tab shown.
      assert.deepEqual(await ticked(), ["Holes"]);
      await page.keyboard.press("Escape");
      await expect(settings).toHaveCount(0);

      await choose("Library");
      await expect(tab("Library")).toHaveAttribute("aria-current", "page");
      await page.locator("body").click({ position: { x: 5, y: 300 } });
      await choose("Find…");
      await expect(page.locator(".sidebar .search-input")).toBeFocused();
      await expect.poll(ticked).toEqual(["Library"]);

      // Open…: the system's dialog, answered here, and the file imported as
      // one the app is opened with is.
      await app.evaluate(({ dialog }, model) => {
        globalThis.openDialogs = [];
        dialog.showOpenDialog = async (...args) => {
          globalThis.openDialogs.push(args.at(-1));
          return { canceled: false, filePaths: [model] };
        };
      }, model);
      await choose("Open…");
      const importing = page.getByRole("dialog");
      await expect(importing.getByRole("heading", { name: "Import a model as the base part" })).toBeVisible({
        timeout: 60_000,
      });
      await expect(tab("Bench")).toHaveAttribute("aria-current", "page");
      await expect.poll(ticked).toEqual(["Bench"]);
      const asked = await app.evaluate(() => globalThis.openDialogs);
      assert.equal(asked.length, 1);
      assert.deepEqual(asked[0].properties, ["openFile"]);
    } finally {
      await app?.close();
      await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  },
);

// "Open with": a model named on the command line (desktop/launch-files.cjs;
// Finder's open-file event ends in the same place) is read by the main
// process and imported by the page as a dropped file is. Where a launch
// starts a new process, a second launch's file goes to the running app.
test("a model the app is opened with is imported on the Bench", { timeout: 180_000 }, async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "foundry-desktop-"));
  const profile = await newProfile(directory);
  const { BoxGeometry, Mesh } = await import("three");
  const { STLExporter } = await import("three/examples/jsm/exporters/STLExporter.js");
  const cube = new STLExporter().parse(new Mesh(new BoxGeometry(10, 10, 4)), { binary: true });
  const model = path.join(directory, "opened bracket.stl");
  const later = path.join(directory, "second bracket.stl");
  await writeFile(model, new Uint8Array(cube.buffer, cube.byteOffset, cube.byteLength));
  await writeFile(later, new Uint8Array(cube.buffer, cube.byteOffset, cube.byteLength));
  const args = (extra) => [...(executable ? [] : ["."]), `--user-data-dir=${profile}`, ...extra];
  let app;
  let child;
  try {
    app = await electron.launch({
      ...(executable ? { executablePath: executable } : {}),
      args: args([model]),
    });
    const page = await app.firstWindow();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("heading", { name: "Import a model as the base part" })).toBeVisible({
      timeout: 90_000,
    });
    await expect(page.locator(".mode-tab.active")).toContainText("Bench");
    await expect(dialog.getByText("Clean — watertight, single solid, no repairs needed.")).toBeVisible({
      timeout: 30_000,
    });
    // Taken once: nothing waits in the main process for a reload to import again.
    assert.equal(await page.evaluate(() => window.foundryDesktop.launchFiles.take()), null);

    if (process.platform !== "darwin") {
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      await expect(dialog.getByText("Clean — watertight")).toHaveCount(0);
      const { spawn } = await import("node:child_process");
      child = spawn(executable ?? (await import("electron")).default, args([later]), {
        stdio: "ignore",
        windowsHide: true,
      });
      await expect(page.getByRole("dialog").getByText("Clean — watertight")).toBeVisible({ timeout: 60_000 });
      assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1);
    }
  } finally {
    if (child && child.exitCode === null) child.kill();
    await app?.close();
    await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});

// A port nothing listens on now, for the MCP server to take.
function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

test(
  "a coding agent reaches the window's tools over MCP while Settings has it on",
  { timeout: 180_000 },
  async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "foundry-desktop-"));
    const profile = await newProfile(directory);
    // The switch as Settings leaves it, on a port of the test's own: the
    // default one may be taken by the user's own copy of the app.
    const port = await freePort();
    const token = "c".repeat(64);
    // Agents' exports land here unless a call says otherwise, not in the
    // user's Downloads.
    const exportFolder = path.join(directory, "exports");
    await writeFile(
      path.join(profile, "mcp.json"),
      JSON.stringify({ enabled: true, port, token, exportFolder }),
    );
    let app;
    try {
      app = await electron.launch({
        ...(executable ? { executablePath: executable } : {}),
        args: [...(executable ? [] : ["."]), `--user-data-dir=${profile}`],
      });
      const page = await app.firstWindow();
      await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeVisible({
        timeout: 90_000,
      });
      let id = 0;
      const post = (method, params, headers = {}) =>
        fetch(`http://127.0.0.1:${port}/mcp`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json, text/event-stream",
            authorization: `Bearer ${token}`,
            ...headers,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: ++id, method, ...(params ? { params } : {}) }),
        });
      const rpc = async (method, params) => (await (await post(method, params)).json()).result;
      const tool = async (name, args) => {
        const result = await rpc("tools/call", { name, arguments: args });
        assert.equal(result.isError, undefined, JSON.stringify(result));
        return JSON.parse(result.content[0].text);
      };

      const init = await rpc("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "desktop-test", version: "0" },
      });
      assert.equal(init.serverInfo.name, "connector-foundry");
      assert.equal(init.protocolVersion, "2025-06-18");
      const { tools } = await rpc("tools/list");
      assert.deepEqual(
        tools.map((t) => t.name),
        [
          "list_commands",
          "run_command",
          "search_parts",
          "open_part",
          "attach_part",
          "add_holes",
          "get_app_state",
          "load_bench",
        ],
      );
      assert.equal(tools.find((t) => t.name === "get_app_state").annotations.readOnlyHint, true);
      assert.equal(tools.find((t) => t.name === "run_command").inputSchema.properties.saveTo.type, "string");
      // What a client reads before it trusts a tool: what it returns, and
      // whether it replaces something.
      for (const each of tools) assert.equal(each.outputSchema?.type, "object", each.name);
      assert.equal(tools.find((t) => t.name === "load_bench").annotations.destructiveHint, true);
      assert.equal(tools.find((t) => t.name === "attach_part").annotations.destructiveHint, false);

      // The stateless revision at the same address: no initialize, the
      // version in each request, and the window's answer as data too.
      const meta = {
        "io.modelcontextprotocol/protocolVersion": "2026-07-28",
        "io.modelcontextprotocol/clientInfo": { name: "desktop-test", version: "0" },
        "io.modelcontextprotocol/clientCapabilities": {},
      };
      const modern = async (method, params = {}, name) =>
        (
          await post(
            method,
            { ...params, _meta: meta },
            {
              "mcp-protocol-version": "2026-07-28",
              "mcp-method": method,
              ...(name ? { "mcp-name": name } : {}),
            },
          )
        ).json();
      const discovered = (await modern("server/discover")).result;
      assert.deepEqual(discovered.supportedVersions, [
        "2026-07-28",
        "2025-11-25",
        "2025-06-18",
        "2025-03-26",
      ]);
      const answeredBy = discovered._meta["io.modelcontextprotocol/serverInfo"];
      assert.equal(answeredBy.name, "connector-foundry");
      assert.equal(answeredBy.version, await app.evaluate(({ app }) => app.getVersion()));
      const state = (await modern("tools/call", { name: "get_app_state", arguments: {} }, "get_app_state"))
        .result;
      assert.equal(state.resultType, "complete");
      assert.equal(state.structuredContent.tab, "library");
      assert.deepEqual(JSON.parse(state.content[0].text), state.structuredContent);

      // The server's card, without the token; never to a web page.
      const cardUrl = `http://127.0.0.1:${port}/mcp/server-card`;
      const card = await fetch(cardUrl);
      assert.equal(card.headers.get("content-type"), "application/mcp-server-card+json");
      const described = await card.json();
      assert.equal(described.name, "org.connectorfoundry/desktop");
      assert.equal(described.remotes[0].url, `http://127.0.0.1:${port}/mcp`);
      assert.ok(!JSON.stringify(described).includes(token));
      assert.equal((await fetch(cardUrl, { headers: { origin: "https://example.com" } })).status, 403);

      // An export saves with no Save dialog: to the export folder, numbered
      // rather than replacing a file of the same name, or where the call says.
      const first = await tool("run_command", { id: "app.exportSettings" });
      assert.equal(path.dirname(first.saved), exportFolder);
      assert.match(path.basename(first.saved), /^connector-foundry-.*\.json$/);
      const second = await tool("run_command", { id: "app.exportSettings" });
      assert.equal(second.saved, first.saved.replace(/\.json$/, " (1).json"));
      assert.ok(JSON.parse(await readFile(second.saved, "utf8")));
      await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled({
        timeout: 90_000,
      });
      const stl = path.join(directory, "prints", "part.stl");
      assert.deepEqual(await tool("run_command", { id: "library.downloadStl", saveTo: stl }), {
        ran: "Download STL",
        action: "Download",
        saved: stl,
      });
      assert.ok((await readFile(stl)).length > 84);
      const relative = await rpc("tools/call", {
        name: "run_command",
        arguments: { id: "library.downloadStl", saveTo: "prints/part.stl" },
      });
      assert.equal(relative.isError, true);
      assert.match(relative.content[0].text, /absolute path/);

      // The window's own tools, answering from its state.
      const { parts } = await tool("search_parts", { query: "flat plate" });
      assert.ok(
        parts.some((p) => p.id === "basics/plate"),
        JSON.stringify(parts),
      );
      assert.deepEqual(await tool("open_part", { partId: "basics/plate", target: "bench" }), {
        opened: "Flat plate",
        tab: "bench",
      });
      await expect(page.locator(".mode-tab.active")).toContainText("Bench");
      assert.equal((await tool("get_app_state", {})).bench.root.partId, "basics/plate");

      // Without the token, or from a web page, nothing.
      assert.equal((await post("tools/list", undefined, { authorization: "" })).status, 401);
      assert.equal((await post("tools/list", undefined, { origin: "https://example.com" })).status, 403);

      // Settings has it on, with the address; turned off, the port closes
      // and the token stays for next time.
      await page.keyboard.press("s");
      const settings = page.getByRole("dialog", { name: "Settings" });
      await settings.getByRole("tab", { name: "AI agents" }).click();
      const toggle = settings.getByRole("checkbox", { name: "Let coding agents use the app (MCP)" });
      await expect(toggle).toBeChecked();
      await expect(settings.getByRole("textbox", { name: "Address" })).toHaveValue(
        `http://127.0.0.1:${port}/mcp`,
      );
      await expect(settings.getByRole("textbox", { name: "Agents' exports go to" })).toHaveValue(
        exportFolder,
      );
      // The setup for the agent picked, with this server's address and token.
      const setup = (name) => settings.getByRole("textbox", { name: `Setup for ${name}` });
      await expect(setup("Claude Code")).toHaveValue(
        `claude mcp add --scope user --transport http connector-foundry http://127.0.0.1:${port}/mcp --header "Authorization: Bearer ${token}"`,
      );
      await settings.getByRole("combobox", { name: "Set up" }).selectOption("Codex");
      await expect(setup("Codex")).toHaveValue(
        `[mcp_servers.connector-foundry]\nurl = "http://127.0.0.1:${port}/mcp"\nhttp_headers = { "Authorization" = "Bearer ${token}" }`,
      );
      await expect(settings.getByText(/An agent's last call: \w+/)).toBeVisible();
      await toggle.uncheck();
      await expect(settings.getByRole("textbox", { name: "Address" })).toHaveCount(0);
      await assert.rejects(post("ping"));
      const saved = JSON.parse(await readFile(path.join(profile, "mcp.json"), "utf8"));
      assert.deepEqual(saved, { enabled: false, port, token, exportFolder });
    } finally {
      await app?.close();
      await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  },
);

test(
  "Settings checks for updates against the newest release and keeps no download that fails its checksum",
  { timeout: 120_000 },
  async () => {
    const directory = await mkdtemp(path.join(os.tmpdir(), "foundry-desktop-"));
    const profile = await newProfile(directory);
    let app;
    try {
      app = await electron.launch({
        ...(executable ? { executablePath: executable } : {}),
        args: [...(executable ? [] : ["."]), `--user-data-dir=${profile}`],
      });
      const page = await app.firstWindow();
      await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeVisible({
        timeout: 90_000,
      });
      // GitHub, played by the main process itself: the updater fetches
      // through Chromium's network stack, which a protocol handler for
      // https intercepts. The release names every update file, with a
      // checksum no download matches.
      const version = await app.evaluate(({ app }) => app.getVersion());
      await app.evaluate(({ protocol }) => {
        globalThis.release = { version: "0.0.0", requests: [] };
        protocol.handle("https", (request) => {
          globalThis.release.requests.push(request.url);
          const url = new URL(request.url);
          if (url.host !== "github.com") return new Response("offline", { status: 503 });
          if (url.pathname.endsWith("/releases/latest/download/latest.json")) {
            const file = { sha256: "0".repeat(64), size: 64 };
            return Response.json({
              version: globalThis.release.version,
              files: Object.fromEntries(
                [
                  "Connector-Foundry-mac-apple-silicon.zip",
                  "Connector-Foundry-mac-intel.zip",
                  "Connector-Foundry-windows-x64-setup.exe",
                  "Connector-Foundry-windows-arm64-setup.exe",
                ].map((name) => [name, file]),
              ),
            });
          }
          if (url.pathname.startsWith("/dnnsmnstrr/connector-foundry/releases/download/"))
            return new Response("x".repeat(64));
          return new Response("not found", { status: 404 });
        });
      });

      await page.keyboard.press("s");
      const settings = page.getByRole("dialog", { name: "Settings" });
      await settings.getByRole("tab", { name: "Updates" }).click();
      await expect(settings.getByText(`Version ${version}`)).toBeVisible();
      // The profile turned the automatic checks off; Settings shows it.
      await expect(
        settings.getByRole("checkbox", { name: "Check for updates automatically" }),
      ).not.toBeChecked();
      const check = settings.getByRole("button", { name: "Check for updates" });

      // The release is this version or older: nothing to do.
      await app.evaluate((_electron, v) => (globalThis.release.version = v), version);
      await check.click();
      await expect(settings.getByText("Up to date")).toBeVisible();

      // A newer one: a development run or a copy that can't replace itself
      // says so and links the release; an installed copy downloads it and
      // throws it away when the checksum doesn't match.
      await app.evaluate(() => (globalThis.release.version = "99.0.0"));
      await check.click();
      const { manual } = await page.evaluate(() => window.foundryDesktop.updates.status());
      if (manual) {
        await expect(settings.getByText("Version 99.0.0 is available")).toBeVisible();
        await expect(settings.getByText(manual)).toBeVisible();
      } else {
        await expect(settings.getByText(/didn't match the release's checksum/)).toBeVisible();
        const requests = await app.evaluate(() => globalThis.release.requests);
        assert.ok(
          requests.some((url) => url.includes("/releases/download/v99.0.0/Connector-Foundry-")),
          JSON.stringify(requests),
        );
      }
      await expect(settings.getByRole("link", { name: "What's new in 99.0.0" })).toHaveAttribute(
        "href",
        "https://github.com/dnnsmnstrr/connector-foundry/releases/tag/v99.0.0",
      );
      // Nothing to restart into.
      await expect(page.getByRole("button", { name: "Restart to update" })).toHaveCount(0);

      // The switch is kept in the profile.
      await settings.getByRole("checkbox", { name: "Check for updates automatically" }).check();
      await expect
        .poll(async () => JSON.parse(await readFile(path.join(profile, "updates.json"), "utf8")).autoCheck)
        .toBe(true);
    } finally {
      await app?.close();
      await rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    }
  },
);
