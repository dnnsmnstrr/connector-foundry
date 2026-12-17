import { expect, test } from "@playwright/test";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

// The app on a phone and a tablet: the stacked layout (styles.css, the
// max-width: 900px block), the coarse-pointer sizes, and what a finger can
// reach. Chromium with touch and a phone's viewport — not iOS Safari: the
// safe areas, double-tap zoom and the keyboard are not testable here.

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

// As app.spec.js's, every render answered with the cube unless `auto` is
// false, when renders wait (a render in flight, for the nav's state).
async function setUp(page, { auto = true } = {}) {
  await page.route("**/catalogue.json", (route) => route.fulfill({ json: { parts } }));
  await page.addInitScript(
    ({ bytes, auto }) => {
      // The import gate's worker (lib/meshValidateClient.js) stays real.
      const RealWorker = window.Worker;
      window.Worker = class {
        constructor(url, options) {
          if (String(url).includes("mesh-worker")) return new RealWorker(url, options);
        }
        postMessage(request) {
          if (request?.type === "warm" || !auto) return;
          queueMicrotask(() =>
            this.onmessage({ data: { id: request.id, type: "result", stl: new Uint8Array(bytes).buffer } }),
          );
        }
        terminate() {}
      };
    },
    { bytes: cubeBytes, auto },
  );
  // Playwright's touch emulation does not switch the pointer media
  // queries the stylesheet and the viewer key on; a phone matches both.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setEmulatedMedia", {
    features: [
      { name: "pointer", value: "coarse" },
      { name: "hover", value: "none" },
    ],
  });
}

const box = async (locator) =>
  /** @type {{ x: number, y: number, width: number, height: number }} */ (await locator.boundingBox());

// A one-finger drag, as a phone sends it: Playwright's touchscreen only
// taps. Chromium turns these into the pointer events the drawer's handle
// listens to. `dy` is downward; the finger rests a moment before lifting,
// so the release carries no fling.
async function touchDrag(page, from, dy) {
  const cdp = await page.context().newCDPSession(page);
  const at = (y) => [{ x: from.x, y }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(from.y) });
  for (let i = 1; i <= 8; i++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(from.y + (dy * i) / 8) });
  }
  await page.waitForTimeout(150);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

const centre = (b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });

// The Library's render has landed: Download STL is on.
const rendered = (page) => expect(page.locator(".library-download")).toBeEnabled();

// EasyPrint, answered locally (lib/easyPrint.js): the tab a print opens on
// its page, and the import the form then posts into it. Returns the posted
// bodies, as text, in the order they arrive.
async function easyPrintImports(page) {
  const posted = [];
  await page
    .context()
    .route("https://www.printables.com/slice", (route) =>
      route.fulfill({ contentType: "text/html", body: "<title>EasyPrint</title>" }),
    );
  await page.context().route("https://slicer.printables.com/import", (route) => {
    posted.push(route.request().postDataBuffer()?.toString("latin1") ?? "");
    return route.fulfill({ contentType: "text/html", body: "<title>EasyPrint</title>" });
  });
  return posted;
}

