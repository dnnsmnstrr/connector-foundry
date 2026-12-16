import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";

const cube = new STLExporter().parse(new Mesh(new BoxGeometry(10, 10, 4)), { binary: true });
const cubeBytes = [...new Uint8Array(cube.buffer, cube.byteOffset, cube.byteLength)];
const parts = [
  {
    id: "basics/plate",
    name: "Flat plate",
    system: "Basics",
    confidence: "exact",
    file: "parts/basics/plate.scad",
    module: "basics_plate",
    defaults: { w: 40, d: 40, t: 4, r: 3 },
    anchors: ["bot"],
  },
  {
    id: "basics/post",
    name: "Round post",
    system: "Basics",
    confidence: "exact",
    file: "parts/basics/post.scad",
    module: "basics_post",
    defaults: { d: 12, h: 20 },
    anchors: ["bot"],
  },
];

async function catalogue(page) {
  // Use real catalogue-shaped records and real SCAD sources; keep the
  // picker small so these tests aren't tied to its catalogue ordering.
  await page.route("**/catalogue.json", (route) => route.fulfill({ json: { parts } }));
}

async function mockWorker(page, auto = false) {
  await page.addInitScript(
    ({ bytes, auto }) => {
      window.__renders = {
        auto,
        jobs: [],
        finish(index, error) {
          const job = this.jobs[index];
          job.worker.onmessage({
            data: error
              ? { id: job.request.id, type: "error", message: error }
              : { id: job.request.id, type: "result", stl: new Uint8Array(bytes).buffer },
          });
        },
      };
      // The import gate's worker (lib/meshValidateClient.js) stays real.
      const RealWorker = window.Worker;
      window.Worker = class {
        constructor(url, options) {
          if (String(url).includes("mesh-worker")) return new RealWorker(url, options);
        }
        terminated = false;
        postMessage(request) {
          // The client's warm-ups (at boot, after an abort) are not jobs
          // and get no answer; left out, every entry in `jobs` is a render.
          if (request?.type === "warm") return;
          const index = window.__renders.jobs.push({ request, worker: this, at: performance.now() }) - 1;
          if (window.__renders.auto) queueMicrotask(() => window.__renders.finish(index));
        }
        terminate() {
          this.terminated = true;
        }
      };
    },
    { bytes: cubeBytes, auto },
  );
}

const jobCount = (page) => page.evaluate(() => window.__renders.jobs.length);
const finish = (page, index, error) =>
  page.evaluate(({ index, error }) => window.__renders.finish(index, error), { index, error });
async function downloadBytes(download) {
  return readFile(await download.path());
}
// The app's own "Replace the current bench…?" question (lib/confirm.js),
// answered yes whenever it comes up before an action, as the native
// confirm() was answered here before.
async function acceptReplace(page) {
  const question = page.getByRole("dialog", { name: /^Replace the current bench/ });
  await page.addLocatorHandler(question, (dialog) => dialog.getByRole("button", { name: "Replace" }).click());
}

async function importConfig(page, config) {
  const chooser = page.waitForEvent("filechooser");
  // The start picker's row over an empty bench, the sidebar's button on one.
  await page
    .getByRole("option", { name: "Import bench file…", exact: true })
    .or(page.getByRole("button", { name: "Import bench file…", exact: true }))
    .click();
  await (
    await chooser
  ).setFiles({
    name: "test.bench.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(config)),
  });
}
// Named, so exports start at once: a bench without a name asks for one
// before its first export, and these tests wait on the download instead.
const config = (root = { partId: "basics/plate", params: { w: 40, d: 40, t: 4, r: 3 } }) => ({
  format: "connector-foundry/bench",
  version: 1,
  name: "bench",
  root,
  nodes: [],
  imports: [],
});

for (const [platform, width] of [
  ["mac", 1280],
  ["mac", 640],
  ["win", 1280],
  ["win", 640],
]) {
  test(`${platform} desktop panes scroll independently at ${width}px without moving the header`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 600 });
    // Also exercise the CSS width reached by zooming a native window: it must
    // keep independent panes instead of switching into the mobile layout,
    // on either desktop (main.jsx adds these classes under foundry://).
    await page.addInitScript(
      (platform) =>
        document.addEventListener("DOMContentLoaded", () =>
          document.documentElement.classList.add("desktop", `desktop-${platform}`),
        ),
      platform,
    );
    await mockWorker(page, true);
    await page.goto("/app/");
    await expect(page.locator("html")).toHaveClass(new RegExp(`desktop-${platform}`));
    // openGrid's Board; Skådis has a Board too.
    const openGrid = page
      .locator(".system-group")
      .filter({ has: page.getByRole("heading", { name: "openGrid", exact: true }) });
    await openGrid.getByRole("button", { name: "Board exact", exact: true }).click();
    await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();
    const sidebar = page.locator(".sidebar");
    const params = page.locator(".params-panel");
    const header = page.locator(".mode-tabs");
    const headerBefore = await header.boundingBox();
    const viewerBefore = await page.locator(".viewer-panel").boundingBox();
    await sidebar.hover();
    await page.mouse.wheel(0, 700);
    await expect.poll(() => sidebar.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    const sidebarTop = await sidebar.evaluate((el) => el.scrollTop);
    expect(await params.evaluate((el) => el.scrollTop)).toBe(0);
    await params.hover();
    await page.mouse.wheel(0, 700);
    await expect.poll(() => params.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await sidebar.evaluate((el) => el.scrollTop)).toBe(sidebarTop);
    expect(await header.boundingBox()).toEqual(headerBefore);
    expect(await page.locator(".viewer-panel").boundingBox()).toEqual(viewerBefore);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(600);

    // The empty Bench's part picker scrolls its own list, not the page.
    await page.getByTitle("Bench (2)").click();
    const pickerList = page.locator(".command-palette-list");
    await pickerList.hover();
    await page.mouse.wheel(0, 700);
    await expect.poll(() => pickerList.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await header.boundingBox()).toEqual(headerBefore);
    await importConfig(page, config());
    await sidebar.hover();
    await page.mouse.wheel(0, 700);
    await expect.poll(() => sidebar.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await header.boundingBox()).toEqual(headerBefore);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
}

