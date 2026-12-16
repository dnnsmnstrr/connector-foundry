import { expect, test } from "@playwright/test";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";
import {
  WEBMCP_FLAG_URL,
  devtoolsClaudeCommand,
  devtoolsJsonConfig,
  devtoolsPrompt,
} from "../../src/lib/agentSetup.js";

// How a person finds out that an AI agent can work the app, and how an
// agent's browser gets the tools: Settings > AI agents
// (components/AgentSettings.jsx), the palette's way there, the current
// draft's registration (window.toolManager, where webmcp.spec.js stands in
// for Chrome 150 to 159's document.modelContext); webmcp-native.spec.js
// has Chromium's own WebMCP behind its flag. The mock worker answers every
// render with the same cube: none of this is about geometry.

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

test("Settings says a browser without WebMCP has none, and how an agent gets in anyway", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/app/");
  await ready(page);
  expect(await page.evaluate(() => "modelContext" in document || "toolManager" in window)).toBe(false);

  // The palette finds the section by what people call it.
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search commands" }).fill("mcp");
  await page
    .locator("dialog.command-palette")
    .getByRole("option", { name: /AI agents…/ })
    .click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await expect(settings.getByRole("tab", { name: "AI agents", exact: true })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  const panel = settings.getByRole("tabpanel", { name: "AI agents" });
  await expect(panel.getByText("Not in this browser.")).toBeVisible();
  await expect(panel.getByRole("textbox", { name: "Chrome's WebMCP switch" })).toHaveValue(WEBMCP_FLAG_URL);
  // The desktop app's server is not offered where there is none.
  await expect(panel.getByRole("checkbox", { name: /Let coding agents use the app/ })).toHaveCount(0);

  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await panel.getByRole("button", { name: "Copy Claude Code command" }).click();
  await expect(panel.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await clipboard()).toBe(devtoolsClaudeCommand());
  await panel.getByRole("button", { name: "Copy JSON config" }).click();
  expect(await clipboard()).toBe(devtoolsJsonConfig());
  await panel.getByRole("button", { name: "Copy a first prompt" }).click();
  expect(await clipboard()).toBe(devtoolsPrompt("https://connectorfoundry.org/app/"));

  await expect(panel.getByRole("link", { name: /How agents use the app/ })).toHaveAttribute(
    "href",
    "https://connectorfoundry.org/docs/ai-agents/",
  );
});

test("the current draft's toolManager gets every tool, described and with an output schema", async ({
  page,
}) => {
  await page.addInitScript(() => {
    // The draft's page side, as far as the app uses it: tools come in with
    // a signal that takes them away again, and the page may hold the
    // browser's first look at them until its own are in.
    const tools = new Map();
    window.__tools = tools;
    window.__holds = [];
    window.toolManager = {
      registerTool(tool, { signal } = {}) {
        if (tools.has(tool.name)) return Promise.reject(new DOMException("taken", "InvalidStateError"));
        tools.set(tool.name, tool);
        signal?.addEventListener("abort", () => tools.delete(tool.name));
        return Promise.resolve();
      },
      waitForToolsUntil(promise) {
        const hold = { settled: false };
        window.__holds.push(hold);
        promise.then(() => (hold.settled = true));
      },
    };
  });
  await page.goto("/app/");
  await ready(page);
  await expect.poll(() => page.evaluate(() => [...window.__tools.keys()])).toEqual(TOOLS);
  // One hold, taken before the app mounted and let go once the tools were in.
  await expect.poll(() => page.evaluate(() => window.__holds)).toEqual([{ settled: true }]);

  const shapes = await page.evaluate(() =>
    [...window.__tools.values()].map((tool) => ({
      keys: Object.keys(tool).sort(),
      described: Object.keys(tool.naturalLanguageProperties).sort(),
      output: tool.naturalLanguageProperties.outputSchema?.type,
      title: typeof tool.naturalLanguageProperties.title,
    })),
  );
  for (const shape of shapes)
    expect(shape).toEqual({
      keys: ["execute", "name", "naturalLanguageProperties"],
      described: ["annotations", "description", "inputSchema", "outputSchema", "title"],
      output: "object",
      title: "string",
    });

  // Settings counts them, and says what an agent last did.
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("dialog", { name: "Settings" });
  await settings.getByRole("tab", { name: "AI agents", exact: true }).click();
  const panel = settings.getByRole("tabpanel", { name: "AI agents" });
  await expect(panel.getByText("This browser's agent has the app's 8 tools.")).toBeVisible();
  await expect(panel.getByText("No agent has used the app since it opened.")).toBeVisible();
  await expect(panel.getByRole("textbox", { name: "Chrome's WebMCP switch" })).toHaveCount(0);

  const found = await page.evaluate(() => window.__tools.get("search_parts").execute({ query: "plate" }, {}));
  expect(found.parts.map((part) => part.id)).toEqual(["basics/plate"]);
  await expect(
    panel.getByText(/An agent's last call: search_parts, just now\. 1 since the app opened\./),
  ).toBeVisible();
});
