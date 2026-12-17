// The gallery's pictures (docs/img/): which view of a part the script
// chooses, the palette PNGs it writes, and the committed set against the
// catalogue.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import yaml from "js-yaml";
import { CANDIDATES, SIZE, VIEWS, chooseView } from "../../scripts/gallery-renders.mjs";
import { PALETTE_SIZE, encodePalettePng, quantize } from "../../scripts/png-palette.mjs";
import { GALLERY_DIR, REPO_ROOT, thumbnailName } from "../../scripts/sync-scad.mjs";

const catalogue = /** @type {{ parts: { id: string }[] }} */ (
  yaml.load(fs.readFileSync(path.join(REPO_ROOT, "catalogue.yaml"), "utf8"))
);

// A PNG's chunks, after its 8-byte signature: length, type, data, CRC.
function chunks(png) {
  const found = {};
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    found[png.toString("latin1", at + 4, at + 8)] = png.subarray(at + 8, at + 8 + length);
    at += length + 12;
  }
  return found;
}

const score = (edges, footing) => ({ edges, footing });
// The candidates' scores, from one figure for each way up and corner.
const scores = (asModelled, turnedOver, footings = [1, 1]) => [
  ...asModelled.map((edges) => score(edges, footings[0])),
  ...turnedOver.map((edges) => score(edges, footings[1])),
];

test("a part is shown as modelled, from the first corner, when nothing says otherwise", () => {
  assert.equal(chooseView(CANDIDATES, scores([500, 500, 500, 500], [500, 500, 500, 500])), CANDIDATES[0]);
  // A little more to see elsewhere is not a reason to turn it.
  assert.equal(chooseView(CANDIDATES, scores([500, 550, 500, 500], [600, 500, 500, 500])), CANDIDATES[0]);
});

test("a part is turned over when that shows far more of it", () => {
  // A bin base: a flat top as modelled, its feet's profile underneath.
  const view = chooseView(CANDIDATES, scores([630, 646, 646, 630], [1430, 1344, 1344, 1430], [0.6, 1]));
  assert.deepEqual(view, CANDIDATES[4]);
  // And stays as modelled when that does, however it would stand: a bin
  // is not shown upside down for resting well on its rim.
  assert.equal(
    chooseView(CANDIDATES, scores([3800, 3700, 3600, 3700], [1260, 1210, 1210, 1260], [0.2, 0.9])),
    CANDIDATES[0],
  );
});

test("with as much to see either way up, a part lies the way it stands best", () => {
  // A ball stud is modelled ball down: on the table its plate is.
  assert.deepEqual(
    chooseView(CANDIDATES, scores([418, 418, 418, 418], [445, 443, 443, 445], [0.01, 0.78])),
    CANDIDATES[4],
  );
  assert.equal(
    chooseView(CANDIDATES, scores([418, 418, 418, 418], [445, 443, 443, 445], [0.78, 0.8])),
    CANDIDATES[0],
  );
});

test("another corner is chosen only for clearly more to see", () => {
  assert.deepEqual(chooseView(CANDIDATES, scores([1068, 1355, 1560, 1275], [1, 1, 1, 1])), CANDIDATES[2]);
  assert.deepEqual(chooseView(CANDIDATES, scores([1000, 1100, 1100, 1000], [1, 1, 1, 1])), CANDIDATES[0]);
});

test("VIEWS names catalogue parts, and only settings a view has", () => {
  for (const [id, view] of Object.entries(VIEWS)) {
    assert.ok(
      catalogue.parts.some((part) => part.id === id),
      `${id} is in the catalogue`,
    );
    for (const key of Object.keys(view))
      assert.ok(["rotate", "azimuth", "elevation"].includes(key), `${id}: ${key}`);
  }
});

test("a picture of few colours keeps every one of them", () => {
  const rgba = Uint8Array.from([91, 143, 249, 255, 0, 0, 0, 80, 0, 0, 0, 0, 91, 143, 249, 255]);
  const { palette, indices } = quantize(rgba);
  assert.equal(palette.length, 3 * 4);
  const back = [...indices].flatMap((entry) => [...palette.subarray(entry * 4, entry * 4 + 4)]);
  assert.deepEqual(back, [...rgba]);
});

