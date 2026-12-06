import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import * as fflate from "three/examples/jsm/libs/fflate.module.js";

import {
  overrideAssignments,
  projectClosure,
  projectFolderName,
  scadProjectFiles,
  writeScadProject,
} from "../../src/lib/scadProject.js";
import { resolveInclude, scanIncludes } from "../../src/lib/scadIncludes.js";

// A small stand-in for sync-scad.mjs's bundle: a part that includes a
// library, which uses another, and a part that imports a mesh.
const bundle = {
  files: {
    "lib/constants.scad": "FIT_CLEARANCE = 0.15;\n",
    "lib/slots.scad": "include <constants.scad>\nmodule slot() {}\n",
    "parts/basics/plate.scad": "include <../../lib/slots.scad>\nmodule plate(w = 1) { cube(w); }\n",
    "parts/klippt/base.scad": 'module klippt_base() { import("base.stl"); }\n',
    "parts/unused/other.scad": "module other() {}\n",
  },
  importers: ["parts/klippt/base.scad"],
};
const assets = {
  "parts/klippt/base.stl": new Uint8Array([1, 2, 3]),
  "parts/deckmate/innie.stl": new Uint8Array([4]),
};
const main = "include <../parts/basics/plate.scad>\nplate(w = 2);\n";
const text = (bytes) => fflate.strFromU8(bytes);

test("the closure is what the main file reaches, and nothing else", () => {
  const { paths, importers } = projectClosure(bundle, main);
  assert.deepEqual(paths, ["lib/constants.scad", "lib/slots.scad", "parts/basics/plate.scad"]);
  assert.deepEqual(importers, []);
});

test("the project holds the main file, its closure and a README", () => {
  const { folder, mainPath, files } = scadProjectFiles({
    name: "My plate",
    mainSource: main,
    bundle,
    parts: [{ name: "Flat plate", system: "Basics", license: "MIT" }],
  });
  assert.equal(folder, "My-plate");
  assert.equal(mainPath, "assemblies/My-plate.scad");
  assert.deepEqual(Object.keys(files).sort(), [
    "README.txt",
    "assemblies/My-plate.scad",
    "lib/constants.scad",
    "lib/slots.scad",
    "parts/basics/plate.scad",
  ]);
  assert.equal(text(files[mainPath]), main);
  const readme = text(files["README.txt"]);
  assert.match(readme, /assemblies\/My-plate\.scad/);
  assert.match(readme, /Flat plate \(Basics\): MIT/);
});

test("Settings overrides are appended as assignments, after every include", () => {
  const { mainPath, files } = scadProjectFiles({
    name: "plate",
    mainSource: main,
    bundle,
    overrides: { FIT_CLEARANCE: 0.2, $fa: 6 },
  });
  const source = text(files[mainPath]);
  assert.ok(source.startsWith(main));
  assert.match(source, /\nFIT_CLEARANCE = 0\.2;\n\$fa = 6;\n$/);
  assert.match(text(files["README.txt"]), /printer and grid settings/);
  assert.equal(overrideAssignments({}), "");
  assert.equal(overrideAssignments(null), "");
});

test("an override's name or value can't smuggle source in", () => {
  assert.throws(() => overrideAssignments({ "x; cube(1)": 1 }));
  assert.throws(() => overrideAssignments({ x: Infinity }));
});

test("a part that imports a mesh brings that mesh, and only that one", () => {
  const klippt = "include <../parts/klippt/base.scad>\nklippt_base();\n";
  const { files } = scadProjectFiles({ name: "k", mainSource: klippt, bundle, assets });
  assert.deepEqual(files["parts/klippt/base.stl"], assets["parts/klippt/base.stl"]);
  assert.ok(!("parts/deckmate/innie.stl" in files));
  assert.throws(() => scadProjectFiles({ name: "k", mainSource: klippt, bundle }), /bundled meshes/);
});

test("a bench's imported meshes sit beside the main file", () => {
  const bytes = new Uint8Array([9, 9]);
  const { files } = scadProjectFiles({
    name: "b",
    mainSource: main,
    bundle,
    importedFiles: new Map([["imports/abc.stl", bytes.buffer]]),
  });
  assert.deepEqual(files["assemblies/imports/abc.stl"], bytes);
  assert.throws(
    () =>
      scadProjectFiles({ name: "b", mainSource: main, bundle, importedFiles: [["../../etc/x.stl", bytes]] }),
    /leaves the project/,
  );
});

test("a multi-body bench's README names the bodies", () => {
  const { files } = scadProjectFiles({ name: "b", mainSource: main, bundle, bodies: ["root", "n1"] });
  assert.match(text(files["README.txt"]), /part = "n1";/);
});

test("folder names are safe everywhere, and never empty", () => {
  assert.equal(projectFolderName("Wall hook / v2"), "Wall-hook-v2");
  assert.equal(projectFolderName("..\\..\\evil"), "evil");
  assert.equal(projectFolderName("Skådis"), "Skadis");
  assert.equal(projectFolderName(""), "connector-foundry-project");
});

test("the zip unpacks to one folder", () => {
  const { filename, bytes } = writeScadProject({ name: "My plate", mainSource: main, bundle });
  assert.equal(filename, "My-plate-openscad.zip");
  const names = Object.keys(fflate.unzipSync(bytes));
  assert.ok(names.length >= 5);
  assert.ok(names.every((name) => name.startsWith("My-plate/")));
});

// Against the real bundle, when sync-scad has run: every include in every
// packed file that the bundle can satisfy must resolve to a packed file, for every catalogue part, or
// OpenSCAD opens the project to "Can't open include file".
const BUNDLE = new URL("../../public/scad-bundle.json", import.meta.url);
const CATALOGUE = new URL("../../public/catalogue.json", import.meta.url);
test(
  "every catalogue part's project is self-contained",
  { skip: !fs.existsSync(BUNDLE) || !fs.existsSync(CATALOGUE) },
  () => {
    const real = JSON.parse(fs.readFileSync(BUNDLE, "utf8"));
    const { parts } = JSON.parse(fs.readFileSync(CATALOGUE, "utf8"));
    assert.ok(parts.length > 0);
    for (const part of parts) {
      const source = `include <../${part.file}>\n${part.module}();\n`;
      const { paths, importers } = projectClosure(real, source);
      const packed = new Set(paths);
      assert.ok(packed.has(part.file), `${part.id}: its own file is packed`);
      for (const path of paths) {
        for (const statement of scanIncludes(real.files[path])) {
          const target = resolveInclude(`/${path}`, statement.target).slice(1);
          // A target the bundle never had (an upstream's optional library,
          // which the browser's render does without too) is not ours to pack.
          if (!Object.hasOwn(real.files, target)) continue;
          assert.ok(
            packed.has(target),
            `${part.id}: ${path} includes ${statement.target}, which is not packed`,
          );
        }
      }
      for (const importer of importers) assert.ok(real.importers.includes(importer));
    }
  },
);
