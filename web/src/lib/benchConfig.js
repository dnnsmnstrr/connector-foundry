// A Bench setup as a file: the assembly tree (assembly.js's shape, near
// enough verbatim) plus every imported STL it references, embedded
// base64 so the one file is self-contained — a config that named an
// upload the receiving browser has never seen would be unloadable.
// Saved to disk by the Bench's "Download bench file" button, read back by
// "Import bench file…", and stored as-is by benchPresets.js, so a preset and
// a config file are the same document; the only difference is where it
// lives.
//
// Loading is deliberately not a straight JSON.parse into state:
// hydrateBenchConfig() checks the document (format tag, every part id
// against the live catalogue, every parent reference, every joint name),
// re-issues node and import ids through the session's own allocators so
// the next part attached can't collide with a loaded one, and rebuilds
// each imported part through the same validate/repair gate an upload
// goes through — the bytes are the repaired mesh createImportedPart()
// exported, so they pass, and the recomputed bounding-box center is the
// one the saved anchors are relative to.
//
// Slot names are NOT checked here: which slots a part has depends on its
// rendered size and parameters (slots.js), which needs a render. A stale
// slot name (a config saved against a bigger grid, say) surfaces as an
// OpenSCAD error on the next render, the same way a bad parameter does,
// not as a silent misplacement.
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import {
  FOLD_MODES,
  JOINTS,
  MAX_ATTACHED,
  ROOT_ID,
  allocateChildId,
  hasShift,
  normalizeShift,
  normalizeSpin,
} from "./assembly.js";
import { foldSpec } from "./benchFold.js";
import { createImportedPart } from "./importedPart.js";
import { validateAndRepair } from "./meshValidate.js";

export const CONFIG_FORMAT = "connector-foundry/bench";
export const CONFIG_VERSION = 1;
export const CONFIG_EXTENSION = ".bench.json";

// The plain, JSON-ready document for the current assembly. `name` is
// the bench's own name (assembly.js's setAssemblyName — what its exports
// are called) unless the caller passes one: a preset is saved under the
// preset's name. Left out when there is neither.
export function serializeBenchConfig(assembly, partsById, name = assembly.name) {
  const imports = [];
  const seen = new Set();
  const allPartIds = [assembly.root.partId, ...assembly.nodes.map((n) => n.partId)];
  for (const partId of allPartIds) {
    const part = partsById.get(partId);
    if (part?.kind !== "imported" || seen.has(partId)) continue;
    seen.add(partId);
    imports.push({
      id: part.id,
      name: part.name,
      anchors: part.anchors.map((a) => ({ name: a.name, point: [...a.point], normal: [...a.normal] })),
      stl: bytesToBase64(part.stlBytes),
    });
  }
  return {
    format: CONFIG_FORMAT,
    version: CONFIG_VERSION,
    ...(name ? { name } : {}),
    savedAt: new Date().toISOString(),
    root: { partId: assembly.root.partId, params: { ...assembly.root.params } },
    nodes: assembly.nodes.map((n) => ({
      id: n.id,
      parentId: n.parentId,
      partId: n.partId,
      params: { ...n.params },
      slotName: n.slotName,
      joint: n.joint,
      childAnchor: n.childAnchor,
      overlap: n.overlap ?? 0,
      spin: n.spin ?? 0,
      // The sideways shift (assembly.js's addChild) only when there is
      // one, so a file written before shifts existed and one with none
      // look the same.
      ...(hasShift(n) ? { shift: normalizeShift(n.shift) } : {}),
    })),
    // The node everything else is cropped to (assembly.js's setCropTo),
    // only when set — the common case has no key at all.
    ...(assembly.cropTo !== undefined ? { cropTo: assembly.cropTo } : {}),
    // Fold for printing (assembly.js's setFold), the same way.
    ...(assembly.fold ? { fold: { id: assembly.fold.id, mode: assembly.fold.mode } } : {}),
    imports,
  };
}

export function configToJson(doc) {
  return JSON.stringify(doc, null, 2);
}

// Text from a file -> a checked document. Every failure is an Error whose
// message is meant to be shown to the user as-is.
export function parseBenchConfig(text) {
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new Error("This isn't a JSON file.");
  }
  return checkBenchConfig(doc);
}

