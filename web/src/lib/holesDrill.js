// Holes placed by where they go rather than by a click: a side of the
// model and coordinates across it, for an agent (webmcp.js's add_holes),
// which has no pointer to aim with and can't see the faces. A click's
// raycast is the viewer's; here the caller hands in one over the model
// (holesRender.js's surfaceCaster()), and each spot is dropped onto the
// first surface that side shows there. Pure, like the rest of the Holes
// document's functions (screwHoles.js): the Holes tab applies the result.
import {
  addHole,
  dot,
  hasDirection,
  holeAtSpot,
  holeLabel,
  normalizeSpec,
  REPEAT_MAX_HOLES,
  unit,
} from "./screwHoles.js";
import { getPreset, presetSpecFor, specMatchesPreset } from "./screwPresets.js";

// The model's six sides and the way each faces, in the model's own
// coordinates: the viewer's Front view looks at -Y, as a drawing's does
// (viewerCamera.js).
/** @type {Readonly<Record<string, readonly number[]>>} */
export const SIDES = Object.freeze({
  top: Object.freeze([0, 0, 1]),
  bottom: Object.freeze([0, 0, -1]),
  front: Object.freeze([0, -1, 0]),
  back: Object.freeze([0, 1, 0]),
  left: Object.freeze([-1, 0, 0]),
  right: Object.freeze([1, 0, 0]),
});
export const SIDE_NAMES = Object.freeze(Object.keys(SIDES));
// As many holes in one go as the Repeat form makes: each is a cutter in
// the render.
export const DRILL_MAX_HOLES = REPEAT_MAX_HOLES;
// A surface counts as that side's when it faces it within about 2.5°:
// tighter than surfaceProbe()'s 0.99, so a hole drilled here still passes
// the probe when it is moved or nudged afterwards.
const SQUARE_ON = 0.999;
const AXES = ["x", "y", "z"];

/**
 * The two axes a spot on `side` is given along, and the one it runs
 * through: top and bottom take x and y, front and back x and z, left and
 * right y and z.
 * @param {string} side one of SIDE_NAMES
 * @returns {{ across: string[], through: string }}
 */
export function sideAxes(side) {
  const normal = SIDES[side];
  return {
    across: AXES.filter((_, i) => normal[i] === 0),
    through: /** @type {string} */ (AXES.find((_, i) => normal[i] !== 0)),
  };
}

/**
 * The side a normal faces squarely, or null for a slope.
 * @param {number[]} normal
 * @returns {string | null}
 */
export function sideOf(normal) {
  if (!Array.isArray(normal) || normal.length !== 3 || !normal.every(Number.isFinite)) return null;
  const n = unit(normal);
  return SIDE_NAMES.find((side) => dot(n, /** @type {number[]} */ (SIDES[side])) > SQUARE_ON) ?? null;
}

/**
 * The spec and preset a drilled hole gets: the document's "new holes"
 * ones, or a preset's as picking it for new holes would make them
 * (presetSpecFor()), with `size`'s numbers over its own (a cutout's width
 * and depth: a preset is one size, and a pocket rarely is that one), and
 * turned to `turn` degrees on its face when that is given. Throws, with a
 * message for whoever asked, for a turn on a hole that has no direction,
 * and for a size the type doesn't have or can't be.
 * @param {any} doc a Holes document
 * @param {{ id: string, name: string, spec: any } | null} [preset]
 * @param {number} [turn] degrees
 * @param {Record<string, number>} [size] mm, by the spec's field names
 * @returns {{ spec: any, presetId: string | null }}
 */
export function drillSpec(doc, preset = null, turn, size) {
  const typed = preset ? presetSpecFor(doc.nextSpec, preset.spec) : doc.nextSpec;
  const presetId = preset ? preset.id : (doc.nextPresetId ?? null);
  const spec = size ? sizedSpec(typed, size, holeTypeLabel({ spec: typed, presetId })) : typed;
  if (turn === undefined) return { spec, presetId };
  if (!hasDirection(spec)) {
    throw new Error(
      `"turn" is for a hole with a direction (a slot, a rectangle, a thread); ` +
        `${holeTypeLabel({ spec, presetId })} is the same whichever way it is turned.`,
    );
  }
  return { spec: { ...spec, spin: turn }, presetId };
}

