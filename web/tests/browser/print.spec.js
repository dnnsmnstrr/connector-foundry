import { expect, test } from "@playwright/test";
import * as fflate from "fflate";
import { BoxGeometry, Mesh } from "three";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

// "Print with EasyPrint" (components/EasyPrintButton.jsx, lib/easyPrint.js):
// the button under Download STL in each tab, and the palette's command.
// The click opens EasyPrint in a tab of its own, and the rendered model is
// posted into that tab once it is ready: the Library's and Holes' STL, the
// Bench's bodies together as one 3MF. No sheet in between. EasyPrint itself
// is answered locally, so what the form posts is what is checked.
// mobile.spec.js has the buttons' place on a phone.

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
  }, cubeBytes);
}

// EasyPrint, answered locally: the page a print's tab opens on, and the
// import the form then posts into it. Returns what was posted, in order.
async function easyPrintImports(page) {
  /** @type {{ type: string | undefined, body: Buffer }[]} */
  const posted = [];
  await page
    .context()
    .route("https://www.printables.com/slice", (route) =>
      route.fulfill({ contentType: "text/html", body: "<title>EasyPrint</title>" }),
    );
  await page.context().route("https://slicer.printables.com/import", (route) => {
    posted.push({
      type: route.request().headers()["content-type"],
      body: route.request().postDataBuffer() ?? Buffer.alloc(0),
    });
    return route.fulfill({ contentType: "text/html", body: "<title>EasyPrint</title>" });
  });
  return posted;
}

// The file part of a multipart body: its bytes, between the part's blank
// line and the next boundary.
function filePart(/** @type {{ type: string | undefined, body: Buffer }} */ { type, body }) {
  const boundary = Buffer.from(`\r\n--${/boundary=(.+)$/.exec(type ?? "")?.[1]}`, "latin1");
  const head = body.indexOf(Buffer.from('name="file"; filename="', "latin1"));
  const start = body.indexOf(Buffer.from("\r\n\r\n", "latin1"), head) + 4;
  return body.subarray(start, body.indexOf(boundary, start));
}

const printButton = (page) => page.getByRole("button", { name: "Print with EasyPrint", exact: true });

// The palette's command, run by its title.
async function printFromPalette(page) {
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox", { name: "Search commands" }).fill("print with easyprint");
  await expect(
    page.locator("dialog.command-palette").getByRole("option", { name: /Print with EasyPrint/ }),
  ).toHaveCount(1);
  await page.keyboard.press("Enter");
}

// The Holes tab on the plate, its one file ready to print.
async function openHoles(page) {
  await page.goto("/app/#mode=holes");
  await page.getByRole("option", { name: "Flat plate exact", exact: true }).click();
  await expect(printButton(page)).toBeEnabled();
}

test("the Library's button uploads the part's STL to EasyPrint with the attribution", async ({ page }) => {
  const posted = await easyPrintImports(page);
  await setUp(page);
  await page.goto("/app/");
  // Under Download STL, which stays the tab's first way out.
  const download = page.getByRole("button", { name: "Download STL", exact: true });
  await expect(download).toBeEnabled();
  const [downloadBox, printBox] = [await download.boundingBox(), await printButton(page).boundingBox()];
  expect(printBox.y).toBeGreaterThan(downloadBox.y);

  const tab = page.waitForEvent("popup");
  await printButton(page).click();
  await (await tab).waitForLoadState();
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0].type).toMatch(/^multipart\/form-data; boundary=/);
  const text = posted[0].body.toString("latin1");
  expect(text).toContain('name="file"; filename="basics_plate.stl"');
  expect(text).toMatch(/name="file_name"\r\n\r\nbasics_plate\.stl\r\n/);
  expect(text).toMatch(/name="file_source_name"\r\n\r\nConnector Foundry\r\n/);
  expect(text).toMatch(/name="file_source_url"\r\n\r\nhttps:\/\/connectorfoundry\.com\/\r\n/);
  // The STL's own bytes travel in the file part, all of them.
  expect([...filePart(posted[0])]).toEqual(cubeBytes);
  // No sheet, no dialog: the click was the whole of it.
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("the Holes button uploads the holed STL under the model's name, and the palette does the same", async ({
  page,
}) => {
  const posted = await easyPrintImports(page);
  await setUp(page);
  await openHoles(page);
  const tab = page.waitForEvent("popup");
  await printButton(page).click();
  await tab;
  await expect.poll(() => posted.length).toBe(1);
  expect(posted[0].body.toString("latin1")).toContain('name="file"; filename="Flat-plate_holes.stl"');
  expect(filePart(posted[0]).length).toBe(cubeBytes.length);

  // The palette's command is the button's: another tab, another upload,
  // and the palette out of the way.
  const again = page.waitForEvent("popup");
  await printFromPalette(page);
  await again;
  await expect.poll(() => posted.length).toBe(2);
  expect(posted[1].body.toString("latin1")).toContain('filename="Flat-plate_holes.stl"');
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("the Bench uploads every body together as one 3MF, named after the bench", async ({ page }) => {
  const posted = await easyPrintImports(page);
  await setUp(page);
  await page.goto("/app/#mode=bench");
  await page.getByRole("option", { name: "Flat plate exact", exact: true }).click();
  // Named first: an unnamed bench asks before its first export
  // (mobile.spec.js prints one that is not).
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("desk");
  const tab = page.waitForEvent("popup");
  await page.locator(".bench-export").getByRole("button", { name: "Print with EasyPrint" }).click();
  await tab;
  await expect.poll(() => posted.length).toBe(1);
  const text = posted[0].body.toString("latin1");
  expect(text).toContain('name="file"; filename="desk.3mf"');
  expect(text).toMatch(/name="file_name"\r\n\r\ndesk\.3mf\r\n/);
  // A real 3MF: a zip with the model in it.
  const files = fflate.unzipSync(new Uint8Array(filePart(posted[0])));
  expect(Object.keys(files)).toContain("3D/3dmodel.model");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("with popups blocked, Holes and the Bench say so and upload nothing", async ({ page }) => {
  const posted = await easyPrintImports(page);
  await setUp(page);
  // A browser that refuses the tab: window.open() gives nothing back.
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await openHoles(page);
  await printButton(page).click();
  await expect(page.locator(".command-hud")).toHaveText("Allow popups to open EasyPrint");

  await page.goto("/app/#mode=bench");
  await page.getByRole("option", { name: "Flat plate exact", exact: true }).click();
  await page.getByRole("textbox", { name: "Name", exact: true }).fill("desk");
  await page.locator(".bench-export").getByRole("button", { name: "Print with EasyPrint" }).click();
  await expect(page.locator(".command-hud")).toHaveText("Allow popups to open EasyPrint");
  // Not even the name is asked for: there is nowhere to send the bench.
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(posted).toEqual([]);
});

test("with popups blocked, the Library saves the STL instead", async ({ page }) => {
  const posted = await easyPrintImports(page);
  await setUp(page);
  await page.addInitScript(() => {
    window.open = () => null;
  });
  await page.goto("/app/");
  await expect(printButton(page)).toBeEnabled();
  const saved = page.waitForEvent("download");
  await printButton(page).click();
  expect((await saved).suggestedFilename()).toBe("basics_plate.stl");
  expect(posted).toEqual([]);
});
