import { expect, test } from "@playwright/test";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

// The catalogue's presets and the short links (lib/cataloguePresets.js):
// a preset is found by name in the palette and the Library's search, and
// a part or a preset opens from a link that is only its name. The mock
// worker answers every render with the same cube, as in palette.spec.js:
// these check what opens and what the address says, never the geometry.

const cube = new STLExporter().parse(new Mesh(new BoxGeometry(10, 10, 4)), { binary: true });
const cubeBytes = [...new Uint8Array(cube.buffer, cube.byteOffset, cube.byteLength)];
const plate = {
  id: "basics/plate",
  name: "Flat plate",
  system: "Basics",
  confidence: "exact",
  file: "parts/basics/plate.scad",
  module: "basics_plate",
  defaults: { w: 40, d: 40, t: 4, r: 3 },
  anchors: ["bot"],
};
const post = {
  id: "basics/post",
  name: "Round post",
  system: "Basics",
  confidence: "exact",
  file: "parts/basics/post.scad",
  module: "basics_post",
  defaults: { d: 12, h: 20 },
  anchors: ["bot"],
};
const board = {
  id: "opengrid/board",
  name: "Board",
  system: "openGrid",
  confidence: "exact",
  file: "parts/opengrid/board.scad",
  module: "og_board",
  slots: { pitch: 28, count_params: ["cells_x", "cells_y"] },
  defaults: { cells_x: 2, cells_y: 2, variant: "full" },
  options: { variant: ["full", "lite", "heavy"] },
};
const presets = [
  {
    id: "opengrid-lite-board",
    name: "openGrid Lite board",
    keywords: ["light", "thin"],
    part: "opengrid/board",
    params: { variant: "lite" },
  },
  { id: "plate-post", name: "Plate with a post", part: "basics/plate", attach: [{ part: "basics/post" }] },
];

async function catalogue(page) {
  await page.route("**/catalogue.json", (route) =>
    route.fulfill({ json: { parts: [plate, post, board], presets } }),
  );
}

async function mockWorker(page) {
  await page.addInitScript(
    ({ bytes }) => {
      // The import gate's worker (lib/meshValidateClient.js) stays real.
      const RealWorker = window.Worker;
      window.Worker = class {
        constructor(url, options) {
          if (String(url).includes("mesh-worker")) return new RealWorker(url, options);
        }
        postMessage(request) {
          // The client's warm-ups are not jobs and get no answer.
          if (request?.type === "warm") return;
          queueMicrotask(() =>
            this.onmessage({ data: { id: request.id, type: "result", stl: new Uint8Array(bytes).buffer } }),
          );
        }
        terminate() {}
      };
    },
    { bytes: cubeBytes },
  );
}

const palette = (page) => page.locator("dialog.command-palette");
const rows = (page) => palette(page).getByRole("option");
const commandSearch = (page) => page.getByRole("combobox", { name: "Search commands" });
const activeTab = (page) => page.locator(".mode-tab.active");
const benchName = (page) => page.getByRole("textbox", { name: "Name", exact: true });