// The structural checks that don't need the catalogue: is this one of
// our documents, and does every field have the shape hydration relies
// on. Returns `doc` itself when it passes.
export function checkBenchConfig(doc) {
  if (!isObject(doc) || doc.format !== CONFIG_FORMAT) {
    throw new Error('This isn\'t a Connector Foundry bench config (no "format": "connector-foundry/bench").');
  }
  if (doc.version !== CONFIG_VERSION) {
    throw new Error(
      `This config is version ${JSON.stringify(doc.version)}; this app reads version ${CONFIG_VERSION}.`,
    );
  }
  if (!isObject(doc.root) || typeof doc.root.partId !== "string" || !isObject(doc.root.params ?? {})) {
    throw new Error("The config has no valid root part.");
  }
  checkParams(doc.root.params, "The root part");
  if (!Array.isArray(doc.nodes)) throw new Error("The config's \"nodes\" isn't a list.");
  if (doc.nodes.length > MAX_ATTACHED) {
    throw new Error(`This config attaches ${doc.nodes.length} parts; a bench takes at most ${MAX_ATTACHED}.`);
  }
  const nodeIds = new Set();
  doc.nodes.forEach((n, i) => {
    if (
      !isObject(n) ||
      typeof n.id !== "string" ||
      typeof n.parentId !== "string" ||
      typeof n.partId !== "string" ||
      typeof n.slotName !== "string"
    ) {
      throw new Error(`Attached part #${i + 1} is missing its id, parent, part, or slot.`);
    }
    // Ids are only references within the file (hydration re-issues them),
    // but two nodes under one id would make every reference to it
    // ambiguous, and "root" already names the root part.
    if (n.id === ROOT_ID) throw new Error(`Attached part #${i + 1} uses the reserved id "${ROOT_ID}".`);
    if (nodeIds.has(n.id)) throw new Error(`Two attached parts share the id "${n.id}".`);
    nodeIds.add(n.id);
    if (!isSlotName(n.slotName)) throw new Error(`Attached part "${n.id}" names a malformed slot.`);
    if (n.params !== undefined && !isObject(n.params))
      throw new Error(`Attached part "${n.id}" has malformed parameters.`);
    checkParams(n.params, `Attached part "${n.id}"`);
    if (n.joint !== undefined && !JOINTS.includes(n.joint)) {
      throw new Error(
        `Attached part "${n.id}" uses an unknown joint "${n.joint}" (known: ${JOINTS.join(", ")}).`,
      );
    }
    if (n.childAnchor !== undefined && !isSlotName(n.childAnchor))
      throw new Error(`Attached part "${n.id}" has a malformed anchor.`);
    // Number.isFinite, not typeof: JSON's 1e999 parses to Infinity, which
    // is a number but has no OpenSCAD literal.
    if (n.overlap !== undefined && !Number.isFinite(n.overlap))
      throw new Error(`Attached part "${n.id}" has a non-numeric offset.`);
    if (n.spin !== undefined && !Number.isFinite(n.spin))
      throw new Error(`Attached part "${n.id}" has a non-numeric rotation.`);
    if (n.shift !== undefined && !isVec2(n.shift))
      throw new Error(`Attached part "${n.id}" has a malformed sideways shift (expected [x, y] in mm).`);
  });
  if (doc.name !== undefined && typeof doc.name !== "string")
    throw new Error("The config's \"name\" isn't text.");
  if (doc.cropTo !== undefined && typeof doc.cropTo !== "string")
    throw new Error("The config's \"cropTo\" isn't a part id.");
  if (
    doc.fold !== undefined &&
    !(isObject(doc.fold) && typeof doc.fold.id === "string" && FOLD_MODES.includes(doc.fold.mode))
  )
    throw new Error(`The config's "fold" isn't a part id and one of ${FOLD_MODES.join(", ")}.`);
  if (doc.imports !== undefined) {
    if (!Array.isArray(doc.imports)) throw new Error("The config's \"imports\" isn't a list.");
    const importIds = new Set();
    doc.imports.forEach((imp, i) => {
      if (
        !isObject(imp) ||
        typeof imp.id !== "string" ||
        typeof imp.stl !== "string" ||
        !Array.isArray(imp.anchors)
      ) {
        throw new Error(`Imported mesh #${i + 1} is missing its id, anchors, or STL data.`);
      }
      // The name is shown in messages and written into the generated
      // .scad's comments; anything but text has no business there.
      if (imp.name !== undefined && typeof imp.name !== "string")
        throw new Error(`Imported mesh #${i + 1} has a name that isn't text.`);
      // A second mesh under the same id would silently replace the first
      // for every part that refers to it.
      if (importIds.has(imp.id)) throw new Error(`Two imported meshes share the id "${imp.id}".`);
      importIds.add(imp.id);
      for (const a of imp.anchors) {
        if (!isObject(a) || !isSlotName(a.name) || !isVec3(a.point) || !isVec3(a.normal)) {
          throw new Error(`Imported mesh "${imp.name ?? imp.id}" has a malformed slot.`);
        }
      }
    });
  }
  return doc;
}