test("header links to the source in a new tab", async ({ page }) => {
  await catalogue(page);
  await page.goto("/app/");
  const source = page.getByRole("link", { name: "GitHub", exact: true });
  await expect(source).toHaveAttribute("href", "https://github.com/dnnsmnstrr/connector-foundry");
  await expect(source).toHaveAttribute("target", "_blank");
  // Settings has it only in the desktop app, whose header leaves it out
  // (tests/desktop/app.test.mjs).
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings.getByRole("link", { name: "Guides" })).toBeVisible();
  await expect(settings.getByRole("link", { name: "GitHub" })).toHaveCount(0);
});

// components/SettingsModal.jsx: a preferences window, one section at a
// time, picked from the list at its left by a click or the arrow keys.
test("Settings shows one section at a time, picked from its list", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  const tab = (name) => settings.getByRole("tab", { name, exact: true });
  // Updates is the desktop app's; AI agents shows a browser its own way in
  // (agents.spec.js).
  await expect(settings.getByRole("tab")).toHaveText(["General", "Printer", "Part list", "AI agents"]);
  await expect(tab("General")).toHaveAttribute("aria-selected", "true");
  await expect(settings.getByRole("combobox", { name: "Grid" })).toBeVisible();
  await expect(settings.getByRole("button", { name: "Export settings…" })).toBeVisible();
  await expect(settings.getByRole("spinbutton", { name: "Fit clearance (mm)" })).toHaveCount(0);

  await tab("Printer").click();
  await expect(settings.getByRole("tabpanel", { name: "Printer" })).toBeVisible();
  await expect(settings.getByRole("spinbutton", { name: "Fit clearance (mm)" })).toBeVisible();
  await expect(settings.getByRole("spinbutton", { name: "Gridfinity cell size (mm)" })).toBeVisible();
  await expect(settings.getByRole("combobox", { name: "Grid" })).toHaveCount(0);
  // A setting is a row: its name at the left, its control at the right.
  const label = await settings.locator(".field-label", { hasText: "Fit clearance" }).boundingBox();
  const field = await settings.getByRole("spinbutton", { name: "Fit clearance (mm)" }).boundingBox();
  expect(field.x).toBeGreaterThan(label.x + label.width);
  expect(Math.abs(field.y + field.height / 2 - (label.y + label.height / 2))).toBeLessThan(6);

  // The arrows move through the list, wrap at its ends, and show the
  // section they land on; one tab is in the Tab order.
  await page.keyboard.press("ArrowDown");
  await expect(tab("Part list")).toBeFocused();
  await expect(tab("Part list")).toHaveAttribute("aria-selected", "true");
  await expect(settings.getByRole("checkbox", { name: "Show Basics in the part lists" })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(tab("AI agents")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowDown");
  await expect(tab("General")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowUp");
  await expect(tab("AI agents")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(tab("General")).toBeFocused();
  await expect(tab("Printer")).toHaveAttribute("tabindex", "-1");
  // The arrows were the list's alone: the tab behind the dialog stayed.
  await expect(page.getByRole("button", { name: /^Library/ })).toHaveAttribute("aria-current", "page");

  // The dialog keeps its size from one section to the next.
  const before = await settings.boundingBox();
  await tab("Part list").click();
  expect(await settings.boundingBox()).toEqual(before);

  await settings.getByRole("button", { name: "Close" }).click();
  await expect(settings).toHaveCount(0);
});

// components/PartNote.jsx: a part's note is three lines under its title
// however long it is, with the rest behind "Show more"; a note that fits
// has no button, and one opened on a part is closed again on the next.
test("a long part note is three lines until Show more opens it", async ({ page }) => {
  const sentence = "Print it flat on the bed, with no supports, and check the fit on real hardware. ";
  const noted = [
    { ...parts[0], print_note: sentence.repeat(12) },
    { ...parts[1], print_note: sentence.repeat(11) },
    { ...parts[1], id: "basics/peg", name: "Short peg", print_note: "Print it flat." },
  ];
  await page.route("**/catalogue.json", (route) => route.fulfill({ json: { parts: noted } }));
  await mockWorker(page, true);
  await page.goto("/app/");
  const note = page.locator(".part-header .print-note");
  // Against a one-line copy of itself: the note's line height is the
  // font's own ("normal"), which a computed style gives no number for.
  const lines = () =>
    note.evaluate((el) => {
      const probe = /** @type {HTMLElement} */ (el.cloneNode(false));
      probe.removeAttribute("id");
      probe.textContent = "x";
      el.after(probe);
      const line = probe.clientHeight;
      probe.remove();
      return Math.round(el.clientHeight / line);
    });
  const more = page.getByRole("button", { name: "Show more", exact: true });
  const less = page.getByRole("button", { name: "Show less", exact: true });
  await expect(more).toBeVisible({ timeout: 20_000 });
  await expect(more).toHaveAttribute("aria-expanded", "false");
  expect(await lines()).toBe(3);
  // All of it is in the page, for a screen reader and find-in-page.
  await expect(note).toHaveText(sentence.repeat(12).trim());

  await more.click();
  await expect(less).toHaveAttribute("aria-expanded", "true");
  expect(await lines()).toBeGreaterThan(3);
  await less.click();
  await expect(more).toBeVisible();
  expect(await lines()).toBe(3);

  // Opened here, closed on the next part.
  await more.click();
  await page.getByRole("button", { name: "Round post exact", exact: true }).click();
  await expect(note).toHaveText(sentence.repeat(11).trim());
  await expect(more).toBeVisible();
  expect(await lines()).toBe(3);

  // A note that fits has nothing to open.
  await page.getByRole("button", { name: "Short peg exact", exact: true }).click();
  await expect(note).toHaveText("Print it flat.");
  await expect(more).toHaveCount(0);
  await expect(less).toHaveCount(0);
});

test("the sidebar's edge resizes it, within limits, and the width sticks", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page, true);
  await page.goto("/app/");
  const handle = page.getByRole("separator", { name: "Resize the sidebar" });
  const sidebarWidth = () =>
    page.locator("aside.sidebar").evaluate((el) => Math.round(el.getBoundingClientRect().width));
  // A loaded page first: under a busy parallel run the app can take
  // longer than a poll's 5s to come up, which would read as a wrong width.
  const loaded = () => expect(handle).toBeVisible({ timeout: 20_000 });
  await loaded();
  await expect.poll(sidebarWidth).toBe(280);

  // Keyboard: 16px a step, 64 with Shift; Home and End are the limits.
  await handle.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(sidebarWidth).toBe(296);
  await page.keyboard.press("Shift+ArrowLeft");
  await expect.poll(sidebarWidth).toBe(232);
  await page.keyboard.press("Home");
  await expect.poll(sidebarWidth).toBe(220);
  await page.keyboard.press("End");
  // The widest is 640px, or 60% of the window when that is less.
  await expect.poll(sidebarWidth).toBe(Math.min(640, Math.round(1280 * 0.6)));

  // A drag moves it by the distance dragged.
  const box = await handle.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + 200);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 300, box.y + 200, { steps: 5 });
  await page.mouse.up();
  await expect.poll(sidebarWidth).toBe(340);
  // Stored on release (not on every move of the drag).
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("connector-foundry.sidebarWidth")))
    .toBe("340");

  // It is kept, and the same column in every mode.
  await page.reload();
  await loaded();
  await expect.poll(sidebarWidth).toBe(340);
  await page.keyboard.press("3");
  await expect(page.getByRole("heading", { name: "Drill screw holes" })).toBeVisible();
  // The Holes part picker is up over the tab: put it away, then go back.
  await page.keyboard.press("Escape");
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: /^Library/ })
    .click();
  await expect.poll(sidebarWidth).toBe(340);

  // A double-click puts the default back.
  await handle.dblclick();
  await expect.poll(sidebarWidth).toBe(280);
  expect(await page.evaluate(() => localStorage.getItem("connector-foundry.sidebarWidth"))).toBeNull();
});

