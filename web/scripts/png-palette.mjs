// Writes a picture as a PNG with a palette: one byte a pixel instead of
// four, and bytes that repeat. The gallery's renders (gallery-renders.mjs)
// are one plastic in a few thousand shades and a shadow, which 256
// colours show without a visible step, at about a quarter of the size a
// true-colour PNG of them has.
import zlib from "node:zlib";

export const PALETTE_SIZE = 256;
const ROUNDS = 12;
// A step in alpha counts as this many in a colour: a soft shadow on a
// white page is nothing but alpha, and shows its steps as rings.
const ALPHA_WEIGHT = 2;

const brightness = (colours, i) =>
  colours[i * 4] + colours[i * 4 + 1] + colours[i * 4 + 2] + 3 * colours[i * 4 + 3];

/**
 * `rgba` in at most `size` colours, chosen by k-means over the picture's
 * own colours, each weighted by how many pixels have it. Distances are
 * between colours multiplied by their alpha: what a faint pixel's colour
 * is matters as little as it shows.
 * @param {Uint8Array | Uint8ClampedArray} rgba four bytes a pixel
 * @param {number} [size]
 * @returns {{ palette: Uint8Array, indices: Uint8Array }} the palette as RGBA, and each pixel's entry in it
 */
export function quantize(rgba, size = PALETTE_SIZE) {
  const pixels = rgba.length / 4;
  // The picture's distinct colours, premultiplied, and their counts.
  const seen = new Map();
  const colourOf = new Uint32Array(pixels);
  const colours = [];
  const counts = [];
  for (let i = 0; i < pixels; i++) {
    const a = rgba[i * 4 + 3];
    const key =
      a === 0 ? 0 : ((rgba[i * 4] << 24) | (rgba[i * 4 + 1] << 16) | (rgba[i * 4 + 2] << 8) | a) >>> 0;
    let at = seen.get(key);
    if (at === undefined) {
      at = counts.length;
      seen.set(key, at);
      const k = a / 255;
      colours.push(rgba[i * 4] * k, rgba[i * 4 + 1] * k, rgba[i * 4 + 2] * k, a * ALPHA_WEIGHT);
      counts.push(0);
    }
    counts[at]++;
    colourOf[i] = at;
  }
  const n = counts.length;
  const k = Math.min(size, n);

  // Start from colours spread evenly along dark-to-light, by the square
  // root of their counts so a large flat face does not take every entry.
  const order = Array.from({ length: n }, (_, i) => i).sort(
    (p, q) => brightness(colours, p) - brightness(colours, q),
  );
  const total = order.reduce((sum, i) => sum + Math.sqrt(counts[i]), 0);
  const centres = new Float64Array(k * 4);
  let [run, next] = [0, 0];
  // With an entry for every colour, each takes its own.
  if (n <= k) centres.set(colours);
  for (const i of n <= k ? [] : order) {
    run += Math.sqrt(counts[i]);
    while (next < k && run >= ((next + 0.5) / k) * total) {
      for (let ch = 0; ch < 4; ch++) centres[next * 4 + ch] = colours[i * 4 + ch];
      next++;
    }
  }

  const nearest = new Uint16Array(n);
  const assign = () => {
    for (let i = 0; i < n; i++) {
      let [best, bestDistance] = [0, Infinity];
      for (let c = 0; c < k; c++) {
        let distance = 0;
        for (let ch = 0; ch < 4; ch++) distance += (colours[i * 4 + ch] - centres[c * 4 + ch]) ** 2;
        if (distance < bestDistance) [best, bestDistance] = [c, distance];
      }
      nearest[i] = best;
    }
  };
  for (let round = 0; round < (n > k ? ROUNDS : 0); round++) {
    assign();
    const sums = new Float64Array(k * 5);
    for (let i = 0; i < n; i++) {
      const c = nearest[i] * 5;
      for (let ch = 0; ch < 4; ch++) sums[c + ch] += colours[i * 4 + ch] * counts[i];
      sums[c + 4] += counts[i];
    }
    for (let c = 0; c < k; c++) {
      // An entry no colour chose stays where it is.
      if (sums[c * 5 + 4] === 0) continue;
      for (let ch = 0; ch < 4; ch++) centres[c * 4 + ch] = sums[c * 5 + ch] / sums[c * 5 + 4];
    }
  }
  assign();

  const palette = new Uint8Array(k * 4);
  for (let c = 0; c < k; c++) {
    const a = centres[c * 4 + 3] / ALPHA_WEIGHT;
    for (let ch = 0; ch < 3; ch++)
      palette[c * 4 + ch] = a > 0 ? Math.round((centres[c * 4 + ch] * 255) / a) : 0;
    palette[c * 4 + 3] = Math.round(a);
  }
  const indices = new Uint8Array(pixels);
  for (let i = 0; i < pixels; i++) indices[i] = nearest[colourOf[i]];
  return { palette, indices };
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(zlib.crc32(body), body.length + 4);
  return out;
}

/**
 * The PNG file of a picture with a palette.
 * @param {number} width
 * @param {number} height
 * @param {{ palette: Uint8Array, indices: Uint8Array }} picture as quantize() returns it
 * @returns {Buffer}
 */
export function encodePalettePng(width, height, { palette, indices }) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  // 8 bits a pixel, colour type 3 (palette), deflate, the one filter set, no interlace.
  header.set([8, 3, 0, 0, 0], 8);
  const entries = palette.length / 4;
  const colours = Buffer.alloc(entries * 3);
  const alphas = Buffer.alloc(entries);
  for (let i = 0; i < entries; i++) {
    colours.set(palette.subarray(i * 4, i * 4 + 3), i * 3);
    alphas[i] = palette[i * 4 + 3];
  }
  // Each row starts with its filter's number: none (0), since a palette's
  // indices are not values to predict from their neighbours.
  const rows = Buffer.alloc((width + 1) * height);
  for (let y = 0; y < height; y++)
    rows.set(indices.subarray(y * width, (y + 1) * width), y * (width + 1) + 1);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("PLTE", colours),
    chunk("tRNS", alphas),
    chunk("IDAT", zlib.deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
