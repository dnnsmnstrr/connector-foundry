import test from "node:test";
import assert from "node:assert/strict";

import { addChild, createAssembly } from "../../src/lib/assembly.js";
import {
  attachSpin,
  isSideSlot,
  nodeWorldFrame,
  nodeWorldMount,
  nodeWorldRotation,
  nudgedShift,
  uprightSpin,
  worldAxis,
} from "../../src/lib/benchOrientation.js";

const parts = new Map([
  ["basics/plate", { id: "basics/plate", anchors: ["bot", "xpos", "xneg", "ypos", "yneg"] }],
  ["opengrid/openconnect", { id: "opengrid/openconnect", attached_up: [0, 1] }],
]);
const close = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
const head = (a, parentId, slotName, spin) =>
  addChild(a, { parentId, partId: "opengrid/openconnect", params: {}, slotName, spin });
const lastId = (a) => a.nodes[a.nodes.length - 1].id;

// Where an openConnect head's local +Y pointed in native renders of
// Bench-generated sources (measured 2026-10-06; see benchOrientation.js).
const MEASURED_ON_ROOT = [
  ["xpos", 0, [0, 1, 0]],
  ["xpos", 90, [0, 0, 1]],
  ["xneg", 0, [0, 1, 0]],
  ["xneg", 90, [0, 0, -1]],
  ["ypos", 0, [0, 0, -1]],
  ["ypos", 90, [-1, 0, 0]],
  ["yneg", 0, [0, 0, 1]],
  ["yneg", 90, [-1, 0, 0]],
];

test("the modelled rotation matches the renders on every side of the root", () => {
  for (const [slot, spin, expected] of MEASURED_ON_ROOT) {
    const a = head(createAssembly("basics/plate", {}), "root", slot, spin);
    const axis = worldAxis(nodeWorldRotation(a, parts, lastId(a)), [0, 1]);
    assert.ok(close(axis, expected), `${slot} at ${spin}°: ${axis} vs ${expected}`);
  }
});

test("...and on the side of a part stacked (so flipped) onto it", () => {
  // A plate on root's top slot, turned 0° or 90°, the head on ITS xpos.
  const measured = [
    [0, 0, [0, 1, 0]],
    [0, 90, [0, 0, -1]],
    [90, 0, [-1, 0, 0]],
    [90, 90, [0, 0, -1]],
  ];
  for (const [midSpin, spin, expected] of measured) {
    let a = addChild(createAssembly("basics/plate", {}), {
      parentId: "root",
      partId: "basics/plate",
      params: {},
      slotName: "mount",
      spin: midSpin,
    });
    a = head(a, lastId(a), "xpos", spin);
    const axis = worldAxis(nodeWorldRotation(a, parts, lastId(a)), [0, 1]);
    assert.ok(close(axis, expected), `mid ${midSpin}°, head ${spin}°: ${axis} vs ${expected}`);
  }
});

test("the upright spin points the axis straight up on any side face, and leaves a level slot alone", () => {
  const root = createAssembly("basics/plate", {});
  const expected = { xpos: 90, xneg: 270, ypos: 180, yneg: 0 };
  for (const [slot, spin] of Object.entries(expected)) {
    assert.equal(uprightSpin(root, parts, "root", slot, [0, 1]), spin, slot);
    const a = head(root, "root", slot, spin);
    assert.ok(
      close(worldAxis(nodeWorldRotation(a, parts, lastId(a)), [0, 1]), [0, 0, 1]),
      `${slot} points up`,
    );
  }
  // On the flipped stacked plate too.
  let a = addChild(root, {
    parentId: "root",
    partId: "basics/plate",
    params: {},
    slotName: "mount",
    spin: 90,
  });
  const mid = lastId(a);
  const spin = uprightSpin(a, parts, mid, "xpos", [0, 1]);
  a = head(a, mid, "xpos", spin);
  assert.ok(close(worldAxis(nodeWorldRotation(a, parts, lastId(a)), [0, 1]), [0, 0, 1]), `stacked: ${spin}`);
  // Top and bottom slots face up/down: every spin keeps the axis level.
  assert.equal(uprightSpin(root, parts, "root", "mount", [0, 1]), null);
  assert.equal(uprightSpin(root, parts, "root", "bot", [0, 1]), null);
  // A side-row slot ("xpos_<i>") is a side face like any other.
  assert.equal(uprightSpin(root, parts, "root", "xpos_1", [0, 1]), 90);
});

