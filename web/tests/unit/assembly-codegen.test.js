import test from "node:test";
import assert from "node:assert/strict";

import {
  addChild,
  compileToScad,
  createAssembly,
  normalizeSpin,
  updateChildAnchor,
} from "../../src/lib/assembly.js";

const parts = new Map([
  [
    "basics/plate",
    {
      id: "basics/plate",
      name: "Plate",
      file: "parts/basics/plate.scad",
      module: "basic_plate",
      anchors: ["bot", "xpos"],
    },
  ],
  [
    "gopro/double",
    { id: "gopro/double", name: "GoPro", file: "parts/gopro/double.scad", module: "gopro_double" },
  ],
]);

// Built by hand rather than through addChild(), so the ids don't depend
// on the session's id counter.
function node(fields) {
  return { params: {}, joint: "fused", childAnchor: "mount", overlap: 0, spin: 0, shift: [0, 0], ...fields };
}

function smallTree() {
  return {
    root: { id: "root", partId: "basics/plate", params: { w: 40, label: 'a"b' } },
    nodes: [
      node({
        id: "c1",
        parentId: "root",
        partId: "basics/plate",
        params: { w: 20 },
        slotName: "mount",
        overlap: -0.5,
        spin: 90,
      }),
      node({
        id: "c2",
        parentId: "c1",
        partId: "gopro/double",
        slotName: "bot",
        joint: "bolted",
        spin: -1e-9,
      }),
    ],
    cropTo: "root",
  };
}

test("a fused + bolted tree with a crop, spin and offset compiles to the expected source", () => {
  const expected = `include <../vendor/BOSL2/std.scad>
include <../lib/joints.scad>
include <../parts/basics/plate.scad>
include <../parts/gopro/double.scad>


part = "all"; // ["root","c2"]

// Crop: everything outside the vertical outline of root (Plate) is cut away.
intersection() {
    if (part == "all" || part == "root")
        basic_plate(w=40, label="a\\"b") {
            attach("mount", "mount", overlap=0.5, spin=90) basic_plate(w=20) {
                attach("bot", "mount") bolted_flange_a();
                if (part == "all" || part == "c2")
                    {
                        attach("bot", "mount", overlap=-4) bolted_flange_b();
                        attach("bot", "mount", overlap=-8) gopro_double();
                    }
                else
                    {
                        attach("bot", "mount", overlap=-4) hide_this() bolted_flange_b();
                        attach("bot", "mount", overlap=-8) hide_this() gopro_double();
                    }
            }
        }
    else
        hide_this() basic_plate(w=40, label="a\\"b") {
            attach("mount", "mount", overlap=0.5, spin=90) hide_this() basic_plate(w=20) {
                attach("bot", "mount") hide_this() bolted_flange_a();
                if (part == "all" || part == "c2")
                    {
                        attach("bot", "mount", overlap=-4) bolted_flange_b();
                        attach("bot", "mount", overlap=-8) gopro_double();
                    }
                else
                    {
                        attach("bot", "mount", overlap=-4) hide_this() bolted_flange_b();
                        attach("bot", "mount", overlap=-8) hide_this() gopro_double();
                    }
            }
        }
    linear_extrude(height = 1000, center = true) fill() projection()
        show_only("crop")
            tag_this("crop") basic_plate(w=40, label="a\\"b") {
                    attach("mount", "mount", overlap=0.5, spin=90) basic_plate(w=20) {
                        attach("bot", "mount") bolted_flange_a();
                        {
                                attach("bot", "mount", overlap=-4) bolted_flange_b();
                                attach("bot", "mount", overlap=-8) gopro_double();
                            }
                    }
                }
}
`;
  assert.equal(compileToScad(smallTree(), parts), expected);
});

test("a pin joint includes the hidden two-ended BitBeam pin helper", () => {
  const pinParts = new Map(parts);
  pinParts.set("bitbeam/pin-joint", {
    id: "bitbeam/pin-joint",
    name: "Pin joint helper",
    file: "parts/bitbeam/pin_joint.scad",
    module: "bitbeam_joint_pin",
  });
  const tree = {
    root: { id: "root", partId: "basics/plate", params: { w: 40 } },
    nodes: [
      node({ id: "pin-child", parentId: "root", partId: "basics/plate", slotName: "mount", joint: "pin" }),
    ],
  };

  const scad = compileToScad(tree, pinParts);
  assert.match(scad, /include <\.\.\/parts\/bitbeam\/pin_joint\.scad>/);
  assert.match(scad, /bitbeam_joint_pin\(\)/);
  assert.doesNotMatch(scad, /bitbeam_pin\(\)/);
});

