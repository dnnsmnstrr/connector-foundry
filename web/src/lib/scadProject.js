// "Download OpenSCAD project": a zip that opens in OpenSCAD on its own.
//
// "Download .scad" hands over one generated file whose includes point at
// this repository (`include <../parts/gridfinity/base.scad>`): it is
// meant to be dropped into a checkout's assemblies/ folder, and anywhere
// else OpenSCAD opens it to "Can't open include file". This module packs
// that same file with everything it reaches: the sources its includes
// lead to (the closure scadIncludes.js already works out for a render),
// the meshes those sources import(), a bench's own imported meshes, and
// the Settings values a render passes as -D flags, written out as
// assignments. The folder layout is the repository's, so every relative
// include resolves as it does in the browser and in a checkout.
//
// The sources come from the same bundle the browser renders from
// (sync-scad.mjs's scad-bundle.json), so they are the comment-stripped
// copies: each file keeps its leading block, where an upstream's
// copyright and licence notice sits, and the README written into the zip
// names the parts' licences and where the full sources live.
//
// Pure: the caller fetches the bundle (scadProjectClient.js) and this
// only arranges bytes, so the unit test runs it in Node against the real
// bundle and reads the zip back.
import * as fflate from "three/examples/jsm/libs/fflate.module.js";
import { indexIncludes, reachableFiles } from "./scadIncludes.js";
import { scadIdentifier, scadLiteral } from "./scadLiteral.js";

// The generated main file's includes are written relative to the
// repository's assemblies/ folder (assembly.js, screwHoles.js), so that
// is where it goes in the zip too.
const MAIN_DIR = "assemblies";
// The include index wants absolute paths; any root will do, since only
// the relative layout matters.
const ROOT = "/project";

const GUIDE_URL = "https://connectorfoundry.org/docs/interop/";
const LICENCES_URL = "https://connectorfoundry.org/docs/licences/";
const REPO_URL = "https://github.com/dnnsmnstrr/connector-foundry";

/**
 * A file or folder name that is safe in a zip on every platform: the
 * characters Windows and macOS both take, no leading dot, never empty.
 * @param {string} name
 */
export function projectFolderName(name) {
  const cleaned = String(name ?? "")
    .normalize("NFKD")
    // The accents NFKD split off, so "Skådis" reads "Skadis", not "Ska-dis".
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return cleaned || "connector-foundry-project";
}

/**
 * The bundle files a main source reaches, as repo-relative paths, and
 * which of them import() a bundled mesh.
 * @param {{ files: Record<string, string>, importers?: string[] }} bundle
 * @param {string} mainSource written as if it sat in assemblies/
 * @returns {{ paths: string[], importers: string[] }}
 */
export function projectClosure(bundle, mainSource) {
  const sources = Object.entries(bundle.files).map(
    ([rel, source]) => /** @type {[string, string]} */ ([`${ROOT}/${rel}`, source]),
  );
  const index = indexIncludes(sources);
  const reached = reachableFiles(index, `${ROOT}/${MAIN_DIR}/main.scad`, mainSource);
  const paths = [...reached].map((path) => path.slice(ROOT.length + 1)).sort();
  const importerSet = new Set(Array.isArray(bundle.importers) ? bundle.importers : []);
  return { paths, importers: paths.filter((path) => importerSet.has(path)) };
}

/**
 * The Settings a render passes as -D flags, as the assignments that do
 * the same job in a file: OpenSCAD applies -D by appending exactly these
 * to the main file, where the last assignment of a name wins over an
 * included file's.
 * @param {Record<string, any> | null | undefined} overrides
 * @returns {string} empty when there are none
 */
export function overrideAssignments(overrides) {
  const entries = Object.entries(overrides ?? {});
  if (!entries.length) return "";
  return [
    "",
    "// Printer and grid settings, as set in Connector Foundry's Settings.",
    "// They override the defaults in lib/constants.scad; delete a line to get the default back.",
    ...entries.map(([key, value]) => `${scadIdentifier(key)} = ${scadLiteral(value)};`),
    "",
  ].join("\n");
}

/**
 * @typedef {{ name: string, system?: string, license?: string, source?: string }} ProjectPart
 */

/**
 * @param {{ title: string, mainPath: string, parts: ProjectPart[], bodies?: string[],
 *   hasOverrides: boolean, appVersion?: string }} about
 */
