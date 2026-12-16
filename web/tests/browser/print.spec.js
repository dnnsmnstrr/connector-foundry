import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

// "Print with EasyPrint…" (components/PrintSheet.jsx): the sheet opens
// from the Bench's and Holes' buttons and from the palette, hands the file
// over — a download in Chromium, which refuses model files in its share
// sheet, or the share sheet where one takes them (stubbed here) — and
// uploads the STL to EasyPrint's import endpoint (answered locally). The Library has it on a phone or
// tablet only (mobile.spec.js), in Download STL's place: on a computer the
// sheet could only hand over what Download STL saves.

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
    // What the sheet opens, without opening it.
    window.__opened = [];
    window.open = (url) => {
      window.__opened.push(url);
      return null;
    };
  }, cubeBytes);
}

// A share sheet that takes model files, as Safari's does: no
// userAgentData (the sign of Chromium's allowlist), and canShare/share
// that record what they were given.
async function safariShareSheet(page) {
  await page.addInitScript(() => {
    delete Navigator.prototype.userAgentData;
    window.__shared = [];
    navigator.canShare = () => true;
    navigator.share = async (data) => {
      window.__shared.push(data.files.map((file) => ({ name: file.name, type: file.type, size: file.size })));
    };
  });
}

// What the Holes tab names the plate's file.
const HOLES_STL = "Flat-plate_holes.stl";

const sheet = (page) => page.getByRole("dialog", { name: "Print with EasyPrint" });

// The Holes tab on the plate, its one file ready to print.
async function openHoles(page) {
  await page.goto("/app/#mode=holes");
  await page.getByRole("option", { name: "Flat plate exact", exact: true }).click();
  await expect(page.getByRole("button", { name: "Print with EasyPrint…", exact: true })).toBeEnabled();
}

test("on a computer the Library has no print sheet: Download STL is its way out", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/");
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: /^Print/ })).toHaveCount(0);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+K" : "Control+K");
  await page.getByRole("combobox", { name: "Search commands" }).fill("print with easyprint");
  await expect(page.getByRole("option", { name: /Print with EasyPrint/ })).toHaveCount(0);
});

test("the sheet uploads the STL to EasyPrint with the attribution, and keeps Download STL", async ({
  page,
}) => {
  await setUp(page);
  // EasyPrint itself, answered locally: what the form posts is what is checked.
  /** @type {{ body: Buffer | null, type: string | undefined }} */
  const posted = { body: null, type: undefined };
  await page.context().route("https://slicer.printables.com/import", (route) => {
    posted.body = route.request().postDataBuffer();
    posted.type = route.request().headers()["content-type"];
    return route.fulfill({ contentType: "text/html", body: "<title>EasyPrint</title>" });
  });
  await openHoles(page);
  await page.getByRole("button", { name: "Print with EasyPrint…", exact: true }).click();
  await expect(sheet(page)).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  await expect(sheet(page)).toContainText("uploads the STL");
  await expect(sheet(page)).not.toContainText("Upload model");

  const popup = page.waitForEvent("popup");
  await sheet(page).getByRole("button", { name: "Print with EasyPrint", exact: true }).click();
  await (await popup).waitForLoadState();
  expect(posted.type).toMatch(/^multipart\/form-data; boundary=/);
  const text = /** @type {Buffer} */ (posted.body).toString("latin1");
  expect(text).toContain(`name="file"; filename="${HOLES_STL}"`);
  expect(text).toMatch(/name="file_name"\r\n\r\nFlat-plate_holes\.stl\r\n/);
  expect(text).toMatch(/name="file_source_name"\r\n\r\nConnector Foundry\r\n/);
  expect(text).toMatch(/name="file_source_url"\r\n\r\nhttps:\/\/connectorfoundry\.com\/\r\n/);
  // The STL's own bytes travel in the file part.
  expect(text).toContain(String.fromCharCode(...cubeBytes.slice(0, 80)));
  expect(await page.evaluate(() => window.__opened)).toEqual([]);

  const saved = page.waitForEvent("download");
  await sheet(page).getByRole("button", { name: "Download STL", exact: true }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe(HOLES_STL);
  expect((await readFile(await download.path())).length).toBe(cubeBytes.length);

  await page.keyboard.press("Escape");
  await expect(sheet(page)).toBeHidden();
});

test("where the share sheet takes model files, the sheet shares the STL and a 3MF", async ({ page }) => {
  await setUp(page);
  await safariShareSheet(page);
  await openHoles(page);
  await page.getByRole("button", { name: "Print with EasyPrint…", exact: true }).click();
  await sheet(page).getByRole("button", { name: "Share STL…", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(1);
  expect(await page.evaluate(() => window.__shared[0])).toEqual([
    { name: HOLES_STL, type: "model/stl", size: cubeBytes.length },
  ]);

  await sheet(page).getByRole("button", { name: "3MF", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__shared.length)).toBe(2);
  const [threeMf] = await page.evaluate(() => window.__shared[1]);
  expect(threeMf.name).toBe(HOLES_STL.replace(/\.stl$/, ".3mf"));
  expect(threeMf.type).toBe("model/3mf");
  expect(threeMf.size).toBeGreaterThan(0);
});

test("the palette opens the sheet, and only the sheet", async ({ page }) => {
  await setUp(page);
  await openHoles(page);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+K" : "Control+K");
  await page.getByRole("combobox", { name: "Search commands" }).fill("print with easyprint");
  await page.keyboard.press("Enter");
  await expect(sheet(page)).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
});

test("the Bench's sheet has a file per body, named after the bench", async ({ page }) => {
  await setUp(page);
  await page.goto("/app/#mode=bench");
  const chooser = page.waitForEvent("filechooser");
  await page
    .getByRole("option", { name: "Import bench file…", exact: true })
    .or(page.getByRole("button", { name: "Import bench file…", exact: true }))
    .click();
  await (
    await chooser
  ).setFiles({
    name: "test.bench.json",
    mimeType: "application/json",
    // Named, so the sheet opens at once rather than asking for a name.
    buffer: Buffer.from(
      JSON.stringify({
        format: "connector-foundry/bench",
        version: 1,
        name: "desk",
        root: { partId: "basics/plate", params: { w: 40, d: 40, t: 4, r: 3 } },
        nodes: [],
        imports: [],
      }),
    ),
  });
  await page.getByRole("button", { name: "Print with EasyPrint…", exact: true }).click();
  await expect(sheet(page)).toBeVisible();
  await expect(page.locator("dialog[open]")).toHaveCount(1);
  const saved = page.waitForEvent("download");
  await sheet(page).getByRole("button", { name: "Download STL", exact: true }).click();
  expect((await saved).suggestedFilename()).toBe("desk_root.stl");
});