test("selection changes and failed renders cannot download a previous part", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/");
  await expect.poll(() => jobCount(page)).toBe(1);
  await finish(page, 0);
  const download = page.getByRole("button", { name: "Download STL", exact: true });
  await expect(download).toBeEnabled();
  await page.getByRole("button", { name: "Round post exact", exact: true }).click();
  await expect(download).toBeDisabled();
  await expect.poll(() => jobCount(page)).toBe(2);
  await finish(page, 1, "Deliberate render failure");
  await expect(page.getByRole("alert")).toHaveText("Deliberate render failure");
  await expect(download).toBeDisabled();
  await page.getByRole("button", { name: "Retry the preview", exact: true }).click();
  await expect.poll(() => jobCount(page)).toBe(3);
  await finish(page, 2);
  await expect(download).toBeEnabled();
  const saved = page.waitForEvent("download");
  await download.click();
  expect((await saved).suggestedFilename()).toBe("basics_post.stl");
});

test("parameter edits re-render on their own and cancel obsolete previews", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/");
  await expect.poll(() => jobCount(page)).toBe(1);
  await finish(page, 0);
  const download = page.getByRole("button", { name: "Download STL", exact: true });
  await expect(download).toBeEnabled();
  // An edit starts a render by itself (once the edits pause), with no
  // Render click and no "out of date" note; until it lands, no download.
  await page.getByRole("spinbutton", { name: "Width", exact: true }).fill("50");
  await expect(download).toBeDisabled();
  await expect(page.getByText(/out of date/)).toHaveCount(0);
  await expect.poll(() => jobCount(page)).toBe(2);
  // Another edit while it runs cancels it and queues the new values.
  await page.getByRole("spinbutton", { name: /Width/ }).first().fill("60");
  expect(await page.evaluate(() => window.__renders.jobs[1].worker.terminated)).toBe(true);
  await finish(page, 1); // a late message from the terminated worker
  await expect(download).toBeDisabled();
  await expect.poll(() => jobCount(page)).toBe(3);
  await finish(page, 2);
  await expect(download).toBeEnabled();
  // Quick successive edits are one render, not one per keystroke.
  const field = page.getByRole("spinbutton", { name: /Width/ }).first();
  await field.fill("6");
  await field.fill("61");
  await field.fill("612");
  await expect.poll(() => jobCount(page)).toBe(4);
  await page.waitForTimeout(800);
  expect(await jobCount(page)).toBe(4);
  // Going back to values already rendered shows the cached result at once.
  await field.fill("60");
  await expect(download).toBeEnabled();
  expect(await jobCount(page)).toBe(4);
});

test("a tick or a choice renders at once; a typed value waits for the edits to pause", async ({ page }) => {
  const board = {
    id: "opengrid/board",
    name: "Board",
    system: "openGrid",
    confidence: "exact",
    file: "parts/opengrid/board.scad",
    module: "og_board",
    defaults: { cells_x: 2, variant: "full", chamfer: false },
    options: { variant: ["full", "lite"] },
    labels: { cells_x: "Cells", variant: "Variant", chamfer: "Chamfer" },
  };
  await page.route("**/catalogue.json", (route) => route.fulfill({ json: { parts: [board] } }));
  await mockWorker(page, true);
  // When each field last changed, on the page's own clock: the test's
  // round trips to the page take longer than the debounce under load.
  await page.addInitScript(() => {
    window.__changedAt = 0;
    const stamp = () => (window.__changedAt = performance.now());
    document.addEventListener("change", stamp, true);
    document.addEventListener("input", stamp, true);
  });
  await page.goto("/app/");
  await expect.poll(() => jobCount(page)).toBe(1);
  // How long after the last edit the newest render was posted.
  const waited = () => page.evaluate(() => window.__renders.jobs.at(-1).at - window.__changedAt);

  await page.getByRole("checkbox", { name: "Chamfer", exact: true }).check();
  await expect.poll(() => jobCount(page)).toBe(2);
  expect(await page.evaluate(() => window.__renders.jobs[1].request.params.chamfer)).toBe(true);
  expect(await waited()).toBeLessThan(200);

  await page.getByRole("combobox", { name: "Variant", exact: true }).selectOption("lite");
  await expect.poll(() => jobCount(page)).toBe(3);
  expect(await page.evaluate(() => window.__renders.jobs[2].request.params.variant)).toBe("lite");
  expect(await waited()).toBeLessThan(200);

  // A number is typed a key at a time: it still waits out the pause.
  await page.getByRole("spinbutton", { name: "Cells", exact: true }).fill("3");
  await expect.poll(() => jobCount(page)).toBe(4);
  expect(await waited()).toBeGreaterThanOrEqual(390);
});

