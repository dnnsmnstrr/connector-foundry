// The Bench's Measure mode, as numbers: where a click on a face lands
// once it has snapped, which open slot a point on that face can be
// reached from (and by what shift), and how far a part's sides are from
// the sides of the part it sits on. Pure: Bench.jsx keeps the state and
// hands the lines and labels to the viewer.
//
// A part is always attached to a named slot (assembly.js), so "exactly
// here" is a slot plus a shift across it: the pin a click drops is the
// nearest open slot on the clicked face, with the offset from that slot
// to the clicked point, in the slot's own frame. The shift a part then
// gets is that offset turned back by the part's spin, because a shift
// turns with the part (benchOrientation.js's slotWorldFrame()).
//
// The face under the pointer comes from the rendered mesh, as in Holes
// (snapCandidates.js's analyzeFace()): its outline is the assembly's, so
// a distance to an edge is a distance to what will print, a part already
// standing on the face included. Which part the face belongs to is not
// in the mesh; the slots say, by lying in its plane and facing its way.
import { parseMarkerId } from "./benchLayout.js";
import { slotWorldFrame } from "./benchOrientation.js";
import { MEASURE_COLOR, MEASURE_LIFT_MM } from "./holesOverlay.js";
import { gridPoint, nearestCandidate, nearestGuide, planePoint } from "./snapCandidates.js";

// The pin's marker id: no slot marker's (benchLayout.js's markerId()
// always has a separator and a node id in front of it).
export const PIN_MARKER_ID = "measure:pin";

// How far off a face's plane a slot may be, and how far its direction
// may turn from the face's normal, to count as a slot of that face. The
// plane's slack is benchPick.js's for a click on a box: a mesh carries
// float noise, a slot's formula none.
const ON_FACE_MM = 0.05;
const SAME_WAY_DOT = 0.999;
// A measured length under this is none: a part flush with an edge.
const FLUSH_MM = 0.05;

/** @param {number} v */
const clean = (v) => Math.round(v * 1e4) / 1e4 || 0;

/** @param {number[]} a @param {number[]} b */
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Where a click or the pointer at `hit` lands on `face`: on the nearest
 * snap point within `reach`, else on the nearest guide line, else on the
 * face's grid (`grid` mm from its centre; 0 is Off). With Shift held,
 * exactly where it is. The same order as a slot placed on an imported
 * model (components/bench/ImportFlow.jsx).
 * @param {any} face analyzeFace()'s record
 * @param {{ point: number[], shiftKey?: boolean }} hit
 * @param {number} reach mm
 * @param {number} grid mm
 * @returns {{ point: number[], snapId: string | null, linePoint: number[] | null }}
 */
export function snappedOnFace(face, hit, reach, grid) {
  if (hit.shiftKey) return { point: planePoint(face, hit.point), snapId: null, linePoint: null };
  const candidate = nearestCandidate(face, hit.point, reach);
  if (candidate) return { point: candidate.point, snapId: candidate.id, linePoint: null };
  const line = nearestGuide(face, hit.point, reach, grid);
  if (line) return { point: line.point, snapId: null, linePoint: line.point };
  return { point: gridPoint(face, hit.point, grid), snapId: null, linePoint: null };
}

/**
 * The open slot a part attached exactly at `point` hangs on: among the
 * scene's slot markers (benchLayout.js's sceneMarkers(): what the Bench
 * offers to attach to), those lying in the plane through `point` that
 * faces `normal`, on a part whose box holds the point; the nearest wins.
 * `at` is the offset from that slot to the point, along the slot's own x
 * and y (the shift a part with no spin would need). null when the face
 * has no open slot.
 * @param {object} args
 * @param {any} args.assembly
 * @param {Map<string, any>} args.partsById
 * @param {{ id: string, x: number, y: number, z: number }[]} args.markers
 * @param {Map<string, { min: number[], max: number[] }>} args.boxes benchPick.js's nodeWorldBoxes()
 * @param {number[]} args.point
 * @param {number[]} args.normal
 * @returns {{ parentId: string, slotName: string, at: number[] } | null}
 */
