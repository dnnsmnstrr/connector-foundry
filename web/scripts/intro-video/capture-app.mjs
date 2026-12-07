// The three highlights: the real app, driven through its real UI under a
// paused clock, one screenshot per video frame. The pointer is not in a
// screenshot, so its path is written to meta.json for the compositor.
// usage: node capture-app.mjs library|bench|holes [--long]
//   --long  the slower cut: a beat is 16 frames (112.5 BPM) and a scene is
//           three bars, where the first cut's is two bars of 15-frame beats
import path from "node:path";
import fs from "node:fs";
import { WORK, serve, origin, launch, stagedPage, sleep } from "./lib.mjs";

const args = process.argv.slice(2);
const scene = args.find((a) => !a.startsWith("--"));
const long = args.includes("--long");
const BEAT = long ? 16 : 15; // frames
const FRAMES = BEAT * (long ? 12 : 8);
// The slower cut's takes are written for a beat of 18 frames (its first
// tempo): every frame of theirs is brought to the beat in use. A whole
// or half beat lands on a whole frame at 16 too, and so do the 16ths.
const retime = (list) => list.map((entry) => ({ ...entry, f: Math.round((entry.f * BEAT) / 18) }));
const W = 1120,
  H = 750,
  DPR = 2;
const STEP = 1000 / 30;
const out = path.join(WORK, "footage", long ? "long" : "", scene);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const server = await serve([["/", path.join(WORK, "site")]]);
const browser = await launch();
const stage = await stagedPage(browser, { width: W, height: H, dpr: DPR });
const { page } = stage;
const APP = `${origin(server)}/app/`;

// A second page reads screenshots' pixels (the slot marker's green).
const helper = await (await browser.newContext()).newPage();
async function findGreen() {
  const buf = await page.screenshot({ scale: "css" });
  return helper.evaluate(async (b64) => {
    const img = new Image();
    img.src = "data:image/png;base64," + b64;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let sx = 0,
      sy = 0,
      n = 0;
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++) {
        const i = (y * c.width + x) * 4;
        if (d[i] < 90 && d[i + 1] > 170 && d[i + 2] > 60 && d[i + 2] < 150) {
          sx += x;
          sy += y;
          n++;
        }
      }
    return n ? { x: sx / n, y: sy / n, n } : null;
  }, buf.toString("base64"));
}
const idle = () =>
  page.evaluate(() => document.querySelector(".render-indicator")?.hidden !== false && !window.__held.length);
async function waitIdle(label) {
  const t0 = Date.now();
  await sleep(120);
  while (!(await idle())) {
    if (Date.now() - t0 > 90000) throw new Error("render never finished: " + label);
    await sleep(60);
  }
  await sleep(250);
}
const centre = async (locator) => {
  const b = await locator.boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

// ------------------------------------------------------------ the take
// A take is a list of things to do at given frames, and a pointer path:
// waypoints the pointer eases between (minimum jerk), then holds.
const ease = (u) => u * u * u * (u * (6 * u - 15) + 10);
function pointerAt(path, f) {
  let p = path[0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i];
    if (f <= a.f) break;
    if (f >= b.f) {
      p = b;
      continue;
    }
    const u = ease((f - a.f) / (b.f - a.f));
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  }
  return { x: p.x, y: p.y };
}
async function take({ pointer, actions }) {
  const meta = { scene, width: W, height: H, frames: FRAMES, cursor: [], marks: {} };
  let down = false;
  for (let f = 0; f < FRAMES; f++) {
    const p = pointerAt(pointer, f);
    await page.mouse.move(p.x, p.y);
    for (const action of actions.filter((a) => a.f === f)) {
      if (action.down) {
        await page.mouse.down();
        down = true;
      }
      if (action.up) {
        await page.mouse.up();
        down = false;
      }
      if (action.key) await page.keyboard.press(action.key);
      if (action.text) await page.keyboard.type(action.text);
      if (action.hold)
        await page.evaluate(() => {
          window.__hold = true;
        });
      if (action.land) {
        // The held render goes out now and the take waits, clock stopped,
        // until its result is in: the next frame shows it.
        const held = await page.evaluate(() => window.__held.length);
        console.log(`f${f}: releasing ${held} held render(s)`);
        await page.evaluate(() => window.__release());
        await waitIdle(`f${f}`);
      }
      // A render that has started finishes before the next frame is taken.
      if (action.settle && !(await idle())) await waitIdle(`f${f}`);
      if (action.mark) meta.marks[action.mark] = f;
      if (action.log) console.log(`f${f}:`, await page.evaluate(action.log));
    }
    await stage.scrub();
    await page.screenshot({ path: path.join(out, `${String(f).padStart(4, "0")}.png`) });
    meta.cursor.push({ x: Number(p.x.toFixed(1)), y: Number(p.y.toFixed(1)), down });
    await stage.step(STEP);
  }
  fs.writeFileSync(path.join(out, "meta.json"), JSON.stringify(meta));
}