// The Bench's sidebar does the same (catalogueUtils.js's isFinishedEdit()),
// against its own 250 ms debounce.
test("on the Bench too, a tick renders at once and a typed value waits", async ({ page }) => {
  const board = {
    id: "opengrid/board",
    name: "Board",
    system: "openGrid",
    confidence: "exact",
    file: "parts/opengrid/board.scad",
    module: "og_board",
    defaults: { cells_x: 2, chamfer: false },
    labels: { cells_x: "Cells", chamfer: "Chamfer" },
  };
  await page.route("**/catalogue.json", (route) => route.fulfill({ json: { parts: [board] } }));
  await mockWorker(page, true);
  await page.addInitScript(() => {
    window.__changedAt = 0;
    const stamp = () => (window.__changedAt = performance.now());
    document.addEventListener("change", stamp, true);
    document.addEventListener("input", stamp, true);
  });
  await page.goto("/app/");
  await page.getByTitle("Bench (2)").click();
  await acceptReplace(page);
  await importConfig(page, config({ partId: "opengrid/board", params: { cells_x: 2, chamfer: false } }));
  // How long after the last edit the first assembly render matching `pattern` was posted.
  const waitedFor = (pattern) =>
    page.evaluate((source) => {
      const job = window.__renders.jobs.find((j) => new RegExp(source).test(j.request.scadSource ?? ""));
      return job ? job.at - window.__changedAt : null;
    }, pattern.source);
  await page.locator("[data-node-params=root] > summary").click();

  await page.getByRole("checkbox", { name: "Chamfer", exact: true }).check();
  await expect.poll(() => waitedFor(/chamfer\s*=\s*true/)).not.toBeNull();
  expect(await waitedFor(/chamfer\s*=\s*true/)).toBeLessThan(150);
  // The preview goes first: the part's own extents render, which would
  // only make the preview wait behind it, keeps its debounce.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const after = window.__renders.jobs.filter((j) => j.at >= window.__changedAt);
        return after.map((j) => (j.request.scadSource ? "assembly" : "part"));
      }),
    )
    .toEqual(["assembly", "part"]);

  await page.getByRole("spinbutton", { name: "Cells", exact: true }).fill("3");
  await expect.poll(() => waitedFor(/cells_x\s*=\s*3/)).not.toBeNull();
  expect(await waitedFor(/cells_x\s*=\s*3/)).toBeGreaterThanOrEqual(240);
});

test("worker failure and user cancellation allow another render", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/");
  await expect.poll(() => jobCount(page)).toBe(1);
  await page.evaluate(() => window.__renders.jobs[0].worker.onerror({ message: "test crash" }));
  await expect(page.getByRole("alert")).toContainText("worker failed: test crash");
  await page.getByRole("button", { name: "Retry the preview", exact: true }).click();
  await expect.poll(() => jobCount(page)).toBe(2);
  await page.getByRole("button", { name: "Cancel renders", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cancel renders", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Retry the preview", exact: true }).click();
  await expect.poll(() => jobCount(page)).toBe(3);
  await finish(page, 2);
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();
});

test("printer settings invalidate downloads and refresh the preview", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/");
  await expect.poll(() => jobCount(page)).toBe(1);
  await finish(page, 0);
  const download = page.getByRole("button", { name: "Download STL", exact: true });
  await expect(download).toBeEnabled();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Printer" }).click();
  await page.getByRole("spinbutton", { name: "Fit clearance (mm)", exact: true }).fill("0.3");
  await expect.poll(() => jobCount(page)).toBe(2);
  expect(await page.evaluate(() => window.__renders.jobs[1].request.globalOverrides.FIT_CLEARANCE)).toBe(0.3);

  // Circle detail rides the same layer: picking "fine" re-renders with
  // it (cancelling the render still running); picking "normal" again
  // clears the override, since it is the default, and renders without it.
  const detail = page.getByRole("combobox", { name: "Circle detail" });
  await expect(detail).toHaveValue("normal");
  await detail.selectOption("fine");
  await expect.poll(() => jobCount(page)).toBe(3);
  expect(await page.evaluate(() => window.__renders.jobs[2].request.globalOverrides)).toEqual({
    FIT_CLEARANCE: 0.3,
    CIRCLE_DETAIL: "fine",
  });
  await detail.selectOption("normal");
  await expect.poll(() => jobCount(page)).toBe(4);
  expect(await page.evaluate(() => window.__renders.jobs[3].request.globalOverrides)).toEqual({
    FIT_CLEARANCE: 0.3,
  });
  expect(
    await page.evaluate(() => Object.values(localStorage).some((v) => v.includes("CIRCLE_DETAIL"))),
  ).toBe(false);

  await page.keyboard.press("Escape");
  await expect(download).toBeDisabled();
  await finish(page, 3);
  await expect(download).toBeEnabled();
});

test("Settings shows the running Electron app and interface versions", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.addInitScript(() => {
    window.foundryDesktop = {
      updates: {
        status: async () => ({
          version: "0.5.0",
          web: "0.6.0",
          autoCheck: true,
          keepUpdated: true,
          state: "idle",
          latest: null,
          progress: null,
          releaseUrl: null,
          checkedAt: null,
          error: null,
          manual: null,
          justUpdated: null,
          reload: false,
          shellNeeded: false,
        }),
        onStatus: () => () => {},
        loaded: () => {},
      },
    };
  });
  await page.goto("/app/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("tab", { name: "Updates" }).click();
  await expect(page.locator(".settings-update-status")).toContainText(
    "App version 0.5.0 · interface version 0.6.0",
  );
});