// A checked document -> { assembly, importedParts } ready for Bench state.
// `catalogueById` is the live catalogue (id -> part); imported parts are
// rebuilt from the document and returned separately so the caller can
// merge them into its own imported-parts map.
export function hydrateBenchConfig(doc, catalogueById) {
  checkBenchConfig(doc);

  // Imported meshes first: they get fresh ids, and every reference to the
  // saved id below goes through this map.
  const importIdMap = new Map();
  const importedParts = new Map();
  for (const imp of doc.imports ?? []) {
    const name = imp.name ?? "imported.stl";
    let bytes;
    let validation;
    try {
      bytes = base64ToBytes(imp.stl);
      validation = validateAndRepair(new STLLoader().parse(bytes));
    } catch (err) {
      throw new Error(`Couldn't read the embedded mesh "${name}": ${err.message}`);
    }
    if (!validation.ok) {
      throw new Error(`The embedded mesh "${name}" didn't pass validation: ${validation.report.join(" ")}`);
    }
    // A mesh the gate had nothing to repair in is the same triangles it
    // decoded, so those bytes serve as the part's STL as they are, and
    // the text they came from serves as their base64 — the next save of
    // this bench re-encodes nothing. (A repaired mesh is re-exported:
    // its bytes differ from the file's.)
    let stlBytes = null;
    if (isUnrepaired(validation)) {
      stlBytes = bytes;
      base64ByBuffer.set(bytes, imp.stl);
    }
    const part = createImportedPart(name, validation, imp.anchors, { stlBytes });
    importIdMap.set(imp.id, part.id);
    importedParts.set(part.id, part);
  }

  const resolvePart = (savedId, where) => {
    if (importIdMap.has(savedId)) return importIdMap.get(savedId);
    if (catalogueById.has(savedId)) return savedId;
    throw new Error(
      `${where} uses part "${savedId}", which isn't in this catalogue${importIdMap.size || (doc.imports?.length ?? 0) ? " or among the config's imported meshes" : ""}.`,
    );
  };

  const root = {
    id: ROOT_ID,
    partId: resolvePart(doc.root.partId, "The root"),
    params: { ...(doc.root.params ?? {}) },
  };

  // Nodes may appear in any order in the file; hand out ids parents-first
  // so a child always finds its parent's new id. A node whose parent is
  // never resolved (missing, or part of a cycle) is an error, not a
  // silent drop.
  const nodeIdMap = new Map([[ROOT_ID, ROOT_ID]]);
  const pending = [...doc.nodes];
  const nodes = [];
  while (pending.length) {
    const before = pending.length;
    for (let i = 0; i < pending.length;) {
      const n = pending[i];
      if (!nodeIdMap.has(n.parentId)) {
        i++;
        continue;
      }
      const id = allocateChildId();
      nodeIdMap.set(n.id, id);
      nodes.push({
        id,
        parentId: nodeIdMap.get(n.parentId),
        partId: resolvePart(n.partId, `Attached part "${n.id}"`),
        params: { ...(n.params ?? {}) },
        slotName: n.slotName,
        joint: n.joint ?? "fused",
        childAnchor: n.childAnchor ?? "mount",
        overlap: n.overlap ?? 0,
        spin: normalizeSpin(n.spin ?? 0),
        shift: normalizeShift(n.shift),
      });
      pending.splice(i, 1);
    }
    if (pending.length === before) {
      const orphan = pending[0];
      throw new Error(
        `Attached part "${orphan.id}" is attached to "${orphan.parentId}", which isn't in the config.`,
      );
    }
  }

  const assembly = { root, nodes };
  // A crop naming a node the config doesn't have is dropped, not fatal:
  // the bench is complete without it, and a mask with nothing in it
  // would cut everything away.
  if (doc.cropTo !== undefined && nodeIdMap.has(doc.cropTo)) assembly.cropTo = nodeIdMap.get(doc.cropTo);
  // A fold, the same way; and one on a part that has no head to fold
  // (an edited file, a catalogue that changed) is dropped too.
  if (doc.fold !== undefined && nodeIdMap.has(doc.fold.id)) {
    const id = nodeIdMap.get(doc.fold.id);
    const node = id === ROOT_ID ? root : nodes.find((n) => n.id === id);
    if (foldSpec(catalogueById.get(node?.partId), node?.params)) assembly.fold = { id, mode: doc.fold.mode };
  }
  // The document's name becomes the bench's (a preset's name, or what the
  // bench was called when the file was written), so its exports are
  // called the same thing as the file they came back from.
  const name = typeof doc.name === "string" ? doc.name.trim() : "";
  if (name) assembly.name = name;
  return { assembly, importedParts };
}