/**
 * The fields of a spec that are sizes: its numbers, but for the way it is
 * turned, which has its own input.
 * @param {any} spec a normalized spec
 * @returns {string[]}
 */
export function sizeFields(spec) {
  return Object.keys(spec).filter((key) => key !== "spin" && typeof spec[key] === "number");
}

/**
 * `spec` with `size`'s numbers in place of its own. A name the type has no
 * size by, and a number it can't be (normalizeSpec() would quietly put the
 * default back for a negative width), are refused by name, so the hole
 * that is cut is the one that was asked for.
 * @param {any} spec
 * @param {Record<string, number>} size
 * @param {string} label what the type is called, for the message
 */
function sizedSpec(spec, size, label) {
  const own = normalizeSpec(spec);
  const fields = sizeFields(own);
  for (const key of Object.keys(size)) {
    if (!fields.includes(key)) {
      throw new Error(`${label} has no size "${key}". It has ${fields.join(", ")}.`);
    }
  }
  const sized = normalizeSpec({ ...own, ...size });
  for (const [key, value] of Object.entries(size)) {
    if (sized[key] !== value) throw new Error(`"${key}" can't be ${value} for ${label}.`);
  }
  return sized;
}

/**
 * What a hole, or the "new holes" type, is called: its preset's name while
 * it still is that preset, else a description of it (holeLabel()), as the
 * sidebar's list has it.
 * @param {{ spec: any, presetId?: string | null }} hole
 */
export function holeTypeLabel(hole) {
  const preset =
    hole.presetId && specMatchesPreset(hole.spec, hole.presetId) ? getPreset(hole.presetId) : null;
  return preset ? preset.name : holeLabel(hole);
}

/**
 * @typedef {object} DrillResult
 * @property {any} doc the document with the holes added (the one passed in when none were)
 * @property {{ id: string, point: number[] }[]} added the new holes, in the order asked for
 * @property {{ index: number, reason: string }[]} skipped the spots that took none, by their place in
 *   `spots`, and why — a sentence for whoever asked
 */

/**
 * Drills a hole into `side` of the model at each of `spots`: on the first
 * surface `cast` finds there coming from outside, when that surface faces
 * the side squarely. A spot off the model, on a slope, a curve or the wall
 * of a gap, or where a hole already is (a click there would select it) is
 * skipped and said so; the rest are drilled, so a pattern that runs off an
 * edge still leaves what fits, as the Repeat form's does.
 * @param {any} doc a Holes document
 * @param {{ side: string, spots: number[][], spec?: any, presetId?: string | null }} request
 *   `spots` are [x, y, z] in the model's coordinates, the one through the side ignored; `spec` and
 *   `presetId` default to the document's "new holes" ones
 * @param {(point: number[], normal: number[]) => { point: number[], normal: number[] } | null} cast
 * @returns {DrillResult}
 */
export function drillHoles(doc, { side, spots, spec, presetId }, cast) {
  const normal = SIDES[side];
  if (!normal) throw new Error(`"${side}" is not a side: ${SIDE_NAMES.join(", ")}.`);
  let next = doc;
  /** @type {DrillResult["added"]} */
  const added = [];
  /** @type {DrillResult["skipped"]} */
  const skipped = [];
  for (const [index, spot] of spots.entries()) {
    const hit = cast(spot, [...normal]);
    if (!hit) {
      skipped.push({ index, reason: "Nothing of the model is there." });
      continue;
    }
    if (sideOf(hit.normal) !== side) {
      skipped.push({ index, reason: `The surface there doesn't face the ${side} squarely.` });
      continue;
    }
    const point = hit.point.map(tidy);
    const taken = next.holes.find((/** @type {any} */ h) => holeAtSpot(h, point, [...normal]));
    if (taken) {
      skipped.push({ index, reason: `Hole ${taken.id} is already there.` });
      continue;
    }
    const drilled = addHole(next, { point, normal: [...normal], spec, presetId });
    next = drilled.doc;
    added.push({ id: drilled.hole.id, point });
  }
  return { doc: next, added, skipped };
}

// A cast's coordinate without the float dust of getting there (a face at
// 7 mm comes back as 7.000000000000001), and without a negative zero.
/** @param {number} n */
function tidy(n) {
  return Math.round(n * 1e6) / 1e6 || 0;
}