test("the desktop app's Default slicer picks the program Open in slicer starts", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.addInitScript(() => {
    window.__slicerOpens = [];
    window.foundryDesktop = {
      // The page tells the updater it started, whatever else the bridge has.
      updates: { status: async () => null, onStatus: () => () => {}, loaded: () => {} },
      slicer: {
        list: async () => [
          { id: "orcaslicer", name: "OrcaSlicer" },
          { id: "prusaslicer", name: "PrusaSlicer" },
        ],
        open: async (_bytes, filename, slicer) => {
          window.__slicerOpens.push(slicer ?? null);
          return { ok: true, path: `/tmp/${filename}`, ...(slicer ? { slicer: "PrusaSlicer" } : {}) };
        },
      },
    };
  });
  const opens = () => page.evaluate(() => window.__slicerOpens);
  const openRow = async () => {
    await page.getByRole("button", { name: "Settings", exact: true }).click();
    await page.getByRole("tab", { name: "Printer" }).click();
    return page.getByRole("combobox", { name: "Default slicer" });
  };
  await page.goto("/app/");
  await expect.poll(() => jobCount(page)).toBe(1);
  await finish(page, 0);

  // Nothing chosen: the system's own program, as before the setting.
  const open = page.locator(".slicer-button");
  await open.click();
  await expect.poll(opens).toEqual([null]);

  let row = await openRow();
  await expect(row.locator("option")).toHaveText(["System default", "OrcaSlicer", "PrusaSlicer"]);
  await expect(row).toHaveValue("");
  await expect(page.getByText("No slicer was found")).toHaveCount(0);
  await row.selectOption({ label: "PrusaSlicer" });
  await page.keyboard.press("Escape");
  await open.click();
  await expect.poll(opens).toEqual([null, "prusaslicer"]);
  await expect(page.locator(".command-hud")).toHaveText("Opened in PrusaSlicer");

  // The palette's page shows and sets the same choice.
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search commands" }).fill("default slicer");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("option", { name: /PrusaSlicer/ })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("option", { name: /OrcaSlicer/ }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage["connector-foundry.defaultSlicer"]))
    .toBe("orcaslicer");

  // A stored choice that is not installed here reads as the system's own.
  await page.evaluate(() => localStorage.setItem("connector-foundry.defaultSlicer", "cura"));
  await page.reload();
  row = await openRow();
  await expect(row.locator("option")).toHaveCount(3);
  await expect(row).toHaveValue("");
});

test("Bench edits keep explicit exports while discarding the obsolete preview", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/#mode=bench");
  await importConfig(page, config());
  // The preview first, then the root's own render for its extents (the
  // preview is what the user waits for; Bench.jsx's extents effect).
  await expect.poll(() => jobCount(page)).toBe(1); // assembly preview, still running
  const exported = page.waitForEvent("download");
  await page.locator(".bench-export").getByRole("button", { name: "Download STL", exact: true }).click();
  await page.getByText("Base parameters", { exact: true }).click();
  await page.getByRole("spinbutton", { name: "Width", exact: true }).fill("50");
  await expect.poll(() => jobCount(page)).toBe(2); // export survives the edit
  expect(await page.evaluate(() => window.__renders.jobs[0].worker.terminated)).toBe(true);
  expect(await page.evaluate(() => window.__renders.jobs[1].request.part)).toBe("root");
  expect(await page.evaluate(() => window.__renders.jobs[1].request.scadSource)).toContain("w=40");
  await finish(page, 1);
  expect((await exported).suggestedFilename()).toBe("bench_root.stl");
  await expect.poll(() => jobCount(page)).toBe(3); // current assembly
  expect(await page.evaluate(() => window.__renders.jobs[2].request.scadSource)).toContain("w=50");
  await finish(page, 2);
  await expect.poll(() => jobCount(page)).toBe(4); // current extents
  expect(await page.evaluate(() => window.__renders.jobs[3].request.params.w)).toBe(50);
  await finish(page, 3);
  await expect(page.getByRole("button", { name: "Cancel renders", exact: true })).toHaveCount(0);
});

test("Bench state survives mode switches and URL reload", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page, true);
  await page.goto("/app/");
  await page.getByRole("button", { name: "Open in Bench", exact: true }).click();
  // The name is bench state too; set, it also lets the export below start
  // without the name prompt a fresh bench shows first.
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("kept");
  await page.getByText("Base parameters", { exact: true }).click();
  await page.getByRole("spinbutton", { name: "Width", exact: true }).fill("57");
  await expect(page).toHaveURL(/bench=/);
  await page.getByTitle("Library (1)").click();
  await page.getByTitle("Bench (2)").click();
  await page.getByText("Base parameters", { exact: true }).click();
  await expect(page.getByRole("spinbutton", { name: /Width/ }).first()).toHaveValue("57");
  // Read the config after reload too, so a stale URL mirror cannot hide
  // behind the still-live session store.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("kept");
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download bench file", exact: true }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe("kept.bench.json");
  const doc = JSON.parse((await downloadBytes(download)).toString());
  expect(doc.root.params.w).toBe(57);
  expect(doc.name).toBe("kept");
});

test("embedded imported meshes survive config export and reload", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page, true);
  await page.goto("/app/#mode=bench");
  const doc = config({ partId: "imported:test", params: {} });
  doc.imports = [
    {
      id: "imported:test",
      name: "test cube",
      anchors: [{ name: "mount", point: [0, 0, 2], normal: [0, 0, 1] }],
      stl: Buffer.from(cubeBytes).toString("base64"),
    },
  ];
  await importConfig(page, doc);
  await expect(page).toHaveURL(/bench=/);
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download bench file", exact: true }).click();
  const exported = JSON.parse((await downloadBytes(await saved)).toString());
  expect(exported.imports).toHaveLength(1);
  expect(exported.imports[0].anchors).toEqual(doc.imports[0].anchors);
  await page.reload();
  await expect(page.getByRole("button", { name: "Download bench file", exact: true })).toBeVisible();
  await acceptReplace(page);
  await importConfig(page, exported);
  const again = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download bench file", exact: true }).click();
  const restored = JSON.parse((await downloadBytes(await again)).toString());
  expect(restored.imports[0].stl).toBe(exported.imports[0].stl);
});