// What a slot or anchor name looks like: the catalogue's (mount,
// mount_-1_2, bot, xpos_0) and an imported part's (slot3), with room for
// a hand-edited file's spaces and dots. The codegen quotes names
// properly whatever they are (assembly.js's attachCall()); this is so a
// file that names something else entirely says so on load rather than as
// a puzzling OpenSCAD error.
const SLOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9_. -]{0,63}$/;

function isSlotName(v) {
  return typeof v === "string" && SLOT_NAME.test(v);
}

const PARAM_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

// A parameter set as the codegen can write it (scadLiteral.js's
// callArgs()): identifier names, and values that are text, true/false,
// finite numbers, or lists of those. Anything else would fail the render
// with a message about the generated source instead of the file.
function checkParams(params, where) {
  if (params === undefined) return;
  for (const [key, value] of Object.entries(params)) {
    if (!PARAM_NAME.test(key)) throw new Error(`${where} has a parameter named ${JSON.stringify(key)}.`);
    if (!isParamValue(value)) throw new Error(`${where} has an unusable value for "${key}".`);
  }
}

// The same check without the message, for other documents that carry a
// parameter set (a user's own command, userCommands.js).
/** @param {unknown} params */
export function isParamSet(params) {
  if (!isObject(params)) return false;
  return Object.entries(params).every(([key, value]) => PARAM_NAME.test(key) && isParamValue(value));
}

function isParamValue(v) {
  if (typeof v === "string" || typeof v === "boolean" || v === null) return true;
  if (typeof v === "number") return Number.isFinite(v);
  return Array.isArray(v) && v.every(isParamValue);
}

function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function isVec2(v) {
  return Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === "number" && Number.isFinite(x));
}

function isVec3(v) {
  return Array.isArray(v) && v.length === 3 && v.every((x) => typeof x === "number" && Number.isFinite(x));
}

// The gate's verdict when the mesh went through untouched: what
// meshValidate.js reports for a watertight single solid that needed no
// weld-time triangle drop, no winding fix and no flip.
function isUnrepaired(validation) {
  return validation.ok && validation.report.length === 1 && validation.report[0].startsWith("Clean");
}

// A part's STL bytes never change after import, but the bench they are
// in is serialised on every change to its imported parts (App.jsx's
// session mirror, "Download bench file", presets) — tens of milliseconds a
// mesh, every time, for the same text. Once per buffer instead.
const base64ByBuffer = new WeakMap();

// Chunked so a multi-megabyte mesh doesn't blow the argument limit of
// String.fromCharCode(...bytes).
/** @param {ArrayBufferLike} buffer */
export function bytesToBase64(buffer) {
  const cached = base64ByBuffer.get(buffer);
  if (cached !== undefined) return cached;
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  const encoded = btoa(binary);
  base64ByBuffer.set(buffer, encoded);
  return encoded;
}

/** @param {string} b64 */
export function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}
