import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

import { REPO_ROOT } from "../../scripts/build-docs.mjs";
import { MAX_ATTACHED, ROOT_ID, addChild, setAssemblyName } from "../../src/lib/assembly.js";
import {
  SHORT_LINK_RE,
  benchShortLink,
  isAssemblyPreset,
  listedPresets,
  matchesPresetSearch,
  partSlug,
  presetAssembly,
  presetKeywords,
  presetSubtitle,
  shortLinkAssembly,
  shortLinkTarget,
  usablePresets,
} from "../../src/lib/cataloguePresets.js";

// The real catalogue, as the build reads it: these tests are what holds
// catalogue.yaml's `presets` to the parts on the web side.
const catalogue = yaml.load(fs.readFileSync(path.join(REPO_ROOT, "catalogue.yaml"), "utf8"));
const partsById = new Map(catalogue.parts.map((part) => [part.id, part]));
const presets = usablePresets(catalogue.presets, partsById);
const preset = (id) => presets.find((p) => p.id === id);

// No saved defaults: what a link means to a browser that has none.
const plain = {
  resolve: (part, params) => ({ ...part.defaults, ...params }),
  resolveAttached: (part, params) => ({ ...part.defaults, ...part.attached_defaults, ...params }),
};

test("a part's short link is its id with the separators as dashes", () => {
  assert.equal(partSlug("gridfinity/base"), "gridfinity-base");
  assert.equal(partSlug("klippt/clip_mount"), "klippt-clip-mount");
  assert.equal(partSlug("extrusion2020/corner-bracket"), "extrusion2020-corner-bracket");
  for (const part of catalogue.parts) assert.match(partSlug(part.id), SHORT_LINK_RE, part.id);
});

test("every short link names one thing", () => {
  const links = [...catalogue.parts.map((part) => partSlug(part.id)), ...presets.map((p) => p.id)];
  assert.equal(new Set(links).size, links.length);
  // A tab's name alone in the hash is that tab (benchUrlState.js).
  for (const tab of ["library", "bench", "holes"]) assert.ok(!links.includes(tab), tab);
});

test("every preset in the catalogue is one the app can offer and build", () => {
  assert.equal(presets.length, catalogue.presets.length);
  assert.ok(presets.length > 0);
  for (const p of presets) {
    assert.ok((p.attach?.length ?? 0) <= MAX_ATTACHED, `${p.id} attaches more parts than a bench takes`);
    const assembly = presetAssembly(p, partsById, plain);
    assert.equal(assembly.root.partId, p.part);
    assert.equal(assembly.nodes.length, p.attach?.length ?? 0, p.id);
    // Only parameters the part's form shows, so the sidebar can edit them.
    for (const key of Object.keys(p.params ?? {}))
      assert.ok(key in partsById.get(p.part).defaults, `${p.id}: ${p.part} has no default for ${key}`);
  }
});

test("a preset the catalogue cannot back is left out, not offered", () => {
  const good = { id: "lite-snap", name: "Lite snap", part: "opengrid/snap", params: { variant: "lite" } };
  const kept = usablePresets(
    [
      good,
      { ...good },
      { ...good, id: "gone", part: "opengrid/nothing" },
      { ...good, id: "Bad Id" },
      { ...good, id: "no-name", name: undefined },
      { ...good, id: "bad-params", params: [1] },
      { ...good, id: "bad-attach", attach: [{ part: "nope/nope" }] },
      { ...good, id: "bad-slot", attach: [{ part: "gopro/double", slot: 3 }] },
      null,
      "preset",
    ],
    partsById,
  );
  assert.deepEqual(
    kept.map((p) => p.id),
    ["lite-snap"],
  );
  assert.deepEqual(usablePresets(undefined, partsById), []);
  assert.deepEqual(usablePresets({ presets: [] }, partsById), []);
});

test("a part with parameters is that part, the preset's values over its defaults", () => {
  const lite = preset("opengrid-lite-snap");
  assert.equal(isAssemblyPreset(lite), false);
  const assembly = presetAssembly(lite, partsById, plain);
  assert.deepEqual(assembly.root, {
    id: ROOT_ID,
    partId: "opengrid/snap",
    params: { variant: "lite", directional: false },
  });
  assert.deepEqual(assembly.nodes, []);
  assert.equal(assembly.name, undefined, "a part on its own is unnamed, as one picked by hand");
});

test("an assembly puts each part on its slot as the Bench's picker would", () => {
  const hsw = preset("hsw-opengrid");
  assert.equal(isAssemblyPreset(hsw), true);
  const assembly = presetAssembly(hsw, partsById, plain);
  assert.equal(assembly.name, hsw.name);
  const [node] = assembly.nodes;
  assert.equal(node.parentId, ROOT_ID);
  assert.equal(node.slotName, "mount");
  assert.equal(node.joint, "fused");
  // An attached openConnect is its head alone (`attached_defaults`).
  assert.equal(node.params.body, "none");
});

test("a preset starts from the user's saved defaults, as a pick does", () => {
  const assembly = presetAssembly(preset("opengrid-lite-snap"), partsById, {
    resolve: (part, params) => ({ ...part.defaults, directional: true, ...params }),
  });
  assert.deepEqual(assembly.root.params, { variant: "lite", directional: true });
});

test("a short link is a preset's id or a part's slug, and nothing else", () => {
  assert.equal(shortLinkTarget("opengrid-lite-snap", partsById, presets).preset.part, "opengrid/snap");
  assert.equal(shortLinkTarget("gridfinity-base", partsById, presets).part.id, "gridfinity/base");
  assert.equal(shortLinkTarget("gridfinity/base", partsById, presets), null);
  assert.equal(shortLinkTarget("no-such-thing", partsById, presets), null);
  assert.equal(shortLinkAssembly("no-such-thing", partsById, presets), null);
  const bench = shortLinkAssembly("gridfinity-base", partsById, presets, plain);
  assert.deepEqual(bench.root.params, partsById.get("gridfinity/base").defaults);
  assert.equal(bench.name, undefined);
});

