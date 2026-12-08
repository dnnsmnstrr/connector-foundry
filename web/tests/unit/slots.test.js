import test from "node:test";
import assert from "node:assert/strict";

import {
  enumerateSlots,
  fitGridCounts,
  reseatedAnchor,
  sideAnchors,
  sideMountAnchor,
} from "../../src/lib/slots.js";

const gridfinity = { id: "gridfinity/base", slots: { pitch: 42 }, defaults: {} };
const bitbeam = {
  id: "bitbeam/plate",
  slots: { pitch: 8, count_params: ["nx", "ny"] },
  defaults: { nx: 3, ny: 2 },
};

const gridSize = (slots) => [new Set(slots.map((s) => s.i)).size, new Set(slots.map((s) => s.j)).size];

test("a free grid's counts are the nearest odd number of pitches, exact multiples included", () => {
  // 1 pitch -> 1, 2 -> 3 (rounds up to odd), 3 -> 3, 4 -> 5.
  for (const [pitches, expected] of [
    [1, 1],
    [2, 3],
    [3, 3],
    [4, 5],
  ]) {
    const slots = enumerateSlots(gridfinity, {}, [42 * pitches, 42, 7]);
    assert.deepEqual(gridSize(slots), [expected, 1], `${pitches} pitches`);
  }
  // Under one pitch is still one slot, never zero.
  assert.equal(enumerateSlots(gridfinity, {}, [10, 10, 7]).length, 1);
});

test("a free grid is centered and sits on the top face", () => {
  const slots = enumerateSlots(gridfinity, {}, [126, 42, 7]);
  // `+ 0` folds the -0 a centered index can produce into 0.
  assert.deepEqual(
    slots.map((s) => [s.name, s.x + 0, s.y + 0, s.z]),
    [
      ["mount_-1_0", -42, 0, 3.5],
      ["mount_0_0", 0, 0, 3.5],
      ["mount_1_0", 42, 0, 3.5],
    ],
  );
});

test("a feature-locked grid takes its counts from count_params over the defaults, not the mesh", () => {
  const slots = enumerateSlots(bitbeam, { nx: 4 }, [999, 999, 4]);
  assert.deepEqual(gridSize(slots), [4, 2]);
  // An even count puts the slots on half-pitch offsets either side of 0.
  assert.deepEqual([...new Set(slots.map((s) => s.x))], [-12, -4, 4, 12]);
  assert.deepEqual([...new Set(slots.map((s) => s.y))], [-4, 4]);
});

test("slots.center adds a middle mount_0_0 to an even grid from 2 x 2 up, and nowhere else", () => {
  const soldr = {
    id: "soldr/base",
    slots: { pitch: 30.5, count_params: ["gx", "gy"], center: true },
    defaults: { gx: 2, gy: 1 },
  };
  const middle = (params) => enumerateSlots(soldr, params, [0, 0, 3]).filter((s) => s.name === "mount_0_0");
  assert.deepEqual(
    middle({ gx: 2, gy: 2 }).map((s) => [s.x, s.y, s.z]),
    [[0, 0, 1.5]],
  );
  assert.equal(middle({ gx: 2, gy: 3 }).length, 1);
  // An odd grid has its own middle slot: still exactly one, not two.
  assert.equal(middle({ gx: 3, gy: 3 }).length, 1);
  // A row of two has its middle on the seam: no slot there.
  assert.equal(middle({ gx: 2, gy: 1 }).length, 0);
  // Without the flag, an even grid keeps its middle free.
  assert.equal(
    enumerateSlots(bitbeam, { nx: 2, ny: 2 }, [0, 0, 4]).filter((s) => s.name === "mount_0_0").length,
    0,
  );
});

test("fitGridCounts: the largest count that fits, with slack for float noise", () => {
  assert.deepEqual(fitGridCounts(bitbeam, [41.5, 25]), { nx: 5, ny: 3 });
  // Exactly five pitches less a little mesh noise is still five.
  assert.deepEqual(fitGridCounts(bitbeam, [40 - 0.005, 16]), { nx: 5, ny: 2 });
  assert.deepEqual(fitGridCounts(bitbeam, [40 - 0.05, 16]), { nx: 4, ny: 2 });
  assert.deepEqual(fitGridCounts(bitbeam, [3, 0]), { nx: 1, ny: 1 });
});

