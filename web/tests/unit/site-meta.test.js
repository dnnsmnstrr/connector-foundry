import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { SOCIAL_CARD, metaTags, pageUrl, robots, sitemap, withMeta } from "../../scripts/site-meta.mjs";
import { sitePages } from "../../scripts/vite-plugin-site.mjs";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (file) => fs.readFileSync(path.join(WEB, file), "utf8");

test("a page's address drops index.html and keeps Vite's base", () => {
  assert.equal(pageUrl("/index.html", "/"), "https://connectorfoundry.org/");
  assert.equal(pageUrl("/app/index.html", "/"), "https://connectorfoundry.org/app/");
  assert.equal(pageUrl("/docs/cli/index.html", "/"), "https://connectorfoundry.org/docs/cli/");
  assert.equal(pageUrl("/docs/cli/index.html", "/sub/"), "https://connectorfoundry.org/sub/docs/cli/");
});

test("every page gets one set of preview tags, built from its own title and description", () => {
  const landing = withMeta(read("index.html"), "/index.html", "/");
  assert.equal(
    (landing.match(/property="og:title"/g) ?? []).length,
    1,
    "the page's own og tags are replaced",
  );
  assert.match(landing, /<link rel="canonical" href="https:\/\/connectorfoundry\.org\/" \/>/);
  assert.match(landing, /og:title" content="Connector Foundry — printable mounts that fit every system"/);
  assert.match(landing, /og:description" content="Parametric, printable mounting parts/);
  assert.match(landing, /twitter:card" content="summary_large_image"/);
  assert.match(landing, new RegExp(`og:image" content="https://connectorfoundry\\.org/${SOCIAL_CARD.path}"`));
  assert.ok(landing.indexOf("og:url") < landing.indexOf("</head>"));

  const app = withMeta(read("app/index.html"), "/app/index.html", "/");
  assert.match(app, /og:url" content="https:\/\/connectorfoundry\.org\/app\/"/);
  assert.doesNotMatch(app, /ld\+json/, "only the landing page describes the app as software");
});

test("the landing page's structured data is valid JSON that names the site", () => {
  const tags = metaTags(read("index.html"), "/index.html", "/");
  const json = tags.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
  assert.ok(json);
  const data = JSON.parse(json);
  assert.equal(data["@type"], "SoftwareApplication");
  assert.equal(data.url, "https://connectorfoundry.org/");
  assert.equal(data.offers.price, "0");
});

test("text is escaped once, not twice, and cannot break out of an attribute", () => {
  const html = `<head><title>A &amp; B "quoted"</title><meta name="description" content="It&#39;s &lt;fine&gt;" /></head>`;
  const tags = metaTags(html, "/docs/x/index.html", "/");
  assert.match(tags, /og:title" content="A &amp; B &quot;quoted&quot;"/);
  assert.match(tags, /og:description" content="It&#39;s &lt;fine&gt;"/);
  assert.match(tags, /og:type" content="article"/);
});

test("the 404 page is not indexed and claims no address", () => {
  const page = withMeta(read("404.html"), "/404.html", "/");
  assert.match(page, /<meta name="robots" content="noindex" \/>/);
  assert.doesNotMatch(page, /rel="canonical"|og:url/);
});

test("the sitemap lists every page but the 404, landing page first, and robots.txt points at it", () => {
  const pages = sitePages(["docs/index.html", path.join("docs", "cli", "index.html")]);
  const xml = sitemap(pages, "/");
  const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
  assert.deepEqual(locs, [
    "https://connectorfoundry.org/",
    "https://connectorfoundry.org/app/",
    "https://connectorfoundry.org/intro/",
    "https://connectorfoundry.org/docs/",
    "https://connectorfoundry.org/docs/cli/",
  ]);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(robots("/"), /^Sitemap: https:\/\/connectorfoundry\.org\/sitemap\.xml$/m);
});

test("the social card is committed at the size the tags declare", () => {
  const png = fs.readFileSync(path.join(WEB, "public", SOCIAL_CARD.path));
  // A PNG's IHDR chunk holds its width and height, big-endian, at 16 and 20.
  assert.equal(png.readUInt32BE(16), SOCIAL_CARD.width);
  assert.equal(png.readUInt32BE(20), SOCIAL_CARD.height);
});
