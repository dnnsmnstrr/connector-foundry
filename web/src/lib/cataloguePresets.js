// The catalogue's presets and the short links: catalogue.yaml's `presets`
// list (its header says what one is) names setups people look for — the
// openGrid Lite snap is the snap with `variant: lite`, a MagSafe mount with
// a GoPro buckle is two parts on the Bench — and every preset and every
// part can be linked to by a short name instead of the whole encoded bench:
// /app/#opengrid-lite-snap, /app/#gridfinity-base.
//
// No React here. A preset becomes what picking its parts by hand would
// give: the part with the preset's parameters over the user's own saved
// defaults (userOverrides.js's resolveParams()), an attached part with the
// catalogue's `attached_defaults` as the Bench's picker gives them. A short
// link is the same request from outside, so it resolves the same way; it is
// not a snapshot, which is what the encoded link (benchUrlState.js) is for.
//
// benchShortLink() goes the other way, for the URL mirror: a bench that is
// exactly what a short link stands for anywhere (the catalogue's defaults,
// no saved defaults of this browser's in it) is written as that link, so
// the address stays one worth sharing until the bench is changed.
import { ROOT_ID, addChild, createAssembly, hasShift, setAssemblyName } from "./assembly.js";
import { resolveAttachedParams, resolveParams } from "./userOverrides.js";

/**
 * @typedef {object} PresetAttach
 * @property {string} part
 * @property {Record<string, any>} [params] over the part's defaults and its `attached_defaults`
 * @property {string} [slot] which of the first part's slots; "mount" when left out
 */
/**
 * @typedef {object} Preset
 * @property {string} id the short link
 * @property {string} name
 * @property {string[]} [keywords]
 * @property {string} part
 * @property {Record<string, any>} [params]
 * @property {PresetAttach[]} [attach]
 */
/** @typedef {(part: any, params: Record<string, any>) => Record<string, any>} ParamResolver */
/** @typedef {{ resolve?: ParamResolver, resolveAttached?: ParamResolver }} Resolvers */

// What a short link looks like: lower-case words joined by single "-".
// An encoded bench never does (base64 of JSON starts "eyJ", with a
// capital), so the two share the hash without a marker.
export const SHORT_LINK_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * A part's short link: its id with "/" and "_" as "-" (gridfinity/base ->
 * gridfinity-base). tests/test_catalogue_schema.py holds these unique, and
 * apart from every preset's id.
 * @param {string} partId
 */
export function partSlug(partId) {
  return String(partId).replace(/[/_]/g, "-");
}

const isObject = (/** @type {any} */ value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * catalogue.json's `presets` as far as this catalogue can show them: one
 * whose shape is off or whose part is missing (a cached catalogue.json a
 * release behind the code, or ahead of it) is left out rather than
 * offered and failing when picked.
 * @param {any} raw
 * @param {Map<string, any>} partsById
 * @returns {Preset[]}
 */
export function usablePresets(raw, partsById) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  return raw.filter((preset) => {
    if (!isObject(preset) || typeof preset.name !== "string" || typeof preset.id !== "string") return false;
    if (!SHORT_LINK_RE.test(preset.id) || seen.has(preset.id)) return false;
    if (!partsById.has(preset.part)) return false;
    if (preset.params !== undefined && !isObject(preset.params)) return false;
    if (preset.attach !== undefined) {
      if (!Array.isArray(preset.attach)) return false;
      for (const entry of preset.attach) {
        if (!isObject(entry) || !partsById.has(entry.part)) return false;
        if (entry.params !== undefined && !isObject(entry.params)) return false;
        if (entry.slot !== undefined && typeof entry.slot !== "string") return false;
      }
    }
    seen.add(preset.id);
    return true;
  });
}

/**
 * Whether a preset is more than one part, and so opens on the Bench.
 * @param {Preset} preset
 */
export function isAssemblyPreset(preset) {
  return (preset.attach?.length ?? 0) > 0;
}

