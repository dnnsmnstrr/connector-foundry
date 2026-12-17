// Renders OpenSCAD source in Node through the same openscad-wasm build
// and the same bundle of sources the app's worker uses, for the build
// scripts that need a part's mesh and must not need a native OpenSCAD:
// the landing page hero's meshes (hero-parts.mjs) and the gallery's
// pictures (gallery-renders.mjs).
//
// Run `npm run sync-scad` first: the sources come from
// public/scad-bundle.json, not from the repository's folders.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createOpenSCAD } from "openscad-wasm";
import { callArgs } from "../src/lib/scadLiteral.js";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// Mounted where the worker mounts the bundle, with the stub in
// assemblies/ so the parts' relative includes resolve the same way.
const REPO_MOUNT = "/repo";
const MAIN = `${REPO_MOUNT}/assemblies/_script.scad`;

/** One of sync-scad's files in public/, parsed. */
export function readPublic(name) {
  const file = path.join(WEB, "public", name);
  if (!fs.existsSync(file)) throw new Error(`${file} is missing: run \`npm run sync-scad\` first`);
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

let bundleEntries = null;

// Every asset is mounted for every render here: a build script, not a phone.
function entries() {
  if (bundleEntries) return bundleEntries;
  const encoder = new TextEncoder();
  const bundle = readPublic("scad-bundle.json");
  const { assets } = readPublic("scad-assets.json");
  bundleEntries = [
    ...Object.entries(bundle.files).map(([rel, text]) => [`${REPO_MOUNT}/${rel}`, encoder.encode(text)]),
    ...Object.entries(assets ?? {}).map(([rel, base64]) => [
      `${REPO_MOUNT}/${rel}`,
      new Uint8Array(Buffer.from(base64, "base64")),
    ]),
  ];
  return bundleEntries;
}

/**
 * The source that renders one catalogue part alone, as the Library
 * renders it: only its own file included, since a file's top-level
 * settings can change another part's facets.
 * @param {{ file: string, module: string, defaults?: Record<string, unknown> }} part
 * @param {Record<string, unknown>} [params] over the part's defaults
 */
export function partSource(part, params = {}) {
  const call = `${part.module}(${callArgs({ ...part.defaults, ...params })})`;
  return `include <../vendor/BOSL2/std.scad>\ninclude <../${part.file}>\n${call};\n`;
}

/**
 * `source` rendered to a binary STL's bytes.
 * @param {string} source written as a file in the bundle's assemblies/ folder
 * @returns {Promise<Uint8Array>}
 */
export async function renderStl(source) {
  const errors = [];
  // One fresh instance per render: this openscad-wasm build can run
  // callMain only once per instance (see src/worker/openscad-worker.js).
  const instance = await createOpenSCAD({
    print: () => {},
    printErr: (text) => {
      // The bundle leaves out files a vendored library includes and the
      // parts never use (sync-scad.mjs). One that was needed after all
      // is followed by a warning about what it would have defined.
      if (/ERROR|WARNING/.test(text) && !/WARNING: Can't open include file/.test(text)) errors.push(text);
    },
  });
  const fsobj = instance.getInstance().FS;
  const made = new Set();
  for (const [file, bytes] of [...entries(), [MAIN, new TextEncoder().encode(source)]]) {
    let dir = "";
    for (const segment of file.split("/").slice(1, -1)) {
      dir += `/${segment}`;
      if (made.has(dir)) continue;
      try {
        fsobj.mkdir(dir);
      } catch {
        // already there
      }
      made.add(dir);
    }
    fsobj.writeFile(file, bytes);
  }
  const rc = instance
    .getInstance()
    .callMain([MAIN, "-o", "/out.stl", "--export-format=binstl", "--backend=Manifold"]);
  // A warning is as bad as an error here: a missing import renders an
  // empty cut and still exits 0.
  if (rc !== 0 || errors.length) throw new Error(`render failed:\n${errors.join("\n")}\n${source}`);
  return fsobj.readFile("/out.stl", { encoding: "binary" });
}