export function pinTarget({ assembly, partsById, markers, boxes, point, normal }) {
  let best = null;
  let bestDistance = Infinity;
  for (const marker of markers) {
    const { parentId, slotName } = parseMarkerId(marker.id);
    const frame = slotWorldFrame(assembly, partsById, parentId, slotName);
    if (!frame) continue;
    const column = (/** @type {number} */ j) => frame.map((/** @type {number[]} */ row) => row[j]);
    if (dot(column(2), normal) < SAME_WAY_DOT) continue;
    const offset = [point[0] - marker.x, point[1] - marker.y, point[2] - marker.z];
    if (Math.abs(dot(offset, normal)) > ON_FACE_MM) continue;
    // Two parts side by side can share a plane: the point is on the one
    // whose box it is in. A part with no box (benchPick.js) is not ruled
    // out by it.
    const box = boxes.get(parentId);
    if (box && !holds(box, point)) continue;
    const distance = Math.hypot(...offset);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = { parentId, slotName, at: [clean(dot(offset, column(0))), clean(dot(offset, column(1)))] };
    }
  }
  return best;
}

/** @param {{ min: number[], max: number[] }} box @param {number[]} point */
function holds(box, point) {
  return point.every((v, i) => v >= box.min[i] - ON_FACE_MM && v <= box.max[i] + ON_FACE_MM);
}

/**
 * The shift that puts a part attached with `spin` degrees on a pin's
 * point: the pin's offset in the slot's own frame, turned back by the
 * spin the shift's axes turn with.
 * @param {number[]} at pinTarget()'s offset
 * @param {number} [spin] degrees
 * @returns {number[]}
 */
export function pinnedShift([x, y], spin = 0) {
  const rad = (spin * Math.PI) / 180;
  const [c, s] = [Math.cos(rad), Math.sin(rad)];
  return [clean(x * c + y * s), clean(-x * s + y * c)];
}

/**
 * How far each side of a part is from the same side of the part it sits
 * on, across the face it is attached to: a line from the part's outline
 * to its parent's on each of the four sides, labelled with the distance
 * ("flush" where they meet, "… over" where the part sticks out past its
 * parent). The outlines are the two parts' boxes (benchPick.js), which
 * is their real edges for parts at a quarter turn and the box around
 * them at any other angle.
 * @param {{ min: number[], max: number[] }} box the part's
 * @param {{ min: number[], max: number[] }} parentBox
 * @param {number[]} normal the slot's outward direction, in world space
 * @returns {{ guides: { a: number[], b: number[], color: number, dashed: boolean }[],
 *   labels: { id: string, point: number[], text: string }[] }}
 */
export function boxClearances(box, parentBox, normal) {
  /** @type {{ a: number[], b: number[], color: number, dashed: boolean }[]} */
  const guides = [];
  /** @type {{ id: string, point: number[], text: string }[]} */
  const labels = [];
  // The axis the two are stacked along: the lines run across the other
  // two, on the face between the parts, a hair off it so they show.
  const n = [0, 1, 2].reduce((a, b) => (Math.abs(normal[b]) > Math.abs(normal[a]) ? b : a));
  const out = Math.sign(normal[n]) || 1;
  const plane = (out > 0 ? box.min[n] : box.max[n]) + out * MEASURE_LIFT_MM;
  const across = [0, 1, 2].filter((i) => i !== n);
  for (const k of across) {
    const j = across.find((i) => i !== k) ?? k;
    // Along the other axis: the middle of the part, kept on the parent
    // where the part hangs over its side.
    const middle = Math.min(Math.max((box.min[j] + box.max[j]) / 2, parentBox.min[j]), parentBox.max[j]);
    for (const side of /** @type {const} */ (["min", "max"])) {
      const from = box[side][k];
      const to = parentBox[side][k];
      const gap = side === "min" ? from - to : to - from;
      const at = (/** @type {number} */ v) => {
        const p = [0, 0, 0];
        p[n] = plane;
        p[j] = middle;
        p[k] = v;
        return p;
      };
      const flush = Math.abs(gap) < FLUSH_MM;
      if (!flush) guides.push({ a: at(from), b: at(to), color: MEASURE_COLOR, dashed: gap < 0 });
      labels.push({
        id: `clear:${"xyz"[k]}:${side}`,
        point: at(flush ? from : (from + to) / 2),
        text: flush ? "flush" : gap < 0 ? `${(-gap).toFixed(1)} mm over` : `${gap.toFixed(1)} mm`,
      });
    }
  }
  return { guides, labels };
}