test("real WASM renders Library and generated Bench assembly to the expected dimensions", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // Neither part import()s a mesh, so the bundle's assets file is never
  // fetched (see the KLIPPT test below for one that is).
  const assetFetches = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/scad-assets.json")) assetFetches.push(request.url());
  });
  await catalogue(page);
  await page.goto("/app/");
  const libraryDownload = page.getByRole("button", { name: "Download STL", exact: true });
  await expect(libraryDownload).toBeEnabled({ timeout: 90_000 });
  const first = page.waitForEvent("download");
  await libraryDownload.click();
  expect(extents(await downloadBytes(await first))).toEqual([40, 40, 4]);
  await page.getByTitle("Bench (2)").click();
  await acceptReplace(page);
  const doc = config();
  doc.nodes.push({
    id: "child",
    parentId: "root",
    partId: "basics/plate",
    params: { w: 10, d: 10, t: 6, r: 0 },
    slotName: "mount",
    joint: "fused",
    overlap: 0,
    spin: 0,
  });
  await importConfig(page, doc);
  const exported = page.waitForEvent("download", { timeout: 90_000 });
  await page.locator(".bench-export").getByRole("button", { name: "Download STL", exact: true }).click();
  expect(extents(await downloadBytes(await exported))).toEqual([40, 40, 10]);
  expect(assetFetches).toEqual([]);
});

// A KLIPPT base is the designer's mesh, import()ed from scad-assets.json,
// which the render fetches because the part's closure reaches an importer
// (openscadRun.js). Without the mesh OpenSCAD only warns, and the export
// would be empty or fail.
test("real WASM fetches the mesh assets for a part that imports one", async ({ page }) => {
  test.setTimeout(120_000);
  const assetFetches = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.endsWith("/scad-assets.json")) assetFetches.push(request.url());
  });
  await page.goto("/app/");
  await page.getByTitle("Bench (2)").click();
  await importConfig(page, config({ partId: "klippt/base", params: {} }));
  const exported = page.waitForEvent("download", { timeout: 90_000 });
  await page.locator(".bench-export").getByRole("button", { name: "Download STL", exact: true }).click();
  const [x, y, z] = extents(await downloadBytes(await exported));
  expect(Math.min(x, y, z)).toBeGreaterThan(1);
  expect(assetFetches.length).toBeGreaterThan(0);
});

// The openGrid snaps used to be upstream's modules called as they are
// (QuackWorks' snap; openGrid-projects' snap body under the connector
// heads), 68 module levels deep where this OpenSCAD build's stack ends
// at 70: each rendered alone and trapped ("nests too deep") attached to
// anything. lib/ogsnap.scad and lib/opengrid.scad build the same solids
// a few levels deep. The real catalogue and the real worker, on the
// part people put them on; the connectors with their snap body, which
// the Bench leaves off by default.
for (const [name, partId, params, height] of [
  // The base's 7 mm and the snap's 6.8 mm on top of it.
  ["an openGrid snap", "opengrid/snap", { variant: "full", directional: true }, 13.8],
  // The same with the 2.6 mm openConnect head, or the 4 mm MultiConnect one.
  [
    "an openConnect snap with its body",
    "opengrid/openconnect",
    { variant: "full", body: "directional", layout: "upright" },
    16.4,
  ],
  [
    "a MultiConnect snap with its body",
    "opengrid/multiconnect",
    { variant: "full", body: "directional" },
    17.8,
  ],
]) {
  test(`${name} attached to a Gridfinity bin base renders`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto("/app/");
    await page.getByTitle("Bench (2)").click();
    const doc = config({
      partId: "gridfinity/base",
      params: { gx: 1, gy: 1, magnets: false, screws: false },
    });
    doc.nodes.push({ id: "snap", parentId: "root", partId, params, slotName: "mount" });
    await importConfig(page, doc);
    const exported = page.waitForEvent("download", { timeout: 90_000 });
    await page.locator(".bench-export").getByRole("button", { name: "Download STL", exact: true }).click();
    expect(extents(await downloadBytes(await exported))).toEqual([41.5, 41.5, height]);
  });
}

// Fold for printing renders the body twice for real: once as it stands,
// to find the hinge's edge (benchFold.js's foldPlan()), then laid out
// through lib/fold.scad. The real catalogue, for the openConnect head's
// `fold` entry.
test("a folded bench exports its body laid on its side, on a hinge or split", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/app/");
  await page.getByTitle("Bench (2)").click();
  const doc = config({ partId: "basics/plate", params: { w: 40, d: 40, t: 4, r: 3 } });
  doc.nodes.push({
    id: "head",
    parentId: "root",
    partId: "opengrid/openconnect",
    params: { variant: "full", body: "none", layout: "upright" },
    slotName: "mount",
  });
  doc.fold = { id: "head", mode: "folded" };
  await importConfig(page, doc);
  const fold = page.getByRole("combobox", { name: "Fold for printing: openConnect snap" });
  await expect(fold).toHaveValue("folded");
  // The fold needs every part measured (it places the cut from their
  // sizes); they are measured together, and the root's open slots are
  // counted from its size.
  await expect(page.getByText(/[1-9]\d* open slots?\./)).toBeVisible({ timeout: 90_000 });
  const exportRoot = page.locator(".bench-export").getByRole("button", { name: "Download STL", exact: true });
  // The cut runs 5.305 mm in front of the head's centre, so the head's
  // half is 20 + 5.305 deep; the plate strip (4 mm) lies the hinge's
  // 0.4 mm (less the halves' overlap) off the head's half (6.6 tall).
  const folded = page.waitForEvent("download", { timeout: 150_000 });
  await exportRoot.click();
  const [fx, fy, fz] = extents(await downloadBytes(await folded));
  expect(fx).toBeCloseTo(40, 1);
  expect(fy).toBeCloseTo(6.6 + 0.395 + 4, 1);
  expect(fz).toBeCloseTo(25.305, 1);
  // The viewer shows the same layout, and gives the bench back.
  const layout = page.getByRole("button", { name: "Folded", exact: true });
  await layout.click();
  await expect(layout).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/^Folded: W 40 × H 25\.3\d* × D 1[01]\.\d+ mm$/)).toBeVisible({
    timeout: 90_000,
  });
  await layout.click();
  await expect(page.getByText("Outside: W 40 × H 6.6 × D 40 mm")).toBeVisible();
  await fold.selectOption("split");
  const split = page.waitForEvent("download", { timeout: 150_000 });
  await exportRoot.click();
  expect(extents(await downloadBytes(await split))[1]).toBeCloseTo(6.6 + 2 + 4, 1);
});