test("a bench that is exactly a short link's is written back as that link", () => {
  for (const part of catalogue.parts) {
    const slug = partSlug(part.id);
    const bench = shortLinkAssembly(slug, partsById, presets, plain);
    // A part a preset sets up at its plain defaults would be that preset.
    assert.equal(benchShortLink(bench, partsById, presets), slug, part.id);
  }
  for (const p of presets) {
    const bench = shortLinkAssembly(p.id, partsById, presets, plain);
    assert.equal(benchShortLink(bench, partsById, presets), p.id);
  }
  // Parameters left out are the defaults: the landing page's older links.
  const sparse = { root: { id: ROOT_ID, partId: "gridfinity/base", params: {} }, nodes: [] };
  assert.equal(benchShortLink(sparse, partsById, presets), "gridfinity-base");
});

test("anything a short link could not bring back keeps the full link", () => {
  const base = shortLinkAssembly("gridfinity-base", partsById, presets, plain);
  const pair = shortLinkAssembly("gridfinity-gopro", partsById, presets, plain);
  const changed = (assembly, patch) => ({ ...assembly, ...patch });
  const withNode = (patch) => ({ ...pair, nodes: [{ ...pair.nodes[0], ...patch }] });
  const cases = {
    "no bench": null,
    "a changed parameter": changed(base, { root: { ...base.root, params: { ...base.root.params, gx: 2 } } }),
    "a parameter of its own": changed(base, { root: { ...base.root, params: { thumbscrew: true } } }),
    "a name": setAssemblyName(base, "Mine"),
    "another name": setAssemblyName(pair, "Mine"),
    "no name on an assembly": setAssemblyName(pair, ""),
    "a crop": changed(pair, { cropTo: pair.nodes[0].id }),
    "a fold": changed(pair, { fold: { id: ROOT_ID, mode: "folded" } }),
    "a turned part": withNode({ spin: 90 }),
    "a shifted part": withNode({ shift: [1, 0] }),
    "a sunk part": withNode({ overlap: 0.5 }),
    "another joint": withNode({ joint: "bolted" }),
    "another slot": withNode({ slotName: "mount_1_0" }),
    "another part": withNode({ partId: "gopro/double" }),
    "an attached part's parameter": withNode({ params: { ...pair.nodes[0].params, base_w: 30 } }),
    "one more part": addChild(pair, {
      parentId: ROOT_ID,
      partId: "gopro/double",
      params: {},
      slotName: "mount_1_0",
    }),
    "an imported root": changed(base, { root: { ...base.root, partId: "imported:1" } }),
  };
  for (const [what, bench] of Object.entries(cases))
    assert.equal(benchShortLink(bench, partsById, presets), null, what);
  // The assembly minus its attached part is the plain part again, but for its name.
  assert.equal(benchShortLink({ ...pair, nodes: [] }, partsById, presets), null);
  assert.equal(
    benchShortLink(setAssemblyName({ ...pair, nodes: [] }, ""), partsById, presets),
    "gridfinity-base",
  );
});

test("a part list's search finds a preset by its words, in any order", () => {
  const found = (query) => presets.filter((p) => matchesPresetSearch(p, partsById, query)).map((p) => p.id);
  assert.ok(found("lite").includes("opengrid-lite-snap"));
  assert.ok(found("lite").includes("opengrid-lite-board"));
  assert.deepEqual(found("snap lite OPENGRID").slice(0, 1), ["opengrid-lite-snap"]);
  assert.ok(found("light snap").includes("opengrid-lite-snap"), "a keyword counts");
  assert.deepEqual(found("magsafe gopro"), ["magsafe-gopro"]);
  assert.ok(found("circular hole").includes("gridfinity-solid-bin"));
  assert.ok(found("gridfinity/base").includes("gridfinity-gopro"), "a part's id counts");
  assert.deepEqual(found(""), [], "presets are search results only");
  assert.deepEqual(found("   "), []);
  assert.deepEqual(found("lite zzz"), [], "every word has to be there");
});

test("a preset with a part the user hid is not listed", () => {
  const all = listedPresets(presets, partsById, null).map((p) => p.id);
  assert.deepEqual(
    all,
    presets.map((p) => p.id),
  );
  const noGoPro = listedPresets(presets, partsById, { systems: ["GoPro"] }).map((p) => p.id);
  assert.ok(!noGoPro.includes("magsafe-gopro") && !noGoPro.includes("gridfinity-gopro"));
  assert.ok(noGoPro.includes("magsafe-ring"));
  const noSnap = listedPresets(presets, partsById, { parts: ["opengrid/snap"] }).map((p) => p.id);
  assert.ok(!noSnap.includes("opengrid-lite-snap") && !noSnap.includes("opengrid-klippt"));
  assert.ok(noSnap.includes("opengrid-lite-board"));
});

test("a row says what a preset is a setup of", () => {
  assert.equal(presetSubtitle(preset("opengrid-lite-snap"), partsById), "openGrid · Snap");
  assert.equal(
    presetSubtitle(preset("magsafe-gopro"), partsById),
    "MagSafe mount + GoPro Double-prong buckle",
  );
  const words = presetKeywords(preset("magsafe-gopro"), partsById);
  for (const word of ["magsafe-gopro", "phone", "magsafe/mount", "gopro/double", "GoPro", "two-prong"])
    assert.ok(words.includes(word), word);
});
