// The marketing kit's own pictures of parts: the gallery's studio
// (../gallery-renders/studio.js) at twice the gallery's size, for the
// places a picture is shown large, and of what the gallery has no picture
// of: a part at other parameters than its defaults, and a preset's parts
// fused, as the Bench renders them.
//
// A picture is rendered once and kept (out/marketing/renders/): pass
// { force: true } after a part's shape or the studio changed.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { compileToScad } from "../../src/lib/assembly.js";
import { presetAssembly, usablePresets } from "../../src/lib/cataloguePresets.js";
import { CANDIDATES, VIEWS, chooseView, launch, openStudio } from "../gallery-renders.mjs";
import { partSource, readPublic, renderStl } from "../wasm-render.mjs";

// The gallery's 4:3, twice over: a picture fills a 1080 px post's width.
const SIZE = { width: 1280, height: 960 };

// A preset as the catalogue alone sets it up, with none of a browser's
// saved defaults: what its short link means to everyone.
const CATALOGUE_ONLY = {
  resolve: (part, params) => ({ ...(part.defaults ?? {}), ...params }),
  resolveAttached: (part, params) => ({
    ...(part.defaults ?? {}),
    ...(part.attached_defaults ?? {}),
    ...params,
  }),
};

/**
 * @typedef {object} Shot
 * @property {string} name the picture's file name, without ".png"
 * @property {string} [part] a catalogue part's id
 * @property {Record<string, unknown>} [params] over the part's defaults
 * @property {string} [preset] or a preset's id: its parts fused
 */

// What the cards (cards.mjs) and the Printables pictures show large.
/** @type {Shot[]} */
export const SHOTS = [
  { name: "gridfinity-gopro", preset: "gridfinity-gopro" },
  { name: "hsw-opengrid", preset: "hsw-opengrid" },
  { name: "magsafe-gopro", preset: "magsafe-gopro" },
  { name: "gridfinity-deckmate", preset: "gridfinity-deckmate" },
  { name: "opengrid-gopro", preset: "opengrid-gopro" },
  { name: "bin-1x1", part: "gridfinity/bin" },
  { name: "bin-2x1", part: "gridfinity/bin", params: { gx: 2, divx: 2 } },
  { name: "bin-3x2", part: "gridfinity/bin", params: { gx: 3, gy: 2, gz: 6, divx: 3, magnets: true } },
  { name: "magsafe-ring", part: "magsafe/mount", params: { recess: "ring" } },
];

/** An image's pixels (RGBA, 8 bits each, rows from the top) as a PNG. */
function encodePng(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body));
    return Buffer.concat([head, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bits per channel
  header[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Renders every one of SHOTS that `dir` does not have yet.
 * @param {string} dir
 * @param {{ force?: boolean }} [options]
 */
export async function renderShots(dir, { force = false } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const todo = SHOTS.filter((shot) => force || !fs.existsSync(path.join(dir, `${shot.name}.png`)));
  if (!todo.length) return;
  const catalogue = readPublic("catalogue.json");
  const partsById = new Map(catalogue.parts.map((part) => [part.id, part]));
  const presets = usablePresets(catalogue.presets, partsById);
  const browser = await launch();
  const page = await openStudio(browser);
  for (const shot of todo) {
    const started = Date.now();
    let source;
    // A preset stands as the Bench shows it, its base on the table: only
    // the corner is chosen. A part alone is tried both ways up, and takes
    // the gallery's own choice of view where it has one.
    let views = CANDIDATES;
    if (shot.preset) {
      const preset = presets.find((p) => p.id === shot.preset);
      if (!preset) throw new Error(`${shot.preset} is not a preset in the catalogue`);
      source = compileToScad(presetAssembly(preset, partsById, CATALOGUE_ONLY), partsById, null);
      views = CANDIDATES.filter((view) => view.rotate === CANDIDATES[0].rotate);
    } else {
      const part = partsById.get(shot.part);
      if (!part) throw new Error(`${shot.part} is not in the catalogue`);
      source = partSource(part, shot.params);
    }
    const stl = Buffer.from(await renderStl(source)).toString("base64");
    const scores = await page.evaluate(([s, v]) => globalThis.studio.detail(s, v), [stl, views]);
    const set = shot.part && VIEWS[shot.part];
    const view = set ? { ...CANDIDATES[0], ...set } : chooseView(views, scores);
    const pixels = await page.evaluate(
      ([s, v, size]) => globalThis.studio.photograph(s, v, size),
      [stl, view, SIZE],
    );
    fs.writeFileSync(
      path.join(dir, `${shot.name}.png`),
      encodePng(SIZE.width, SIZE.height, Buffer.from(pixels, "base64")),
    );
    console.log(
      `render ${shot.name}: from ${view.azimuth} (${((Date.now() - started) / 1000).toFixed(1)} s)`,
    );
  }
  await browser.close();
}
