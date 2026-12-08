// Slot enumeration for a catalogue part — the JS mirror of
// lib/slots.scad's grid_mount_anchors() and mount_anchor(), kept honest
// against the real geometry by tests/test_slots.py. Never parses .scad
// or asks OpenSCAD "what anchors does this have" at runtime: a part's
// slots.pitch (plus, for a feature-locked grid, slots.count_params), or
// its anchors list (catalogue.yaml's `anchors` field), is enough to
// compute every anchor name and its local (x, y, z) position — always
// the exact center of one face of the part's own rendered bounding box,
// per lib/slots.scad's convention.
//
// Every slot returned here carries a full local (x, y, z) — this is
// what makes a non-root Bench node's own open slots computable the same
// way root's are: render that node's part standalone (its own params,
// no attach() context) to get its own extents, then run it through this
// same function. Nothing here needs to know where in a tree the part
// sits.

// `offset` is the catalogue's `mount_offset` (default none, see
// mountOffset()): a part whose module puts "mount" and "bot" somewhere
// other than the face center — the DeckMate parts put both at their
// screw pattern's reference point, the GoPro triple buckle puts "mount" over
// its middle prong — declares it so the markers land on the real
// anchors. tests/test_anchors.py holds the declaration to the geometry.
const FACE_ANCHOR_LOCAL = {
  mount: (e, /** @type {number[]} */ [ox, oy]) => [ox, oy, e[2] / 2],
  bot: (e, [ox, oy]) => [ox, oy, -e[2] / 2],
  xpos: (e) => [e[0] / 2, 0, 0],
  xneg: (e) => [-e[0] / 2, 0, 0],
  ypos: (e) => [0, e[1] / 2, 0],
  yneg: (e) => [0, -e[1] / 2, 0],
};

// The catalogue's `mount_offset` as [x, y] mm for this instance: a fixed
// pair, or a per-axis `{param, offset, scale, unless}` evaluated against
// the node's params over the catalogue defaults — the GoPro triple buckle's
// "mount" is half of what its far leg has over a standard one off the
// plate's center, and back at the center when the buckle is symmetric. The same rule as cli/foundry.py's
// mount_offset(); catalogue.yaml's schema comment is the definition.
export function mountOffset(part, params = {}) {
  const spec = part.mount_offset;
  if (!spec) return [0, 0];
  if (Array.isArray(spec)) return spec;
  const merged = { ...(part.defaults ?? {}), ...params };
  const axis = (expr) => {
    if (expr === undefined) return 0;
    if (typeof expr === "number") return expr;
    if (expr.unless !== undefined && merged[expr.unless]) return 0;
    return (Number(merged[expr.param] ?? 0) + (expr.offset ?? 0)) * (expr.scale ?? 1);
  };
  return [axis(spec.x), axis(spec.y)];
}

function gridCounts(part, params, meshExtents) {
  const { pitch, count_params: countParams } = part.slots;
  if (countParams) {
    const [nxKey, nyKey] = countParams;
    return [params[nxKey] ?? part.defaults[nxKey], params[nyKey] ?? part.defaults[nyKey]];
  }
  // Nearest-odd from the rendered footprint / pitch — same formula as
  // lib/slots.scad's slot_count() and tests/test_slots.py's _grid_counts().
  const nearestOdd = (extent) => Math.max(1, 2 * Math.floor(extent / pitch / 2) + 1);
  return [nearestOdd(meshExtents[0]), nearestOdd(meshExtents[1])];
}

// Local (x, y, z) of the i-th anchor in a side row on `faceName` — the
// JS mirror of lib/slots.scad's side_row_anchors(), same face/pitch/i
// meaning, same position. The row runs along the OTHER horizontal axis
// from the face's own fixed coordinate (half the matching extent, +/-
// depending on which face), centered at 0.
function sideRowLocal(faceName, extents, pitch, i) {
  const rowOnX = faceName === "xpos" || faceName === "xneg";
  const fixed = rowOnX
    ? faceName === "xpos"
      ? extents[0] / 2
      : -extents[0] / 2
    : faceName === "ypos"
      ? extents[1] / 2
      : -extents[1] / 2;
  return rowOnX ? [fixed, i * pitch, 0] : [i * pitch, fixed, 0];
}