// The two STEP tests run the real workers: mockWorker() replaces
// window.Worker wholesale, which would swallow the STEP reader too.
test("a STEP file is tessellated in the browser and offered for slot placement", async ({ page }) => {
  test.setTimeout(120_000);
  await catalogue(page);
  await page.goto("/app/");
  await page.getByTitle("Bench (2)").click();
  await page.getByRole("option", { name: "Import STL / STEP / 3MF…", exact: true }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.locator('input[type=file][accept=".stl,.step,.stp,.3mf"]').click();
  // occt-import-js ships a 10 x 10 x 10 mm rounded cube as a test fixture.
  const fixture = fileURLToPath(
    new URL(
      "../../node_modules/occt-import-js/test/testfiles/rounded-cube/rounded-cube.step",
      import.meta.url,
    ),
  );
  await (await chooser).setFiles(fixture);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Clean — watertight, single solid, no repairs needed.")).toBeVisible({
    timeout: 90_000,
  });
  const usePart = dialog.getByRole("button", { name: "Use as base part", exact: true });
  await expect(usePart).toBeVisible();
  await expect(usePart).toBeDisabled();
  // Placing a slot needs a WebGL click on the preview; headless Chromium
  // has SwiftShader, so this part runs wherever that holds.
  if (await page.evaluate(() => !!document.createElement("canvas").getContext("webgl"))) {
    await dialog.locator("canvas").click();
    await expect(usePart).toBeEnabled();
    await usePart.click();
    // An unnamed bench asks for a name before its first export.
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("cube");
    const exported = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download bench file", exact: true }).click();
    const config = JSON.parse((await downloadBytes(await exported)).toString());
    expect(config.imports).toHaveLength(1);
    expect(config.imports[0].name).toBe("rounded-cube.step");
    expect(extents(Buffer.from(config.imports[0].stl, "base64"))).toEqual([10, 10, 10]);
  }
});

test("a multi-body STEP file asks which body to import", async ({ page }) => {
  test.setTimeout(120_000);
  await catalogue(page);
  await page.goto("/app/");
  await page.getByTitle("Bench (2)").click();
  await page.getByRole("option", { name: "Import STL / STEP / 3MF…", exact: true }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.locator('input[type=file][accept=".stl,.step,.stp,.3mf"]').click();
  const fixture = fileURLToPath(
    new URL("../../node_modules/occt-import-js/test/testfiles/cax-if/as1_pe_203.stp", import.meta.url),
  );
  await (await chooser).setFiles(fixture);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("This file holds 18 bodies.")).toBeVisible({ timeout: 90_000 });
  await dialog.getByLabel("SOLID (1)", { exact: true }).check();
  await dialog.getByRole("button", { name: "Use SOLID (1)", exact: true }).click();
  await expect(dialog.getByText("Clean — watertight, single solid, no repairs needed.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Use as base part", exact: true })).toBeVisible();
});

function extents(bytes) {
  const geometry = new STLLoader().parse(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  );
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  return [max.x - min.x, max.y - min.y, max.z - min.z].map((n) => Math.round(n * 100) / 100);
}

test("number fields step by their arrows and the wheel, finer with Shift", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page, true);
  await page.goto("/app/");
  // By its wrapper: once w differs from its default, the label's reset
  // button joins the field's accessible name.
  const wrap = page.locator(".decimal-input").first();
  const field = wrap.getByRole("spinbutton");
  const [up, down] = [0, 1].map((i) => wrap.locator(".decimal-input-arrow").nth(i));
  await expect(field).toHaveValue("40");
  // The wheel leaves an unfocused field alone: scrolling the sidebar past it.
  await field.hover();
  await page.mouse.wheel(0, -100);
  await expect(field).toHaveValue("40");
  // Arrows: a step a click, half a step with Shift; a click focuses the field.
  await up.click();
  await expect(field).toHaveValue("41");
  await expect(field).toBeFocused();
  await up.click({ modifiers: ["Shift"] });
  await expect(field).toHaveValue("41.5");
  await down.click();
  await expect(field).toHaveValue("40.5");
  // Wheel, focused: a step a tick, a tenth with Shift.
  await page.mouse.wheel(0, -100);
  await expect(field).toHaveValue("41.5");
  await page.keyboard.down("Shift");
  await page.mouse.wheel(0, 100);
  await page.keyboard.up("Shift");
  await expect(field).toHaveValue("41.4");
  // The keyboard keeps the native field's Shift: ten steps.
  await page.keyboard.press("Shift+ArrowUp");
  await expect(field).toHaveValue("51.4");
});