// The drawer's height once it has stopped moving.
async function settledHeight(page) {
  const sheet = page.locator(".sidebar");
  let last = -1;
  for (;;) {
    const { height } = await box(sheet);
    if (height === last) return height;
    last = height;
    await page.waitForTimeout(120);
  }
}

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });

  test("the 3D view fills the screen under the header, the form and the part list in a closed drawer", async ({
    page,
  }) => {
    await setUp(page);
    await page.goto("/app/");
    await rendered(page);
    expect(await page.evaluate(() => matchMedia("(pointer: coarse)").matches)).toBe(true);

    // The viewer from under the header to the foot of the screen, behind
    // the drawer, which is closed on a first visit: only its handle shows.
    const viewer = await box(page.locator(".viewer-panel"));
    expect(viewer.y).toBeLessThan(844 * 0.4);
    expect(viewer.y + viewer.height).toBeCloseTo(844, 0);
    expect(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)).toBe(true);
    // Closed, the sheet shows its grip and the tab row under it, which
    // drags it too: the tabs are full-size targets, the grip no less than
    // WCAG's 24 px.
    const handle = page.getByRole("button", { name: "Show the parameters and parts" });
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    const sheet = await box(page.locator(".sidebar"));
    expect(sheet.y + sheet.height).toBeCloseTo(844, 0);
    expect(sheet.height).toBeLessThan(100);
    expect((await box(handle)).height).toBeGreaterThanOrEqual(24);
    expect((await box(page.getByRole("tab", { name: "Parameters" }))).height).toBeGreaterThanOrEqual(44);
    await expect(page.locator(".params-panel")).toHaveCount(0);
    await expect(page.locator(".sidebar .search-input")).toHaveCount(0);
    // Download STL and EasyPrint over the view's foot, one over the other,
    // finger-sized, as tall as each other and clear of the closed sheet.
    const download = await box(page.getByRole("button", { name: "Download STL", exact: true }));
    const easyPrint = await box(
      page.locator(".viewer-actions").getByRole("button", { name: "Print with EasyPrint" }),
    );
    expect(download.height).toBeGreaterThanOrEqual(44);
    expect(easyPrint.height).toBeCloseTo(download.height, 0);
    expect(easyPrint.y).toBeGreaterThan(download.y);
    expect(easyPrint.y + easyPrint.height).toBeLessThanOrEqual(sheet.y);
    expect(easyPrint.x + easyPrint.width).toBeLessThanOrEqual(390);

    // The header's buttons on one row, none of them wrapped.
    const buttons = page.locator(".part-header-actions button");
    const tops = new Set();
    for (const button of await buttons.all()) {
      const b = await box(button);
      tops.add(Math.round(b.y));
      expect(b.height).toBeGreaterThanOrEqual(44);
      expect(b.height).toBeLessThan(50);
    }
    expect(tops.size).toBe(1);
    // The viewer's toolbar on one row.
    expect((await box(page.locator(".viewer-toolbar"))).height).toBeLessThanOrEqual(50);
  });

  test("the drawer opens with a tap or a drag, and closes the same ways", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await rendered(page);
    const handle = page.locator(".sidebar-toggle");
    const room = 844 - (await box(page.locator(".shell-body"))).y;
    const easyPrint = page.locator(".viewer-actions").getByRole("button", { name: "Print with EasyPrint" });
    const closedAt = await box(easyPrint);

    // A tap: half the screen under the nav, the form in it.
    await handle.tap();
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    await expect(handle).toHaveAccessibleName("Hide the parameters and parts");
    expect(await settledHeight(page)).toBeCloseTo(room / 2, -1);
    await expect(page.locator(".sidebar .params-panel")).toBeInViewport();
    // The view's buttons stay where they were: the sheet opens over them
    // rather than pushing them up the view.
    expect((await box(easyPrint)).y).toBeCloseTo(closedAt.y, 0);
    expect(closedAt.y).toBeGreaterThan((await box(page.locator(".sidebar"))).y);

    // Pulled up: nearly all of it, with a strip of the screen left over.
    await touchDrag(page, centre(await box(handle)), -300);
    const full = await settledHeight(page);
    expect(full).toBeGreaterThan(room * 0.8);
    expect(full).toBeLessThan(room);

    // Pushed down: closed, and the form goes once it is out of sight.
    await touchDrag(page, centre(await box(handle)), 700);
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    expect(await settledHeight(page)).toBeLessThan(100);
    await expect(page.locator(".params-panel")).toHaveCount(0);

    // Pulled up from closed: the form rides up with it.
    await touchDrag(page, centre(await box(handle)), -250);
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    expect(await settledHeight(page)).toBeCloseTo(room / 2, -1);

    // A tap closes it again, and the keyboard opens it.
    await handle.tap();
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await handle.focus();
    await page.keyboard.press("Enter");
    await expect(handle).toHaveAttribute("aria-expanded", "true");

    // Open is the sidebar's own preference: it is open after a reload.
    await page.reload();
    await expect(page.locator(".sidebar-toggle")).toHaveAttribute("aria-expanded", "true");
    expect(await settledHeight(page)).toBeCloseTo(room / 2, -1);
  });

  test("a drag in the drawer's list scrolls the list, not the drawer", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/#mode=bench");
    await page.getByRole("option", { name: "Flat plate exact", exact: true }).tap();
    const handle = page.locator(".sidebar-toggle");
    await handle.tap();
    const height = await settledHeight(page);
    const sheet = page.locator(".sidebar");
    const top = await box(sheet);
    await touchDrag(page, { x: top.x + top.width / 2, y: top.y + top.height - 60 }, -200);
    expect(await sheet.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    expect(await settledHeight(page)).toBe(height);
    // The handle stays at its top (inside its 1 px border) while the list
    // scrolls under it.
    expect(Math.abs((await box(handle)).y - top.y)).toBeLessThanOrEqual(1);
  });

  test("the drawer's tabs switch between the form and the part list", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await rendered(page);
    await page.locator(".sidebar-toggle").tap();
    const params = page.getByRole("tab", { name: "Parameters" });
    const partsTab = page.getByRole("tab", { name: "Parts" });
    await expect(params).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel").locator(".params-panel")).toBeVisible();
    expect((await box(partsTab)).height).toBeGreaterThanOrEqual(44);

    // The part list; a part picked there turns back to its parameters.
    await partsTab.tap();
    await expect(partsTab).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".sidebar .search-input")).toBeVisible();
    await page.getByRole("button", { name: /^Round post/ }).tap();
    await expect(page.getByRole("heading", { name: "Round post", level: 2 })).toBeVisible();
    await expect(params).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(".sidebar .params-panel")).toBeVisible();

    // The arrow keys move between the tabs, the selected one in the Tab
    // order.
    await params.focus();
    await page.keyboard.press("ArrowRight");
    await expect(partsTab).toBeFocused();
    await expect(partsTab).toHaveAttribute("aria-selected", "true");
    await expect(params).toHaveAttribute("tabindex", "-1");

    // And the palette: closed, "Show the parameters" opens it on the form.
    await page.locator(".sidebar-toggle").tap();
    await expect(page.locator(".sidebar-toggle")).toHaveAttribute("aria-expanded", "false");
    await page.getByRole("button", { name: "Search commands and parts" }).tap();
    await page.getByRole("combobox", { name: "Search commands" }).fill("show the parameters");
    await page.keyboard.press("Enter");
    await expect(page.locator(".sidebar-toggle")).toHaveAttribute("aria-expanded", "true");
    await expect(params).toHaveAttribute("aria-selected", "true");
  });

  test("Find a part goes to the part list's search", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await page.getByRole("button", { name: "Find a part", exact: true }).tap();
    const search = page.locator(".sidebar .search-input");
    await expect(search).toBeFocused();
    await expect(search).toBeInViewport();
    await search.fill("post");
    await page.getByRole("button", { name: /^Round post/ }).tap();
    await expect(page.getByRole("heading", { name: "Round post", level: 2 })).toBeVisible();
    // Its parameters next, in the drawer.
    await expect(page.getByRole("tab", { name: "Parameters" })).toHaveAttribute("aria-selected", "true");
  });

  test("while a render runs the nav keeps every button on the screen", async ({ page }) => {
    await setUp(page, { auto: false });
    await page.goto("/app/");
    const cancel = page.locator(".render-cancel");
    await expect(cancel).toBeVisible();
    await expect(page.locator(".render-cancel-label")).toBeHidden();
    const nav = page.locator(".mode-tabs");
    expect(await nav.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    const gear = await box(page.locator(".settings-tab"));
    expect(gear.x + gear.width).toBeLessThanOrEqual(390);
    await cancel.tap();
    await expect(cancel).toBeHidden();
  });

  test("the controls a finger uses are at least 44 px", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await rendered(page);
    const small = await page.evaluate(() => {
      const scope =
        ".mode-tabs button, .mode-tabs a, .part-header-actions button, .viewer-toolbar button, .viewer-actions button";
      return [...document.querySelectorAll(scope)]
        .filter((el) => el.getClientRects().length > 0)
        .map((el) => ({
          label: el.getAttribute("aria-label") || el.textContent.trim(),
          rect: el.getBoundingClientRect(),
        }))
        .filter(({ rect }) => rect.width < 44 || rect.height < 44)
        .map(({ label, rect }) => `${label} ${Math.round(rect.width)}x${Math.round(rect.height)}`);
    });
    expect(small).toEqual([]);
    // A number field's arrows, in the drawer: the only way to step a value
    // by touch. Side by side, each the field's full height.
    await page.locator(".sidebar-toggle").tap();
    const wrap = page.locator(".params-panel .decimal-input").first();
    const field = await box(wrap.getByRole("spinbutton"));
    const [plus, minus] = await Promise.all(
      [0, 1].map((i) => box(wrap.locator(".decimal-input-arrow").nth(i))),
    );
    for (const arrow of [plus, minus]) {
      expect(arrow.width).toBeGreaterThanOrEqual(44);
      expect(Math.abs(arrow.height - field.height)).toBeLessThanOrEqual(1);
    }
    expect(minus.x + minus.width).toBeLessThanOrEqual(plus.x + 1);
  });

  test("a tap on a number field's − or + steps it without focusing it", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await rendered(page);
    await page.locator(".sidebar-toggle").tap();
    const wrap = page.locator(".params-panel .decimal-input").first();
    const field = wrap.getByRole("spinbutton");
    const [plus, minus] = [0, 1].map((i) => wrap.locator(".decimal-input-arrow").nth(i));
    await expect(field).toHaveValue("40");
    await plus.tap();
    await expect(field).toHaveValue("41");
    await minus.tap();
    await minus.tap();
    await expect(field).toHaveValue("39");
    // Focused, the field would open the keyboard and scroll to it.
    await expect(field).not.toBeFocused();
    // A finger that lands on an arrow and moves on, scrolling the drawer,
    // leaves the value alone.
    await touchDrag(page, centre(await box(plus)), -120);
    await expect(field).toHaveValue("39");
    // No field iOS would zoom into on focus: every one at 16 px or more.
    const small = await page.evaluate(() =>
      [...document.querySelectorAll("input, select, textarea")]
        .filter((el) => el.getClientRects().length > 0 && !["checkbox", "radio"].includes(el.type))
        .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
        .map((el) => el.getAttribute("aria-label") || el.id || el.className),
    );
    expect(small).toEqual([]);
  });

  // Two finger-sized steppers beside a value in a narrow column left
  // room for one digit ("20" read as "2"). Every value shown whole.
  test("no number field on a phone cuts its value short", async ({ page }) => {
    await setUp(page);
    const clipped = (scope) =>
      page
        .locator(scope)
        .locator('input[type="text"]')
        .evaluateAll((els) =>
          els
            .filter((el) => el.getClientRects().length > 0 && el.value)
            .filter((el) => el.scrollWidth > el.clientWidth + 1)
            .map((el) => `${el.getAttribute("aria-label") || el.id}: ${el.value}`),
        );
    await page.goto("/app/");
    await page.locator(".sidebar-toggle").tap();
    expect(await clipped(".sidebar")).toEqual([]);
    await page.goto("/app/#mode=holes");
    await page.getByRole("option", { name: "Flat plate exact", exact: true }).tap();
    for (const type of ["rectangular", "openconnect", "magsafe", "klippt", "peg", "m3"]) {
      await page.getByRole("tab", { name: "Hole types", exact: true }).tap();
      await page.getByRole("searchbox", { name: "Search hole types" }).fill(type);
      await page.getByRole("option").first().tap();
      await expect(page.locator(".holes-spec-grid").first()).toBeVisible();
      expect(await clipped(".holes-sidebar"), type).toEqual([]);
    }
  });

  // A field that explains itself in a `title` (hover only) gets a "?" on
  // touch (components/FieldHint.jsx); this one is a Holes cutout's width.
  test("a field's hover explanation is a tap away on touch, inside the screen", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/#mode=holes");
    await page.getByRole("option", { name: "Flat plate exact", exact: true }).tap();
    await page.getByRole("tab", { name: "Hole types", exact: true }).tap();
    await page.getByRole("searchbox", { name: "Search hole types" }).fill("rectangular");
    await page.getByRole("option", { name: /^Rectangular cutout/ }).tap();
    const field = page.locator('.holes-sidebar label.field[title="Across, square to its direction."]');
    // The field's name stays its own: the "?" is hidden from assistive
    // technology, which has the title as the field's description.
    await expect(page.getByRole("spinbutton", { name: "Width (mm)", exact: true })).toBeVisible();
    const hint = field.locator(".info-tip-button");
    const text = field.locator(".info-tip-text");
    await expect(text).toBeHidden();
    await hint.tap();
    await expect(text).toBeVisible();
    await expect(text).toHaveText(/^Across, square to its direction\.$/);
    const tipBox = await box(text);
    expect(tipBox.x).toBeGreaterThanOrEqual(0);
    expect(tipBox.x + tipBox.width).toBeLessThanOrEqual(390);
    // The "?" takes a finger, not only its small circle: a point 18 px to
    // either side of its centre (inside a 44 px target) still lands on
    // it. Below it the field's input is on top, and keeps its own taps.
    const hits = await hint.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const [cx, cy] = [r.left + r.width / 2, r.top + r.height / 2];
      return [18, -18].map((dx) => el.contains(document.elementFromPoint(cx + dx, cy)));
    });
    expect(hits).toEqual([true, true]);
    await page.getByRole("heading", { name: "Holes", level: 2 }).tap();
    await expect(text).toBeHidden();
  });

  // components/SettingsModal.jsx under 700 px: the sections are a row of
  // tabs over the open one, and a setting's control is under its name.
  test("Settings has its sections in a row over the one shown", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await page.locator(".settings-tab").tap();
    const settings = page.getByRole("dialog", { name: "Settings" });
    const general = await box(settings.getByRole("tab", { name: "General" }));
    const printer = await box(settings.getByRole("tab", { name: "Printer" }));
    expect(printer.x).toBeGreaterThan(general.x + general.width - 1);
    expect(Math.abs(printer.y - general.y)).toBeLessThan(1);
    expect(general.height).toBeGreaterThanOrEqual(44);
    await settings.getByRole("tab", { name: "Printer" }).tap();
    const label = await box(settings.locator(".field-label", { hasText: "Fit clearance" }));
    const field = await box(settings.getByRole("spinbutton", { name: "Fit clearance (mm)" }));
    expect(field.y).toBeGreaterThan(label.y + label.height - 1);
    // Nothing wider than the screen, and the × to leave by.
    const dialog = await box(settings);
    expect(dialog.x + dialog.width).toBeLessThanOrEqual(390);
    expect(field.x + field.width).toBeLessThanOrEqual(dialog.x + dialog.width);
    await settings.getByRole("button", { name: "Close" }).tap();
    await expect(settings).toHaveCount(0);
  });

  test("a tap on a ? opens its explanation, and a tap elsewhere closes it", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await page.locator(".settings-tab").tap();
    const tip = page.locator(".info-tip").first();
    const text = tip.locator(".info-tip-text");
    await expect(text).toBeHidden();
    await tip.locator(".info-tip-button").tap();
    await expect(text).toBeVisible();
    await page.getByRole("dialog").locator("h3").first().tap();
    await expect(text).toBeHidden();
  });

  test("the Holes drawer has the hole types on a tab; the snapping bar is one row", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/#mode=holes");
    await page.getByRole("option", { name: "Flat plate exact", exact: true }).tap();
    // One row of compact steppers, inside the screen, each button the
    // field's full height.
    const bar = page.getByRole("group", { name: "Snapping" });
    await expect(bar).toBeVisible();
    const row = await box(bar);
    expect(row.height).toBeLessThanOrEqual(64);
    // A tab on the drawer's top edge: its foot on the sheet.
    expect(Math.abs(row.y + row.height - (await box(page.locator(".sidebar"))).y)).toBeLessThanOrEqual(1.5);
    expect(row.x).toBeGreaterThanOrEqual(0);
    expect(row.x + row.width).toBeLessThanOrEqual(390);
    const inset = bar.locator(".decimal-input").first();
    const field = await box(inset);
    for (const i of [0, 1]) {
      expect((await box(inset.locator(".decimal-input-arrow").nth(i))).height).toBeGreaterThanOrEqual(
        field.height - 2,
      );
    }

    // The drawer: the hole being edited and the list on one tab, the hole
    // types on the other; a type picked there turns back to its fields.
    // The tabs are on the handle, in sight while the drawer is closed: a
    // tap on one opens the drawer on it.
    const handle = page.locator(".sidebar-toggle");
    const holesTab = page.getByRole("tab", { name: "Holes", exact: true });
    const typesTab = page.getByRole("tab", { name: "Hole types", exact: true });
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await expect(typesTab).toBeVisible();
    await typesTab.tap();
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    await expect(typesTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("searchbox", { name: "Search hole types" })).toBeVisible();
    await holesTab.tap();
    await expect(holesTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("searchbox", { name: "Search hole types" })).toHaveCount(0);
    await typesTab.tap();
    await expect(page.locator(".holes-sidebar .bench-name-field")).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Search hole types" }).fill("rectangular");
    await page.getByRole("option", { name: /^Rectangular cutout/ }).tap();
    await expect(holesTab).toHaveAttribute("aria-selected", "true");
    await expect(
      page.locator(".holes-sidebar").getByRole("spinbutton", { name: "Width (mm)" }),
    ).toBeVisible();
  });

  test("the Holes tab: a first tap on a face shows its guides, the second drills", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/#mode=holes");
    await page.getByRole("option", { name: "Flat plate exact", exact: true }).tap();
    const canvas = page.locator(".bench-viewer canvas");
    await expect(canvas).toBeVisible();
    test.skip(
      !(await page.evaluate(() => !!document.createElement("canvas").getContext("webgl"))),
      "a tap on the model needs WebGL",
    );
    await expect(page.getByText(/again to drill a hole/).first()).toBeVisible();
    const view = await box(canvas);
    const spot = { x: view.x + view.width / 2, y: view.y + view.height / 2 };
    // Wait for the mesh: a tap before it is up hits nothing at all.
    await page.waitForTimeout(500);
    await page.touchscreen.tap(spot.x, spot.y);
    await page.waitForTimeout(300);
    await expect(page.locator(".holes-row")).toHaveCount(0);
    await page.touchscreen.tap(spot.x, spot.y);
    await expect(page.getByText(/Hole 1 selected/)).toBeVisible();
    // The hole list is in the drawer, closed on a first visit.
    const drawer = page.getByRole("button", { name: "Show the holes and hole types" });
    await drawer.tap();
    await expect(page.locator(".holes-row")).toHaveCount(1);
    await page.getByRole("button", { name: "Hide the holes and hole types" }).tap();
    await expect(page.locator(".holes-row")).toHaveCount(0);

    // Measure on, the toolbar stays one row: its Spacing menu stays out,
    // as the Grid does (the palette sets it).
    await page.getByRole("button", { name: "Measure distances" }).tap();
    await expect(page.locator(".viewer-toolbar").getByRole("combobox", { name: "Spacing" })).toBeHidden();
    expect((await box(page.locator(".viewer-toolbar"))).height).toBeLessThanOrEqual(50);

    // The view's foot is the snapping bar's, inside the view, with a
    // finger's 44 px for its toggle.
    const bar = await box(page.getByRole("group", { name: "Snapping" }));
    expect(bar.y + bar.height).toBeLessThanOrEqual(view.y + view.height);
    expect(bar.x).toBeGreaterThanOrEqual(view.x);
    expect(bar.x + bar.width).toBeLessThanOrEqual(view.x + view.width);
    const toggle = await box(page.getByRole("button", { name: "Snap to face features and guide lines" }));
    expect(toggle.height).toBeGreaterThanOrEqual(44);
  });

  test("the Library's EasyPrint button uploads the part's STL", async ({ page }) => {
    const posted = await easyPrintImports(page);
    await setUp(page);
    await page.goto("/app/");
    await rendered(page);
    const tab = page.waitForEvent("popup");
    await page.locator(".viewer-actions").getByRole("button", { name: "Print with EasyPrint" }).tap();
    await tab;
    await expect.poll(() => posted.length).toBe(1);
    expect(posted[0]).toMatch(/filename="[\w-]+\.stl"/);
    expect(posted[0]).toContain("Connector Foundry");
  });

  test("the Bench's EasyPrint button is in its drawer, and uploads the bench as one 3MF", async ({
    page,
  }) => {
    const posted = await easyPrintImports(page);
    await setUp(page);
    await page.goto("/app/");
    await rendered(page);
    await page.getByRole("button", { name: "Open in Bench", exact: true }).tap();
    // Nothing to print in the header: the export section is the drawer's.
    await expect(page.locator(".part-header").getByRole("button", { name: /Print/ })).toHaveCount(0);
    await page.getByRole("button", { name: "Show the bench parts" }).tap();
    const easyPrint = page.locator(".sidebar").getByRole("button", { name: "Print with EasyPrint" });
    await easyPrint.scrollIntoViewIfNeeded();
    const tab = page.waitForEvent("popup");
    await easyPrint.tap();
    await tab;
    // A bench opened from the Library has no name yet: it is asked for
    // first, as for every export, and the upload follows.
    await page.getByRole("dialog", { name: "Name this bench" }).getByRole("button", { name: "Export" }).tap();
    await expect.poll(() => posted.length).toBe(1);
    expect(posted[0]).toMatch(/filename="[^"]+\.3mf"/);
  });
});