// meshExtents is the part's own rendered bounding box [x, y, z] in mm —
// required for a free-subdivision grid (Gridfinity), any face anchor,
// or any side row; only a feature-locked grid (count_params set) can do
// without it.
//
// A part can combine a top grid (`slots`), single box-face anchors
// (`anchors`), and side rows (`side_slots`) all at once — see
// catalogue.yaml's schema comments and parts/bitbeam/plate.scad,
// which declares all three. `slots` alone still skips a separate
// "mount" entry, same as before: mount_0_0 already sits at that exact
// point (lib/slots.scad's own convention), so a plain part-without-a-
// grid is the only case that needs "mount" listed explicitly.
export function enumerateSlots(part, params, meshExtents) {
  const extents = meshExtents ?? [0, 0, 0];
  const slots = [];

  if (part.slots) {
    const pitch = part.slots.pitch;
    const [nx, ny] = gridCounts(part, params, extents);
    const i0 = -(nx - 1) / 2;
    const j0 = -(ny - 1) / 2;
    const z = extents[2] / 2;
    for (let i = i0; i <= (nx - 1) / 2; i++) {
      for (let j = j0; j <= (ny - 1) / 2; j++) {
        slots.push({ name: `mount_${i}_${j}`, i, j, x: i * pitch, y: j * pitch, z });
      }
    }
    // lib/slots.scad's center_slot_anchor(): a grid even on an axis has
    // no slot in its middle, and `slots.center` asks for one there, from
    // 2 x 2 up, under the name an odd grid's middle slot has.
    if (part.slots.center && nx >= 2 && ny >= 2 && (nx % 2 === 0 || ny % 2 === 0)) {
      slots.push({ name: "mount_0_0", i: 0, j: 0, x: 0, y: 0, z });
    }
  } else {
    const [x, y, z] = FACE_ANCHOR_LOCAL.mount(extents, mountOffset(part, params));
    slots.push({ name: "mount", x, y, z });
  }

  for (const name of part.anchors ?? []) {
    const place = FACE_ANCHOR_LOCAL[name];
    if (!place) {
      // tests/test_catalogue.py rejects this at commit time; at runtime a
      // skipped marker beats taking the whole Bench down.
      console.warn(`slots: ${part.id} declares anchor "${name}", which has no face formula — skipped`);
      continue;
    }
    const [x, y, z] = place(extents, mountOffset(part, params));
    slots.push({ name, x, y, z });
  }

  for (const row of sideRows(part, params)) {
    for (const i of row.indices) {
      const [x, y, z] = sideRowLocal(row.face, extents, part.side_slots.pitch, i);
      slots.push({ name: `${row.face}_${i}`, x, y, z });
    }
  }

  return slots;
}

// The side rows a part has with these parameters (catalogue.yaml's
// `side_slots`): each face whose row is switched on, with its anchors'
// indices — centred on 0, so whole numbers for an odd count and halves
// for an even one, as lib/slots.scad's side_row_anchors() names them.
function sideRows(part, params = {}) {
  const rows = [];
  for (const face of part?.side_slots?.faces ?? []) {
    const enabled = params[face.enabled_param] ?? part.defaults?.[face.enabled_param] ?? true;
    if (!enabled) continue;
    const count = Number(params[face.count_param] ?? part.defaults?.[face.count_param]);
    if (!Number.isFinite(count) || count < 1) continue;
    const indices = [];
    for (let i = -(count - 1) / 2; i <= (count - 1) / 2; i++) indices.push(i);
    rows.push({ face: face.name, indices });
  }
  return rows;
}

