import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

import { DOC_GROUPS, REPO_ROOT, renderGuide } from "../../scripts/build-docs.mjs";
import {
  PARTS_ROUTE,
  cardPath,
  licenceAnchor,
  partEntries,
  partPages,
  partTitle,
} from "../../scripts/build-parts.mjs";
import { MAX_CARD_PARTS, partCards, renderCard } from "../../scripts/part-cards.mjs";
import { SOCIAL_CARD, sitemap } from "../../scripts/site-meta.mjs";
import { GALLERY_DIR, thumbnailName } from "../../scripts/sync-scad.mjs";
import { inlineScripts, withCsp } from "../../scripts/vite-plugin-csp.mjs";
import { fillPage, sitePages } from "../../scripts/vite-plugin-site.mjs";
import { restoreBenchFromUrl } from "../../src/lib/benchUrlState.js";
import { SHORT_LINK_RE, partSlug, presetSubtitle } from "../../src/lib/cataloguePresets.js";

// The catalogue as the build reads it, without the generated
// public/catalogue.json (CI runs these tests before anything is built):
// each part's `thumbnail` set as sync-scad.mjs's syncThumbnails() sets it,
// for the parts whose gallery render is committed.
const catalogue = yaml.load(fs.readFileSync(path.join(REPO_ROOT, "catalogue.yaml"), "utf8"));
for (const part of catalogue.parts) {
  const name = thumbnailName(part.id);
  if (name && fs.existsSync(path.join(GALLERY_DIR, name))) part.thumbnail = `thumbnails/${name}`;
}
const byId = new Map(catalogue.parts.map((part) => [part.id, part]));
const listed = catalogue.parts.filter((part) => !part.hidden);
const entries = partEntries(catalogue);
const pages = partPages(catalogue);
// Each page as the build serves it: header, footer, tags and links filled.
const built = new Map(
  pages.map(({ file, html }) => [file, fillPage(html, `/${file}`, "/", () => assert.fail("no catalogue"))]),
);
const pageOf = (slug) => built.get(`${PARTS_ROUTE}/${slug}/index.html`);

after(() => {
  delete globalThis.window;
});

test("every listed part and every preset gets exactly one page, at its short link", () => {
  const slugs = entries.map((entry) => entry.slug);
  assert.equal(new Set(slugs).size, slugs.length, "no two pages share a slug");
  for (const slug of slugs) assert.match(slug, SHORT_LINK_RE);
  assert.deepEqual(
    entries.filter((entry) => entry.kind === "part").map((entry) => entry.slug),
    listed.map((part) => partSlug(part.id)),
  );
  assert.deepEqual(
    entries.filter((entry) => entry.kind === "preset").map((entry) => entry.slug),
    catalogue.presets.map((preset) => preset.id),
  );
  // One file a page, plus the index; a hidden part has none.
  assert.deepEqual(
    pages.map((page) => page.file),
    [`${PARTS_ROUTE}/index.html`, ...slugs.map((slug) => `${PARTS_ROUTE}/${slug}/index.html`)],
  );
  for (const part of catalogue.parts.filter((each) => each.hidden)) {
    assert.equal(pageOf(partSlug(part.id)), undefined, part.id);
  }
});

test("two entries that would share a page, or a slug that is no short link, stop the build", () => {
  const part = (id) => ({ id, name: "Part", system: "S", confidence: "exact" });
  assert.throws(() => partEntries({ parts: [part("a/b_c"), part("a/b-c")] }), /two pages would be a-b-c/);
  assert.throws(() => partEntries({ parts: [part("a/../b")] }), /is not a short link/);
});

