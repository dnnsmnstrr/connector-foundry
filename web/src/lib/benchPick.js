// Where each Bench node's body is in world space — enough of it to hit-
// test a click on the rendered assembly ("which part did I click?") and
// to draw a selection outline. Same footing as benchLayout.js's markers:
// the assembly is one STL, so nothing in the mesh says which triangle
// belongs to which node; what CAN be known exactly is where a part's
// mating point landed and how big the part is. For a vertically mated
// catalogue part that pins its axis-aligned bounding box down without
// reproducing BOSL2's attach() rotation (up to the spin-rotated
// footprint, handled below); a catalogue part anywhere else — on a side
// face, mated by a side anchor of its own — is placed by the rotation
// model in benchOrientation.js instead. An imported part gets no box,
// which means it can't be clicked in the scene and its outline isn't
// drawn; it stays selectable from the sidebar. Pure functions; Bench.jsx
// wires state to them.
import { ROOT_ID, getNode } from "./assembly.js";
import { attachPointWorld, matingDirection, matingRise, shiftWorldXY } from "./benchLayout.js";
import { nodeWorldFrame } from "./benchOrientation.js";
import { enumerateSlots } from "./slots.js";

// Half-extents of a w×d rectangle after turning it `spin` degrees about
// its center — the axis-aligned box that contains the rotated footprint.
// Exact at multiples of 90 (the common case: axes just swap), the
// tightest AABB at any other angle.
function spunHalfExtents(hx, hy, spin) {
  const rad = (spin * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return [c * hx + s * hy, s * hx + c * hy];
}

// World-space axis-aligned box `nodeId` occupies, or null when it can't
// be placed (see the header). `rootSlotWorldPositions` and `nodeExtents`
// are Bench.jsx's — the same inputs benchLayout.js's markers use.
export function nodeWorldBox(assembly, partsById, rootSlotWorldPositions, nodeExtents, nodeId) {
  const extents = nodeExtents.get(nodeId);
  if (!extents) return null;
  const [ex, ey, ez] = extents;
  if (nodeId === ROOT_ID) {
    // Root is placed with anchor=BOTTOM and no rotation: centered on the
    // origin in x/y, bottom on z=0 (benchLayout.js's centeredToWorld()).
    return { min: [-ex / 2, -ey / 2, 0], max: [ex / 2, ey / 2, ez] };
  }
  const node = getNode(assembly, nodeId);
  const part = node && partsById.get(node.partId);
  // An imported part's anchor could be anywhere on it.
  if (!part || part.kind === "imported") return null;
  // A catalogue part attaching through its own "mount": that anchor is on
  // the part's top face, at the face center or the catalogue's
  // mount_offset — either way the part hangs off the mating point by a
  // known amount.
  // Which way the chain up to root points (benchLayout.js's
  // matingDirection()): a grandchild under a part that hangs below root's
  // "bot" hangs further down, not up into root.
  const dir =
    node.childAnchor === "mount" ? matingDirection(assembly, partsById, node.parentId, node.slotName) : null;
  const attach =
    dir === null ? null : attachPointWorld(assembly, partsById, rootSlotWorldPositions, nodeExtents, nodeId);
  // Anything else — a part on a side slot, one mated by a side anchor of
  // its own, or stacked on such a part — is placed by the rotation model
  // (benchOrientation.js): the box round its own box as it sits.
  if (!attach) return framedBox(assembly, partsById, nodeExtents, nodeId);

  // Where "mount" is on the part's own top face. BOSL2 flips the part
  // over onto the slot, then spins it; which horizontal axis the flip is
  // about decides which way an off-center mount ends up displaced, so
  // rather than replicate that, pad the footprint by the offset in both
  // directions — the box then contains the part whatever the flip did,
  // at the cost of being |offset| too generous per side for the few
  // (DeckMate) parts that have one.
  const mount = enumerateSlots(part, node.params, extents).find(
    (s) => s.name === "mount" || s.name === "mount_0_0",
  );
  const [ox, oy] = mount ? [Math.abs(mount.x), Math.abs(mount.y)] : [0, 0];
  let [hx, hy] = spunHalfExtents(ex / 2 + ox, ey / 2 + oy, node.spin ?? 0);

  // The sideways shift moves the whole part across the slot. On an
  // upward slot that's an exact world displacement (shiftWorldXY()); on
  // a downward one BOSL2's flip mirrors an axis, so pad the footprint by
  // the magnitude instead, the same bargain as the mount offset above.
  let [cx, cy] = [attach[0], attach[1]];
  const [dx, dy] = shiftWorldXY(node);
  if (dir > 0) [cx, cy] = [cx + dx, cy + dy];
  else [hx, hy] = [hx + Math.abs(dx), hy + Math.abs(dy)];

  // The part's own mating face sits a joint's flanges (plus the Offset)
  // out from the slot, along the mating direction.
  const z0 = attach[2] + dir * matingRise(assembly, partsById, node);
  const z1 = z0 + dir * ez;
  return {
    min: [cx - hx, cy - hy, Math.min(z0, z1)],
    max: [cx + hx, cy + hy, Math.max(z0, z1)],
  };
}

// The world box round a node placed by benchOrientation.js's
// nodeWorldFrame(): its own centred box's eight corners, turned and moved
// with it. Exact at quarter turns, the tightest axis-aligned box at any
// other angle. null where that model can't place the node either.
function framedBox(assembly, partsById, nodeExtents, nodeId) {
  const frame = nodeWorldFrame(assembly, partsById, nodeExtents, nodeId);
  const extents = nodeExtents.get(nodeId);
  if (!frame || !extents) return null;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const sx of [-0.5, 0.5])
    for (const sy of [-0.5, 0.5])
      for (const sz of [-0.5, 0.5]) {
        const local = [sx * extents[0], sy * extents[1], sz * extents[2]];
        for (let i = 0; i < 3; i++) {
          const row = frame.rotation[i];
          // Float dust off a quarter turn (cos 90° is 6e-17) would make
          // the box a hair too small for a click on its own surface; the
          // `|| 0` turns the -0 rounding leaves into 0.
          const v =
            Math.round((frame.centre[i] + row[0] * local[0] + row[1] * local[1] + row[2] * local[2]) * 1e6) /
              1e6 || 0;
          min[i] = Math.min(min[i], v);
          max[i] = Math.max(max[i], v);
        }
      }
  return { min, max };
}

