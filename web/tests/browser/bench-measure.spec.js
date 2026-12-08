import { expect, test } from "@playwright/test";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

// The Bench's arrow-key nudge and its Measure mode (Bench.jsx,
// lib/benchMeasure.js, benchOrientation.js's nudgedShift()). The mock
// worker answers every render with one 10 × 10 × 4 mm block standing on
// the bed, as a root does: its top face is where the Bench's model puts
// the root's "mount" slot, so a click there can be pinned.

const block = new BoxGeometry(10, 10, 4);
block.translate(0, 0, 2);
const stl = new STLExporter().parse(new Mesh(block), { binary: true });
const stlBytes = [...new Uint8Array(stl.buffer, stl.byteOffset, stl.byteLength)];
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
    name: "Post",
    system: "Basics",
    confidence: "exact",
    file: "parts/basics/post.scad",
    module: "basics_post",
    defaults: { d: 10, h: 20 },
  },
  {
    // As catalogue.yaml's: one slot per 28 mm cell, at ±0.5 for 2 cells.
    id: "opengrid/board",
    name: "Board",
    system: "openGrid",
    confidence: "exact",
    file: "parts/opengrid/board.scad",
    module: "og_board",
    slots: { pitch: 28, count_params: ["cells_x", "cells_y"] },
    defaults: { cells_x: 2, cells_y: 2, variant: "full" },
  },
];

const plateConfig = {
  format: "connector-foundry/bench",
  version: 1,
  name: "bench",
  root: { partId: "basics/plate", params: { w: 40, d: 40, t: 4, r: 3 } },
  nodes: [],
  imports: [],
};
// A 2 × 2 board with a post on one of its four slots.
const boardConfig = {
  ...plateConfig,
  root: { partId: "opengrid/board", params: { cells_x: 2, cells_y: 2, variant: "full" } },
  nodes: [
    {
      id: "c1",
      parentId: "root",
      partId: "basics/post",
      params: { d: 10, h: 20 },
      slotName: "mount_0.5_0.5",
      joint: "fused",
      childAnchor: "mount",
    },
  ],
};

// Every render answered at once with the block.
async function mockWorker(page) {
  await page.addInitScript((bytes) => {
    window.__renders = { jobs: [] };
    // The import gate's worker (lib/meshValidateClient.js) stays real.
    const RealWorker = window.Worker;
    window.Worker = class {
      constructor(url, options) {
        if (String(url).includes("mesh-worker")) return new RealWorker(url, options);
      }
      postMessage(request) {
        // The client's warm-ups are not jobs and get no answer.
        if (request?.type === "warm") return;
        window.__renders.jobs.push(request);
        queueMicrotask(() =>
          this.onmessage({ data: { id: request.id, type: "result", stl: new Uint8Array(bytes).buffer } }),
        );
      }
      terminate() {}
    };
  }, stlBytes);
}

// The last assembly the Bench asked to render.
const lastSource = (page) =>
  page.evaluate(() => window.__renders.jobs.findLast((job) => job.scadSource)?.scadSource ?? "");

async function openBench(page, config) {
  await page.route("**/catalogue.json", (route) => route.fulfill({ json: { parts } }));
  await mockWorker(page);
  await page.goto("/app/#mode=bench");
  const webgl = await page.evaluate(() => !!document.createElement("canvas").getContext("webgl"));
  test.skip(!webgl, "the scene is a WebGL preview");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("option", { name: "Import bench file…", exact: true }).click();
  await (
    await chooser
  ).setFiles({
    name: "test.bench.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(config)),
  });
  await expect(page.locator(".viewer-canvas canvas")).toBeVisible();
}

const shiftField = (page, axis) => page.getByRole("spinbutton", { name: `Shift ${axis} (mm)`, exact: true });
// The viewer's status line, which says what Measure and Move are doing.
const note = (page) => page.locator('.print-note[aria-live="polite"]');
const measureButton = (page) => page.getByRole("button", { name: "Measure distances", exact: true });

test("the arrow keys nudge the selected part across its slot, as one undo step", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err));
  await openBench(page, boardConfig);
  await page.locator(".bench-node-name", { hasText: "Post" }).click();
  // Pressed on the page, not in a field.
  await page.locator(".part-header h2").click();
  // Two steps of the 0.5 mm grid to the right, ten steps towards the front.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(shiftField(page, "X")).toHaveValue("1");
  await expect(shiftField(page, "Y")).toHaveValue("-5");
  await expect.poll(() => lastSource(page)).toContain("translate([1, -5, 0]) basics_post(");
  // The part stays on its slot, and selected.
  expect(await lastSource(page)).toContain('attach("mount_0.5_0.5", "mount")');
  await expect(page.locator(".bench-rotate-panel")).toContainText("Post");
  // The run of presses undoes together.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(shiftField(page, "X")).toHaveValue("0");
  await expect(shiftField(page, "Y")).toHaveValue("0");
  expect(errors).toEqual([]);
});