/**
 * Every side anchor a part has with these parameters, row by row, each
 * numbered along its row from 1 (what the Bench's "Attached by" list
 * shows beside the face's name).
 * @param {any} part a catalogue entry
 * @param {Record<string, any>} [params]
 * @returns {{ name: string, face: string, number: number }[]}
 */
export function sideAnchors(part, params = {}) {
  return sideRows(part, params).flatMap((row) =>
    row.indices.map((i, at) => ({ name: `${row.face}_${i}`, face: row.face, number: at + 1 })),
  );
}

// The index nearest `target` in a row; of two as near, the lower one.
function nearestIndex(indices, target) {
  let best = indices[0];
  for (const i of indices) if (Math.abs(i - target) < Math.abs(best - target) - 1e-9) best = i;
  return best;
}

/**
 * The anchor a part with side slots goes onto a side-facing slot by: the
 * middle one of its first row (of an even row, the one just before the
 * middle, so its holes still land on the parent's), or null for a part
 * with none — which attaches by "mount", as every part does on a top or
 * bottom slot. catalogue.yaml's `side_slots` comment has the why.
 * @param {any} part a catalogue entry (an imported part has no rows)
 * @param {Record<string, any>} [params]
 * @returns {string | null}
 */
export function sideMountAnchor(part, params = {}) {
  const [row] = sideRows(part, params);
  return row ? `${row.face}_${nearestIndex(row.indices, 0)}` : null;
}

/**
 * The anchor a node stays attached by when its parameters change: the
 * one it has, unless that is a side-row anchor the part no longer has —
 * a beam one hole longer names its holes differently (5: -2 … 2; 6:
 * -2.5 … 2.5), and a name that stopped existing is BOSL2's "Unknown
 * anchor" on the next render. Then the nearest one left on that side,
 * or, with that row gone altogether (side holes off), another side's
 * middle one, or "mount".
 * @param {any} part
 * @param {Record<string, any>} params the part's new parameters
 * @param {string} anchor
 * @returns {string}
 */
export function reseatedAnchor(part, params, anchor) {
  const row = /^(xpos|xneg|ypos|yneg)_(-?\d+(?:\.\d+)?)$/.exec(anchor ?? "");
  if (!row || !part?.side_slots) return anchor;
  const same = sideRows(part, params).find((r) => r.face === row[1]);
  if (!same) return sideMountAnchor(part, params) ?? "mount";
  return `${same.face}_${nearestIndex(same.indices, Number(row[2]))}`;
}

// Mesh bounding boxes carry float noise, so a footprint that is exactly
// N pitches wide must still count as N, not N-1.
const FIT_SLACK_MM = 0.01;

// Size a feature-locked grid part (slots.count_params — BitBeam plate,
// openGrid board) to `available` = [x, y] mm of mating surface: the
// largest count per axis whose footprint (count × pitch) still fits,
// never below 1. A 41.5mm Gridfinity base takes a 5x5 BitBeam plate
// (40mm); a ~25mm openGrid snap takes 3x3 (24mm). Returns just the
// params to override, or null when the part has no such grid — a Basics
// plate's w/d are free lengths, and nothing in the catalogue says which
// params are its footprint, so it keeps its defaults.
export function fitGridCounts(part, available) {
  const countParams = part.slots?.count_params;
  if (!countParams || !available) return null;
  const pitch = part.slots.pitch;
  // A non-finite measurement (a face not measured yet, an empty mesh's
  // -Infinity) counts as no room: Math.max(1, NaN) is NaN, which would
  // reach OpenSCAD as a count it cannot read.
  const fit = (mm) => {
    const count = Math.floor((mm + FIT_SLACK_MM) / pitch);
    return Number.isFinite(count) ? Math.max(1, count) : 1;
  };
  return { [countParams[0]]: fit(available[0]), [countParams[1]]: fit(available[1]) };
}
