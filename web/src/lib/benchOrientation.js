// Which way a Bench part ends up facing: the rotation BOSL2's attach()
// gives a child, chained from the root, so the Bench can pick a starting
// spin — "attach this openConnect head to the side of a box with its
// slide direction pointing up" — without the user having to turn it.
//
// The model (vendor/BOSL2/attachments.scad, attach() and
// _attach_transform()): a child attached through an anchor pointing UP
// (every catalogue part's "mount") onto a parent anchor pointing `d` is
//
//     R(UP -> d) · Rz(spin) · Ry(180)
//
// in the parent's frame — the half turn about Y puts its mount face
// down on the parent, the spin turns it on the slot, and the from-to
// rotation stands it on the slot's direction. (attach() actually spins
// about `d` after orienting, which is the same thing.) R(UP -> d) is
// BOSL2's affine3d_rot_from_to(), mirrored below to the case: a turn
// about UP×d, and for d = DOWN — where that axis is undefined — about
// +Y, as BOSL2's vector_axis() picks. The root's frame is the world's.
//
// A child attached through another of its anchors — a BitBeam beam mated
// by a side slot ("yneg", pointing `a` in its own frame) — gets one
// more turn first, the one that stands that anchor up:
//
//     R(UP -> d) · Rz(spin) · Ry(180) · R(a -> UP)
//
// (_attach_transform()'s `rot(from=anch[2], to=UP)`; every named anchor
// here has an anchor spin of 0). For a = UP that last turn is none.
//
// Verified 2026-10-06 against native renders of Bench-generated
// sources: the head on all four side faces of a plate at two spins, and
// on the side of a plate stacked (so flipped) onto another, at two
// spins of each; and 2026-12-07 for parts mated by a side anchor (a beam
// on every side of a plate and of a beam, on its "ypos" and "yneg"
// rows, spun and shifted) — see web/tests/unit/bench-orientation.test.js.
import { ROOT_ID, getNode, normalizeShift } from "./assembly.js";
import { matingRise } from "./benchLayout.js";
import { enumerateSlots, mountOffset } from "./slots.js";

const UP = [0, 0, 1];

// A slot's outward direction in its own part's frame: a catalogue
// part's named faces ("mount…" up, "bot" down, "xpos…" and friends —
// slots.js's names, a single side hole's "xpos_<i>" included), or an imported
// part's anchor normal. null when it can't be told.
export function slotDirection(part, slotName) {
  if (!part) return null;
  if (part.kind === "imported") {
    const anchor = part.anchors?.find((a) => a.name === slotName);
    return anchor?.normal ? unit(anchor.normal) : null;
  }
  if (slotName.startsWith("mount")) return [0, 0, 1];
  if (slotName === "bot") return [0, 0, -1];
  const face = slotName.split("_")[0];
  return { xpos: [1, 0, 0], xneg: [-1, 0, 0], ypos: [0, 1, 0], yneg: [0, -1, 0] }[face] ?? null;
}

// Whether a slot faces sideways in its own part's frame: a beam's side
// slot, a plate's "xpos", an imported part's anchor on a wall of it. What the
// Bench mates a part with side slots of its own side to side on
// (slots.js's sideMountAnchor()).
export function isSideSlot(part, slotName) {
  const dir = slotDirection(part, slotName);
  return !!dir && Math.abs(dir[2]) < 0.5;
}

// The 3x3 rotation a child gets on a slot facing `dir` (parent frame),
// with `spin` degrees, attached through an anchor of its own that points
// `anchorDir` in its frame — up, for "mount".
export function childRotation(dir, spin = 0, anchorDir = UP) {
  return mul(mul(mul(fromTo(UP, dir), rotZ(spin)), rotY(180)), fromTo(anchorDir, UP));
}

// The slot frame a child's shift is in (assembly.js's shiftArg()): the
// slot's own axes turned by the child's spin, in the parent's frame.
function slotFrame(dir, spin = 0) {
  return mul(fromTo(UP, dir), rotZ(spin));
}

// Which way the anchor a node is attached through points in the node's
// own frame, or null where that isn't known: an imported part's picked
// face (its normal is anywhere, and the model is only checked for the
// catalogue's named faces).
function anchorDirection(part, node) {
  if (!part || part.kind === "imported") return null;
  return slotDirection(part, node.childAnchor ?? "mount");
}

// `nodeId`'s rotation in world space, or null where the chain passes
// through something this model doesn't cover: an imported part (attached
// by a face the user picked), or a slot or anchor whose direction is
// unknown.
export function nodeWorldRotation(assembly, partsById, nodeId) {
  if (nodeId === ROOT_ID) return identity();
  const node = getNode(assembly, nodeId);
  if (!node) return null;
  const anchorDir = anchorDirection(partsById.get(node.partId), node);
  if (!anchorDir) return null;
  const parentRotation = nodeWorldRotation(assembly, partsById, node.parentId);
  if (!parentRotation) return null;
  const parent = getNode(assembly, node.parentId);
  const dir = slotDirection(partsById.get(parent?.partId), node.slotName);
  if (!dir) return null;
  return mul(parentRotation, childRotation(dir, node.spin ?? 0, anchorDir));
}

