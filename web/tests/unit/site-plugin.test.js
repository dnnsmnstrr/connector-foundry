import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

import { REPO_ROOT } from "../../scripts/build-docs.mjs";
import { benchLink, fillPage, landingData, siteData } from "../../scripts/vite-plugin-site.mjs";
import { restoreBenchFromUrl } from "../../src/lib/benchUrlState.js";
import { HERO_PAIRS } from "../../src/site/heroPairs.js";

// The catalogue as the build reads it, without the generated
// public/catalogue.json (CI runs these tests before anything is built).
const catalogue = yaml.load(fs.readFileSync(path.join(REPO_ROOT, "catalogue.yaml"), "utf8"));
const WEB = path.join(REPO_ROOT, "web");

after(() => {
  delete globalThis.window;
});

test("the landing page lists exactly the parts the app lists", () => {
  const { parts, systems, exactCount } = landingData(catalogue);
  const listed = catalogue.parts.filter((part) => !part.hidden);
  assert.deepEqual(
    parts.map((part) => part.id),
    listed.map((part) => part.id),
  );
  assert.equal([...systems.values()].flat().length, parts.length);
  assert.equal(exactCount, listed.filter((part) => part.confidence === "exact").length);
});

// The landing page's palette demo opens a part by this link; its gallery's
// cards lead to the part's own page (build-parts.test.js).
test("a part's Bench link opens that part on the Bench", () => {
  const byId = new Map(catalogue.parts.map((part) => [part.id, part]));
  for (const part of landingData(catalogue).parts) {
    const link = benchLink(part.id);
    // The part's short link, nothing else: app/#gridfinity-base.
    assert.match(link, /^app\/#[a-z0-9]+(-[a-z0-9]+)*$/);
    globalThis.window = {
      location: { pathname: "/app/", search: "", hash: link.slice(link.indexOf("#")) },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    };
    const session = restoreBenchFromUrl(byId, catalogue.presets);
    assert.equal(session?.assembly.root.partId, part.id);
    assert.deepEqual(session.assembly.root.params, part.defaults ?? {});
    assert.deepEqual(session.assembly.nodes, []);
  }
});

test("each hero pair's link opens that pair on the Bench, as the hero shows it", () => {
  const byId = new Map(catalogue.parts.map((part) => [part.id, part]));
  const { heroBench } = siteData(catalogue);
  for (const pair of HERO_PAIRS) {
    const link = heroBench[pair.key];
    // The catalogue preset of the pair's key, as a short link.
    assert.equal(link, `app/#${pair.key}`);
    globalThis.window = {
      location: { pathname: "/app/", search: "", hash: link.slice(link.indexOf("#")) },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    };
    const { assembly } = restoreBenchFromUrl(byId, catalogue.presets);
    // What hero-parts.mjs renders: each part's parameters over its defaults,
    // the attached one's over its `attached_defaults` too.
    const base = byId.get(pair.base.part);
    assert.equal(assembly.root.partId, pair.base.part);
    assert.deepEqual(assembly.root.params, { ...base.defaults, ...pair.base.params });
    assert.equal(assembly.nodes.length, 1);
    const [node] = assembly.nodes;
    assert.equal(node.partId, pair.attached.part);
    assert.equal(node.slotName, "mount");
    assert.equal(node.joint, "fused");
    const attached = byId.get(pair.attached.part);
    assert.deepEqual(node.params, {
      ...attached.defaults,
      ...attached.attached_defaults,
      ...pair.attached.params,
    });
    assert.ok(assembly.name, `${pair.key} has a name`);
  }
});

test("every hero part is a catalogue part, set only through its own parameters", () => {
  const byId = new Map(catalogue.parts.map((part) => [part.id, part]));
  for (const pair of HERO_PAIRS) {
    for (const side of [pair.base, pair.attached]) {
      const part = byId.get(side.part);
      assert.ok(part, `${pair.key}: ${side.part} is in the catalogue`);
      for (const key of Object.keys(side.params ?? {})) {
        assert.ok(key in (part.defaults ?? {}), `${pair.key}: ${side.part} has a ${key} parameter`);
      }
    }
  }
});

test("the resize demo's part has width and height handles", () => {
  const { resizePart } = siteData(catalogue);
  assert.equal(resizePart.id, "gridfinity/bin");
  assert.ok(resizePart.resize.x && resizePart.resize.z);
});

test("every placeholder on the landing page and a guide is filled", () => {
  const landing = fillPage(
    fs.readFileSync(path.join(WEB, "index.html"), "utf8"),
    "/index.html",
    "/connector-foundry/",
    () => catalogue,
  );
  assert.doesNotMatch(landing, /\{\{|<!-- site:/);
  assert.match(landing, /href="\/connector-foundry\/app\/"/);
  assert.equal(
    (landing.match(/class="part-card"/g) ?? []).length,
    catalogue.parts.filter((part) => !part.hidden).length,
  );

  const guide = fillPage(
    "<!-- site:header --><main></main><!-- site:footer -->",
    "/docs/cli/index.html",
    "/",
    () => assert.fail("a guide needs no catalogue"),
  );
  assert.doesNotMatch(guide, /\{\{|<!-- site:/);
  assert.match(guide, /data-nav="docs" aria-current="page"/);

  const app = "<html>{{base}}</html>";
  assert.equal(
    fillPage(app, "/app/index.html", "/", () => catalogue),
    app,
    "the app's page is left as written",
  );
});