test("a part's page says what the catalogue says of it", () => {
  const part = byId.get("gridfinity/base");
  const html = pageOf("gridfinity-base");
  assert.match(html, /<title>Gridfinity Bin base · Connector Foundry<\/title>/);
  assert.match(html, /<h1>Bin base<\/h1>/);
  assert.match(html, /<p class="eyebrow">Gridfinity<\/p>/);
  assert.ok(html.includes("Feet down, no supports."), "its print note");
  assert.match(html, /<span class="badge badge-exact">exact<\/span>/);
  assert.match(html, /Licence: MIT\. <a href="\/docs\/licences\/#mit">/);
  assert.ok(html.includes(`<a href="${part.source_url}" rel="noreferrer">`), "its source, linked");
  assert.match(
    html,
    /<img src="\/thumbnails\/gridfinity_base\.png" alt="A render of the Gridfinity Bin base"/,
  );
  // Its settings, by the names the app's fields have.
  assert.match(html, /<td>Width \(cells\)<\/td><td>1<\/td>/);
  assert.match(html, /<td>Magnet holes<\/td><td>Off<\/td>/);
  // The presets it is in, and the rest of its system.
  assert.match(html, /href="\/parts\/gridfinity-magnet-base\/"/);
  assert.match(html, /href="\/parts\/gridfinity-bin\/"/);
});

test("a preset's page says what it is made of and what it sets", () => {
  const lite = pageOf("opengrid-lite-snap");
  const preset = catalogue.presets.find((each) => each.id === "opengrid-lite-snap");
  assert.match(lite, /<h1>openGrid Lite snap<\/h1>/);
  assert.ok(lite.includes(`Setup · ${presetSubtitle(preset, byId)}`), "what it is made of");
  assert.match(lite, /<td>openGrid Snap<\/td><td>Variant<\/td><td>Lite<\/td>/);
  assert.match(lite, /href="\/parts\/opengrid-snap\/"/, "its part's own page");
  assert.match(lite, /Licence: CC-BY-NC-SA-4\.0\. <a href="\/docs\/licences\/#cc-by-nc-sa-40">/);

  // An assembly: every part's render, print note and licence.
  const pair = pageOf("magsafe-gopro");
  assert.match(pair, /MagSafe mount \+ GoPro Double-prong buckle/);
  for (const id of ["magsafe/mount", "gopro/double"]) {
    const part = byId.get(id);
    assert.ok(pair.includes(`/thumbnails/${thumbnailName(id)}`), `${id}'s render`);
    assert.ok(pair.includes(`<h3>${partTitle(part)}</h3>`), `${id}'s own heading`);
    assert.ok(pair.includes(`href="/parts/${partSlug(id)}/"`), `${id}'s page`);
  }
  assert.match(pair, /href="\/docs\/licences\/#when-you-combine-parts"/);
});

test("every page's button opens that part or preset in the app", () => {
  for (const entry of entries) {
    const html = pageOf(entry.slug);
    const link = /<a class="button button-primary button-large" href="([^"]*)" data-open-app>/.exec(
      html,
    )?.[1];
    assert.equal(link, `/app/#${entry.slug}`, entry.slug);
    globalThis.window = {
      location: { pathname: "/app/", search: "", hash: `#${entry.slug}` },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    };
    const session = restoreBenchFromUrl(byId, catalogue.presets);
    assert.equal(session?.assembly.root.partId, entry.parts[0].id, entry.slug);
    assert.deepEqual(
      session.assembly.nodes.map((node) => node.partId),
      entry.parts.slice(1).map((part) => part.id),
      entry.slug,
    );
  }
});