// Where the anchor `nodeId` is attached through is in world space, with
// the node's rotation: { rotation, anchor }, or null where
// nodeWorldRotation() is, or where a slot's or the root's position can't
// be told (extents not measured yet). The chain, from what attach() and
// assembly.js's shiftArg() emit: the parent's slot point (its frame) is
// where the child's slot frame — R(UP -> d) · Rz(spin), the child's
// rotation before its own turns — starts; the joint's flanges and the
// Offset (benchLayout.js's matingRise()) push it out along d, the shift
// slides it across in that frame, and the child's anchor lands there.
// The root's "anchor" is its "mount".
export function nodeWorldAnchor(assembly, partsById, nodeExtents, nodeId) {
  if (nodeId === ROOT_ID) {
    const extents = nodeExtents.get(ROOT_ID);
    // The root is placed anchor=BOTTOM: its "mount" (top face centre,
    // mount offset aside) is a whole height up.
    return extents ? { rotation: identity(), anchor: [0, 0, extents[2]] } : null;
  }
  const node = getNode(assembly, nodeId);
  const rotation = node && nodeWorldRotation(assembly, partsById, nodeId);
  const pivot = rotation && nodeSpinAxis(assembly, partsById, nodeExtents, nodeId);
  if (!pivot) return null;
  const [sx, sy] = normalizeShift(node.shift);
  const shift = apply(pivot.frame, [sx, sy, 0]);
  return { rotation, anchor: pivot.center.map((v, i) => v + shift[i]) };
}

// Where `nodeId`'s own "mount" anchor is in world space, with the node's
// rotation: { rotation, mount } — nodeWorldAnchor() for a node attached
// through "mount", which is what the resize handles' frame is built on
// (benchResize.js's attachedFrame()); null for one attached through
// another anchor.
export function nodeWorldMount(assembly, partsById, nodeExtents, nodeId) {
  if (nodeId !== ROOT_ID && (getNode(assembly, nodeId)?.childAnchor ?? "mount") !== "mount") return null;
  const placed = nodeWorldAnchor(assembly, partsById, nodeExtents, nodeId);
  return placed && { rotation: placed.rotation, mount: placed.anchor };
}

// The slot frame an attached node's shift is in, in world space: a 3x3
// whose columns are the shift's x and y and the slot's outward direction.
// Needs no sizes, only the chain's rotations. null for the root and
// where nodeWorldRotation() can't follow the chain up from the node's
// parent, or the slot's direction is unknown.
export function nodeSlotFrame(assembly, partsById, nodeId) {
  const node = nodeId === ROOT_ID ? null : getNode(assembly, nodeId);
  return node ? slotWorldFrame(assembly, partsById, node.parentId, node.slotName, node.spin ?? 0) : null;
}

// The frame of `slotName` on `nodeId` in world space, as a part attached
// there with `spin` has it: columns x, y (what a shift runs along) and
// the slot's outward direction. With no spin it is the slot's own frame,
// which the Bench's Measure pin is laid out in (benchMeasure.js). null
// where nodeWorldRotation() is, or the slot's direction is unknown.
export function slotWorldFrame(assembly, partsById, nodeId, slotName, spin = 0) {
  const node = getNode(assembly, nodeId);
  const rotation = node && nodeWorldRotation(assembly, partsById, nodeId);
  const dir = rotation && slotDirection(partsById.get(node.partId), slotName);
  return dir ? mul(rotation, slotFrame(dir, spin)) : null;
}

// Strips float tails off a shift (0.1 · 3 = 0.30000000000000004), and
// the -0 a rounding leaves.
const cleanMm = (v) => Math.round(v * 1e6) / 1e6 || 0;

