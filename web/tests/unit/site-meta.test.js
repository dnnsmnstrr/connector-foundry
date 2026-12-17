import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { DOC_GROUPS, guideSummaries } from "../../scripts/build-docs.mjs";
import {
  AI_CATALOG_PATH,
  ORIGIN_TRIALS,
  SOCIAL_CARD,
  aiCatalog,
  llmsTxt,
  metaTags,
  pageUrl,
  robots,
  sitemap,
  withMeta,
  withOriginTrials,
} from "../../scripts/site-meta.mjs";
import { fillPage, sitePages } from "../../scripts/vite-plugin-site.mjs";

const require = createRequire(import.meta.url);
const { CARD, DEFAULT_PORT, SERVER } = require("../../desktop/mcp-card.cjs");
const { CARD_TYPE, PROTOCOL_VERSIONS, createMcpServer } = require("../../desktop/mcp-server.cjs");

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

test("llms.txt names the site, puts the agents' way in first and links every guide once", () => {
  const text = llmsTxt(guideSummaries(), "/");
  const lines = text.split("\n");
  assert.equal(lines[0], "# Connector Foundry");
  assert.match(lines[2], /^> /, "a one-paragraph summary follows the title");
  const sections = lines.filter((line) => line.startsWith("## "));
  assert.equal(sections[0], "## For AI agents");
  assert.equal(sections.at(-1), "## Source");
  // Every link is a list item with a description, as llmstxt.org lays it out.
  const links = lines.filter((line) => line.startsWith("- "));
  for (const link of links) assert.match(link, /^- \[[^\]]+\]\(https:\/\/[^)\s]+\): \S/, link);
  for (const doc of DOC_GROUPS.flatMap((group) => group.docs)) {
    const url = `(https://connectorfoundry.org/docs/${doc.slug}/)`;
    assert.ok(
      links.some((link) => link.startsWith(`- [${doc.label}]${url}`)),
      `${doc.slug} is listed`,
    );
  }
  assert.ok(text.includes(`https://connectorfoundry.org/${AI_CATALOG_PATH}`));
  assert.ok(
    links.some((link) => link.startsWith("- [Parts](https://connectorfoundry.org/parts/)")),
    "the parts' index is listed",
  );
  // Under a subpath, every address of the site's own carries it.
  const moved = llmsTxt(guideSummaries(), "/foundry/");
  assert.ok(moved.includes("(https://connectorfoundry.org/foundry/app/)"));
  assert.doesNotMatch(moved, /connectorfoundry\.org\/(app|docs)\//);
});

test("the AI catalog lists the desktop app's server with the card the app itself serves", async () => {
  assert.equal(AI_CATALOG_PATH, ".well-known/ai-catalog.json");
  const catalog = JSON.parse(aiCatalog("1.2.3"));
  assert.equal(catalog.specVersion, "1.0");
  assert.equal(catalog.entries.length, 1);
  const [entry] = catalog.entries;
  assert.deepEqual(Object.keys(entry), ["identifier", "type", "data"]);
  assert.equal(entry.identifier, "urn:air:connectorfoundry.org:mcp:desktop");
  assert.equal(entry.type, CARD_TYPE);
  assert.equal(entry.data.version, "1.2.3");
  assert.equal(entry.data.remotes[0].url, `http://127.0.0.1:${DEFAULT_PORT}/mcp`);
  assert.deepEqual(entry.data.remotes[0].supportedProtocolVersions, PROTOCOL_VERSIONS);
  assert.ok(entry.data.description.length <= 100, "a card's description is at most 100 characters");
  assert.match(entry.data.name, /^[a-z0-9.-]+\/[a-z0-9._-]+$/i, "reverse-DNS, one slash");
  assert.doesNotMatch(JSON.stringify(catalog), /[0-9a-f]{64}/, "no token in what the website publishes");

  // The running server's card differs only in its port.
  const server = createMcpServer({
    token: "ab".repeat(32),
    listTools: async () => [],
    callTool: async () => ({ content: [] }),
    serverInfo: { ...SERVER, version: "1.2.3" },
    card: CARD,
  });
  const port = await server.listen(0);
  try {
    const served = await (await fetch(`http://127.0.0.1:${port}/mcp/server-card`)).json();
    served.remotes[0].url = served.remotes[0].url.replace(`:${port}/`, `:${DEFAULT_PORT}/`);
    assert.deepEqual(served, entry.data);
  } finally {
    await server.close();
  }
});

test("origin-trial tokens go first in the app's head, and a mispasted one stops the build", () => {
  const html = '<html>\n  <head>\n    <meta charset="UTF-8" />\n    <title>App</title>\n  </head>\n</html>';
  assert.equal(withOriginTrials(html, []), html);
  const tagged = withOriginTrials(html, [
    { trial: "One", token: "QWJj+/8=" },
    { trial: "Two", token: "ZGVm" },
  ]);
  assert.match(
    tagged,
    /<meta charset="UTF-8" \/>\n {4}<meta http-equiv="origin-trial" content="QWJj\+\/8=" \/>\n {4}<meta http-equiv="origin-trial" content="ZGVm" \/>\n {4}<title>/,
  );
  for (const token of ['"><script>', "", "abc def", undefined])
    assert.throws(() => withOriginTrials(html, [{ trial: "Bad", token: /** @type {any} */ (token) }]), /Bad/);
  assert.throws(() => withOriginTrials("<html></html>", [{ trial: "One", token: "QWJj" }]), /charset/);

  // The committed list is well formed, and only the app's page carries it.
  for (const { trial, token } of ORIGIN_TRIALS) {
    assert.equal(typeof trial, "string");
    assert.match(token, /^[A-Za-z0-9+/]+={0,2}$/);
  }
  const app = fillPage(read("app/index.html"), "/app/index.html", "/", () => assert.fail("no catalogue"));
  assert.equal((app.match(/http-equiv="origin-trial"/g) ?? []).length, ORIGIN_TRIALS.length);
});
