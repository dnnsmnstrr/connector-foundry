// The marketing kit's committed pictures (site-only/marketing/) and the
// website's page that offers them (marketing/index.html): the page lists
// exactly the files that are there, at the sizes it says.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FORMATS } from "../../scripts/marketing/cards.mjs";
import { KIT_DIR, KIT_ROUTE, downloadName, kitSections, publishKit } from "../../scripts/marketing/kit.mjs";
import { sitemap } from "../../scripts/site-meta.mjs";
import { fillPage, siteOnlyFile, sitePages } from "../../scripts/vite-plugin-site.mjs";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const figures = { parts: 77, systems: 23, exact: 36, pictures: [] };
const sections = kitSections(figures);
const files = sections.flatMap((section) => section.files);

// A picture's size as its own header says it: a PNG's IHDR chunk, a GIF's
// logical screen.
function sizeOf(file) {
  const bytes = fs.readFileSync(file);
  if (file.endsWith(".png")) return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  if (file.endsWith(".gif")) return { width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  return null;
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const at = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(at) : [at];
  });
}

test("every section has pictures, and no file is listed twice", () => {
  assert.deepEqual(
    sections.map((section) => section.id),
    ["square", "wide", "stories", "carousel", "carousel-stories", "printables"],
  );
  for (const section of sections) assert.ok(section.files.length, section.id);
  assert.equal(new Set(files.map((entry) => entry.file)).size, files.length);
  assert.equal(new Set(files.map(downloadName)).size, files.length, "nor saved under one name");
  assert.equal(downloadName(files[0]), "connector-foundry-square-any-to-any.png");
});

test("every listed file is committed, at the size the page says", () => {
  for (const entry of files) {
    const file = path.join(KIT_DIR, entry.file);
    assert.ok(fs.existsSync(file), `site-only/marketing/ has no ${entry.file}: build.mjs --publish`);
    const size = sizeOf(file);
    if (size) assert.deepEqual(size, { width: entry.width, height: entry.height }, entry.file);
  }
  // The social sizes are the formats the cards are drawn in.
  const square = sections[0].files[0];
  assert.deepEqual([square.width, square.height], [FORMATS.square.width, FORMATS.square.height]);
});

test("the folder holds nothing the page does not list", () => {
  const listed = new Set(files.map((entry) => path.join(KIT_DIR, ...entry.file.split("/"))));
  for (const file of walk(KIT_DIR)) {
    assert.ok(listed.has(file), `${path.relative(KIT_DIR, file)} is committed and not in kit.mjs`);
  }
});

test("the page offers every file as a download, with the site's header and footer", () => {
  const source = fs.readFileSync(path.join(WEB, "marketing", "index.html"), "utf8");
  const page = fillPage(source, "/marketing/index.html", "/", () => ({ parts: [] }));
  assert.match(page, /<header class="site-header">/);
  assert.match(page, /<footer class="site-footer">/);
  assert.doesNotMatch(page, /\{\{(base|repo)\}\}|<!-- site:kit/);
  for (const section of sections) {
    assert.ok(page.includes(`<a class="kit-chip" href="#${section.id}">`), section.id);
    assert.ok(page.includes(`<section class="kit-section" id="${section.id}"`), section.id);
  }
  for (const entry of files) {
    const link = `href="/${KIT_ROUTE}/${entry.file}" download="${downloadName(entry)}"`;
    assert.ok(page.includes(link), entry.file);
    // A file's kind, size in pixels and size in megabytes, as its tile says them.
    assert.match(page, new RegExp(`· ${entry.width}×${entry.height} · \\d+\\.\\d MB`), entry.file);
  }
  // Under another base, the files are under it too.
  const sub = fillPage(source, "/marketing/index.html", "/sub/", () => ({ parts: [] }));
  assert.ok(sub.includes(`data-src="/sub/${KIT_ROUTE}/${files[0].file}"`));
  // Vite bundles an <img src> it finds in a page, and these files are not
  // part of the build: only the script may set one.
  assert.doesNotMatch(page.slice(page.indexOf("<main")).split("</main>")[0], /<img[^>]*\ssrc=/);
});

test("the page is not one to find: no index, no sitemap entry", () => {
  const source = fs.readFileSync(path.join(WEB, "marketing", "index.html"), "utf8");
  assert.match(source, /<meta name="robots" content="noindex" \/>/);
  assert.doesNotMatch(sitemap(sitePages(["docs/index.html"]), "/"), /marketing/);
  for (const partial of ["header", "footer"]) {
    const html = fs.readFileSync(path.join(WEB, "src", "site", "partials", `${partial}.html`), "utf8");
    assert.doesNotMatch(html, /marketing/, partial);
  }
});

test("the dev and preview servers serve the pictures as the deployed site does", () => {
  assert.equal(
    siteOnlyFile(`/${KIT_ROUTE}/social/square/any-to-any.png`, "/"),
    path.join(KIT_DIR, "social", "square", "any-to-any.png"),
  );
  assert.equal(
    siteOnlyFile(`/${KIT_ROUTE}/printables/05-how-it-works.gif`, "/"),
    path.join(KIT_DIR, "printables", "05-how-it-works.gif"),
  );
  // The page itself is Vite's to serve, not a file of the folder.
  assert.equal(siteOnlyFile(`/${KIT_ROUTE}/`, "/"), null);
  assert.equal(siteOnlyFile(`/${KIT_ROUTE}/index.html`, "/"), null);
});

test("publishing copies the listed files and leaves nothing else behind", () => {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "kit-"));
  try {
    const [from, to] = [path.join(scratch, "out"), path.join(scratch, "site")];
    const two = [{ ...sections[0], files: sections[0].files.slice(0, 2) }];
    for (const entry of two[0].files) {
      fs.mkdirSync(path.dirname(path.join(from, entry.file)), { recursive: true });
      fs.writeFileSync(path.join(from, entry.file), entry.file);
    }
    // What a build leaves beside the pictures to post stays where it is.
    fs.mkdirSync(path.join(from, "renders"));
    fs.writeFileSync(path.join(from, "renders", "bin-1x1.png"), "a render");
    fs.mkdirSync(to);
    fs.writeFileSync(path.join(to, "stale.png"), "from an earlier kit");

    assert.equal(publishKit(from, two, to), 2);
    assert.deepEqual(
      walk(to)
        .map((file) => path.relative(to, file).split(path.sep).join("/"))
        .sort(),
      two[0].files.map((entry) => entry.file).sort(),
    );
    // A file that was not built stops it before anything is removed.
    assert.throws(() => publishKit(from, sections, to), /not built/);
    assert.equal(walk(to).length, 2);
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
});
