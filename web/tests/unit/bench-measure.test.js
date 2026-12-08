import test from "node:test";
import assert from "node:assert/strict";
import { BoxGeometry } from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { addChild, createAssembly, occupiedSlotNames } from "../../src/lib/assembly.js";
import { centeredToWorld, rootSlots, sceneMarkers } from "../../src/lib/benchLayout.js";
import {
  PIN_MARKER_ID,
  boxClearances,
  pinTarget,
  pinnedShift,
  snappedOnFace,
} from "../../src/lib/benchMeasure.js";
import { nodeWorldAnchor } from "../../src/lib/benchOrientation.js";
import { nodeWorldBoxes } from "../../src/lib/benchPick.js";
import { analyzeFace } from "../../src/lib/snapCandidates.js";

// A 40 x 20 x 4 plate with a slot in the middle of its top and one on
// each side, and a 10 mm cube that stacks: the two kinds of part the
// Bench's markers stand on.
const plate = { id: "probe/plate", defaults: {}, anchors: ["bot", "xpos", "xneg", "ypos", "yneg"] };
const cube = { id: "probe/cube", defaults: {}, anchors: ["bot"] };
const partsById = new Map([
  [plate.id, plate],
  [cube.id, cube],
]);
const PLATE = [40, 20, 4];
const CUBE = [10, 10, 10];

// The bench as Bench.jsx hands it to pinTarget(): its open markers and
// every node's box.
function bench(assembly) {
  const nodeExtents = new Map([["root", PLATE], ...assembly.nodes.map((n) => [n.id, CUBE])]);
  const all = rootSlots(plate, {}, PLATE);
  const taken = occupiedSlotNames(assembly, "root");
  const rootSlotWorldPositions = new Map(all.map((s) => [s.name, centeredToWorld(s.point, PLATE)]));
  const markers = sceneMarkers({
    assembly,
    partsById,
    openRootSlots: all.filter((s) => !taken.has(s.name)),
    rootExtents: PLATE,
    rootSlotWorldPositions,
    nodeExtents,
  });
  const boxes = nodeWorldBoxes({ assembly, partsById, rootSlotWorldPositions, nodeExtents });
  return { assembly, partsById, markers, boxes, nodeExtents };
}

test("a point on the top face is pinned to the top slot, by its offset across the face", () => {
  const b = bench(createAssembly(plate.id, {}));
  assert.deepEqual(pinTarget({ ...b, point: [12.5, -3, 4], normal: [0, 0, 1] }), {
    parentId: "root",
    slotName: "mount",
    at: [12.5, -3],
  });
  // Float noise off the mesh is still the face.
  assert.equal(pinTarget({ ...b, point: [1, 1, 4.00002], normal: [0, 0, 1] }).slotName, "mount");
});

test("a point on a side face is pinned to that side's slot, in the slot's own frame", () => {
  const b = bench(createAssembly(plate.id, {}));
  const pinned = pinTarget({ ...b, point: [20, 6, 3], normal: [1, 0, 0] });
  assert.equal(pinned.slotName, "xpos");
  // A part attached there with that shift has its anchor on the point.
  for (const spin of [0, 90, 37]) {
    const a = addChild(b.assembly, {
      parentId: "root",
      partId: cube.id,
      params: {},
      slotName: pinned.slotName,
      spin,
      shift: pinnedShift(pinned.at, spin),
    });
    const id = a.nodes[0].id;
    const { anchor } = nodeWorldAnchor(a, partsById, new Map([...b.nodeExtents, [id, CUBE]]), id);
    assert.ok(
      anchor.every((v, i) => Math.abs(v - [20, 6, 3][i]) < 1e-3),
      `spin ${spin}: ${anchor}`,
    );
  }
});

test("a face with no open slot takes no pin", () => {
  const empty = bench(createAssembly(plate.id, {}));
  // The plate's top, but a plane above it; and a face no slot looks out of.
  assert.equal(pinTarget({ ...empty, point: [0, 0, 9], normal: [0, 0, 1] }), null);
  assert.equal(pinTarget({ ...empty, point: [0, 0, 4], normal: [0, 0.6, 0.8] }), null);
  // Its one top slot taken: the top has none left.
  const a = addChild(empty.assembly, { parentId: "root", partId: cube.id, params: {}, slotName: "mount" });
  const full = bench(a);
  assert.equal(pinTarget({ ...full, point: [15, 0, 4], normal: [0, 0, 1] }), null);
  // The cube standing there offers its own top, at the cube's height.
  const onCube = pinTarget({ ...full, point: [2, -1, 14], normal: [0, 0, 1] });
  assert.equal(onCube.parentId, a.nodes[0].id);
  assert.equal(onCube.slotName, "bot");
  // ...to a point on the cube only: the same plane out past its sides is
  // no part of it.
  assert.equal(pinTarget({ ...full, point: [15, 0, 14], normal: [0, 0, 1] }), null);
});

test("a pin on a stacked part lands a part where it points", () => {
  const a = addChild(createAssembly(plate.id, {}), {
    parentId: "root",
    partId: cube.id,
    params: {},
    slotName: "mount",
    spin: 90,
    shift: [3, 0],
  });
  const b = bench(a);
  const cubeId = a.nodes[0].id;
  const top = b.boxes.get(cubeId).max[2];
  const point = [b.boxes.get(cubeId).min[0] + 2, b.boxes.get(cubeId).min[1] + 7, top];
  const pinned = pinTarget({ ...b, point, normal: [0, 0, 1] });
  assert.equal(pinned.parentId, cubeId);
  const next = addChild(a, {
    parentId: cubeId,
    partId: cube.id,
    params: {},
    slotName: pinned.slotName,
    spin: 180,
    shift: pinnedShift(pinned.at, 180),
  });
  const id = next.nodes[1].id;
  const { anchor } = nodeWorldAnchor(next, partsById, new Map([...b.nodeExtents, [id, CUBE]]), id);
  assert.ok(
    anchor.every((v, i) => Math.abs(v - point[i]) < 1e-3),
    `${anchor} vs ${point}`,
  );
});