test("with Move armed the arrow keys step the part between slots, and Move stays armed", async ({ page }) => {
  await openBench(page, boardConfig);
  await page.locator(".bench-node-name", { hasText: "Post" }).click();
  await page.locator(".part-header h2").click();
  await page.keyboard.press("m");
  await expect(note(page)).toContainText("Moving Post.");
  await page.keyboard.press("ArrowLeft");
  await expect.poll(() => lastSource(page)).toContain('attach("mount_-0.5_0.5", "mount")');
  await expect(note(page)).toContainText("Moving Post.");
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => lastSource(page)).toContain('attach("mount_-0.5_-0.5", "mount")');
  // Not a nudge: the part sits square on each slot.
  await expect(shiftField(page, "X")).toHaveValue("0");
  await page.keyboard.press("Escape");
  await expect(note(page)).not.toContainText("Moving Post.");
});

test("Measure pins a spot on a face, attaches a part exactly there and shows its distances", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (err) => errors.push(err));
  await openBench(page, plateConfig);
  await measureButton(page).click();
  await expect(measureButton(page)).toHaveAttribute("aria-pressed", "true");
  await expect(note(page)).toContainText("Measuring.");

  // Looking straight down, the plate's top face fills the middle of the
  // view. A spot off its centre, clear of the slot marker standing there.
  await page.getByRole("button", { name: /^View/ }).click();
  await page.getByRole("menu", { name: "View" }).getByRole("menuitem", { name: "Top" }).click();
  const canvas = page.locator(".viewer-canvas canvas");
  const box = await canvas.boundingBox();
  const spot = { x: box.width / 2 + box.height * 0.13, y: box.height / 2 + box.height * 0.09 };
  await canvas.hover({ position: spot });
  // The face's size, and the distances from the spot to its edges.
  await expect(page.locator(".viewer-labels")).toContainText("10.0 × 10.0 mm");
  await canvas.click({ position: spot });
  await expect(note(page)).toContainText("Pinned.");

  // The pin is a slot marker: a click on it opens the attach picker.
  await canvas.click({ position: spot });
  const picker = page.getByRole("dialog");
  await expect(picker).toContainText("Attach at the pin");
  await picker.getByRole("option", { name: /Post/ }).click();
  await expect(page.getByRole("heading", { name: "Attached (1 of 3)" })).toBeVisible();
  // Off its slot by the pin's offset, selected, its four distances shown.
  await expect
    .poll(() => lastSource(page))
    .toMatch(/attach\("mount", "mount"\) translate\(\[[^\]]+\]\) basics_post\(/);
  await expect(page.locator(".bench-rotate-panel")).toContainText("Post");
  await expect(note(page)).toContainText("Measuring Post");
  await expect(page.locator(".viewer-labels > *")).toHaveCount(4);

  // E turns Measure off again, and the distances go.
  await page.locator(".part-header h2").click();
  await page.keyboard.press("e");
  await expect(measureButton(page)).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".viewer-labels")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("a click where no pin can go selects the part there, as it does without Measure", async ({ page }) => {
  // A plate whose one top slot is taken: its top face has none left.
  await openBench(page, {
    ...plateConfig,
    nodes: [{ ...boardConfig.nodes[0], slotName: "mount" }],
  });
  await measureButton(page).click();
  await page.getByRole("button", { name: /^View/ }).click();
  await page.getByRole("menu", { name: "View" }).getByRole("menuitem", { name: "Top" }).click();
  const canvas = page.locator(".viewer-canvas canvas");
  const box = await canvas.boundingBox();
  // Off the centre: the plate's "bot" marker stands under it.
  await canvas.click({
    position: { x: box.width / 2 + box.height * 0.13, y: box.height / 2 + box.height * 0.09 },
  });
  // The plate or the post on it, whichever the pick takes the spot for:
  // either way a part is selected, and nothing is pinned.
  await expect(page.getByRole("button", { name: "Deselect", exact: true }).first()).toBeVisible();
  await expect(note(page)).not.toContainText("Pinned.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