function readme({ title, mainPath, parts, bodies, hasOverrides, appVersion }) {
  const lines = [
    `${title} - an OpenSCAD project from Connector Foundry`,
    "",
    "Open this file in OpenSCAD:",
    "",
    `    ${mainPath}`,
    "",
    "Then press F5 to preview it or F6 to render it, and export from the File menu.",
    "Keep the folders beside it as they are: the file includes the sources in lib/,",
    "parts/ and vendor/ by their relative paths.",
    "",
    "Which OpenSCAD: use a 2025 or later development snapshot",
    "(https://openscad.org/downloads.html#snapshots) with the Manifold backend",
    "(Preferences > Advanced > 3D Rendering > Backend: Manifold). The 2021.01 release",
    "has no Manifold backend and can take many minutes on these parts, or fail.",
    "",
  ];
  if (bodies && bodies.length > 1) {
    lines.push(
      'This bench prints as several bodies. The line `part = "all";` near the top of',
      "the file picks which one is rendered; set it to one of:",
      "",
      ...bodies.map((tag) => `    part = ${JSON.stringify(tag)};`),
      "",
    );
  }
  if (hasOverrides) {
    lines.push(
      "The printer and grid settings you had in the app are written at the end of the",
      "file, so the model renders at the same size as the app's download.",
      "",
    );
  }
  lines.push("Parts and licences", "");
  for (const part of parts) {
    const system = part.system ? ` (${part.system})` : "";
    lines.push(`  - ${part.name}${system}: ${part.license || "see the licences guide"}`);
    if (part.source) lines.push(`      ${part.source}`);
  }
  lines.push(
    "",
    "Each source file keeps its upstream's copyright and licence notice at its top;",
    "the rest of the comments are stripped to keep the download small. The full",
    `sources are at ${REPO_URL}.`,
    `What each licence lets you do with a print or a changed part: ${LICENCES_URL}`,
    "",
    `Working with other CAD tools and slicers: ${GUIDE_URL}`,
    "",
    appVersion ? `Made with Connector Foundry ${appVersion}.` : "Made with Connector Foundry.",
    "",
  );
  return lines.join("\n");
}

/**
 * The project's files, keyed by their path inside the project folder.
 * Throws when the main source reaches a mesh importer and no assets were
 * given, rather than writing a project that renders with a hole in it.
 * @param {{
 *   name: string,
 *   mainSource: string,
 *   bundle: { files: Record<string, string>, importers?: string[] },
 *   assets?: Record<string, Uint8Array> | null,
 *   importedFiles?: Iterable<[string, ArrayBuffer | ArrayBufferView]>,
 *   overrides?: Record<string, any> | null,
 *   parts?: ProjectPart[],
 *   bodies?: string[],
 *   appVersion?: string,
 * }} project `importedFiles` are paths relative to the main file, as
 *   compileToScad() and holesToScad() name them
 * @returns {{ folder: string, mainPath: string, files: Record<string, Uint8Array> }}
 */
export function scadProjectFiles({
  name,
  mainSource,
  bundle,
  assets,
  importedFiles,
  overrides,
  parts = [],
  bodies,
  appVersion,
}) {
  if (typeof mainSource !== "string" || !mainSource.trim())
    throw new TypeError("No OpenSCAD source to pack.");
  const folder = projectFolderName(name);
  const mainPath = `${MAIN_DIR}/${folder}.scad`;
  const { paths, importers } = projectClosure(bundle, mainSource);

  /** @type {Record<string, Uint8Array>} */
  const files = {};
  const assignments = overrideAssignments(overrides);
  files[mainPath] = fflate.strToU8(mainSource + assignments);
  for (const path of paths) files[path] = fflate.strToU8(bundle.files[path]);

  // A bundled mesh goes in when a reached file names it: an importer
  // imports the meshes beside it by file name (parts/klippt/base.scad
  // imports base.stl), and one importer's meshes are no use to another.
  if (importers.length) {
    if (!assets) throw new Error("This model needs the bundled meshes, which were not loaded.");
    const importerSources = importers.map((path) => bundle.files[path]);
    for (const [path, bytes] of Object.entries(assets)) {
      const fileName = path.slice(path.lastIndexOf("/") + 1);
      if (importerSources.some((source) => source.includes(fileName))) files[path] = bytes;
    }
  }

  for (const [relPath, bytes] of importedFiles ?? []) {
    // A path that climbs out of the folder would be written outside the
    // project by a careless unzip; the generators only ever write
    // imports/<id>.stl.
    if (relPath.startsWith("/") || relPath.split("/").includes("..")) {
      throw new RangeError(`An imported file's path leaves the project: ${relPath}`);
    }
    files[`${MAIN_DIR}/${relPath}`] = ArrayBuffer.isView(bytes)
      ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      : new Uint8Array(bytes);
  }

  files["README.txt"] = fflate.strToU8(
    readme({
      title: name || folder,
      mainPath,
      parts,
      bodies,
      hasOverrides: Boolean(assignments),
      appVersion,
    }),
  );
  return { folder, mainPath, files };
}

/**
 * The project as a zip, everything under one folder named after it.
 * @param {Parameters<typeof scadProjectFiles>[0]} project
 * @returns {{ filename: string, bytes: Uint8Array }}
 */
export function writeScadProject(project) {
  const { folder, files } = scadProjectFiles(project);
  /** @type {Record<string, Uint8Array>} */
  const zipped = {};
  for (const [path, bytes] of Object.entries(files)) zipped[`${folder}/${path}`] = bytes;
  // Level 6, as the 3MF writer uses: the sources are text and shrink to
  // about a quarter.
  return { filename: `${folder}-openscad.zip`, bytes: fflate.zipSync(zipped, { level: 6 }) };
}
