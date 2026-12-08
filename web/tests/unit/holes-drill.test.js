import test from "node:test";
import assert from "node:assert/strict";
import { BoxGeometry } from "three";

import {
  DRILL_MAX_HOLES,
  drillHoles,
  drillSpec,
  holeTypeLabel,
  SIDE_NAMES,
  SIDES,
  sideAxes,
  sideOf,
  sizeFields,
} from "../../src/lib/holesDrill.js";
import { surfaceCaster } from "../../src/lib/holesRender.js";
import { createHolesDoc, REPEAT_MAX_HOLES, setNextSpec } from "../../src/lib/screwHoles.js";
import { getPreset } from "../../src/lib/screwPresets.js";

const newDoc = () => createHolesDoc({ kind: "catalogue", partId: "basics/plate", params: {} });
// A plate as the Holes tab has one: 40 x 40 x 4, standing on z = 0.
const plate = surfaceCaster(new BoxGeometry(40, 40, 4).translate(0, 0, 2));

test("the six sides: which way each faces, and the two axes a spot on it is given along", () => {
  assert.deepEqual(SIDE_NAMES, ["top", "bottom", "front", "back", "left", "right"]);
  assert.deepEqual(sideAxes("top"), { across: ["x", "y"], through: "z" });
  assert.deepEqual(sideAxes("bottom"), { across: ["x", "y"], through: "z" });
  assert.deepEqual(sideAxes("front"), { across: ["x", "z"], through: "y" });
  assert.deepEqual(sideAxes("right"), { across: ["y", "z"], through: "x" });
  for (const side of SIDE_NAMES) assert.equal(sideOf([...SIDES[side]]), side);
  // The viewer's Front view looks at -Y.
  assert.equal(sideOf([0, -3, 0]), "front");
  assert.equal(sideOf([0, 0.02, 1]), "top", "a degree off is still the top");
  assert.equal(sideOf([0, 1, 1]), null, "a slope is no side");
  assert.equal(sideOf([0, 0, 0]), null);
  assert.equal(sideOf([NaN, 0, 1]), null);
  assert.equal(DRILL_MAX_HOLES, REPEAT_MAX_HOLES);
});

test("drillHoles puts each spot on the side's surface, with the document's next spec", () => {
  const doc = newDoc();
  const {
    doc: next,
    added,
    skipped,
  } = drillHoles(
    doc,
    {
      side: "top",
      spots: [
        [-10, 0, 0],
        [10, 5, 99],
      ],
    },
    plate,
  );
  assert.deepEqual(skipped, []);
  assert.deepEqual(
    added.map((hole) => hole.point),
    [
      [-10, 0, 4],
      [10, 5, 4],
    ],
    "the coordinate through the side is the surface's, whatever was given",
  );
  assert.equal(doc.holes.length, 0, "the document passed in is left as it was");
  assert.deepEqual(
    next.holes.map((hole) => hole.id),
    added.map((hole) => hole.id),
  );
  for (const hole of next.holes) {
    assert.deepEqual(hole.normal, [0, 0, 1]);
    assert.deepEqual(hole.spec, doc.nextSpec);
    assert.equal(hole.presetId, "m3-cap");
  }
});

test("drillHoles drills into any side, from outside it", () => {
  const sides = {
    bottom: { spot: [3, 4, 0], point: [3, 4, 0], normal: [0, 0, -1] },
    front: { spot: [3, 0, 2], point: [3, -20, 2], normal: [0, -1, 0] },
    back: { spot: [3, 0, 2], point: [3, 20, 2], normal: [0, 1, 0] },
    left: { spot: [0, 3, 2], point: [-20, 3, 2], normal: [-1, 0, 0] },
    right: { spot: [0, 3, 2], point: [20, 3, 2], normal: [1, 0, 0] },
  };
  for (const [side, { spot, point, normal }] of Object.entries(sides)) {
    const { doc, added } = drillHoles(newDoc(), { side, spots: [spot] }, plate);
    assert.deepEqual(added[0].point, point, side);
    assert.deepEqual(doc.holes[0].normal, normal, side);
  }
  assert.throws(() => drillHoles(newDoc(), { side: "inside", spots: [[0, 0, 0]] }, plate), /not a side/);
});

