import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";

import {
  STORED_IMPORTS_KEY,
  encodeTree,
  readUrlState,
  restoreBenchFromUrl,
  saveStoredImports,
  writeUrlState,
} from "../../src/lib/benchUrlState.js";
import { catalogue, sampleAssembly, samplePartsById } from "./bench-fixtures.js";

// Just enough of a browser window: a location whose hash replaceState
// rewrites, and a localStorage.
function fakeWindow() {
  const store = new Map();
  const location = { pathname: "/app/", search: "", hash: "" };
  return {
    location,
    history: {
      state: null,
      replaceState(_state, _title, url) {
        const at = url.indexOf("#");
        location.hash = at < 0 ? "" : url.slice(at);
      },
    },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  };
}

beforeEach(() => {
  globalThis.window = fakeWindow();
});

test("a bench written to the URL comes back, non-ASCII name included", () => {
  const assembly = sampleAssembly();
  const partsById = samplePartsById();
  writeUrlState({ mode: "bench", assembly });
  saveStoredImports(assembly, partsById);
  assert.equal(readUrlState().mode, "bench");
  // URL-safe base64: nothing that needs escaping in a hash.
  assert.match(readUrlState().bench, /^[A-Za-z0-9_-]+$/);

  const { assembly: back, importedParts } = restoreBenchFromUrl(catalogue);
  assert.equal(back.name, "Desk hook ✓");
  assert.equal(importedParts.size, 1);
  assert.deepEqual(back.root, assembly.root);
  assert.deepEqual(
    back.nodes.map((n) => [n.slotName, n.joint, n.childAnchor, n.overlap, n.spin, n.shift, n.params]),
    assembly.nodes.map((n) => [n.slotName, n.joint, n.childAnchor, n.overlap, n.spin, n.shift, n.params]),
  );
  assert.equal(back.cropTo, back.nodes[1].id);
});

test("no bench in the URL restores nothing", () => {
  assert.equal(restoreBenchFromUrl(catalogue), null);
});

test("a truncated or garbled payload is a readable error, not a crash", () => {
  const full = encodeTree(sampleAssembly());
  for (const bench of [full.slice(0, full.length - 7), "%%%", "bm90IGpzb24", encodeTreeOf("[1, 2]")]) {
    globalThis.window.location.hash = `#mode=bench&bench=${bench}`;
    assert.throws(() => restoreBenchFromUrl(catalogue), /couldn't be read/, bench);
  }
});

test("a link naming a mesh this browser never saw says where to get it", () => {
  writeUrlState({ mode: "bench", assembly: sampleAssembly() });
  assert.throws(() => restoreBenchFromUrl(catalogue), /isn't stored in this browser/);
});

test("a stale, broken mesh left in the browser doesn't break a link that doesn't use it", () => {
  globalThis.window.localStorage.setItem(
    STORED_IMPORTS_KEY,
    JSON.stringify([{ id: "imported:1", name: "old.stl", anchors: [], stl: "not base64!" }]),
  );
  const assembly = { root: { id: "root", partId: "basics/plate", params: { w: 40 } }, nodes: [] };
  writeUrlState({ mode: "bench", assembly });
  const { assembly: back, importedParts } = restoreBenchFromUrl(catalogue);
  assert.deepEqual(back.root, assembly.root);
  assert.equal(importedParts.size, 0);
});

function encodeTreeOf(json) {
  return Buffer.from(json).toString("base64url");
}

test("meshes that can never fit the storage quota are not encoded at all", () => {
  const assembly = sampleAssembly();
  const partsById = samplePartsById();
  const imported = partsById.get("imported:900");
  partsById.set("imported:900", { ...imported, stlBytes: new ArrayBuffer(6 * 1024 * 1024) });
  const warnings = [];
  const realWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(" "));
  try {
    saveStoredImports(assembly, partsById);
  } finally {
    console.warn = realWarn;
  }
  assert.equal(globalThis.window.localStorage.getItem(STORED_IMPORTS_KEY), null);
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /too big/);
});

test("a share link with a malformed fold still loads, without the fold", () => {
  for (const fold of [null, "root", { id: "root", mode: "origami" }, { id: 3, mode: "folded" }]) {
    const json = JSON.stringify({ root: { partId: "basics/plate" }, fold });
    globalThis.window.location.hash = `#bench=${Buffer.from(json).toString("base64url")}`;
    const { assembly } = restoreBenchFromUrl(catalogue);
    assert.equal(assembly.root.partId, "basics/plate");
    assert.equal(assembly.fold, undefined);
  }
});

// --- Short links (lib/cataloguePresets.js) ----------------------------------