// The shift an arrow key leaves an attached node with: `step` mm further
// in direction `[dx, dy]` (→ is [1, 0], ↑ [0, 1]) as the scene shows it,
// whichever way the slot and the node's own spin have turned the shift's
// axes. On a slot that faces up or down that is world x and y — with the
// Home view, → rightwards and ↑ away, as the same keys step a part
// between slots (benchLayout.js's slotInDirection()). On one that faces
// sideways, ↑ is up and → is to the right looking at that face from
// outside. Where the frame can't be told (a part on an imported one's
// face), the keys move it along the shift's own axes, as its two fields
// do. null for the root, which sits on nothing.
export function nudgedShift(assembly, partsById, nodeId, [dx, dy], step) {
  const node = nodeId === ROOT_ID ? null : getNode(assembly, nodeId);
  if (!node) return null;
  const [sx, sy] = normalizeShift(node.shift);
  const frame = nodeSlotFrame(assembly, partsById, nodeId);
  if (!frame) return [cleanMm(sx + dx * step), cleanMm(sy + dy * step)];
  const column = (j) => frame.map((row) => row[j]);
  const [ex, ey, normal] = [column(0), column(1), column(2)];
  const level = Math.abs(normal[2]) > Math.SQRT1_2;
  const right = level ? [1, 0, 0] : unit(cross(UP, normal));
  const up = level ? [0, 1, 0] : UP;
  const wanted = [0, 1, 2].map((i) => dx * right[i] + dy * up[i]);
  // Onto the mating face (a slot on a part turned off the quarter turns
  // is tilted), and back to a whole step along it.
  const off = dot(wanted, normal);
  const across = unit(wanted.map((v, i) => v - off * normal[i]));
  return [cleanMm(sx + dot(across, ex) * step), cleanMm(sy + dot(across, ey) * step)];
}

// The line an attached node's spin turns it about, in world space:
// { center, axis, frame }, `axis` the slot's outward direction and
// `center` the slot's point pushed out along it by the joint's flanges
// and the Offset — on the part's mating face, where its anchor lands
// before the shift slides it across (the shift turns with the spin, so
// the part orbits this line). `frame` is the slot frame in world space,
// whose x and y the shift runs along (its columns) and whose z is the
// axis. null for the root, which has no spin, and where
// nodeWorldAnchor() is.
export function nodeSpinAxis(assembly, partsById, nodeExtents, nodeId) {
  if (nodeId === ROOT_ID) return null;
  const node = getNode(assembly, nodeId);
  if (!node || !nodeWorldRotation(assembly, partsById, nodeId)) return null;
  const parent = nodeWorldFrame(assembly, partsById, nodeExtents, node.parentId);
  const parentNode = getNode(assembly, node.parentId);
  const parentPart = partsById.get(parentNode?.partId);
  const point = slotPoint(
    parentPart,
    parentNode?.params ?? {},
    nodeExtents.get(node.parentId),
    node.slotName,
  );
  const dir = slotDirection(parentPart, node.slotName);
  if (!parent || !point || !dir) return null;
  const slot = add(parent.centre, apply(parent.rotation, point));
  const axis = apply(parent.rotation, dir);
  const rise = matingRise(assembly, partsById, node);
  return {
    center: slot.map((v, i) => v + axis[i] * rise),
    axis,
    frame: mul(parent.rotation, slotFrame(dir, node.spin ?? 0)),
  };
}

// `nodeId`'s rotation and the world position of its own centre (the
// origin every module here is centred on): { rotation, centre }, or null
// as nodeWorldAnchor(). The centre sits back from the anchor by the
// anchor's own place on the part: for "mount" the top face's centre, or
// the catalogue's mount_offset off it; for a side anchor its point on
// that face.
export function nodeWorldFrame(assembly, partsById, nodeExtents, nodeId) {
  const extents = nodeExtents.get(nodeId);
  const placed = extents && nodeWorldAnchor(assembly, partsById, nodeExtents, nodeId);
  if (!placed) return null;
  const node = getNode(assembly, nodeId);
  const part = partsById.get(node.partId);
  const local = anchorPoint(part, node, extents, nodeId === ROOT_ID);
  if (!local) return null;
  const back = apply(placed.rotation, local);
  return { rotation: placed.rotation, centre: placed.anchor.map((v, i) => v - back[i]) };
}

// Where the anchor a node is attached through sits in the node's own
// centred frame. The root is placed by its bounding box, not by "mount":
// its top face's centre, whatever its mount offset.
function anchorPoint(part, node, extents, isRoot) {
  if (isRoot || !part) return [0, 0, extents[2] / 2];
  const name = node.childAnchor ?? "mount";
  if (name === "mount") {
    const [ox, oy] = mountOffset(part, node.params ?? {});
    return [ox, oy, extents[2] / 2];
  }
  return slotPoint(part, node.params ?? {}, extents, name);
}

// A named slot's point in its part's own centred frame: a catalogue
// part's enumerated slot, or an imported part's anchor.
function slotPoint(part, params, extents, slotName) {
  if (!part) return null;
  if (part.kind === "imported") return part.anchors?.find((a) => a.name === slotName)?.point ?? null;
  if (!extents) return null;
  const slot = enumerateSlots(part, params, extents).find((s) => s.name === slotName);
  return slot ? [slot.x, slot.y, slot.z] : null;
}

