import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

import { REPO_ROOT, githubSlug } from "../../scripts/build-docs.mjs";
import { guideUrl } from "../../src/lib/commandCatalog.js";
import {
  DEFAULT_LICENCE,
  KNOWN_LICENCES,
  cutoutLicence,
  exportLicences,
  licenceInfo,
  partLicence,
} from "../../src/lib/licences.js";
import { HOLE_KINDS } from "../../src/lib/screwHoles.js";

const catalogue = yaml.load(fs.readFileSync(path.join(REPO_ROOT, "catalogue.yaml"), "utf8"));
const guide = fs.readFileSync(path.join(REPO_ROOT, "docs", "LICENCES.md"), "utf8");
// The guide's sections, one per licence: "### CC BY-NC 4.0" -> its id.
const guideSections = new Map(
  [...guide.matchAll(/^### (.+)$/gm)].map((match) => [githubSlug(match[1]), match[1].trim()]),
);

test("every licence the catalogue names has a name and a section of the guide", () => {
  const used = new Set(catalogue.parts.map((part) => partLicence(part)));
  for (const id of used) assert.ok(KNOWN_LICENCES.includes(id), `${id} has no row in lib/licences.js`);
  // And none left over from a part that is gone.
  assert.deepEqual([...KNOWN_LICENCES].sort(), [...used].sort());
});

test("a licence links to its own section of the guide, under the guide's name for it", () => {
  for (const id of KNOWN_LICENCES) {
    const { label, url } = licenceInfo(id);
    const [page, anchor] = url.split("#");
    assert.equal(page, guideUrl("licences"));
    assert.equal(guideSections.get(anchor), label, `${id}: no "### ${label}" in docs/LICENCES.md`);
  }
  assert.equal(guideSections.size, KNOWN_LICENCES.length, "the guide has a licence lib/licences.js lacks");
});

test("a licence the guide has no section for keeps its id and links to the guide's top", () => {
  assert.deepEqual(licenceInfo("GPL-3.0-only"), {
    id: "GPL-3.0-only",
    label: "GPL-3.0-only",
    url: guideUrl("licences"),
  });
  // A name off Object.prototype is not a licence.
  assert.equal(licenceInfo("constructor").label, "constructor");
  assert.equal(licenceInfo("constructor").url, guideUrl("licences"));
});

test("a part with no licence is the repository's own; an imported model has none to show", () => {
  assert.equal(DEFAULT_LICENCE, "MIT");
  assert.equal(partLicence({ id: "basics/plate" }), "MIT");
  assert.equal(partLicence({ id: "x", license: "" }), "MIT");
  assert.equal(partLicence({ id: "x", license: 4 }), "MIT");
  assert.equal(partLicence({ id: "opengrid/board", license: "CC-BY-NC-SA-4.0" }), "CC-BY-NC-SA-4.0");
  assert.equal(partLicence({ kind: "imported", name: "bracket.stl" }), null);
  assert.equal(partLicence(null), null);
  assert.equal(partLicence(undefined), null);
});

test("a Holes cutout from someone else's design brings its licence", () => {
  assert.equal(cutoutLicence({ kind: "deckmate" }), "CC-BY-NC-4.0");
  assert.equal(cutoutLicence({ kind: "klippt" }), "CC-BY-SA-4.0");
  assert.equal(cutoutLicence({ kind: "openconnect" }), "CC-BY-4.0");
  // The openGrid thread is upstream's, and what an unknown profile is cut as.
  assert.equal(cutoutLicence({ kind: "thread", profile: "opengrid" }), "CC-BY-4.0");
  assert.equal(cutoutLicence({ kind: "thread" }), "CC-BY-4.0");
  assert.equal(cutoutLicence({ kind: "thread", profile: "mb-big" }), null);
  assert.equal(cutoutLicence({ kind: "thread", profile: "mb-small" }), null);
  for (const kind of ["screw", "multiconnect", "cylinder", "extrusion", "magsafe", "slice"])
    assert.equal(cutoutLicence({ kind }), null, kind);
  for (const spec of [null, undefined, {}, { kind: 3 }, { kind: "toString" }, { kind: "__proto__" }])
    assert.equal(cutoutLicence(spec), null);
  // Each licence a cutout can bring is one the guide explains.
  for (const kind of HOLE_KINDS) {
    const id = cutoutLicence({ kind });
    if (id) assert.ok(KNOWN_LICENCES.includes(id), `${kind}: ${id}`);
  }
});

test("a download's licences are each of its pieces', once, in the order of the pieces", () => {
  const base = { id: "gridfinity/base" };
  const outie = { id: "deckmate/outie", license: "CC-BY-NC-4.0" };
  const board = { id: "opengrid/board", license: "CC-BY-NC-SA-4.0" };
  const labels = (parts, holes) => exportLicences(parts, holes).map((licence) => licence.label);

  assert.deepEqual(labels([board]), ["CC BY-NC-SA 4.0"]);
  assert.deepEqual(labels([base, outie, base, outie]), ["MIT", "CC BY-NC 4.0"]);
  // A part the catalogue no longer has leaves an empty slot.
  assert.deepEqual(labels([base, undefined, null]), ["MIT"]);
  // Holes: the part, then what is cut into it.
  assert.deepEqual(labels([base], [{ spec: { kind: "screw" } }, { spec: { kind: "deckmate" } }]), [
    "MIT",
    "CC BY-NC 4.0",
  ]);
  // The user's own model says nothing, until someone else's socket is in it.
  const imported = { kind: "imported", name: "bracket.stl" };
  assert.deepEqual(labels([imported]), []);
  assert.deepEqual(labels([imported], [{ spec: { kind: "klippt" } }, {}, null]), ["CC BY-SA 4.0"]);
  assert.deepEqual(labels([null]), []);
});