test("drillHoles skips a spot off the model, on a slope, or on a hole, and drills the rest", () => {
  const { doc, added, skipped } = drillHoles(
    newDoc(),
    {
      side: "top",
      spots: [
        [0, 0, 0],
        [25, 0, 0],
        [0.5, 0, 0],
        [0, 10, 0],
      ],
    },
    plate,
  );
  assert.equal(added.length, 2);
  assert.deepEqual(
    doc.holes.map((hole) => hole.point),
    [
      [0, 0, 4],
      [0, 10, 4],
    ],
  );
  assert.equal(skipped.length, 2);
  assert.deepEqual(skipped[0], { index: 1, reason: "Nothing of the model is there." });
  assert.equal(skipped[1].index, 2);
  assert.match(skipped[1].reason, new RegExp(`^Hole ${added[0].id} is already there\\.$`));

  // A hole there before the call counts the same.
  const again = drillHoles(doc, { side: "top", spots: [[0, 10, 0]] }, plate);
  assert.equal(again.added.length, 0);
  assert.equal(again.doc, doc, "nothing drilled: the same document");
  assert.match(again.skipped[0].reason, /already there/);

  // A box on its edge shows the top two slopes.
  const onEdge = surfaceCaster(new BoxGeometry(10, 10, 10).rotateY(Math.PI / 4));
  const slope = drillHoles(newDoc(), { side: "top", spots: [[2, 0, 0]] }, onEdge);
  assert.deepEqual(slope.added, []);
  assert.deepEqual(slope.skipped, [{ index: 0, reason: "The surface there doesn't face the top squarely." }]);
});

test("drillSpec: the next holes' type, or a preset's as picking it would make them, turned when asked", () => {
  const doc = newDoc();
  assert.deepEqual(drillSpec(doc), { spec: doc.nextSpec, presetId: "m3-cap" });

  const slot = getPreset("skadis-slot");
  const picked = drillSpec(doc, slot);
  assert.equal(picked.presetId, "skadis-slot");
  assert.equal(picked.spec.kind, "rectangle");
  assert.equal(picked.spec.height, 15);
  assert.equal(picked.spec.spin, 0);
  assert.equal(drillSpec(doc, slot, 90).spec.spin, 90);

  // The document's own type keeps its turn unless one is given.
  const turned = setNextSpec(doc, { ...slot.spec, spin: 45 }, slot.id);
  assert.equal(drillSpec(turned).spec.spin, 45);
  assert.equal(drillSpec(turned, null, 0).spec.spin, 0);

  assert.throws(() => drillSpec(doc, null, 90), /"turn" is for a hole with a direction.*M3 socket cap/);
});

test("drillHoles takes the spec it is given", () => {
  const { spec, presetId } = drillSpec(newDoc(), getPreset("skadis-slot"), 90);
  const { doc } = drillHoles(newDoc(), { side: "front", spots: [[0, 0, 2]], spec, presetId }, plate);
  assert.equal(doc.holes[0].presetId, "skadis-slot");
  assert.equal(doc.holes[0].spec.kind, "rectangle");
  assert.equal(doc.holes[0].spec.spin, 90);
  assert.equal(doc.nextPresetId, "m3-cap", "the type for the next click stays the user's");
});

test("holeTypeLabel: the preset's name while the hole still is it, a description once it is not", () => {
  const doc = newDoc();
  assert.equal(holeTypeLabel({ spec: doc.nextSpec, presetId: "m3-cap" }), "M3 socket cap");
  const wider = { ...doc.nextSpec, diameter: doc.nextSpec.diameter + 1 };
  assert.notEqual(holeTypeLabel({ spec: wider, presetId: "m3-cap" }), "M3 socket cap");
  assert.match(holeTypeLabel({ spec: wider, presetId: "m3-cap" }), /^Ø/);
  assert.match(holeTypeLabel({ spec: doc.nextSpec, presetId: null }), /^Ø/);
});

test("drillSpec sets a type's sizes, and refuses a name it hasn't got or a number it can't be", () => {
  const doc = newDoc();
  const rect = getPreset("shape-rect");
  assert.deepEqual(sizeFields(drillSpec(doc, rect).spec), [
    "width",
    "height",
    "cornerRadius",
    "depth",
    "chamfer",
  ]);

  const pocket = drillSpec(doc, rect, undefined, { width: 23, height: 23, depth: 2 });
  assert.equal(pocket.presetId, "shape-rect");
  assert.deepEqual(pocket.spec, {
    kind: "rectangle",
    width: 23,
    height: 23,
    cornerRadius: 0,
    depth: 2,
    chamfer: 0,
    spin: 0,
  });
  assert.equal(drillSpec(doc, rect, 90, { depth: 2 }).spec.spin, 90, "a size and a turn together");
  assert.equal(holeTypeLabel(pocket), "Rectangle 23×23, 2 deep");
  // The next holes' own type takes sizes too.
  assert.equal(drillSpec(doc, null, undefined, { depth: 6 }).spec.depth, 6);

  assert.throws(
    () => drillSpec(doc, rect, undefined, { lenght: 5 }),
    /^Error: Rectangular cutout has no size "lenght"\. It has width, height, cornerRadius, depth, chamfer\.$/,
  );
  assert.throws(() => drillSpec(doc, rect, undefined, { spin: 90 }), /has no size "spin"/);
  assert.throws(() => drillSpec(doc, rect, undefined, { kind: 1 }), /has no size "kind"/);
  assert.throws(
    () => drillSpec(doc, rect, undefined, { width: -4 }),
    /^Error: "width" can't be -4 for Rectangular cutout\.$/,
  );
  assert.throws(() => drillSpec(doc, rect, undefined, { width: 0 }), /"width" can't be 0/);
});