test("a quote in a slot or anchor name stays inside its string literal", () => {
  const tree = smallTree();
  tree.nodes[0].slotName = 'mount"); evil(); //';
  tree.nodes[1].childAnchor = 'a"b';
  const scad = compileToScad(tree, parts);
  assert.match(scad, /attach\("mount\\"\); evil\(\); \/\/", "mount", overlap=0\.5, spin=90\)/);
  assert.match(scad, /attach\("bot", "a\\"b", overlap=-8\)/);
  // Every attach( line has balanced, properly closed string literals: no
  // unescaped quote is left over once the escaped ones are removed.
  for (const line of scad.split("\n").filter((l) => l.includes("attach("))) {
    const quotes = line.replace(/\\./g, "").match(/"/g) ?? [];
    assert.equal(quotes.length % 2, 0, line);
  }
});

test("a line break in a cropped part's name can't end the comment", () => {
  const named = new Map(parts);
  named.set("basics/plate", { ...parts.get("basics/plate"), name: "Plate\ncube(1000);\r x" });
  const scad = compileToScad(smallTree(), named);
  assert.match(scad, /^\/\/ Crop: .*\(Plate cube\(1000\); x\) is cut away\.$/m);
  assert.doesNotMatch(scad, /^cube\(1000\);/m);
});

test("a bad parameter key or non-finite offset makes compileToScad throw", () => {
  const badKey = smallTree();
  badKey.nodes[0].params = { "w=1);evil(": 1 };
  assert.throws(() => compileToScad(badKey, parts), /valid OpenSCAD parameter name/);
  const badOverlap = smallTree();
  badOverlap.nodes[0].overlap = -Infinity;
  assert.throws(() => compileToScad(badOverlap, parts), /Cannot pass Infinity/);
});

test("an imported part's anchor names are quoted in its generated wrapper", () => {
  const imported = {
    id: "imported:7",
    kind: "imported",
    name: "x.stl",
    extents: [10, 10, 10],
    center: [0, 0, 5],
    anchors: [{ name: 'top"', point: [0, 0, 5], normal: [0, 0, 1] }],
  };
  const tree = { root: { id: "root", partId: "imported:7", params: {} }, nodes: [] };
  const scad = compileToScad(tree, new Map([["imported:7", imported]]));
  assert.match(scad, /named_anchor\("top\\"", \[0, 0, 5\], \[0, 0, 1\], 0\)/);
  assert.match(scad, /import\("imports\/7\.stl"\);/);
});

test("normalizeSpin stays in [0, 360) and never returns -0", () => {
  assert.equal(normalizeSpin(-1e-9), 0);
  assert.equal(normalizeSpin(359.9999999), 0);
  assert.ok(Object.is(normalizeSpin(-0), 0));
  assert.ok(Object.is(normalizeSpin(-360), 0));
  assert.equal(normalizeSpin(-90), 270);
  assert.equal(normalizeSpin(720.25), 0.25);
  assert.equal(normalizeSpin(90 + 1e-12), 90);
  assert.equal(normalizeSpin(NaN), 0);
  for (const spin of [-1e-7, 1e300, -1e300, 359.9999996, -359.9999996]) {
    const out = normalizeSpin(spin);
    assert.ok(out >= 0 && out < 360, `${spin} -> ${out}`);
  }
});

test("a part attached by a side anchor is attached by that name, and re-attached by another", () => {
  const beams = new Map([
    ["bitbeam/beam", { id: "bitbeam/beam", file: "parts/bitbeam/beam.scad", module: "bitbeam_beam" }],
  ]);
  let a = addChild(createAssembly("bitbeam/beam", {}), {
    parentId: "root",
    partId: "bitbeam/beam",
    params: {},
    slotName: "ypos",
    childAnchor: "yneg",
    spin: 180,
  });
  const id = a.nodes[0].id;
  assert.match(compileToScad(a, beams), /attach\("ypos", "yneg", spin=180\) bitbeam_beam\(\);/);

  // Without a spin of its own the change keeps the one there is; with one, it is set.
  a = updateChildAnchor(a, id, "ypos");
  assert.deepEqual([a.nodes[0].childAnchor, a.nodes[0].spin], ["ypos", 180]);
  a = updateChildAnchor(a, id, "mount", 450);
  assert.deepEqual([a.nodes[0].childAnchor, a.nodes[0].spin], ["mount", 90]);

  // Nothing to do, the root, or a face a part of its own sits on: unchanged.
  assert.equal(updateChildAnchor(a, id, "mount"), a);
  assert.equal(updateChildAnchor(a, "root", "yneg"), a);
  const stacked = addChild(a, { parentId: id, partId: "bitbeam/beam", params: {}, slotName: "ypos" });
  assert.equal(updateChildAnchor(stacked, id, "ypos"), stacked);
  assert.notEqual(updateChildAnchor(stacked, id, "yneg"), stacked);
});