// Every address a page links to inside the site has to be a page the
// build writes, with the #fragment it names; every picture, a render the
// build copies into thumbnails/.
test("every link and picture on every page leads somewhere", () => {
  const guides = new Map(DOC_GROUPS.flatMap((group) => group.docs).map((doc) => [doc.slug, doc.file]));
  const idsOf = new Map();
  const guideIds = (slug) => {
    if (!idsOf.has(slug)) {
      const { html } = renderGuide(fs.readFileSync(path.join(REPO_ROOT, "docs", guides.get(slug)), "utf8"));
      idsOf.set(slug, new Set([...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1])));
    }
    return idsOf.get(slug);
  };
  const pageIds = (file) => new Set([...built.get(file).matchAll(/ id="([^"]+)"/g)].map((match) => match[1]));
  const problems = [];
  for (const [file, html] of built) {
    // The page's own text: the header and footer are every page's, and
    // site-plugin.test.js and the browser tests have those.
    const main = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    assert.doesNotMatch(html, /\{\{|<!-- site:/, `${file}: a placeholder is left`);
    for (const [, href] of main.matchAll(/ href="([^"]*)"/g)) {
      if (/^https?:\/\//.test(href)) continue;
      const [target, fragment] = href.split("#");
      const parts = /^\/parts\/(?:([a-z0-9-]+)\/)?$/.exec(target);
      const docs = /^\/docs\/([a-z0-9-]+)\/$/.exec(target);
      if (target === "/app/") {
        if (!entries.some((entry) => entry.slug === fragment))
          problems.push(`${file}: ${href} opens nothing`);
      } else if (parts) {
        const linked = `${PARTS_ROUTE}/${parts[1] ? `${parts[1]}/` : ""}index.html`;
        if (!built.has(linked)) problems.push(`${file}: ${href} is no page`);
        else if (fragment && !pageIds(linked).has(fragment)) problems.push(`${file}: ${href} has no such id`);
      } else if (docs) {
        if (!guides.has(docs[1])) problems.push(`${file}: ${href} is no guide`);
        else if (fragment && !guideIds(docs[1]).has(fragment))
          problems.push(`${file}: ${href} has no such heading`);
      } else {
        problems.push(`${file}: ${href} is not an address this test knows`);
      }
    }
    for (const [, src] of main.matchAll(/<img src="([^"]*)"/g)) {
      const render = /^\/thumbnails\/([\w-]+\.png)$/.exec(src)?.[1];
      if (!render || !fs.existsSync(path.join(GALLERY_DIR, render)))
        problems.push(`${file}: no picture ${src}`);
    }
  }
  assert.deepEqual(problems, []);
});

test("every licence in the catalogue has its section in the licences guide", () => {
  const { html } = renderGuide(fs.readFileSync(path.join(REPO_ROOT, "docs", "LICENCES.md"), "utf8"));
  const ids = new Set([...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]));
  for (const licence of new Set(listed.map((part) => part.license ?? "MIT"))) {
    assert.ok(ids.has(licenceAnchor(licence)), `${licence} -> #${licenceAnchor(licence)}`);
  }
});

test("the index lists every part under its system, and every preset", () => {
  const index = built.get(`${PARTS_ROUTE}/index.html`);
  assert.equal((index.match(/class="part-card"/g) ?? []).length, entries.length);
  for (const entry of entries) assert.ok(index.includes(`href="/parts/${entry.slug}/"`), entry.slug);
  assert.match(index, /<section class="docs-index-group" id="gridfinity"/);
  assert.match(index, /<section class="docs-index-group" id="setups"/);
  assert.match(index, new RegExp(`${listed.length} parts across \\d+ mounting systems`));
});

test("the landing page's cards lead to the parts' pages", () => {
  const landing = fillPage(
    fs.readFileSync(path.join(REPO_ROOT, "web", "index.html"), "utf8"),
    "/index.html",
    "/",
    () => catalogue,
  );
  const cards = [
    ...landing.matchAll(
      /<li class="part-card" data-system="[^"]*" data-part="([^"]*)">\s*<a href="([^"]*)">/g,
    ),
  ];
  assert.equal(cards.length, listed.length);
  for (const [, id, href] of cards) {
    assert.equal(href, `/parts/${partSlug(id)}/`);
    assert.ok(pageOf(partSlug(id)), `${id} has the page its card links to`);
  }
});