// A box per node that has one: Map(nodeId -> { min, max }), root included.
export function nodeWorldBoxes({ assembly, partsById, rootSlotWorldPositions, nodeExtents }) {
  const boxes = new Map();
  if (!assembly) return boxes;
  for (const id of [ROOT_ID, ...assembly.nodes.map((n) => n.id)]) {
    const box = nodeWorldBox(assembly, partsById, rootSlotWorldPositions, nodeExtents, id);
    if (box) boxes.set(id, box);
  }
  return boxes;
}

// A click on the rendered mesh lands ON a surface, so the point is
// exactly on the boundary of the box it belongs to — hence the slack.
// Mesh bounding boxes carry float noise too (see slots.js's FIT_SLACK_MM).
const PICK_SLACK_MM = 0.05;

function boxContains({ min, max }, [x, y, z]) {
  return (
    x >= min[0] - PICK_SLACK_MM &&
    x <= max[0] + PICK_SLACK_MM &&
    y >= min[1] - PICK_SLACK_MM &&
    y <= max[1] + PICK_SLACK_MM &&
    z >= min[2] - PICK_SLACK_MM &&
    z <= max[2] + PICK_SLACK_MM
  );
}

function boxVolume({ min, max }) {
  return (max[0] - min[0]) * (max[1] - min[1]) * (max[2] - min[2]);
}

// The node whose box contains `point` (a world position on the rendered
// mesh), or null. Where boxes overlap — a child's underside sits exactly
// on its parent's top, and a small part's box lies entirely within a
// big base's at the seam — the smallest box wins, so a click on the
// thing sitting on top selects the thing sitting on top.
export function pickNodeAt(boxes, point) {
  let best = null;
  let bestVolume = Infinity;
  for (const [id, box] of boxes) {
    if (!boxContains(box, point)) continue;
    const volume = boxVolume(box);
    if (volume < bestVolume) {
      best = id;
      bestVolume = volume;
    }
  }
  return best;
}

// Where the scene's floating rotate controls hang: the top center of the
// node's box (so they sit above the part, not on it).
export function boxTopCenter({ min, max }) {
  return [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, max[2]];
}
