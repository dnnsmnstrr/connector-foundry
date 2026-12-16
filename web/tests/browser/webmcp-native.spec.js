import { expect, test } from "@playwright/test";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

// Chromium's own WebMCP, behind the feature Chrome DevTools for agents
// switches on (lib/agentSetup.js writes that setup out): the app's tools
// reach the browser's side, and one called from there works the app. No
// stand-in for the API here, unlike webmcp.spec.js and agents.spec.js, so
// this is the one test that fails when Chromium changes it. Skipped where
// this Chromium has no such feature. A file of its own, because a launch
// argument can only be set for a whole file.
test.use({ launchOptions: { args: ["--enable-features=WebMCP"] } });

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

const TOOLS = [
  "list_commands",
  "run_command",
  "search_parts",
  "open_part",
  "attach_part",
  "add_holes",
  "get_app_state",
  "load_bench",
];

test.beforeEach(async ({ page }) => {
  await page.route("**/catalogue.json", (route) => route.fulfill({ json: { parts: [plate] } }));
  await page.addInitScript(
    ({ bytes }) => {
      // The import gate's worker (lib/meshValidateClient.js) stays real.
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
    },
    { bytes: cubeBytes },
  );
});

const ready = (page) => expect(page.getByRole("heading", { name: "Flat plate", exact: true })).toBeVisible();

test("the browser lists the app's tools and runs one", async ({ page }) => {
  await page.goto("/app/");
  await ready(page);
  const has = await page.evaluate(
    () =>
      typeof (/** @type {any} */ (document).modelContext?.getTools) === "function" ||
      typeof (/** @type {any} */ (window).toolManager?.registerTool) === "function",
  );
  test.skip(!has, "this Chromium has no WebMCP behind --enable-features=WebMCP");

  const names = () =>
    page.evaluate(async () => {
      const tools = await /** @type {any} */ (document).modelContext.getTools();
      return tools.map((/** @type {{ name: string }} */ tool) => tool.name).sort();
    });
  await expect.poll(names).toEqual([...TOOLS].sort());

  const result = await page.evaluate(async () => {
    const context = /** @type {any} */ (document).modelContext;
    const tools = await context.getTools();
    const tool = tools.find((/** @type {{ name: string }} */ each) => each.name === "open_part");
    const output = await context.executeTool(tool, { partId: "basics/plate", target: "bench" });
    return typeof output === "string" ? JSON.parse(output) : output;
  });
  expect(result).toEqual({ opened: "Flat plate", tab: "bench" });
  await expect(page.locator(".mode-tab.active")).toContainText("Bench");

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("tab", { name: "AI agents", exact: true }).click();
  await expect(settings.getByText("This browser's agent has the app's 8 tools.")).toBeVisible();
  await expect(settings.getByText(/An agent's last call: open_part/)).toBeVisible();
});