test("a part's short link opens it on the Bench and stays the address until an edit", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/#basics-plate");
  await expect(activeTab(page)).toContainText("Bench");
  await expect(page.locator(".bench-sidebar")).toContainText("Flat plate");
  // The mirror has had its debounce: still the short link, not the tree.
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/\/app\/#basics-plate$/);

  // On another tab the bench is still named by its link, and so is the
  // tab, so a reload comes back to the Library rather than the Bench.
  await page.getByTitle("Library (1)").click();
  await expect(page).toHaveURL(/\/app\/#mode=library&bench=basics-plate$/);
  await page.reload();
  await expect(activeTab(page)).toContainText("Library");
  await page.getByTitle("Bench (2)").click();
  await expect(page).toHaveURL(/\/app\/#basics-plate$/);
  await expect(page.locator(".bench-sidebar")).toContainText("Flat plate");

  // An edit makes it a bench of its own: the full link, as before.
  await page.getByText("Base parameters", { exact: true }).click();
  await page.locator(".bench-sidebar").getByRole("spinbutton").first().fill("57");
  await expect(page).toHaveURL(/\/app\/#mode=bench&bench=ey[\w-]+$/);
  await page.reload();
  await page.getByText("Base parameters", { exact: true }).click();
  await expect(page.locator(".bench-sidebar").getByRole("spinbutton").first()).toHaveValue("57");
});

test("the longer spellings of a short link open the same bench", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  for (const hash of ["#bench=opengrid-board", "#mode=bench&bench=opengrid-board"]) {
    await page.goto(`/app/${hash}`);
    await expect(activeTab(page)).toContainText("Bench");
    await expect(page.locator(".bench-sidebar")).toContainText("Board");
    // Written back as the shortest one.
    await expect(page).toHaveURL(/\/app\/#opengrid-board$/);
    await page.goto("about:blank");
  }
});

test("a preset's link opens what it sets up: a part's setting, or an assembly", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/#opengrid-lite-board");
  await expect(page.locator(".bench-sidebar")).toContainText("Board");
  await page.getByText("Base parameters", { exact: true }).click();
  await expect(page.locator(".bench-sidebar").getByRole("combobox").first()).toHaveValue("lite");
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/\/app\/#opengrid-lite-board$/);

  // A hash typed into the open app loads the other preset: an assembly,
  // under its name, with its part attached.
  await page.evaluate(() => {
    window.location.hash = "#plate-post";
  });
  await expect(benchName(page)).toHaveValue("Plate with a post");
  await expect(page.locator(".bench-sidebar")).toContainText("Attached (1 of 3)");
  await expect(page.locator(".bench-sidebar")).toContainText("Round post");
  await page.waitForTimeout(600);
  await expect(page).toHaveURL(/\/app\/#plate-post$/);
});

test("a short link that names nothing says so on an empty Bench", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/#no-such-part");
  await expect(activeTab(page)).toContainText("Bench");
  await expect(page.getByText('There is no part or preset called "no-such-part"')).toBeVisible();
});

test("the palette finds a preset by its name and opens the part with its setting", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/");
  await expect(page.getByRole("heading", { name: "Flat plate", exact: true })).toBeVisible();
  await page.keyboard.press("ControlOrMeta+k");
  // Not listed until something is typed, like the parts.
  await expect(rows(page).filter({ hasText: "openGrid Lite board" })).toHaveCount(0);
  await commandSearch(page).fill("lite");
  await expect(rows(page).first()).toContainText("openGrid Lite board");
  await expect(rows(page).first()).toContainText("openGrid · Board");
  await page.keyboard.press("Enter");
  await expect(palette(page)).toHaveCount(0);
  await expect(activeTab(page)).toContainText("Library");
  await expect(page.getByRole("heading", { name: "Board", exact: true })).toBeVisible();
  await expect(page.locator(".params-panel").getByRole("combobox").first()).toHaveValue("lite");

  // A keyword finds it too, and Mod+Enter takes it to the Bench: the
  // preset's own short link, as the address then says.
  await page.keyboard.press("ControlOrMeta+k");
  await commandSearch(page).fill("light board");
  await expect(rows(page).first()).toContainText("openGrid Lite board");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(activeTab(page)).toContainText("Bench");
  await expect(page).toHaveURL(/\/app\/#opengrid-lite-board$/);

  // An assembly has one place to go; it asks before replacing the bench.
  await page.keyboard.press("ControlOrMeta+k");
  await commandSearch(page).fill("plate with a post");
  await expect(rows(page).first()).toContainText("Plate with a post");
  await page.keyboard.press("Enter");
  const question = page.getByRole("dialog", { name: /^Replace the current bench with Plate with a post/ });
  await question.getByRole("button", { name: "Replace" }).click();
  await expect(benchName(page)).toHaveValue("Plate with a post");
  await expect(page).toHaveURL(/\/app\/#plate-post$/);
});

test("the Bench's and Holes' start pickers find a preset beside the parts", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/#mode=bench");
  await expect(page.getByRole("heading", { name: "Start a bench", exact: true })).toBeVisible();
  // Found by typing only, and ahead of the parts that merely have the letters.
  await expect(rows(page).filter({ hasText: "openGrid Lite board" })).toHaveCount(0);
  await page.keyboard.type("lite");
  await expect(rows(page).first()).toContainText("openGrid Lite board");
  // Once: the picker's own row, not the palette's command for it again.
  await expect(rows(page).filter({ hasText: "openGrid Lite board" })).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.locator(".bench-sidebar")).toContainText("Board");
  await expect(page).toHaveURL(/\/app\/#opengrid-lite-board$/);

  // Holes drills into a part, so it offers the one-part presets alone.
  await page.goto("/app/#mode=holes");
  await expect(page.getByRole("heading", { name: "Drill screw holes", exact: true })).toBeVisible();
  await page.keyboard.type("lite board");
  await expect(rows(page).first()).toContainText("openGrid Lite board");
  await page.keyboard.press("Enter");
  await expect(page.locator(".holes-sidebar")).toContainText("Board");
});

test("the Library's search lists presets above the parts", async ({ page }) => {
  await catalogue(page);
  await mockWorker(page);
  await page.goto("/app/");
  const search = page.getByRole("searchbox", { name: "Search parts" });
  const sidebar = page.locator(".sidebar");
  // Nothing typed: the parts alone.
  await expect(sidebar.getByRole("heading", { name: "Presets", exact: true })).toHaveCount(0);
  // "lite" is no part's name: without the preset the list would be empty.
  await search.fill("lite");
  await expect(sidebar.getByRole("heading", { name: "Presets", exact: true })).toBeVisible();
  await expect(page.getByText(/^No parts match/)).toHaveCount(0);
  await sidebar.getByRole("button", { name: /^openGrid Lite board/ }).click();
  await expect(page.getByRole("heading", { name: "Board", exact: true })).toBeVisible();
  await expect(page.locator(".params-panel").getByRole("combobox").first()).toHaveValue("lite");
  // Undo is the pick's: back to the part that was showing.
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByRole("heading", { name: "Flat plate", exact: true })).toBeVisible();

  // An assembly, marked as one, opens on the Bench.
  await search.fill("post");
  const assembly = sidebar.getByRole("button", { name: /^Plate with a post/ });
  await expect(assembly).toContainText("bench");
  await expect(sidebar.getByRole("button", { name: /^Round post/ })).toBeVisible();
  await assembly.click();
  await expect(activeTab(page)).toContainText("Bench");
  await expect(benchName(page)).toHaveValue("Plate with a post");
});
