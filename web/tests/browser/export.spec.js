import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import * as fflate from "three/examples/jsm/libs/fflate.module.js";

// The Export section the three tabs share (components/ExportPanel.jsx),
// "Download OpenSCAD project" (lib/scadProject.js) against the built
// app's real source bundle, and the D key. Renders are stubbed with a
// cube, as in print.spec.js: what is under test is what leaves the app.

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
  }, cubeBytes);
}

const group = (page, name) => page.locator(".bench-export").getByRole("group", { name });

test("the Library's Export section lists the other formats and the apps", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/");
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();
  await expect(group(page, "Other formats").getByRole("button")).toHaveText([
    "Download 3MF",
    "Download OpenSCAD project",
  ]);
  await expect(group(page, "Send to").getByRole("button", { name: "Copy for Layerling" })).toBeVisible();

  const saved = page.waitForEvent("download");
  await group(page, "Other formats").getByRole("button", { name: "Download 3MF" }).click();
  expect((await saved).suggestedFilename()).toBe("basics_plate.3mf");
});

// Under the Export heading (components/ExportHeading.jsx): the licence of
// what is about to be downloaded, a link to its section of the guide.
test("the Export heading names the download's licence and links to the guide", async ({ page }) => {
  await setUp(page);
  // Registered after setUp()'s route, so this one answers.
  const outie = {
    ...parts[0],
    id: "deckmate/outie",
    name: "Outie",
    system: "DeckMate",
    license: "CC-BY-NC-4.0",
  };
  await page.route("**/catalogue.json", (route) => route.fulfill({ json: { parts: [...parts, outie] } }));
  await page.goto("/app/");

  // A part the catalogue gives no licence is the repository's own.
  const licence = page.locator(".export-heading + .export-licence");
  await expect(licence).toHaveText("Licence: MIT");
  await expect(licence.getByRole("link", { name: "MIT" })).toHaveAttribute("href", /\/docs\/licences\/#mit$/);

  await page
    .locator(".sidebar")
    .getByRole("button", { name: /^Outie/ })
    .click();
  await expect(licence).toHaveText("Licence: CC BY-NC 4.0");
  const link = licence.getByRole("link", { name: "CC BY-NC 4.0" });
  await expect(link).toHaveAttribute("href", /\/docs\/licences\/#cc-by-nc-40$/);
  // The guide opens beside the app, not over the part being set up.
  await expect(link).toHaveAttribute("target", "_blank");

  // The Bench and the Holes tab say it too, for what they export.
  await page.goto("/app/#deckmate-outie");
  await expect(licence).toHaveText("Licence: CC BY-NC 4.0");
});

test("the Library's OpenSCAD project is a zip that holds the part and all it includes", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/");
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();
  const saved = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download OpenSCAD project", exact: true }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe("basics_plate-openscad.zip");

  const files = fflate.unzipSync(new Uint8Array(await readFile(await download.path())));
  const names = Object.keys(files);
  expect(names.every((name) => name.startsWith("basics_plate/"))).toBe(true);
  expect(names).toContain("basics_plate/README.txt");
  expect(names).toContain("basics_plate/parts/basics/plate.scad");
  expect(names).toContain("basics_plate/vendor/BOSL2/std.scad");
  // Only what the part reaches: no other system's parts.
  expect(names.some((name) => name.includes("/parts/gridfinity/"))).toBe(false);
  const main = fflate.strFromU8(files["basics_plate/assemblies/basics_plate.scad"]);
  expect(main).toContain("include <../parts/basics/plate.scad>");
  expect(main).toMatch(/basics_plate\(.*w=40/);
  expect(fflate.strFromU8(files["basics_plate/README.txt"])).toContain("Flat plate (Basics): MIT");
});

test("the Bench's Export section: one filled button, then formats and apps; D downloads", async ({
  page,
}) => {
  await setUp(page);
  await page.goto("/app/#mode=bench");
  await page.getByRole("option", { name: "Flat plate exact", exact: true }).click();
  // Named first: an unnamed bench asks before its first export.
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("shelf");
  const panel = page.locator(".bench-export");
  await expect(panel.locator(".download-button")).toHaveText(["Download STL"]);
  await expect(group(page, "Other formats").getByRole("button")).toHaveText([
    "Download 3MF",
    "Download bench file",
    "Download .scad",
    "Download OpenSCAD project",
  ]);
  // EasyPrint has a button of its own, straight under Download STL
  // (print.spec.js), so Send to is the other apps.
  await expect(group(page, "Send to").getByRole("button")).toHaveText(["Copy for Layerling"]);
  await expect(panel.locator(".download-button + .easyprint-button")).toHaveAccessibleName(
    "Print with EasyPrint",
  );

  const project = page.waitForEvent("download");
  await group(page, "Other formats").getByRole("button", { name: "Download OpenSCAD project" }).click();
  const zip = await project;
  expect(zip.suggestedFilename()).toBe("shelf-openscad.zip");
  const files = fflate.unzipSync(new Uint8Array(await readFile(await zip.path())));
  expect(fflate.strFromU8(files["shelf/assemblies/shelf.scad"])).toContain('part = "all";');

  // D, with the focus out of the name field.
  await page.locator(".viewer-panel").click({ position: { x: 5, y: 5 } });
  const stl = page.waitForEvent("download");
  await page.keyboard.press("d");
  expect((await stl).suggestedFilename()).toBe("shelf_root.stl");
});

test("D does nothing while typing in a field", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/");
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();
  let downloads = 0;
  page.on("download", () => downloads++);
  await page.getByRole("searchbox", { name: "Search parts" }).fill("d");
  await page.keyboard.press("d");
  await expect(page.getByRole("searchbox", { name: "Search parts" })).toHaveValue("dd");
  expect(downloads).toBe(0);
});