test("fitGridCounts: a measurement that isn't a number fits one, not NaN", () => {
  assert.deepEqual(fitGridCounts(bitbeam, [NaN, -Infinity]), { nx: 1, ny: 1 });
  assert.deepEqual(fitGridCounts(bitbeam, [undefined, 16]), { nx: 1, ny: 2 });
});

test("fitGridCounts: nothing to fit without a count_params grid or a measurement", () => {
  assert.equal(fitGridCounts(gridfinity, [100, 100]), null);
  assert.equal(fitGridCounts({ id: "basics/plate", defaults: {} }, [100, 100]), null);
  assert.equal(fitGridCounts(bitbeam, null), null);
});

// A BitBeam beam: a slot on each long side, on the middle one of its
// `len` side holes.
const beam = {
  id: "bitbeam/beam",
  defaults: { len: 5, side_holes: true },
  side_slots: {
    pitch: 8,
    faces: [
      { name: "yneg", enabled_param: "side_holes", count_param: "len" },
      { name: "ypos", enabled_param: "side_holes", count_param: "len" },
    ],
  },
};

const listed = (slots) => slots.filter((s) => !s.unlisted).map((s) => [s.name, s.x, s.y, s.z]);

test("each side is one slot, on its middle hole", () => {
  assert.deepEqual(listed(enumerateSlots(beam, {}, [40, 8, 8])), [
    ["mount", 0, 0, 4],
    ["yneg", 0, -4, 0],
    ["ypos", 0, 4, 0],
  ]);
  // An even row has no middle hole: the one just below the middle, which
  // is where lib/slots.scad's side_slot_anchor() puts the anchor.
  assert.deepEqual(listed(enumerateSlots(beam, { len: 2 }, [16, 8, 8])), [
    ["mount", 0, 0, 4],
    ["yneg", -4, -4, 0],
    ["ypos", -4, 4, 0],
  ]);
  // The slot is there with the side holes off too.
  assert.deepEqual(
    enumerateSlots(beam, { side_holes: false }, [40, 8, 8]).map((s) => s.name),
    ["mount", "yneg", "ypos"],
  );
});

test("the anchor on each single side hole is placed, but not listed", () => {
  const holes = enumerateSlots(beam, { len: 2 }, [16, 8, 8]).filter((s) => s.unlisted);
  assert.deepEqual(
    holes.map((s) => [s.name, s.x, s.y, s.z]),
    [
      ["yneg_-0.5", -4, -4, 0],
      ["yneg_0.5", 4, -4, 0],
      ["ypos_-0.5", -4, 4, 0],
      ["ypos_0.5", 4, 4, 0],
    ],
  );
});

test("a part with side slots goes on a side by the first of them", () => {
  assert.deepEqual(sideAnchors(beam), ["yneg", "ypos"]);
  assert.equal(sideMountAnchor(beam), "yneg");
  // No side slots, no side anchor.
  assert.deepEqual(sideAnchors(gridfinity), []);
  assert.equal(sideMountAnchor(gridfinity), null);
  assert.equal(sideMountAnchor({ kind: "imported", id: "imported:x" }), null);
});

test("a part an older bench attached by one side hole stays on a hole it still has", () => {
  // Still there: kept.
  assert.equal(reseatedAnchor(beam, { len: 5, side_holes: true }, "ypos_2"), "ypos_2");
  // One hole longer renames them all (−2.5 … 2.5), shorter drops the end
  // ones, and side holes off drops every one: that side's slot instead.
  assert.equal(reseatedAnchor(beam, { len: 6, side_holes: true }, "yneg_2"), "yneg");
  assert.equal(reseatedAnchor(beam, { len: 3, side_holes: true }, "ypos_2"), "ypos");
  assert.equal(reseatedAnchor(beam, { len: 5, side_holes: false }, "ypos_2"), "ypos");
  // A side's slot, and anything else that is not a single hole's anchor, is left alone.
  for (const name of ["mount", "bot", "yneg", "ypos", "slot1"]) {
    assert.equal(reseatedAnchor(beam, { len: 6, side_holes: false }, name), name);
  }
  assert.equal(reseatedAnchor(gridfinity, {}, "yneg_2"), "yneg_2");
});