test("the pin's marker id is no slot marker's", () => {
  const { markers } = bench(createAssembly(plate.id, {}));
  assert.ok(markers.length > 0);
  assert.ok(markers.every((m) => m.id !== PIN_MARKER_ID));
});

test("a pin's shift turns back by the part's spin", () => {
  assert.deepEqual(pinnedShift([3, 4]), [3, 4]);
  assert.deepEqual(pinnedShift([3, 4], 90), [4, -3]);
  assert.deepEqual(pinnedShift([3, 4], 180), [-3, -4]);
  assert.deepEqual(pinnedShift([0.1, 0], 270), [0, 0.1]);
});

test("a hit snaps to a point, then a line, then the grid; Shift leaves it where it is", () => {
  const geometry = new BoxGeometry(40, 20, 4);
  geometry.deleteAttribute("normal");
  geometry.deleteAttribute("uv");
  const welded = mergeVertices(geometry, 1e-3);
  const position = welded.attributes.position;
  let top = -1;
  for (let t = 0; t < welded.index.count / 3 && top < 0; t++) {
    if ([0, 1, 2].every((k) => position.getZ(welded.index.getX(3 * t + k)) > 1.9)) top = t;
  }
  const face = analyzeFace(welded, top, { radius: 0 });
  // Near the centre: its snap point.
  const centre = snappedOnFace(face, { point: [0.4, -0.3, 2] }, 1.5, 0.5);
  assert.ok(centre.snapId);
  assert.ok(centre.point.every((v, i) => Math.abs(v - [0, 0, 2][i]) < 1e-9));
  // Near the long centre line, away from any point: slid onto the line.
  const line = snappedOnFace(face, { point: [3.3, 0.6, 2] }, 1.5, 0.5);
  assert.equal(line.snapId, null);
  assert.ok(Math.abs(line.point[1]) < 1e-9 && Math.abs(line.point[0] - 3.5) < 1e-9, `${line.point}`);
  assert.deepEqual(line.linePoint, line.point);
  // Clear of both (a shorter reach: a radial line runs 1.4 mm off): the
  // grid, from the face's centre.
  const free = snappedOnFace(face, { point: [3.3, 2.6, 2] }, 0.6, 0.5);
  assert.equal(free.linePoint, null);
  assert.ok(Math.abs(free.point[0] - 3.5) < 1e-9 && Math.abs(free.point[1] - 2.5) < 1e-9, `${free.point}`);
  // Shift: the very spot.
  const exact = snappedOnFace(face, { point: [0.4, -0.3, 2], shiftKey: true }, 1.5, 0.5);
  assert.equal(exact.snapId, null);
  assert.ok(Math.abs(exact.point[0] - 0.4) < 1e-9 && Math.abs(exact.point[1] + 0.3) < 1e-9);
});

test("a part's sides are measured to its parent's, across the face between them", () => {
  const parent = { min: [-20, -10, 0], max: [20, 10, 4] };
  // 10 x 10, 3 mm in from the left, flush with the front, on top.
  const box = { min: [-17, -10, 4], max: [-7, 0, 14] };
  const { guides, labels } = boxClearances(box, parent, [0, 0, 1]);
  const text = Object.fromEntries(labels.map((l) => [l.id, l.text]));
  assert.deepEqual(text, {
    "clear:x:min": "3.0 mm",
    "clear:x:max": "27.0 mm",
    "clear:y:min": "flush",
    "clear:y:max": "10.0 mm",
  });
  // A line for every side but the flush one, on the parent's top.
  assert.equal(guides.length, 3);
  for (const g of guides) {
    assert.ok(Math.abs(g.a[2] - 4.1) < 1e-9 && Math.abs(g.b[2] - 4.1) < 1e-9);
    assert.equal(g.dashed, false);
  }
  const left = guides[0];
  assert.deepEqual([left.a[0], left.b[0], left.a[1]], [-17, -20, -5]);
});

test("a part past its parent's side is so much over; on a side face the lines run across that face", () => {
  const parent = { min: [-20, -10, 0], max: [20, 10, 4] };
  // On the plate's +x face, 6 mm tall: 2 mm over the top.
  const box = { min: [20, -5, 0], max: [30, 5, 6] };
  const { guides, labels } = boxClearances(box, parent, [1, 0, 0]);
  const text = Object.fromEntries(labels.map((l) => [l.id, l.text]));
  assert.deepEqual(text, {
    "clear:y:min": "5.0 mm",
    "clear:y:max": "5.0 mm",
    "clear:z:min": "flush",
    "clear:z:max": "2.0 mm over",
  });
  const over = guides.find((g) => g.dashed);
  assert.ok(over);
  assert.ok(guides.every((g) => Math.abs(g.a[0] - 20.1) < 1e-9));
  // Hanging below a "bot" slot, the face between them is the part's top.
  const hung = boxClearances({ min: [-5, -5, -10], max: [5, 5, 0] }, parent, [0, 0, -1]);
  assert.ok(hung.guides.every((g) => Math.abs(g.a[2] + 0.1) < 1e-9));
});