test.describe("on a tablet in portrait", () => {
  test.use({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

  test("the drawer has the phone's tabs, and the view runs the full width", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await rendered(page);
    const viewer = await box(page.locator(".viewer-panel"));
    expect(viewer.width).toBeGreaterThanOrEqual(800);
    expect(viewer.y + viewer.height).toBeLessThanOrEqual(1180);
    // The form is in the drawer, as on a phone: its tabs are on the
    // closed drawer's handle, and either opens it.
    await expect(page.locator(".workspace .params-panel")).toHaveCount(0);
    const handle = page.locator(".sidebar-toggle");
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    await page.getByRole("tab", { name: "Parts" }).tap();
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator(".sidebar .search-input")).toBeVisible();
    await page.getByRole("tab", { name: "Parameters" }).tap();
    await expect(page.locator(".sidebar .params-panel")).toBeVisible();
    expect(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth)).toBe(true);
  });
});

test.describe("in a narrow browser window", () => {
  test.use({ viewport: { width: 700, height: 900 } });

  test("the drawer drags with a mouse too", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await rendered(page);
    const handle = page.locator(".sidebar-toggle");
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    const from = centre(await box(handle));
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x, from.y - 200, { steps: 8 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    const room = 900 - (await box(page.locator(".shell-body"))).y;
    expect(await settledHeight(page)).toBeCloseTo(room / 2, -1);
    // A drag ends without the click that follows it toggling it back.
    await page.waitForTimeout(400);
    await expect(handle).toHaveAttribute("aria-expanded", "true");

    // The tab row under the grip drags it too, a quick mouse included,
    // and a drag that starts on a tab doesn't pick it.
    await handle.click();
    await expect(handle).toHaveAttribute("aria-expanded", "false");
    const partsTab = page.getByRole("tab", { name: "Parts" });
    const on = centre(await box(partsTab));
    await page.mouse.move(on.x, on.y);
    await page.mouse.down();
    await page.mouse.move(on.x, on.y - 200, { steps: 2 });
    await page.waitForTimeout(150);
    await page.mouse.up();
    await expect(handle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("tab", { name: "Parameters" })).toHaveAttribute("aria-selected", "true");
  });
});

test("the desktop layout keeps the phone-only buttons out of sight", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/");
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Find a part", exact: true })).toBeHidden();
  // The sidebar is the column beside the view, its toggle the chevron.
  expect(await page.locator(".sidebar").evaluate((el) => getComputedStyle(el).position)).toBe("static");
  await expect(page.getByRole("button", { name: "Hide the sidebar" })).toBeVisible();
  await page.getByRole("button", { name: "Open in Bench", exact: true }).click();
  await expect(page.locator(".part-header-print")).toBeHidden();
});

test("with a mouse a field keeps its hover explanation and gets no ?", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/#mode=holes");
  await page.getByRole("option", { name: "Flat plate exact", exact: true }).click();
  await expect(page.locator(".holes-sidebar label.field").first()).toBeVisible();
  await expect(page.locator(".holes-sidebar .field-hint")).toHaveCount(0);
  await expect(page.locator(".holes-sidebar label.field[title]").first()).toBeVisible();
});