// --- Parts mated by a side anchor of their own -------------------------------
//
// A 24 x 16 x 8 box with every kind of anchor the Bench names: the six
// faces at their centres and a row of three along its long sides, two
// along its short ones, on a box whose three sizes differ, so a wrong
// turn shows. A probe, not a catalogue part: one of those may not name a
// face in both `anchors` and `side_slots` (tests/test_catalogue.py), and
// a lookup here finds the `anchors` one, which is listed first.
const box = {
  id: "probe/box",
  defaults: { nx: 3, ny: 2, on: true },
  anchors: ["bot", "xpos", "xneg", "ypos", "yneg"],
  side_slots: {
    pitch: 8,
    faces: [
      { name: "xpos", enabled_param: "on", count_param: "ny" },
      { name: "xneg", enabled_param: "on", count_param: "ny" },
      { name: "ypos", enabled_param: "on", count_param: "nx" },
      { name: "yneg", enabled_param: "on", count_param: "nx" },
    ],
  },
};
const boxParts = new Map([[box.id, box]]);
const BOX = [24, 16, 8];

// Where the point (10, 6, 3) of the last box in a chain landed in native
// renders of the Bench's own generated source, each link attached to the
// one before as [slot, the anchor it is attached by, spin/shift/offset]
// (OpenSCAD 2026.12.06, measured 2026-12-07 with that point as the box's
// only geometry; the whole grid of slots, anchors and spins was compared
// the same way, 180 renders, none off by more than float noise).
const MEASURED_BY_ANCHOR = [
  [[["xpos_0.5", "yneg_1", { spin: 90 }]], [26, 2, 7]],
  [[["xneg", "ypos_-1", { spin: 37, shift: [3, -2] }]], [-14, -13.02, -4.97]],
  [[["ypos_-1", "xpos_-0.5", { spin: 270, overlap: 1.5, shift: [0, 4] }]], [6, 11.5, 7]],
  [[["yneg", "xneg_0.5", {}]], [-3, -30, 6]],
  [[["mount", "yneg_0", { spin: 90 }]], [-3, -10, 22]],
  [[["bot", "ypos_1", { shift: [2, 1] }]], [0, -2, -2]],
  [[["xpos", "bot", { spin: 90 }]], [19, 10, 10]],
  [
    [
      ["xpos_0.5", "yneg_1", { spin: 90 }],
      ["ypos_0", "yneg_-1", { spin: 90, shift: [2, 1] }],
    ],
    [42, 16, 20],
  ],
  [
    [
      ["mount", "mount", { spin: 90 }],
      ["xpos", "yneg_1", {}],
    ],
    [-3, -26, 10],
  ],
  [
    [
      ["ypos_1", "xneg_0.5", { spin: 37 }],
      ["mount", "mount", { spin: 180 }],
    ],
    [10.025, 30, 14.995],
  ],
];

function boxChain(chain) {
  let a = createAssembly(box.id, {});
  let parentId = "root";
  for (const [slotName, childAnchor, extra] of chain) {
    a = addChild(a, { parentId, partId: box.id, params: {}, slotName, childAnchor, ...extra });
    parentId = lastId(a);
  }
  return { a, id: parentId, extents: new Map([["root", BOX], ...a.nodes.map((n) => [n.id, BOX])]) };
}

test("a part attached by a side anchor is placed where the renders put it", () => {
  for (const [chain, measured] of MEASURED_BY_ANCHOR) {
    const { a, id, extents } = boxChain(chain);
    const frame = nodeWorldFrame(a, boxParts, extents, id);
    const point = [10, 6, 3];
    const world = frame.centre.map(
      (c, i) => c + frame.rotation[i].reduce((sum, r, j) => sum + r * point[j], 0),
    );
    assert.ok(
      world.every((v, i) => Math.abs(v - measured[i]) < 2e-3),
      `${JSON.stringify(chain)}: ${world} vs ${measured}`,
    );
  }
});

test("only a part attached by its mount has the mount the handles are built on", () => {
  const side = boxChain([["xpos_0.5", "yneg_1", { spin: 90 }]]);
  assert.equal(nodeWorldMount(side.a, boxParts, side.extents, side.id), null);
  assert.ok(nodeWorldFrame(side.a, boxParts, side.extents, side.id));
  const top = boxChain([["xpos_0.5", "mount", {}]]);
  assert.ok(nodeWorldMount(top.a, boxParts, top.extents, top.id));
});

test("a part attached by a side anchor starts lying flat beside its parent, its top up", () => {
  const root = createAssembly(box.id, {});
  for (const slot of ["xpos", "xneg", "ypos_1", "yneg_-1"]) {
    for (const anchor of ["yneg_0", "ypos_1", "xpos_0.5", "xneg_-0.5"]) {
      const spin = attachSpin(root, boxParts, "root", slot, box, anchor);
      const a = addChild(root, {
        parentId: "root",
        partId: box.id,
        params: {},
        slotName: slot,
        childAnchor: anchor,
        spin,
      });
      const up = worldAxis(nodeWorldRotation(a, boxParts, lastId(a)), [0, 0, 1]);
      assert.ok(close(up, [0, 0, 1]), `${anchor} on ${slot} at ${spin}°: its top points ${up}`);
    }
  }
  // On a top slot every spin leaves its top level: nothing to choose.
  assert.equal(attachSpin(root, boxParts, "root", "mount", box, "yneg_0"), 0);
  // By its mount, only a part with an `attached_up` axis is turned.
  assert.equal(attachSpin(root, boxParts, "root", "xpos", box, "mount"), 0);
  const plateRoot = createAssembly("basics/plate", {});
  assert.equal(attachSpin(plateRoot, parts, "root", "xpos", parts.get("opengrid/openconnect"), "mount"), 90);
});