test("/ jumps to the Library's part search from any mode", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page, true);
  await page.goto("/app/");
  const search = page.getByRole("searchbox", { name: "Search parts" });
  await expect(page.locator(".part-search-hint")).toHaveText("/");
  await expect(page.locator(".part-search-hint")).toBeVisible();
  await search.fill("post");
  await page.keyboard.press("Tab");
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  expect(await search.evaluate((el) => [el.selectionStart, el.selectionEnd])).toEqual([0, 4]);
  // Typing "/" in a field is just a slash.
  await search.press("ArrowRight");
  await search.press("/");
  await expect(search).toHaveValue("post/");
  // When text is typed, the clear button appears in place of the "/" hint.
  const clearBtn = page.getByRole("button", { name: "Clear search" });
  await expect(clearBtn).toBeVisible();
  await expect(page.locator(".part-search-hint")).toHaveCount(0);
  // Pressing Escape while searching clears the query and restores the hint without losing focus.
  await search.press("Escape");
  await expect(search).toHaveValue("");
  await expect(clearBtn).toHaveCount(0);
  await expect(page.locator(".part-search-hint")).toBeVisible();
  // Clicking the clear button clears the query as well.
  await search.fill("plate");
  await expect(clearBtn).toBeVisible();
  await clearBtn.click();
  await expect(search).toHaveValue("");
  await expect(clearBtn).toHaveCount(0);
  await expect(page.locator(".part-search-hint")).toBeVisible();
  // From the Bench with the sidebar collapsed: back to the Library,
  // sidebar open, search focused.
  await search.blur();
  await page.keyboard.press("[");
  await expect(page.locator("[aria-expanded]").first()).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("2");
  await expect(page.locator(".mode-tab.active")).toContainText("Bench");
  // The empty Bench opens its part picker; "/" is a character in its search.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.evaluate(() => document.activeElement?.blur());
  await page.keyboard.press("/");
  await expect(page.locator(".mode-tab.active")).toContainText("Library");
  await expect(page.locator("[aria-expanded]").first()).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".sidebar .search-input")).toBeFocused();
});

test("? opens the shortcuts sheet and puts it away again; in a field it is a character", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page, true);
  await page.goto("/app/");
  const search = page.getByRole("searchbox", { name: "Search parts" });
  await expect(search).toBeVisible();
  const sheet = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  // "?" is Shift+/ on a US layout: e.key tells the two apart.
  await page.keyboard.press("Shift+Slash");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText("Show this list")).toBeVisible();
  // A second "?" puts it away, as Esc does.
  await page.keyboard.press("Shift+Slash");
  await expect(sheet).toHaveCount(0);
  await page.keyboard.press("?");
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  // Settings has it at the top right: the sheet takes Settings' place,
  // and focus goes back to the nav's Settings button however it is closed.
  const settingsButton = page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Settings" });
  const settings = page.getByRole("dialog", { name: "Settings" });
  const fromSettings = settings.getByRole("button", { name: /^Keyboard shortcuts/ });
  await settingsButton.click();
  await fromSettings.click();
  await expect(sheet).toBeVisible();
  await expect(settings).toHaveCount(0);
  await page.keyboard.press("?");
  await expect(sheet).toHaveCount(0);
  await expect(settingsButton).toBeFocused();
  await settingsButton.click();
  await fromSettings.click();
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(settingsButton).toBeFocused();

  // Searchable: the rows with every word typed, in their text, keys or
  // section. Typed into, "?" is a character there, and Esc clears the
  // search before it closes the sheet.
  await page.keyboard.press("?");
  const sheetSearch = sheet.getByRole("searchbox", { name: "Search shortcuts" });
  await expect(sheetSearch).toBeFocused();
  await sheetSearch.fill("redo");
  await expect(sheet.locator(".shortcuts-row")).toHaveCount(1);
  await expect(sheet.locator(".shortcuts-row")).toContainText("Redo");
  await sheetSearch.fill("bench delete");
  await expect(sheet.locator(".shortcuts-list")).toHaveCount(1);
  await expect(sheet.getByRole("heading", { name: "Bench", exact: true })).toBeVisible();
  await sheetSearch.press("Shift+Slash");
  await expect(sheetSearch).toHaveValue("bench delete?");
  await expect(sheet.getByText('No shortcuts match "bench delete?".')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheetSearch).toHaveValue("");
  await expect(sheet.locator(".shortcuts-list")).toHaveCount(8);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);

  // Typed into the part search, "?" is a character, and "/" from the
  // page still goes to the search, not the sheet.
  await search.fill("a");
  await search.press("Shift+Slash");
  await expect(search).toHaveValue("a?");
  await expect(sheet).toHaveCount(0);
  await search.blur();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await expect(sheet).toHaveCount(0);

  // With Settings open, "?" is not the page's (isEditableTarget.js's
  // guard): no sheet opens over the dialog.
  await search.blur();
  await page.keyboard.press("s");
  await expect(settings).toBeVisible();
  await page.keyboard.press("Shift+Slash");
  await expect(sheet).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(settings).toHaveCount(0);
});

// components/InfoTip.jsx: a "?" tip opens under its field, but the last
// field a scrolling dialog shows has no room there, and the tip was cut
// off at the dialog's edge.
test("a ? tip opens above its field when it would not fit below, inside the dialog", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  // A window short enough that Settings has to scroll.
  await page.setViewportSize({ width: 1000, height: 420 });
  await page.goto("/app/");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("tab", { name: "Printer" }).click();
  // The section's last field and its first.
  const tipOf = (name) => {
    const button = dialog.getByRole("button", { name });
    const tip = dialog.locator(".info-tip", { has: page.getByRole("button", { name }) });
    return { button, tip, text: tip.locator(".info-tip-text") };
  };
  const last = tipOf("About mod-grid hole spacing");
  const first = tipOf("About fit clearance");
  // Where the tip and the "?" sit in the box that scrolls, and so clips
  // the tip: the nearest ancestor with a scrolling overflow.
  const measure = (locator, scrollTo) =>
    locator.evaluate((element, edge) => {
      let frame = element.parentElement;
      while (frame && !/auto|scroll/.test(getComputedStyle(frame).overflowY)) frame = frame.parentElement;
      const bounds = frame.getBoundingClientRect();
      const box = element.getBoundingClientRect();
      // Scrolled so the element is the last thing in view, or the first.
      if (edge === "bottom") frame.scrollTop += box.bottom - bounds.bottom + 12;
      if (edge === "top") frame.scrollTop += box.top - bounds.top - 40;
      return box.top >= bounds.top && box.bottom <= bounds.bottom;
    }, scrollTo);

  await measure(last.button, "bottom");
  await last.button.hover();
  await expect(last.text).toBeVisible();
  await expect(last.tip).toHaveClass(/opens-up/);
  expect(await measure(last.text)).toBe(true);

  // With room below, it opens below as before.
  await page.mouse.move(0, 0);
  await measure(first.button, "top");
  await first.button.hover();
  await expect(first.text).toBeVisible();
  await expect(first.tip).not.toHaveClass(/opens-up/);
  expect(await measure(first.text)).toBe(true);
});
