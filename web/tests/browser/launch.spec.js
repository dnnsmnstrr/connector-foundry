import { expect, test } from "@playwright/test";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

// A file from outside the app (src/lib/launchFiles.js): opened with the
// installed app from the file manager (the browser's launchQueue, which a
// test stands in for), or shared to it (the manifest's share_target, a
// POST the real service worker receives). Either way it must land where a
// dropped file does: the import flow of the Bench, or of Holes when that
// tab is open.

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
];

// The catalogue, a render worker that answers with the cube, and a launch
// queue that keeps the app's consumer for the test to call.
async function setUp(page) {
  await page.route("**/catalogue.json", (route) => route.fulfill({ json: { parts } }));
  await page.addInitScript((bytes) => {
    const RealWorker = window.Worker;
    window.Worker = class {
      constructor(url, options) {
        if (String(url).includes("mesh-worker")) return new RealWorker(url, options);
      }
      postMessage(request) {
        if (request?.type === "warm") return;
        queueMicrotask(() =>
          this.onmessage({ data: { id: request.id, type: "result", stl: new Uint8Array(bytes).buffer } }),
        );
      }
      terminate() {}
    };
    // Chromium has a launch queue of its own, read-only on window.
    Object.defineProperty(window, "launchQueue", {
      configurable: true,
      value: {
        setConsumer(consumer) {
          window.__launchConsumer = consumer;
        },
      },
    });
  }, cubeBytes);
}

// What the browser does when a file is opened with the installed app.
async function openWith(page, name, bytes = cubeBytes) {
  await page.waitForFunction(() => typeof window.__launchConsumer === "function");
  await page.evaluate(
    ({ bytes, name }) =>
      window.__launchConsumer({
        files: [{ getFile: async () => new File([new Uint8Array(bytes)], name) }],
      }),
    { bytes, name },
  );
}

test("a model opened with the app from the Library is imported on the Bench", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/");
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();
  await openWith(page, "bracket.stl");
  await expect(page.locator(".mode-tab.active")).toContainText("Bench");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByText("Clean — watertight, single solid, no repairs needed.")).toBeVisible();
  // The Bench's import, for a base part: the way on from here is the
  // import flow's own, which palette.spec.js covers.
  await expect(dialog.getByRole("heading", { name: "Import a model as the base part" })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Use as base part", exact: true })).toBeVisible();
});

test("the palette's Open a file… goes the same way, and Mod+A never selects the page", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/");
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();

  // Outside a text field Mod+A is not the browser's select-all; in one it
  // is the field's own.
  await page.locator(".mode-tabs").click({ position: { x: 2, y: 2 } });
  await page.keyboard.press("ControlOrMeta+a");
  expect(await page.evaluate(() => String(window.getSelection()))).toBe("");
  const search = page.getByRole("searchbox", { name: "Search parts" });
  await search.fill("plate");
  await page.keyboard.press("ControlOrMeta+a");
  expect(await search.evaluate((el) => [el.selectionStart, el.selectionEnd])).toEqual([0, 5]);
  await search.fill("");

  await page.keyboard.press("ControlOrMeta+k");
  await page.keyboard.type("open a file");
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (
    await chooser
  ).setFiles({ name: "bracket.stl", mimeType: "model/stl", buffer: Buffer.from(cubeBytes) });
  await expect(page.locator(".mode-tab.active")).toContainText("Bench");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByRole("heading", { name: "Import a model as the base part" })).toBeVisible();
});

test("a model opened while Holes is the open tab is the model to drill", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/#mode=holes");
  await expect(page.getByRole("heading", { name: "Drill screw holes" })).toBeVisible();
  await openWith(page, "bracket.3mf.stl");
  await expect(page.locator(".mode-tab.active")).toContainText("Holes");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toHaveCount(1);
  await expect(dialog.getByText("Clean — watertight, single solid, no repairs needed.")).toBeVisible();
});

test("a file the app can't open says so and changes nothing", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/");
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();
  await openWith(page, "notes.txt", [1, 2, 3]);
  await expect(page.locator(".command-hud")).toContainText(`Can't open "notes.txt"`);
  await expect(page.locator(".mode-tab.active")).toContainText("Library");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test.describe("shared to the installed app", () => {
  // The share arrives as a POST only a service worker can answer.
  test.use({ serviceWorkers: "allow" });

  test("a shared model is imported on the Bench, once", async ({ page }) => {
    await setUp(page);
    await page.goto("/app/");
    await page.evaluate(() => navigator.serviceWorker.ready);
    // The worker claims the page a moment after it activates.
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    // What Android's share sheet does: a form post to the share target.
    await page.evaluate((bytes) => {
      const form = document.createElement("form");
      form.method = "POST";
      form.enctype = "multipart/form-data";
      form.action = new URL("share", location.href).href;
      const input = document.createElement("input");
      input.type = "file";
      input.name = "model";
      const files = new DataTransfer();
      files.items.add(new File([new Uint8Array(bytes)], "shared bracket.stl", { type: "model/stl" }));
      input.files = files.files;
      form.append(input);
      document.body.append(form);
      form.submit();
    }, cubeBytes);
    await expect(page.locator(".mode-tab.active")).toContainText("Bench");
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Clean — watertight, single solid, no repairs needed.")).toBeVisible();
    // The query that announced the file is gone, and so is the stored copy:
    // a reload opens the app as it was, with no second import.
    expect(new URL(page.url()).search).toBe("");
    expect(
      await page.evaluate(async () => (await (await caches.open("foundry-shared-file")).keys()).length),
    ).toBe(0);
  });
});
