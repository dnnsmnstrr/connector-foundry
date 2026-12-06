// Proves "Download OpenSCAD project" (src/lib/scadProject.js) against the
// real sources: every catalogue part, and a bolted bench, is packed into a
// project, unzipped into an OpenSCAD instance that holds NOTHING else, and
// rendered. The result must have the same bounding box and the same volume
// as the app's own render of that model (the whole bundle mounted and the
// Settings overrides passed as -D flags), and print no warning the app's
// render doesn't. A file the closure missed shows as "Can't open include
// file" and a different mesh; an override that the appended assignments
// don't carry shows as a different volume.
//
// Triangle counts are not compared: Manifold's triangulation of the same
// solid moves by a triangle or two with the text of the main file
// (bitbeam/plate: 18984 or 18982, whichever way the override is written),
// and the volume, summed from float32 corners, moves in its seventh digit.
//
// Not part of `npm test`: it renders each part twice through openscad-wasm
// (about two minutes). Run it after a change to scadProject.js,
// scadIncludes.js or the bundle's shape:
//
//   node scripts/sync-scad.mjs && node scripts/check-scad-projects.mjs [part-id-substring]
//
// With OPENSCAD_BIN set to a native OpenSCAD (a development snapshot, as
// for `make test`), each project is also unzipped into an empty folder on
// disk and rendered there by that program, with no flags and no library
// path: what someone who downloads the zip does. That render must match
// the app's too. A newer OpenSCAD may round a curve's last digit
// differently from the browser's build, so the volumes may differ by a
// thousandth where the two browser renders must agree to a hundred-
// thousandth.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createOpenSCAD } from "openscad-wasm";
import * as fflate from "three/examples/jsm/libs/fflate.module.js";
import { addChild, compileToScad, createAssembly } from "../src/lib/assembly.js";
import { callArgs, defineArgs } from "../src/lib/scadLiteral.js";
import { writeScadProject } from "../src/lib/scadProject.js";

const publicDir = new URL("../public/", import.meta.url);
const bundle = JSON.parse(fs.readFileSync(new URL("scad-bundle.json", publicDir), "utf8"));
const rawAssets = JSON.parse(fs.readFileSync(new URL("scad-assets.json", publicDir), "utf8")).assets;
const assets = Object.fromEntries(
  Object.entries(rawAssets).map(([path, base64]) => [path, new Uint8Array(Buffer.from(base64, "base64"))]),
);
const { parts } = JSON.parse(fs.readFileSync(new URL("catalogue.json", publicDir), "utf8"));
const partsById = new Map(parts.map((part) => [part.id, part]));

// A clearance no part has as its default, so a project that dropped the
// override renders a different size from the app.
const overrides = { FIT_CLEARANCE: 0.3 };

function writeTree(fsobj, files, root) {
  for (const [path, data] of Object.entries(files)) {
    const full = `${root}/${path}`;
    let dir = "";
    for (const segment of full.split("/").slice(1, -1)) {
      dir += `/${segment}`;
      try {
        fsobj.mkdir(dir);
      } catch {
        // already there
      }
    }
    fsobj.writeFile(full, data);
  }
}

// Triangle count, bounding box and enclosed volume of a binary STL.
function summary(stl) {
  const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
  const count = view.getUint32(80, true);
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  let volume = 0;
  for (let t = 0; t < count; t++) {
    const p = [];
    for (let v = 0; v < 3; v++) {
      for (let axis = 0; axis < 3; axis++) {
        const value = view.getFloat32(84 + t * 50 + 12 + v * 12 + axis * 4, true);
        p.push(value);
        box[axis] = Math.min(box[axis], value);
        box[axis + 3] = Math.max(box[axis + 3], value);
      }
    }
    // The signed volume of the tetrahedron this triangle makes with the origin.
    volume +=
      (p[0] * (p[4] * p[8] - p[5] * p[7]) -
        p[1] * (p[3] * p[8] - p[5] * p[6]) +
        p[2] * (p[3] * p[7] - p[4] * p[6])) /
      6;
  }
  return { count, volume, box: box.map((n) => Math.round(n * 1000) / 1000) };
}

async function render(files, root, mainPath, extraArgs, messages) {
  const instance = await createOpenSCAD({
    print: () => {},
    printErr: (text) => /ERROR|WARNING|Can't open/.test(text) && messages.push(text),
  });
  const os = instance.getInstance();
  writeTree(os.FS, files, root);
  const rc = os.callMain([
    mainPath,
    "-o",
    "/out.stl",
    "--export-format=binstl",
    "--backend=Manifold",
    ...extraArgs,
  ]);
  if (rc !== 0) return null;
  return summary(os.FS.readFile("/out.stl", { encoding: "binary" }));
}

const nativeBin = process.env.OPENSCAD_BIN;