test("a slot faces sideways when its own part says so", () => {
  for (const name of ["xpos", "xneg_0.5", "ypos_-1", "yneg"]) assert.ok(isSideSlot(box, name), name);
  for (const name of ["mount", "mount_1_0", "bot", "nowhere"]) assert.ok(!isSideSlot(box, name), name);
  const imported = {
    kind: "imported",
    anchors: [
      { name: "wall", normal: [0, -1, 0.1] },
      { name: "lid", normal: [0, 0.2, 1] },
    ],
  };
  assert.ok(isSideSlot(imported, "wall"));
  assert.ok(!isSideSlot(imported, "lid"));
});

// Where a nudge moves a part's centre in the scene: what the arrow keys
// promise, whichever way the slot and the spin turned the shift's axes.
function nudgeMove(chain, direction, step = 2) {
  const { a, id, extents } = boxChain(chain);
  const shift = nudgedShift(a, boxParts, id, direction, step);
  const moved = { ...a, nodes: a.nodes.map((n) => (n.id === id ? { ...n, shift } : n)) };
  const before = nodeWorldFrame(a, boxParts, extents, id).centre;
  const after = nodeWorldFrame(moved, boxParts, extents, id).centre;
  return after.map((v, i) => Math.round((v - before[i]) * 1e6) / 1e6 || 0);
}

test("an arrow key nudges a part the way it points in the scene, however the part is turned", () => {
  // On a slot facing up or down: → is world +x, ↑ world +y, at any spin
  // and whichever anchor the part is attached by.
  for (const slot of [
    ["mount", "mount", {}],
    ["mount", "mount", { spin: 90 }],
    ["mount", "yneg_0", { spin: 37, shift: [1, 4] }],
    ["bot", "mount", { spin: 270 }],
  ]) {
    assert.deepEqual(nudgeMove([slot], [1, 0]), [2, 0, 0], JSON.stringify(slot));
    assert.deepEqual(nudgeMove([slot], [0, -1]), [0, -2, 0], JSON.stringify(slot));
  }
  // On a side face: ↑ is up, → to the right looking at the face.
  const sides = [
    ["xpos", [0, 1, 0]],
    ["xneg_0.5", [0, -1, 0]],
    ["ypos_1", [-1, 0, 0]],
    ["yneg", [1, 0, 0]],
  ];
  for (const [slotName, right] of sides) {
    for (const extra of [{}, { spin: 90 }, { spin: 180, shift: [3, 0] }]) {
      for (const anchor of ["mount", "yneg_0"]) {
        const chain = [[slotName, anchor, extra]];
        const tag = JSON.stringify(chain);
        assert.deepEqual(nudgeMove(chain, [0, 1]), [0, 0, 2], tag);
        assert.deepEqual(
          nudgeMove(chain, [-1, 0]),
          right.map((v) => v * -2 || 0),
          tag,
        );
      }
    }
  }
  // Two deep, the parent itself turned: still the scene's directions.
  const deep = [
    ["xpos_0.5", "yneg_1", { spin: 90 }],
    ["mount", "mount", { spin: 90 }],
  ];
  assert.deepEqual(nudgeMove(deep, [1, 0]), [2, 0, 0]);
  assert.deepEqual(nudgeMove(deep, [0, 1]), [0, 2, 0]);
});

test("a nudge adds a clean step to the shift, and leaves the root alone", () => {
  const { a, id } = boxChain([["mount", "mount", { shift: [0.1, 0] }]]);
  assert.deepEqual(nudgedShift(a, boxParts, id, [1, 0], 0.2), [0.3, 0]);
  assert.deepEqual(nudgedShift(a, boxParts, id, [0, -1], 5), [0.1, -5]);
  assert.equal(nudgedShift(a, boxParts, "root", [1, 0], 1), null);
  assert.equal(nudgedShift(a, boxParts, "nobody", [1, 0], 1), null);
  // A parent the catalogue doesn't know: the shift's own axes.
  assert.deepEqual(nudgedShift(a, new Map(), id, [1, 0], 1), [1.1, 0]);
  assert.deepEqual(nudgedShift(a, new Map(), id, [0, 1], 1), [0.1, 1]);
});