test("each page has its own address, title and picture in its link-preview tags", () => {
  const html = pageOf("gridfinity-base");
  assert.match(
    html,
    /<link rel="canonical" href="https:\/\/connectorfoundry\.org\/parts\/gridfinity-base\/" \/>/,
  );
  assert.match(html, /og:url" content="https:\/\/connectorfoundry\.org\/parts\/gridfinity-base\/"/);
  assert.match(html, /og:title" content="Gridfinity Bin base · Connector Foundry"/);
  assert.match(html, /og:description" content="Gridfinity Bin base: a parametric part to 3D-print\./);
  assert.match(
    html,
    /og:image" content="https:\/\/connectorfoundry\.org\/parts\/gridfinity-base\/card\.png"/,
  );
  assert.match(html, /og:image:alt" content="A render of the Gridfinity Bin base"/);
  assert.match(html, new RegExp(`og:image:width" content="${SOCIAL_CARD.width}"`));
  assert.match(html, /twitter:card" content="summary_large_image"/);
  assert.doesNotMatch(html, /name="site:card/, "the page's note of its picture is taken out again");
  assert.equal((html.match(/property="og:image"/g) ?? []).length, 1);

  // Under a subpath, the picture's address carries it like the page's.
  const moved = fillPage(
    pages.find((page) => page.entry?.slug === "gridfinity-base").html,
    "/parts/gridfinity-base/index.html",
    "/sub/",
    () => catalogue,
  );
  assert.match(
    moved,
    /og:image" content="https:\/\/connectorfoundry\.org\/sub\/parts\/gridfinity-base\/card\.png"/,
  );
  assert.match(moved, /href="\/sub\/app\/#gridfinity-base"/);

  // A part with no render (a new one, before its picture is drawn), and
  // the index, show the site's own card.
  const unpictured = catalogue.parts.map((part) =>
    part.id === "gridfinity/base" ? { ...part, thumbnail: undefined } : part,
  );
  const bare = partPages({ ...catalogue, parts: unpictured }).find(
    (page) => page.entry?.slug === "gridfinity-base",
  );
  assert.equal(bare.entry.card, null);
  const barePage = fillPage(bare.html, `/${bare.file}`, "/", () => assert.fail("no catalogue"));
  for (const page of [barePage, built.get(`${PARTS_ROUTE}/index.html`)]) {
    assert.match(page, new RegExp(`og:image" content="https://connectorfoundry\\.org/${SOCIAL_CARD.path}"`));
  }
});

test("a card is drawn for exactly the pages that name one, at the size the tags declare", async () => {
  const cards = partCards(catalogue);
  const named = entries.filter((entry) =>
    /name="site:card"/.test(pages.find((page) => page.entry?.slug === entry.slug).html),
  );
  assert.deepEqual(
    cards.map((card) => card.file),
    named.map((entry) => cardPath(entry.slug)),
  );
  for (const { file, renders } of cards) {
    assert.ok(renders.length >= 1 && renders.length <= MAX_CARD_PARTS, file);
    for (const render of renders) {
      assert.ok(fs.existsSync(path.join(GALLERY_DIR, path.basename(render))), `${file}: ${render}`);
    }
  }
  // One part, and a preset of two: a PNG's IHDR chunk holds its width
  // and height, big-endian, at 16 and 20.
  for (const slug of ["gridfinity-base", "magsafe-gopro"]) {
    const { renders } = cards.find((card) => card.file === cardPath(slug));
    const png = await renderCard(
      renders.map((render) => fs.readFileSync(path.join(GALLERY_DIR, path.basename(render)))),
    );
    assert.equal(png.toString("latin1", 1, 4), "PNG");
    assert.equal(png.readUInt32BE(16), SOCIAL_CARD.width);
    assert.equal(png.readUInt32BE(20), SOCIAL_CARD.height);
  }
});

// The cards are not part of `npm run build` (part-cards.mjs says why), so
// the pages' og:image is only an address that works if the deploy draws
// them into the build it publishes.
test("the website's deploy draws the cards into the build", () => {
  const deploy = fs.readFileSync(path.join(REPO_ROOT, ".github", "workflows", "deploy-web.yml"), "utf8");
  const build = deploy.indexOf("- run: npm run build");
  const cards = deploy.indexOf("- run: node scripts/part-cards.mjs dist");
  const upload = deploy.indexOf("upload-pages-artifact");
  assert.ok(build > 0 && cards > build && upload > cards, "after the build, before the upload");
});

test("the sitemap lists the index and every part's and preset's page", () => {
  const xml = sitemap(
    sitePages(
      ["docs/index.html"],
      pages.map((page) => page.file.split("/").join(path.sep)),
    ),
    "/",
  );
  const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
  assert.equal(locs[0], "https://connectorfoundry.org/");
  assert.ok(locs.includes("https://connectorfoundry.org/parts/"));
  for (const entry of entries) {
    assert.equal(
      locs.filter((loc) => loc === `https://connectorfoundry.org/parts/${entry.slug}/`).length,
      1,
      entry.slug,
    );
  }
  assert.equal(new Set(locs).size, locs.length);
});

// Everything a page shows is the catalogue's text, which a pull request
// or a fork can write: none of it may arrive as markup.
test("the catalogue's text is escaped, and only a web address becomes a link", () => {
  const hostile = '"><img src=x onerror=alert(1)><script>alert(2)</script>&';
  const part = {
    id: "evil/part",
    system: `Sys${hostile}`,
    name: `Name${hostile}`,
    confidence: `odd${hostile}`,
    license: `MIT${hostile}`,
    source: `Source${hostile}`,
    source_url: "javascript:alert(3)",
    print_note: `Note${hostile}`,
    thumbnail: `thumbnails/x.png${hostile}`,
    labels: { size: `Label${hostile}` },
    defaults: { size: `value${hostile}`, [`key${hostile}`]: 1 },
    options: { size: [`option${hostile}`] },
  };
  const other = { id: "evil/other", system: part.system, name: "Other", confidence: "exact" };
  const preset = {
    id: "evil-setup",
    name: `Setup${hostile}`,
    part: "evil/part",
    params: { size: hostile },
    attach: [{ part: "evil/other" }],
  };
  const evil = partPages({ parts: [part, other], presets: [preset] });
  assert.equal(evil.length, 4, "the index, two parts and the preset");
  for (const { file, html } of evil) {
    // The page as written has the generator's own tags and nothing else's.
    assert.doesNotMatch(html, /<script>alert|<img src=x|onerror=alert\(1\)>/, file);
    assert.doesNotMatch(html, /javascript:/, file);
    assert.ok(!html.includes(hostile), `${file}: the text never arrives as written`);
    // Each text ends in a quote where the hostile part starts: escaped
    // every time, so none closes the attribute it is in.
    for (const word of ["Sys", "Name", "odd", "MIT", "Source", "Note", "x.png", "Label", "value", "key"]) {
      assert.ok(!html.includes(`${word}"`), `${file}: ${word}'s quote is escaped`);
    }
  }
  const page = evil.find((each) => each.entry?.slug === "evil-part").html;
  assert.ok(page.includes("Name&quot;&gt;&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;"));
  assert.ok(page.includes("<p>Source: Source&quot;&gt;"), "a source with no web address is plain text");
});

// The pages are plain HTML: the policy the build gives them
// (vite-plugin-csp.mjs) needs no hash for a script of theirs, and its
// check for an inline handler or a javascript: URL finds none.
test("every page passes the Content-Security-Policy's build check, with no inline script", () => {
  for (const [file, html] of built) {
    assert.deepEqual(inlineScripts(html), [], file);
    assert.match(
      withCsp(html, file),
      /<meta http-equiv="Content-Security-Policy" content="default-src 'self';/,
    );
  }
});

test("a page's picture that is no plain path stops the build", () => {
  const html = `<head><title>T</title><meta name="site:card" content="parts/../../x.png" /></head>`;
  assert.throws(
    () => fillPage(html, "/parts/x/index.html", "/", () => catalogue),
    /names a picture that is no path/,
  );
});