// ------------------------------------------------------------- library
if (scene === "library") {
  await page.goto(APP + "#mode=library");
  await page.waitForSelector(".viewer-handles .viewer-handle", { timeout: 30000 });
  await page
    .getByRole("button", { name: /^Bin\b/ })
    .nth(1)
    .click();
  await page.waitForFunction(() => /H 24\.5/.test(document.body.innerText), null, { timeout: 30000 });
  await waitIdle("bin");
  // Room for three cells: the view does not refit after a resize.
  const canvas = await page.locator(".viewer-canvas-mount canvas").boundingBox();
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  const handles = page.locator('.viewer-handle[aria-label="Width (gx)"]');
  const spanOf = async () => {
    const a = await centre(handles.nth(0)),
      b = await centre(handles.nth(1));
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const before = await spanOf();
  // Zoom out until the bin is about 70% of its first size on screen.
  for (let i = 0; i < 40 && (await spanOf()) > before * 0.7; i++) {
    await page.mouse.wheel(0, 60);
    await sleep(150);
  }
  await sleep(800);
  console.log("zoom", before, "->", await spanOf());
  const h0 = await centre(handles.nth(0)),
    h1 = await centre(handles.nth(1));
  const len = Math.hypot(h0.x - h1.x, h0.y - h1.y);
  const dir = { x: (h0.x - h1.x) / len, y: (h0.y - h1.y) / len };
  // A dry run finds how far the handle travels for three cells.
  await page.mouse.move(h0.x, h0.y);
  await page.mouse.down();
  let first3 = null,
    first4 = null;
  for (let d = 4; d <= 500 && first4 === null; d += 4) {
    await page.mouse.move(h0.x + dir.x * d, h0.y + dir.y * d);
    await sleep(25);
    const label = (await page.locator(".viewer-drag-label").allTextContents()).join("");
    if (first3 === null && /3 cells/.test(label)) first3 = d;
    if (/4 cells/.test(label)) first4 = d;
  }
  for (let d = first4 ?? 300; d >= 0; d -= 8) {
    await page.mouse.move(h0.x + dir.x * d, h0.y + dir.y * d);
    await sleep(15);
  }
  await page.mouse.move(h0.x, h0.y);
  await sleep(100);
  await page.mouse.up();
  await sleep(600);
  const travel = first3 + (first4 - first3) * 0.22;
  console.log({ h0, dir, first3, first4, travel, canvas });
  console.log(
    "after dry run:",
    await page.evaluate(() => document.body.innerText.match(/Outside:[^\n]*/)?.[0]),
  );
  const end = { x: h0.x + dir.x * travel, y: h0.y + dir.y * travel };
  const stl = await centre(page.getByRole("button", { name: "Download STL", exact: true }));
  await stage.pause();
  // The slower cut also turns the resized bin before downloading it: a
  // drag on the view's empty floor, clear of every handle.
  const cx = canvas.x + canvas.width / 2,
    cy = canvas.y + canvas.height / 2;
  const turn = [
    { x: cx - 190, y: cy + 200 },
    { x: cx - 120, y: cy + 208 },
  ];
  if (long)
    await take({
      pointer: retime([
        { f: 0, x: h0.x - 150, y: h0.y - 190 },
        { f: 32, ...h0 },
        { f: 38, ...h0 },
        { f: 94, ...end },
        { f: 112, ...end },
        { f: 123, ...turn[0] },
        { f: 127, ...turn[0] },
        { f: 160, ...turn[1] },
        { f: 164, ...turn[1] },
        { f: 177, x: stl.x - 6, y: stl.y + 2 },
      ]),
      actions: retime([
        { f: 36, down: true, mark: "grab" },
        { f: 107, hold: true },
        { f: 108, up: true, mark: "release" },
        { f: 117, land: true, mark: "rendered" },
        { f: 118, log: () => document.body.innerText.match(/Outside:[^\n]*/)?.[0] },
        { f: 126, down: true, mark: "orbit" },
        { f: 162, up: true },
        { f: 180, down: true, mark: "download" },
        { f: 183, up: true },
        {
          f: 190,
          log: () => [...document.querySelectorAll("dialog[open]")].map((d) => d.innerText.slice(0, 80)),
        },
      ]),
    });
  else
    await take({
      pointer: [
        { f: 0, x: h0.x - 150, y: h0.y - 190 },
        { f: 13, ...h0 },
        { f: 16, ...h0 },
        { f: 46, ...end },
        { f: 62, ...end },
        { f: 86, x: stl.x - 6, y: stl.y + 2 },
      ],
      actions: [
        { f: 15, down: true, mark: "grab" },
        { f: 59, hold: true },
        { f: 60, up: true, mark: "release" },
        { f: 67, land: true, mark: "rendered" },
        { f: 68, log: () => document.body.innerText.match(/Outside:[^\n]*/)?.[0] },
        { f: 90, down: true, mark: "download" },
        { f: 93, up: true },
        {
          f: 100,
          log: () => [...document.querySelectorAll("dialog[open]")].map((d) => d.innerText.slice(0, 80)),
        },
      ],
    });
}

// --------------------------------------------------------------- bench
if (scene === "bench") {
  await page.goto(APP + "#mode=bench");
  await page.waitForSelector("dialog[open] input", { timeout: 30000 });
  await page.keyboard.type("magsafe");
  await sleep(400);
  await page.keyboard.press("Enter");
  await page.waitForSelector(".viewer-canvas-mount canvas", { timeout: 30000 });
  await waitIdle("base");
  await sleep(1200);
  const marker = await findGreen();
  const canvas = await page.locator(".viewer-canvas-mount canvas").boundingBox();
  console.log({ marker, canvas });
  await stage.pause();
  const cx = canvas.x + canvas.width / 2,
    cy = canvas.y + canvas.height / 2;
  if (long)
    await take({
      pointer: retime([
        { f: 0, x: marker.x + 190, y: marker.y + 150 },
        { f: 32, ...marker },
        { f: 44, ...marker },
        { f: 72, x: marker.x + 120, y: marker.y + 110 },
        { f: 122, x: marker.x + 120, y: marker.y + 110 },
        { f: 138, x: cx + 150, y: cy + 90 },
        { f: 144, x: cx + 150, y: cy + 90 },
        { f: 196, x: cx - 60, y: cy + 118 },
      ]),
      actions: retime([
        { f: 36, down: true, mark: "marker" },
        { f: 38, up: true },
        {
          f: 50,
          log: () =>
            document.activeElement?.tagName +
            " " +
            (document.querySelector("dialog[open]")?.innerText.slice(0, 60) ?? "no dialog"),
        },
        // Five keys on the 16ths of the fourth beat.
        { f: 54, text: "g", mark: "type" },
        { f: 59, text: "o" },
        { f: 63, text: "p" },
        { f: 68, text: "r" },
        { f: 72, text: "o" },
        { f: 89, hold: true },
        { f: 90, key: "Enter", mark: "attach" },
        { f: 108, land: true, mark: "attached" },
        { f: 144, down: true, mark: "orbit" },
        { f: 198, up: true },
      ]),
    });
  else
    await take({
      pointer: [
        { f: 0, x: marker.x + 190, y: marker.y + 150 },
        { f: 13, ...marker },
        { f: 20, ...marker },
        { f: 40, x: marker.x + 120, y: marker.y + 110 },
        { f: 72, x: marker.x + 120, y: marker.y + 110 },
        // Turn the finished pair a little: a drag on the view orbits it.
        { f: 80, x: cx + 150, y: cy + 90 },
        { f: 82, x: cx + 150, y: cy + 90 },
        { f: 112, x: cx - 60, y: cy + 118 },
      ],
      actions: [
        { f: 15, down: true, mark: "marker" },
        { f: 17, up: true },
        {
          f: 22,
          log: () =>
            document.activeElement?.tagName +
            " " +
            (document.querySelector("dialog[open]")?.innerText.slice(0, 60) ?? "no dialog"),
        },
        { f: 23, text: "g", mark: "type" },
        { f: 26, text: "o" },
        { f: 30, text: "p" },
        { f: 34, text: "r" },
        { f: 38, text: "o" },
        { f: 44, hold: true },
        { f: 45, key: "Enter", mark: "attach" },
        { f: 59, land: true, mark: "attached" },
        { f: 82, down: true, mark: "orbit" },
        { f: 113, up: true },
      ],
    });
}

// --------------------------------------------------------------- holes
if (scene === "holes") {
  await page.goto(APP + "#mode=holes");
  await page.waitForSelector("dialog[open] input", { timeout: 30000 });
  await page.keyboard.type("bin base");
  await sleep(400);
  await page.keyboard.press("Enter");
  await page.waitForSelector(".bench-viewer canvas", { timeout: 30000 });
  await waitIdle("part");
  await sleep(1200);
  const canvas = await page.locator(".bench-viewer canvas").boundingBox();
  // Where the pointer snaps to a corner of the top face.
  const spots = [];
  const hintText = () => page.evaluate(() => document.querySelector(".holes-snap-hint")?.textContent ?? "");
  for (let y = canvas.y + 60; y < canvas.y + canvas.height - 40; y += 6)
    for (let x = canvas.x + 120; x < canvas.x + canvas.width - 120; x += 6) {
      await page.mouse.move(x, y);
      await sleep(8);
      if (/in from the corner/.test(await hintText())) spots.push({ x, y });
    }
  // One cluster per corner: join spots closer than 30 px, keep each centre.
  const clusters = [];
  for (const s of spots) {
    const c = clusters.find((c) => Math.hypot(c.x / c.n - s.x, c.y / c.n - s.y) < 30);
    if (c) {
      c.x += s.x;
      c.y += s.y;
      c.n++;
    } else clusters.push({ x: s.x, y: s.y, n: 1 });
  }
  const corners = clusters.filter((c) => c.n >= 2).map((c) => ({ x: c.x / c.n, y: c.y / c.n, n: c.n }));
  console.log({ canvas, corners });
  if (corners.length < 4) throw new Error("fewer than four corner snaps found");
  // Front corner first, then round the face: a selected hole's label
  // floats below it, and would cover a corner still to be clicked.
  const by = (fn) => corners.reduce((best, c) => (fn(c) > fn(best) ? c : best));
  const front = by((c) => c.y),
    left = by((c) => -c.x),
    back = by((c) => -c.y),
    right = by((c) => c.x);
  // A bigger screw than the default M3, so the holes read at video size.
  await page.getByRole("option", { name: /^M5 socket cap/ }).click();
  await sleep(300);
  await page.mouse.move(front.x - 170, front.y + 70);
  await sleep(300);
  await stage.pause();
  const settle = (from, to) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ f: from + i, settle: true }));
  const click = (f, mark) => [
    { f, down: true, mark },
    { f: f + 2, up: true },
  ];
  const cx = canvas.x + canvas.width / 2,
    cy = canvas.y + canvas.height / 2;
  if (long)
    await take({
      pointer: retime([
        { f: 0, x: front.x - 170, y: front.y + 70 },
        { f: 32, ...front },
        { f: 40, ...front },
        { f: 51, ...left },
        { f: 58, ...left },
        { f: 69, ...back },
        { f: 76, ...back },
        { f: 87, ...right },
        { f: 94, ...right },
        { f: 116, x: cx + 230, y: cy + 150 },
        { f: 126, x: cx + 230, y: cy + 150 },
        { f: 188, x: cx + 80, y: cy + 184 },
      ]),
      actions: retime([
        ...click(36, "hole1"),
        ...click(54, "hole2"),
        ...click(72, "hole3"),
        ...click(90, "hole4"),
        ...settle(37, 120),
        {
          f: 100,
          log: () =>
            document.querySelector(".holes-sidebar")?.innerText.match(/HOLE \d+|Holes \(\d+\)/i)?.[0],
        },
        { f: 102, key: "Escape", mark: "deselect" },
        { f: 108, key: "h", mark: "helpers" },
        { f: 126, down: true, mark: "orbit" },
        { f: 190, up: true },
      ]),
    });
  else
    await take({
      pointer: [
        { f: 0, x: front.x - 170, y: front.y + 70 },
        { f: 13, ...front },
        { f: 18, ...front },
        { f: 28, ...left },
        { f: 33, ...left },
        { f: 43, ...back },
        { f: 48, ...back },
        { f: 58, ...right },
        { f: 63, ...right },
        { f: 80, x: cx + 230, y: cy + 150 },
        { f: 86, x: cx + 230, y: cy + 150 },
        { f: 116, x: cx + 110, y: cy + 178 },
      ],
      actions: [
        ...click(15, "hole1"),
        ...click(30, "hole2"),
        ...click(45, "hole3"),
        ...click(60, "hole4"),
        ...settle(16, 76),
        {
          f: 68,
          log: () =>
            document.querySelector(".holes-sidebar")?.innerText.match(/HOLE \d+|Holes \(\d+\)/i)?.[0],
        },
        { f: 70, key: "Escape", mark: "deselect" },
        // H hides the guides and outlines: just the drilled model.
        { f: 75, key: "h", mark: "helpers" },
        { f: 86, down: true, mark: "orbit" },
        { f: 117, up: true },
      ],
    });
}

await browser.close();
server.close();
console.log("captured", scene, fs.readdirSync(out).length, "files");
