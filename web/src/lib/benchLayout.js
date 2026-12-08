// Where things are in the Bench scene: which slots a node still offers,
// and the world position of each clickable marker. Pure functions over
// the assembly tree (assembly.js), the parts map, and each node's own
// standalone extents — no React, no three.js — so Bench.jsx only wires
// state to them.
import {
  ROOT_ID,
  getNode,
  hasScrewPattern,
  hasShift,
  normalizeShift,
  occupiedSlotNames,
} from "./assembly.js";
import { enumerateSlots } from "./slots.js";

// A node's sideways shift (assembly.js's `shift`, in the slot's own x/y
// as turned by the node's spin — see shiftArg() there) as a world x/y
// displacement, for a node mated on an upward-facing slot: the slot's
// axes are then world x/y, and the spin is a plain turn about world z.
// Exact for root's top grid and an upward "bot" stack (see
// matingDirection()); on a downward slot BOSL2's flip would mirror one
// axis, so callers that handle those pad by the magnitude, or give up.
export function shiftWorldXY(node) {
  const [sx, sy] = normalizeShift(node.shift);
  const rad = ((node.spin ?? 0) * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [c * sx - s * sy, s * sx + c * sy];
}

// What a joint puts between the two parts, along the mating direction —
// lib/joints.scad's flange thicknesses (JOINT_FLANGE_T, and
// JOINT_PIN_FLANGE_T = BITBEAM_UNIT for a pin joint's two flanges).
// Verified against a native render: a bolted child's own body starts
// exactly 2 × 4mm above the slot it's bolted to.
const JOINT_FLANGE_T = 4;
const JOINT_PIN_FLANGE_T = 8;
const CENTER_MARKER_RADIUS = 3.2;
const CENTER_SLOT_TOLERANCE_MM = 1e-6;

function jointRise(node, parentPart, childPart) {
  switch (node.joint) {
    case "bolted":
    case "snap":
      return 2 * JOINT_FLANGE_T;
    case "pin":
      return 2 * JOINT_PIN_FLANGE_T;
    case "screwed":
      // One generated flange unless both sides carry the hole pattern
      // (see assembly.js's emitScrewedChild()).
      return hasScrewPattern(parentPart) && hasScrewPattern(childPart) ? 0 : JOINT_FLANGE_T;
    default:
      return 0;
  }
}

// How far along the mating direction `node`'s own mating face sits from
// the parent slot it's attached to: the joint's flanges, plus the Bench's
// Offset (negative sinks in, so it simply adds — see assembly.js's
// overlapArg()). Zero for a flush fused part.
export function matingRise(assembly, partsById, node) {
  const parentPart = partsById.get(getNode(assembly, node.parentId).partId);
  const childPart = partsById.get(node.partId);
  return jointRise(node, parentPart, childPart) + (node.overlap ?? 0);
}

// The one further anchor a catalogue part offers for stacking once
// attached. Deliberately narrower than the part's full anchor set: see
// exposedTopWorldPosition() for why "bot" is the one whose 3D position
// can be placed without reproducing BOSL2's attach() rotation.
export const STACK_ANCHOR = "bot";

// A marker's id names the node it belongs to and the slot it stands on,
// so one click handler resolves a click on root's marker and on any
// depth of child's the same way.
const MARKER_ID_SEPARATOR = "::";

export function markerId(parentId, slotName) {
  return `${parentId}${MARKER_ID_SEPARATOR}${slotName}`;
}

export function parseMarkerId(id) {
  const at = id.indexOf(MARKER_ID_SEPARATOR);
  return { parentId: id.slice(0, at), slotName: id.slice(at + MARKER_ID_SEPARATOR.length) };
}

// A named-anchor position is always expressed relative to the part's
// own centered local origin (BOSL2's attachable() convention — every
// module in this repo follows it, generated imported-part wrappers
// included). Rendered as a root with the default anchor=BOTTOM, the
// whole part additionally shifts up by half its height so its bottom
// lands on world z=0 — so a centered-frame anchor position converts to
// a world marker position by adding height/2 on Z only.
export function centeredToWorld([x, y, z], extents) {
  return [x, y, z + extents[2] / 2];
}

// Root's slots as { name, point } in root's centered local frame — a
// catalogue part's enumerated grid, faces and side slots, or an imported
// part's user-placed anchors. One marked `unlisted` (slots.js) is there
// to place a part a saved bench has on it, not to be offered.
export function rootSlots(rootPart, rootParams, rootExtents) {
  if (!rootPart || !rootExtents) return [];
  if (rootPart.kind === "imported") {
    return rootPart.anchors.map((a) => ({ name: a.name, point: a.point }));
  }
  return enumerateSlots(rootPart, rootParams, rootExtents).map((s) => ({
    name: s.name,
    point: [s.x, s.y, s.z],
    ...(s.unlisted ? { unlisted: true } : {}),
  }));
}

// Perpendicular offsets closer than this count as "straight ahead" —
// float dust in slot coordinates (i * pitch) must not decide a tie.
const DIRECTION_TIE_MM = 1e-6;

// The slot an arrow key moves a part to: among `slots` (root's, as
// { name, point } — see rootSlots()), the one lying in direction
// `[dx, dy]` (root's own x/y frame) from the slot named `from`. Only
// slots named in `open` are candidates; `from` is there for its position
// alone. "In that direction" means further along the axis than sideways
// — a 90° cone — and of those, the straightest-ahead wins (the next slot
// along the same row of a grid, skipping taken ones), nearest first when
// several are equally straight. Null when nothing lies that way.
export function slotInDirection(slots, from, open, [dx, dy]) {
  const origin = slots.find((s) => s.name === from);
  if (!origin) return null;
  let best = null;
  for (const slot of slots) {
    if (slot.name === from || !open.has(slot.name)) continue;
    const rx = slot.point[0] - origin.point[0];
    const ry = slot.point[1] - origin.point[1];
    const along = rx * dx + ry * dy;
    const perp = Math.abs(rx * dy - ry * dx);
    if (along <= DIRECTION_TIE_MM || perp > along + DIRECTION_TIE_MM) continue;
    if (
      !best ||
      perp < best.perp - DIRECTION_TIE_MM ||
      (Math.abs(perp - best.perp) <= DIRECTION_TIE_MM && along < best.along)
    ) {
      best = { name: slot.name, along, perp };
    }
  }
  return best?.name ?? null;
}

// Whether `nodeId` currently has its "bot" anchor open for stacking —
// catalogue parts only, for now: imported parts still use
// slotsForNode()'s general button UI, since their anchors are arbitrary
// user-placed points, not a predictable "straight up from here" one.
export function stackSlotFor(assembly, partsById, nodeId) {
  const node = getNode(assembly, nodeId);
  const part = node && partsById.get(node.partId);
  if (!node || !part || part.kind === "imported") return null;
  if (!part.anchors?.includes(STACK_ANCHOR)) return null;
  if (occupiedSlotNames(assembly, nodeId).has(STACK_ANCHOR)) return null;
  return STACK_ANCHOR;
}

// Mating surface available around `slotName` on `parentId`, as [x, y] mm
// of the parent's own footprint: the parent's extent on each axis minus
// twice the slot's offset from center — the largest footprint that can
// sit centered on that slot without overhanging the parent. At the
// center slot that is the whole part (a single Gridfinity base fits a
// 5x5 BitBeam plate); at an off-center slot it shrinks accordingly, so
// a plate attached at a corner slot doesn't hang over the edge. Only
// meaningful for a slot whose mating direction is vertical — a top-grid
// "mount*" or the "bot" anchor of a catalogue part, or an imported
// anchor whose normal is (near) ±Z; a side face returns null and the
// child keeps its defaults. Used by slots.js's fitGridCounts().
export function slotFootprint(assembly, partsById, nodeExtents, parentId, slotName) {
  const node = getNode(assembly, parentId);
  const part = node && partsById.get(node.partId);
  const extents = nodeExtents.get(parentId);
  if (!part || !extents) return null;
  let point;
  if (part.kind === "imported") {
    const anchor = part.anchors.find((a) => a.name === slotName);
    if (!anchor || Math.abs(anchor.normal[2]) < 0.9) return null;
    point = anchor.point;
  } else {
    if (slotName !== STACK_ANCHOR && !slotName.startsWith("mount")) return null;
    const slot = enumerateSlots(part, node.params, extents).find((s) => s.name === slotName);
    if (!slot) return null;
    point = [slot.x, slot.y];
  }
  return [Math.max(0, extents[0] - 2 * Math.abs(point[0])), Math.max(0, extents[1] - 2 * Math.abs(point[1]))];
}

// Which way a child mated onto `slotName` of `parentId` points in world
// space, when that direction is vertical: +1 for a slot facing up (root's
// top grid, an imported root anchor whose normal is +Z, or the exposed
// "bot" of a part that itself points up), -1 for one facing down (root's
// own "bot", a -Z imported anchor, or the "bot" of a part hanging
// underneath something). null for anything sideways or unknown — and a
// part on a side slot lies on its side, so its own "bot" is sideways too:
// the direction is inherited down the chain, which is why every
// stack marker and pick box above root asks this first rather than
// assuming up.
export function matingDirection(assembly, partsById, parentId, slotName) {
  const parent = getNode(assembly, parentId);
  const parentPart = parent && partsById.get(parent.partId);
  if (!parentPart) return null;
  if (parentId !== ROOT_ID) {
    // Deeper than root, the only slot whose direction is known is the
    // exposed "bot" of a catalogue part that attached through its own
    // "mount" — "bot" sits straight behind it (see
    // exposedTopWorldPosition()), so it faces wherever the part does.
    if (parentPart.kind === "imported" || slotName !== STACK_ANCHOR || parent.childAnchor !== "mount") {
      return null;
    }
    return matingDirection(assembly, partsById, parent.parentId, parent.slotName);
  }
  if (parentPart.kind === "imported") {
    const anchor = parentPart.anchors.find((a) => a.name === slotName);
    if (!anchor || Math.abs(anchor.normal[2]) < 0.9) return null;
    return anchor.normal[2] > 0 ? 1 : -1;
  }
  if (slotName.startsWith("mount")) return 1;
  if (slotName === STACK_ANCHOR) return -1;
  return null;
}

// World position of the point where `nodeId` itself touches its own
// parent. For a root child this is just a lookup in `rootSlotWorldPositions`
// (root's own slots are already computed in the part's local frame and
// converted once). For anything deeper, it's the parent's own exposed
// "bot" point (see exposedTopWorldPosition) — which only has a stable
// meaning if this node actually attached through that exact anchor, so
// this bails to null rather than guess for anything else (an imported
// parent, or — currently unreachable via the UI, but defensive — a
// catalogue node attached through some other anchor).
export function attachPointWorld(assembly, partsById, rootSlotWorldPositions, nodeExtents, nodeId) {
  const node = getNode(assembly, nodeId);
  if (node.parentId === ROOT_ID) return rootSlotWorldPositions.get(node.slotName) ?? null;
  const parentPart = partsById.get(getNode(assembly, node.parentId).partId);
  if (parentPart.kind === "imported" || node.slotName !== STACK_ANCHOR) return null;
  return exposedTopWorldPosition(assembly, partsById, rootSlotWorldPositions, nodeExtents, node.parentId);
}

// World position of `nodeId`'s own "bot" anchor, i.e. where a further
// part could stack on top of it. `bot` sits directly opposite "mount"
// on the same vertical line (same local x/y — at the face center, or at
// the catalogue's `mount_offset` for both; tests/test_anchors.py holds
// every part to that). Every catalogue part attaches via its own "mount"
// (attachChild() never overrides childAnchor), and BOSL2's attach()
// flips the child 180° about a horizontal axis so mount ends up touching
// the parent. For a point on the axis of that rotation through the
// anchor, which horizontal axis BOSL2 picked doesn't matter: any 180°
// turn sends (0,0,h) to (0,0,-h) relative to the anchor, full stop. So
// "bot" ends up exactly `extents.z` above wherever "mount" landed, with
// x/y unchanged — no need to replicate BOSL2's actual rotation to place
// this marker correctly. That holds for a part mated on an upward slot;
// one hanging under a downward slot ("bot" under "bot") has its own "bot"
// the same distance BELOW, and one on a side slot (root's "xpos") lies
// on its side, so its "bot" faces sideways and gets no marker at all —
// matingDirection() decides which, for the whole chain up to root. That equivalence breaks for an anchor NOT on
// mount's vertical (a plate's "xpos", "ypos", etc.), where the axis
// matters; those stay text-only in the sidebar for now rather than risk
// a wrong 3D position. (For the record, BOSL2's flip is about Y — see
// lib/constants.scad's DeckMate section — which is what lets an
// x-symmetric hole pattern survive a chain; this code just doesn't need
// to rely on it.) A spin about that same vertical (the node's `spin`)
// leaves the point alone too, for the same reason. What does move it is
// anything the joint puts between the parts, and the Offset — hence
// matingRise() — and, sideways, the node's own shift (shiftWorldXY()),
// which slides the whole part, "bot" included, across the slot. On a
// downward slot the shift's direction depends on the flip, so a shifted
// part hanging underneath gets no marker rather than a misplaced one.
export function exposedTopWorldPosition(assembly, partsById, rootSlotWorldPositions, nodeExtents, nodeId) {
  const node = getNode(assembly, nodeId);
  const part = node && partsById.get(node.partId);
  if (!node || nodeId === ROOT_ID || !part || part.kind === "imported" || node.childAnchor !== "mount") {
    return null;
  }
  const dir = matingDirection(assembly, partsById, node.parentId, node.slotName);
  if (dir === null || (dir < 0 && hasShift(node))) return null;
  const attachPoint = attachPointWorld(assembly, partsById, rootSlotWorldPositions, nodeExtents, nodeId);
  const extents = nodeExtents.get(nodeId);
  if (!attachPoint || !extents) return null;
  const rise = matingRise(assembly, partsById, node);
  const [dx, dy] = dir > 0 ? shiftWorldXY(node) : [0, 0];
  return [attachPoint[0] + dx, attachPoint[1] + dy, attachPoint[2] + dir * (rise + extents[2])];
}

// A non-root node's open slots for the sidebar's "+ Attach" buttons —
// now only reached for an imported part (a catalogue part's one
// possible further slot, "bot", gets a real 3D marker instead; see
// stackSlotFor() and sceneMarkers()).
export function slotsForNode(assembly, partsById, nodeExtents, nodeId) {
  const node = getNode(assembly, nodeId);
  const part = node && partsById.get(node.partId);
  const extents = nodeExtents.get(nodeId);
  if (!node || !part || !extents) return [];
  const all =
    part.kind === "imported"
      ? part.anchors.map((a) => ({ name: a.name }))
      : enumerateSlots(part, node.params, extents);
  // A slot with a grandchild attached is occupied; so, for a non-root
  // node, is the anchor it used to attach to ITS OWN parent
  // (childAnchor) — that face is already touching the parent, it can't
  // also host something else.
  const occupied = occupiedSlotNames(assembly, nodeId);
  if (nodeId !== ROOT_ID) occupied.add(node.childAnchor);
  return all.filter((s) => !occupied.has(s.name) && !s.unlisted);
}

// Every clickable marker in the scene: root's own open slots, plus one
// more per stacked node that still has its "bot" anchor open.
export function sceneMarkers({
  assembly,
  partsById,
  openRootSlots,
  rootExtents,
  rootSlotWorldPositions,
  nodeExtents,
}) {
  if (!assembly || !rootExtents) return [];
  // On an odd grid, gently emphasize the slot at the root part's centre.
  // Requiring one unique (0, 0) slot avoids arbitrarily favouring a corner
  // when an even grid has several equally central slots.
  const centeredSlots =
    openRootSlots.length > 1
      ? openRootSlots.filter((s) => Math.hypot(s.point[0], s.point[1]) <= CENTER_SLOT_TOLERANCE_MM)
      : [];
  const centeredSlotName = centeredSlots.length === 1 ? centeredSlots[0].name : null;
  const markers = openRootSlots.map((s) => {
    const [x, y, z] = centeredToWorld(s.point, rootExtents);
    return {
      id: markerId(ROOT_ID, s.name),
      x,
      y,
      z,
      ...(s.name === centeredSlotName ? { radius: CENTER_MARKER_RADIUS } : {}),
    };
  });
  for (const node of assembly.nodes) {
    if (!stackSlotFor(assembly, partsById, node.id)) continue;
    const pos = exposedTopWorldPosition(assembly, partsById, rootSlotWorldPositions, nodeExtents, node.id);
    if (pos) markers.push({ id: markerId(node.id, STACK_ANCHOR), x: pos[0], y: pos[1], z: pos[2] });
  }
  return markers;
}