/**
 * A preset's parts, its own first — every one in the catalogue, or null.
 * @param {Preset} preset
 * @param {Map<string, any>} partsById
 * @returns {any[] | null}
 */
export function presetParts(preset, partsById) {
  const parts = [preset.part, ...(preset.attach ?? []).map((entry) => entry.part)].map((id) =>
    partsById.get(id),
  );
  return parts.every(Boolean) ? parts : null;
}

/**
 * The presets a list offers: those none of whose parts the user hid in
 * Settings, as catalogueUtils.js's listedParts() leaves those parts out.
 * @param {Preset[]} presets
 * @param {Map<string, any>} partsById
 * @param {{ systems?: string[], parts?: string[] } | null} [hidden] uiPrefs.js's hidden library
 * @returns {Preset[]}
 */
export function listedPresets(presets, partsById, hidden) {
  const systems = new Set(hidden?.systems ?? []);
  const ids = new Set(hidden?.parts ?? []);
  return presets.filter((preset) => {
    const parts = presetParts(preset, partsById);
    return !!parts && parts.every((part) => !part.hidden && !systems.has(part.system) && !ids.has(part.id));
  });
}

/**
 * What a list says under a preset's name: the part it is a setup of, or
 * the parts an assembly is made of.
 * @param {Preset} preset
 * @param {Map<string, any>} partsById
 */
export function presetSubtitle(preset, partsById) {
  const parts = presetParts(preset, partsById) ?? [];
  if (parts.length === 1) return `${parts[0].system} · ${parts[0].name}`;
  return parts
    .map((part) => (part.name.includes(part.system) ? part.name : `${part.system} ${part.name}`))
    .join(" + ");
}

/**
 * The words a preset is found by besides its name: its id, its own
 * keywords, and its parts' ids, systems and keywords.
 * @param {Preset} preset
 * @param {Map<string, any>} partsById
 * @returns {string[]}
 */
export function presetKeywords(preset, partsById) {
  const parts = presetParts(preset, partsById) ?? [];
  return [
    preset.id,
    ...(preset.keywords ?? []),
    ...parts.flatMap((part) => [part.id, part.system, ...(part.keywords ?? [])]),
  ];
}

/**
 * Whether a part list's search finds a preset: every typed word is
 * somewhere in its name or its keywords ("lite snap", "magsafe gopro").
 * Word by word, where a part matches the query whole
 * (catalogueUtils.js's matchesSearch()): a preset's name is a phrase, and
 * people type its words in their own order. An empty query finds none —
 * presets are search results, not more rows to scroll past.
 * @param {Preset} preset
 * @param {Map<string, any>} partsById
 * @param {string} query
 */
export function matchesPresetSearch(preset, partsById, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return false;
  const text = [preset.name, ...presetKeywords(preset, partsById)].join("\n").toLowerCase();
  return words.every((word) => text.includes(word));
}

/**
 * The parameters a preset's own part starts with: the preset's over the
 * user's saved defaults over the catalogue's.
 * @param {Preset} preset
 * @param {any} part
 * @param {ParamResolver} [resolve]
 */
export function presetParams(preset, part, resolve = resolveParams) {
  return resolve(part, preset.params ?? {});
}

/**
 * A preset as a bench: its part as the root and each attached part on its
 * slot by a fused joint, as the Bench's own pickers would put them. An
 * assembly carries the preset's name, so its first export does not stop
 * to ask for one; a part on its own stays unnamed, as one picked by hand.
 * Null when a part is missing from the catalogue.
 * @param {Preset} preset
 * @param {Map<string, any>} partsById
 * @param {Resolvers} [resolvers]
 */
export function presetAssembly(
  preset,
  partsById,
  { resolve = resolveParams, resolveAttached = resolveAttachedParams } = {},
) {
  const root = partsById.get(preset.part);
  if (!root) return null;
  let assembly = createAssembly(root.id, presetParams(preset, root, resolve));
  for (const entry of preset.attach ?? []) {
    const part = partsById.get(entry.part);
    if (!part) return null;
    assembly = addChild(assembly, {
      parentId: ROOT_ID,
      partId: part.id,
      params: resolveAttached(part, entry.params ?? {}),
      slotName: entry.slot ?? "mount",
    });
  }
  return isAssemblyPreset(preset) ? setAssemblyName(assembly, preset.name) : assembly;
}