const shortCatalogue = new Map([
  ["basics/plate", { id: "basics/plate", name: "Plate", defaults: { w: 40, d: 40 } }],
  ["gopro/double", { id: "gopro/double", name: "GoPro", defaults: { base_w: 20 } }],
]);
const shortPresets = [
  { id: "wide-plate", name: "Wide plate", part: "basics/plate", params: { w: 80 } },
  { id: "plate-gopro", name: "Plate with GoPro", part: "basics/plate", attach: [{ part: "gopro/double" }] },
];

test("a short link is a bench by name: alone in the hash, or as the bench", () => {
  for (const hash of ["#basics-plate", "#bench=basics-plate", "#mode=bench&bench=basics-plate"]) {
    globalThis.window.location.hash = hash;
    assert.deepEqual(readUrlState(), { mode: "bench", bench: "basics-plate" }, hash);
    const { assembly, importedParts } = restoreBenchFromUrl(shortCatalogue, shortPresets);
    assert.deepEqual(assembly.root, { id: "root", partId: "basics/plate", params: { w: 40, d: 40 } });
    assert.deepEqual(assembly.nodes, []);
    assert.equal(importedParts.size, 0);
  }
});

test("a short link to a preset opens what the preset sets up", () => {
  globalThis.window.location.hash = "#wide-plate";
  assert.deepEqual(restoreBenchFromUrl(shortCatalogue, shortPresets).assembly.root.params, { w: 80, d: 40 });
  globalThis.window.location.hash = "#plate-gopro";
  const { assembly } = restoreBenchFromUrl(shortCatalogue, shortPresets);
  assert.equal(assembly.name, "Plate with GoPro");
  assert.deepEqual(
    assembly.nodes.map((n) => [n.partId, n.slotName, n.parentId]),
    [["gopro/double", "mount", "root"]],
  );
});

test("a short link that names nothing says so", () => {
  for (const hash of ["#no-such-part", "#bench=no-such-part"]) {
    globalThis.window.location.hash = hash;
    assert.throws(
      () => restoreBenchFromUrl(shortCatalogue, shortPresets),
      /no part or preset called "no-such-part"/,
    );
  }
});

test("a bench in the hash is the Bench unless the hash names another tab", () => {
  const payload = encodeTree({ root: { id: "root", partId: "basics/plate", params: {} }, nodes: [] });
  const cases = {
    "": { mode: null, bench: null },
    [`#bench=${payload}`]: { mode: "bench", bench: payload },
    [`#mode=library&bench=${payload}`]: { mode: "library", bench: payload },
    "#mode=holes&bench=basics-plate": { mode: "holes", bench: "basics-plate" },
    "#mode=nowhere": { mode: null, bench: null },
    // A tab's name alone is that tab, not a short link to look up.
    "#holes": { mode: "holes", bench: null },
    "#bench": { mode: "bench", bench: null },
    "#library": { mode: "library", bench: null },
    // Not a short link, not a key: ignored, as before.
    "#Some_Thing": { mode: null, bench: null },
  };
  for (const [hash, expected] of Object.entries(cases)) {
    globalThis.window.location.hash = hash;
    assert.deepEqual(readUrlState(), expected, hash || "(no hash)");
  }
});

test("the mirror writes the short link while the bench is exactly that", () => {
  const assembly = { root: { id: "root", partId: "basics/plate", params: { w: 40 } }, nodes: [] };
  const hash = () => globalThis.window.location.hash;
  writeUrlState({ mode: "bench", assembly, alias: "basics-plate" });
  assert.equal(hash(), "#basics-plate");
  // On another tab the bench is still named, and so is the tab: a reload
  // must not land on the Bench.
  writeUrlState({ mode: "library", assembly, alias: "basics-plate" });
  assert.equal(hash(), "#mode=library&bench=basics-plate");
  writeUrlState({ mode: "holes", assembly, alias: "basics-plate" });
  assert.equal(hash(), "#mode=holes&bench=basics-plate");
  for (const written of ["#basics-plate", "#mode=library&bench=basics-plate"]) {
    globalThis.window.location.hash = written;
    assert.equal(readUrlState().bench, "basics-plate");
  }
  // No alias: the encoded tree, with the tab it has always named.
  writeUrlState({ mode: "bench", assembly });
  assert.equal(hash(), `#mode=bench&bench=${encodeTree(assembly)}`);
  writeUrlState({ mode: "library", assembly });
  assert.equal(hash(), `#mode=library&bench=${encodeTree(assembly)}`);
  assert.equal(readUrlState().mode, "library");
  // An alias with no bench names nothing.
  writeUrlState({ mode: "bench", assembly: null, alias: "basics-plate" });
  assert.equal(hash(), "#mode=bench");
  writeUrlState({ mode: "library", assembly: null });
  assert.equal(hash(), "");
});
