// The browser side of "Download OpenSCAD project" (scadProject.js): the
// source bundle and, when the model reaches a part that imports one, the
// bundled meshes, fetched here on the main thread. The render worker holds
// its own copies, but in a form made for mounting (bytes at absolute
// paths) and on another thread; the HTTP cache or the service worker
// answers this second read, and an export is rare enough that nothing is
// kept afterwards.
import { fetchPublic } from "./publicAsset.js";
import { projectClosure, writeScadProject } from "./scadProject.js";

/** The tooltip of every "Download OpenSCAD project" control. */
export const OPENSCAD_PROJECT_TITLE =
  "A zip that opens in OpenSCAD on its own: the model's source with every file it includes, your settings and a README";

function base64ToBytes(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * The catalogue's own words for a part's licence and origin, for the
 * project's README. An imported mesh has neither.
 * @param {any} part a catalogue or imported part
 * @returns {import("./scadProject.js").ProjectPart}
 */
export function projectPart(part) {
  if (part?.kind === "imported") return { name: part.name ?? "Imported model", license: "your own model" };
  return {
    name: String(part?.name ?? part?.id ?? "Part"),
    system: typeof part?.system === "string" ? part.system : undefined,
    // No licence in the catalogue means the repository's own (catalogue.yaml's header).
    license: typeof part?.license === "string" ? part.license : "MIT",
    source: typeof part?.source === "string" ? part.source : undefined,
  };
}

/**
 * Builds the project zip for a generated main source.
 * @param {Omit<Parameters<typeof writeScadProject>[0], "bundle" | "assets">} project
 * @returns {Promise<{ filename: string, bytes: Uint8Array }>}
 */
export async function buildScadProject(project) {
  const bundle = await (await fetchPublic("scad-bundle.json")).json();
  const { importers } = projectClosure(bundle, project.mainSource);
  /** @type {Record<string, Uint8Array> | null} */
  let assets = null;
  if (importers.length) {
    const data = await (await fetchPublic("scad-assets.json")).json();
    assets = Object.fromEntries(
      Object.entries(data.assets ?? {}).map(([path, base64]) => [
        path,
        base64ToBytes(/** @type {string} */ (base64)),
      ]),
    );
  }
  return writeScadProject({ ...project, bundle, assets });
}