test("a picture of many colours is brought down to the palette's size, each pixel near its own", () => {
  const [width, height] = [64, 64];
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    // A plastic's shades left to right, fading out towards the bottom.
    const shade = (i % width) / width;
    rgba.set([40 + 60 * shade, 80 + 100 * shade, 150 + 100 * shade, 255 - 3 * Math.floor(i / width)], i * 4);
  }
  const { palette, indices } = quantize(rgba);
  assert.equal(palette.length, PALETTE_SIZE * 4);
  // As it shows: a colour counts for as much as its alpha lets through.
  const shown = (pixel, ch) => (ch === 3 ? pixel[3] : (pixel[ch] * pixel[3]) / 255);
  for (let i = 0; i < width * height; i++) {
    const [got, want] = [palette.subarray(indices[i] * 4), rgba.subarray(i * 4)];
    for (let ch = 0; ch < 4; ch++) {
      const off = Math.abs(shown(got, ch) - shown(want, ch));
      assert.ok(off <= 10, `pixel ${i}, channel ${ch}: ${off} off`);
    }
  }
});

test("the PNG holds the palette, its alphas and a row of indices for each line", () => {
  const picture = quantize(
    Uint8Array.from([255, 0, 0, 255, 0, 0, 0, 128, 0, 0, 0, 128, 255, 0, 0, 255, 0, 0, 0, 0, 0, 0, 0, 0]),
  );
  const png = encodePalettePng(3, 2, picture);
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const { IHDR, PLTE, tRNS, IDAT, IEND } = chunks(png);
  assert.deepEqual([IHDR.readUInt32BE(0), IHDR.readUInt32BE(4), IHDR[8], IHDR[9]], [3, 2, 8, 3]);
  assert.equal(PLTE.length, 3 * 3);
  assert.equal(tRNS.length, 3);
  assert.equal(IEND.length, 0);
  const rows = zlib.inflateSync(IDAT);
  assert.equal(rows.length, (3 + 1) * 2);
  const pixel = (row, x) => {
    const entry = rows[row * 4 + 1 + x];
    return [...PLTE.subarray(entry * 3, entry * 3 + 3), tRNS[entry]];
  };
  assert.deepEqual([rows[0], rows[4]], [0, 0], "no row is filtered");
  assert.deepEqual(pixel(0, 0), [255, 0, 0, 255]);
  assert.deepEqual(pixel(0, 1), [0, 0, 0, 128]);
  assert.deepEqual(pixel(1, 0), [255, 0, 0, 255]);
  assert.deepEqual(pixel(1, 2), [0, 0, 0, 0]);
  // Each chunk's checksum is of its type and data.
  const at = png.indexOf("IHDR", 0, "latin1");
  assert.equal(png.readUInt32BE(at + 4 + 13), zlib.crc32(png.subarray(at, at + 4 + 13)));
});

// The committed pictures against the catalogue: run
// `npm run sync-scad && node scripts/gallery-renders.mjs <part id>` for a
// part this names.
test("every part has its picture, drawn by the studio, and no picture is left without a part", () => {
  const expected = new Set(catalogue.parts.map((part) => thumbnailName(part.id)));
  for (const name of expected) {
    const file = path.join(GALLERY_DIR, /** @type {string} */ (name));
    assert.ok(fs.existsSync(file), `docs/img/${name} is missing`);
    const { IHDR, tRNS } = chunks(fs.readFileSync(file));
    assert.deepEqual(
      [IHDR.readUInt32BE(0), IHDR.readUInt32BE(4), IHDR[9]],
      [SIZE.width, SIZE.height, 3],
      `docs/img/${name} is ${SIZE.width} x ${SIZE.height} with a palette, as gallery-renders.mjs writes it`,
    );
    assert.ok(tRNS, `docs/img/${name} has a transparent background`);
  }
  const strays = fs.readdirSync(GALLERY_DIR).filter((name) => name.endsWith(".png") && !expected.has(name));
  assert.deepEqual(strays, []);
});
