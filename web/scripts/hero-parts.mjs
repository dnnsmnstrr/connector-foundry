// Renders the landing page hero's parts (src/site/heroPairs.js) through
// the same openscad-wasm build the app's worker uses, and packs them into
// src/site/assets/hero-parts.bin (src/site/heroMeshes.js has the format).
//
// The result is committed, like the gallery renders in docs/img/: a few
// seconds of rendering per part has no place in every build, and a hero
// a release behind a part's latest geometry harms nobody. Run it after
// changing a hero part or the pair list:
//
//   npm run sync-scad && node scripts/hero-parts.mjs
//
// Each pair is two meshes in the base part's frame: the base alone, and
// the attached part where the Bench would put it — rendered as the base
// with the part attached to its "mount" slot, everything but the
// attached part hidden with BOSL2's show_only(). The hero then only has
// to lift the attached part along Z to take the pair apart. A base that
// stands in several pairs is stored once (heroPairs.js's meshNames()).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HERO_PAIRS, meshNames } from "../src/site/heroPairs.js";
import { encodeMeshes, indexStl } from "../src/site/heroMeshes.js";
import { callArgs, scadLiteral } from "../src/lib/scadLiteral.js";
import { readPublic, renderStl } from "./wasm-render.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(__dirname, "..");
const OUT = path.join(WEB, "src", "site", "assets", "hero-parts.bin");
const TAG = "hero_attached";

const catalogue = readPublic("catalogue.json");

function catalogueEntry(id) {
  const part = catalogue.parts.find((p) => p.id === id);
  if (!part) throw new Error(`${id} is not in the catalogue`);
  return part;
}

const render = async (source) => indexStl(await renderStl(source));

const meshes = [];
const renderedBases = new Set();
for (const pair of HERO_PAIRS) {
  const names = meshNames(pair);
  const base = catalogueEntry(pair.base.part);
  const attached = catalogueEntry(pair.attached.part);
  const baseCall = `${base.module}(${callArgs({ ...base.defaults, ...pair.base.params })})`;
  const attachedParams = { ...attached.defaults, ...attached.attached_defaults, ...pair.attached.params };
  // The base on its own includes only its own file, as the Library
  // renders it — a file's top-level settings can change another part's
  // facets, and a base shared by two pairs must come out the same.
  const baseInclude = `include <../vendor/BOSL2/std.scad>\ninclude <../${base.file}>`;
  const started = Date.now();
  const baseMesh = renderedBases.has(names.base) ? null : await render(`${baseInclude}\n${baseCall};\n`);
  const attachedMesh = await render(
    `${baseInclude}\ninclude <../${attached.file}>\nshow_only(${scadLiteral(TAG)}) ${baseCall} ` +
      `attach(${scadLiteral("mount")}, ${scadLiteral("mount")}) tag(${scadLiteral(TAG)}) ` +
      `${attached.module}(${callArgs(attachedParams)});\n`,
  );
  if (baseMesh) {
    meshes.push({ name: names.base, ...baseMesh });
    renderedBases.add(names.base);
  }
  meshes.push({ name: names.attached, ...attachedMesh });
  const baseTriangles = baseMesh ? baseMesh.indices.length / 3 : "(shared)";
  console.log(
    `${pair.key}: ${baseTriangles} + ${attachedMesh.indices.length / 3} triangles ` +
      `(${((Date.now() - started) / 1000).toFixed(1)} s)`,
  );
}

const bytes = encodeMeshes(meshes);
fs.writeFileSync(OUT, bytes);
console.log(`wrote ${path.relative(WEB, OUT)} (${(bytes.length / 1024).toFixed(1)} KB)`);