/**
 * What a short link names: a preset by its id, or a part by its slug.
 * @param {string} slug
 * @param {Map<string, any>} partsById
 * @param {Preset[]} presets
 * @returns {{ preset: Preset } | { part: any } | null}
 */
export function shortLinkTarget(slug, partsById, presets) {
  const preset = presets.find((p) => p.id === slug);
  if (preset) return { preset };
  for (const part of partsById.values()) {
    if (part.kind !== "imported" && partSlug(part.id) === slug) return { part };
  }
  return null;
}

/**
 * The bench a short link opens, or null when it names nothing here.
 * @param {string} slug
 * @param {Map<string, any>} partsById
 * @param {Preset[]} presets
 * @param {Resolvers} [resolvers]
 */
export function shortLinkAssembly(slug, partsById, presets, resolvers = {}) {
  const target = shortLinkTarget(slug, partsById, presets);
  if (!target) return null;
  if ("preset" in target) return presetAssembly(target.preset, partsById, resolvers);
  return createAssembly(target.part.id, (resolvers.resolve ?? resolveParams)(target.part, {}));
}

// What a short link gives a browser with no saved defaults: the link means
// this to everyone, so only this is written back as the link.
/** @type {Required<Resolvers>} */
const CATALOGUE_ONLY = {
  resolve: (part, params) => ({ ...(part.defaults ?? {}), ...params }),
  resolveAttached: (part, params) => ({
    ...(part.defaults ?? {}),
    ...(part.attached_defaults ?? {}),
    ...params,
  }),
};

// Two parameter sets for one part, a missing value being its default.
function sameParams(part, a, b) {
  const defaults = part.defaults ?? {};
  const left = { ...defaults, ...a };
  const right = { ...defaults, ...b };
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  return [...keys].every((key) => left[key] === right[key]);
}

function sameBench(assembly, expected, partsById) {
  if ((assembly.name ?? null) !== (expected.name ?? null)) return false;
  const root = partsById.get(expected.root.partId);
  if (assembly.root.partId !== root.id || !sameParams(root, assembly.root.params, expected.root.params))
    return false;
  if (assembly.nodes.length !== expected.nodes.length) return false;
  return expected.nodes.every((want) => {
    const node = assembly.nodes.find((n) => n.parentId === ROOT_ID && n.slotName === want.slotName);
    return (
      !!node &&
      node.partId === want.partId &&
      (node.joint ?? "fused") === "fused" &&
      (node.childAnchor ?? "mount") === "mount" &&
      !node.overlap &&
      !node.spin &&
      !hasShift(node) &&
      sameParams(partsById.get(want.partId), node.params, want.params)
    );
  });
}

/**
 * The short link a bench is exactly, or null: a preset as the catalogue
 * alone sets it up, or one part at the catalogue's defaults with nothing
 * on it. Anything a link could not bring back — a crop, a fold, another
 * name, a changed parameter, a saved default of this browser's — makes it
 * null, and the URL carries the encoded bench instead.
 * @param {any} assembly
 * @param {Map<string, any>} partsById
 * @param {Preset[]} presets
 * @returns {string | null}
 */
export function benchShortLink(assembly, partsById, presets) {
  if (!assembly || assembly.cropTo !== undefined || assembly.fold) return null;
  const root = partsById.get(assembly.root.partId);
  if (!root || root.kind === "imported") return null;
  for (const preset of presets) {
    if (preset.part !== root.id) continue;
    const expected = presetAssembly(preset, partsById, CATALOGUE_ONLY);
    if (expected && sameBench(assembly, expected, partsById)) return preset.id;
  }
  const plain = createAssembly(root.id, CATALOGUE_ONLY.resolve(root, {}));
  return sameBench(assembly, plain, partsById) ? partSlug(root.id) : null;
}