// The spin (whole degrees, in [0, 360)) that points a part's own axis
// `localUp` ([x, y] or [x, y, z] in its frame: the catalogue's
// `attached_up`, or its own +Z for a part mated by a side anchor) as
// close to world up as it can go, attached on `slotName` of `parentId`
// through an anchor of its own that points `anchorDir` (up, for
// "mount"). null when there is nothing to choose — every spin keeps that
// axis level, as on a slot that faces straight up or down — or the
// parent's orientation can't be told.
export function uprightSpin(assembly, partsById, parentId, slotName, localUp, anchorDir = UP) {
  const parentRotation = nodeWorldRotation(assembly, partsById, parentId);
  if (!parentRotation) return null;
  const parent = parentId === ROOT_ID ? assembly.root : getNode(assembly, parentId);
  const dir = slotDirection(partsById.get(parent?.partId), slotName);
  if (!dir) return null;
  // World up of the part's axis at spin θ: M · Rz(θ) · p, with
  // p = Ry(180) · R(a -> UP) · u — for "mount" the half turn alone, which
  // sends (ux, uy, 0) to (-ux, uy, 0). Rz(θ) turns p's x and y in the
  // plane, so the z of the result is a·cosθ + b·sinθ (plus a part that no
  // spin changes) for the two numbers below, largest at θ = atan2(b, a).
  const m = mul(parentRotation, fromTo(UP, dir));
  const [ux, uy, uz = 0] = localUp;
  const p = apply(mul(rotY(180), fromTo(anchorDir, UP)), [ux, uy, uz]);
  const a = m[2][0] * p[0] + m[2][1] * p[1];
  const b = -m[2][0] * p[1] + m[2][1] * p[0];
  if (Math.hypot(a, b) < 1e-6) return null;
  const degrees = Math.round((Math.atan2(b, a) * 180) / Math.PI);
  return ((degrees % 360) + 360) % 360;
}

// The spin a catalogue part starts with on `slotName` of `parentId`,
// attached through its own `childAnchor`. By a side anchor it is turned
// so its own +Z is as near world up as it goes: on a side slot that is
// lying flat beside the parent, top faces level, rather than standing on
// end as attach()'s spin of 0 would leave it. By "mount", a part with an
// `attached_up` axis (the openConnect head's slide direction) starts
// with that axis up when it lands on a side face — the way it hangs on a
// wall. 0 where there is nothing to choose.
export function attachSpin(assembly, partsById, parentId, slotName, part, childAnchor = "mount") {
  if (childAnchor !== "mount") {
    const anchorDir = slotDirection(part, childAnchor);
    if (!anchorDir) return 0;
    return uprightSpin(assembly, partsById, parentId, slotName, [0, 0, 1], anchorDir) ?? 0;
  }
  if (!part?.attached_up) return 0;
  return uprightSpin(assembly, partsById, parentId, slotName, part.attached_up) ?? 0;
}

// The world direction `localUp` ends up pointing at for a node — what
// the test checks the renders against.
export function worldAxis(rotation, [ux, uy, uz = 0]) {
  return rotation.map((row) => row[0] * ux + row[1] * uy + row[2] * uz);
}

// --- 3x3 rotations, BOSL2's conventions ---------------------------------

function fromTo(from, to) {
  const f = unit(from);
  const t = unit(to);
  if (close(f, t)) return identity();
  // BOSL2 takes a level pair as a plain turn about Z.
  if (Math.abs(f[2]) < 1e-12 && Math.abs(t[2]) < 1e-12)
    return rotZ(((Math.atan2(t[1], t[0]) - Math.atan2(f[1], f[0])) * 180) / Math.PI);
  // vector_axis(): for opposite vectors, cross with UP — or with RIGHT
  // when the vector is ±UP itself, which is the bot slot's case.
  const opposite = close(
    f,
    t.map((x) => -x),
  );
  const helper = !opposite ? t : !close(f.map(Math.abs), [0, 0, 1]) ? [0, 0, 1] : [1, 0, 0];
  const axis = unit(cross(f, helper));
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(f, t))));
  return axisAngle(axis, angle);
}

function axisAngle([x, y, z], angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = 1 - c;
  return [
    [x * x * k + c, x * y * k - z * s, x * z * k + y * s],
    [y * x * k + z * s, y * y * k + c, y * z * k - x * s],
    [z * x * k - y * s, z * y * k + x * s, z * z * k + c],
  ];
}

function rotZ(degrees) {
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    [c, -s, 0],
    [s, c, 0],
    [0, 0, 1],
  ];
}

function rotY(degrees) {
  const a = (degrees * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    [c, 0, s],
    [0, 1, 0],
    [-s, 0, c],
  ];
}

function identity() {
  return [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
}

function apply(m, v) {
  return m.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);
}

function add(a, b) {
  return a.map((x, i) => x + b[i]);
}

function mul(a, b) {
  return a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
}

function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function unit(v) {
  const len = Math.hypot(...v) || 1;
  return v.map((x) => x / len);
}

function close(a, b) {
  return a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
}