// The project as a folder on disk, rendered by the native program.
function renderNative(files, mainPath, messages) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "foundry-project-"));
  try {
    for (const [file, data] of Object.entries(files)) {
      const full = path.join(dir, file);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, data);
    }
    const out = path.join(dir, "out.stl");
    const run = spawnSync(
      nativeBin,
      [path.join(dir, mainPath), "-o", out, "--export-format=binstl", "--backend=Manifold"],
      { encoding: "utf8", env: { ...process.env, OPENSCADPATH: "" } },
    );
    // A file the zip lacks is a warning, not a failure, to OpenSCAD.
    for (const line of String(run.stderr ?? "").split("\n")) {
      if (/Can't open|ERROR/.test(line)) messages.push(line.trim());
    }
    if (run.status !== 0 || !fs.existsSync(out)) {
      messages.push(
        `exit ${run.status}: ${String(run.stderr ?? run.error ?? "")
          .trim()
          .split("\n")
          .pop()}`,
      );
      return null;
    }
    return summary(new Uint8Array(fs.readFileSync(out)));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const encoder = new TextEncoder();
const bundleFiles = {
  ...Object.fromEntries(Object.entries(bundle.files).map(([path, source]) => [path, encoder.encode(source)])),
  ...assets,
};

/** @param {string} name @param {string} mainSource */
async function check(name, mainSource) {
  // The app's render: everything mounted, overrides as -D.
  const appMessages = [];
  const app = await render(
    { ...bundleFiles, "assemblies/_main.scad": encoder.encode(mainSource) },
    "/repo",
    "/repo/assemblies/_main.scad",
    defineArgs(overrides),
    appMessages,
  );
  // The project's: only what the zip holds, no flags.
  const { bytes } = writeScadProject({ name, mainSource, bundle, assets, overrides });
  const files = fflate.unzipSync(bytes);
  const mainPath = Object.keys(files).find((path) => path.includes("/assemblies/") && path.endsWith(".scad"));
  const messages = [];
  const project = await render(files, "", `/${mainPath}`, [], messages);
  const same =
    app &&
    project &&
    String(app.box) === String(project.box) &&
    Math.abs(app.volume - project.volume) <= 1e-5 * Math.abs(app.volume);
  // A warning both renders print is the part's own (bitbeam/axle's upstream
  // library asks for a gears file it never needed); only a new one counts.
  // Paths differ between the two trees, so compare the text after them.
  const bare = (text) => text.replace(/\/[\w./-]*\//g, "");
  const known = new Set(appMessages.map(bare));
  const added = messages.filter((text) => !known.has(bare(text)));
  // A part the browser itself can't render (its own limit) is not this export's failure.
  if (!app) return { name, ok: null, note: `the app's own render fails: ${appMessages[0] ?? "no message"}` };
  if (!same || added.length) {
    return {
      name,
      ok: false,
      note: `${added[0] ?? ""} app ${JSON.stringify(app)} project ${JSON.stringify(project)}`,
    };
  }
  let native = "";
  if (nativeBin) {
    const nativeMessages = [];
    const made = renderNative(files, mainPath, nativeMessages);
    const close =
      made &&
      made.box.every((value, axis) => Math.abs(value - app.box[axis]) <= 0.01) &&
      Math.abs(made.volume - app.volume) <= 1e-3 * Math.abs(app.volume);
    // The part's own warnings (known from the app's render) don't count.
    const missing = nativeMessages.filter((text) => !known.has(bare(text)));
    if (!close || missing.length) {
      return {
        name,
        ok: false,
        note: `native: ${missing[0] ?? nativeMessages[0] ?? ""} app ${JSON.stringify(app)} native ${JSON.stringify(made)}`,
      };
    }
    native = `, native ${made.count} triangles`;
  }
  return {
    name,
    ok: true,
    note: `${Object.keys(files).length} files, ${bytes.length} bytes, ${app.count} triangles${native}`,
  };
}

const only = process.argv[2];
const cases = parts
  .filter((part) => !only || part.id.includes(only))
  .map((part) => [part.id, `include <../${part.file}>\n${part.module}(${callArgs(part.defaults ?? {})});\n`]);
if (!only || "bench".includes(only)) {
  // A bench with a joint that makes a second body and pulls in lib/joints.scad.
  let bench = createAssembly("basics/plate", partsById.get("basics/plate").defaults);
  bench = addChild(bench, {
    parentId: "root",
    partId: "gopro/double",
    params: partsById.get("gopro/double").defaults,
    slotName: "mount",
    joint: "bolted",
  });
  cases.push(["bench: plate + bolted GoPro buckle", compileToScad(bench, partsById)]);
}

let failed = 0;
for (const [name, source] of cases) {
  const result = await check(name.replace(/[^\w-]+/g, "-"), source);
  if (result.ok === false) failed++;
  console.log(result.ok === true ? "ok  " : result.ok === null ? "skip" : "FAIL", name, "-", result.note);
}
console.log(
  failed ? `${failed} of ${cases.length} failed` : `all ${cases.length} projects render as the app does`,
);
process.exitCode = failed ? 1 : 0;
