// What search engines and link previews read from the website's pages:
// each page's canonical address, its Open Graph and Twitter card tags
// (the title, description and picture a shared link shows), the landing
// page's structured data, and the build's robots.txt and sitemap.xml.
// And what an AI agent reads: llms.txt, the site in a page of Markdown
// with how an agent works the app first, and /.well-known/ai-catalog.json,
// which lists the desktop app's MCP server by its server card.
// vite-plugin-site.mjs puts the tags into every page and writes the
// files; this module only builds the text, so a unit test can read it.
//
// The tags are built from each page's own <title> and description, so a
// page keeps one source for them; a part's page also names its own
// picture (scripts/build-parts.mjs's "site:card"). Addresses are absolute
// (link previews and sitemaps do not resolve relative ones): the site's
// address from commandCatalog.js's SITE_URL, with Vite's base in place of
// its path.
import { createRequire } from "node:module";
import { REPO_URL, SITE_URL } from "../src/lib/commandCatalog.js";
import { escapeHtml } from "./build-docs.mjs";

// The desktop app's own modules (CommonJS, no Electron in these two): the
// card the website lists is built by the code that serves it.
const require = createRequire(import.meta.url);
const { CARD, DEFAULT_PORT, SERVER } = require("../desktop/mcp-card.cjs");
const { CARD_TYPE, serverCard } = require("../desktop/mcp-server.cjs");

const ORIGIN = new URL(SITE_URL).origin;
const SITE_NAME = "Connector Foundry";
// The picture a shared link shows, drawn by scripts/social-card.mjs (run
// it again after changing this). 1200 x 630 is the size every preview
// crops least.
export const SOCIAL_CARD = { path: "social-card.png", width: 1200, height: 630 };
const SOCIAL_CARD_ALT = "Connector Foundry: printable mounts that fit every system";
// A page's own picture in place of that one: where it is from the site's
// root, and what it shows. A part's page carries the pair in its head
// (scripts/build-parts.mjs), and scripts/part-cards.mjs draws the picture
// at SOCIAL_CARD's size. Lower-case words, "-" and "/" only: it goes into
// an address.
const OWN_CARD = /<meta\s+name="site:card"\s+content="([^"]*)"\s*\/>/;
const OWN_CARD_ALT = /<meta\s+name="site:card-alt"\s+content="([^"]*)"\s*\/>/;
const CARD_PATH = /^[a-z0-9]+(?:[/-][a-z0-9]+)*\.png$/;
// The page GitHub Pages serves for an address that has no page.
export const NOT_FOUND_PAGE = "/404.html";

/**
 * A page's public address: "/docs/cli/index.html" is …/docs/cli/.
 * @param {string} page the page's path from the site's root, as Vite names it
 * @param {string} base Vite's base
 */
export function pageUrl(page, base) {
  const route = page.replace(/^\//, "").replace(/(^|\/)index\.html$/, "$1");
  return `${ORIGIN}${base}${route}`;
}

const UNESCAPE = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
/** @param {string} text */
const unescapeHtml = (text) => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => UNESCAPE[name]);

/** @param {string} html @param {RegExp} pattern */
function read(html, pattern) {
  const match = html.match(pattern);
  // The page's text is already escaped HTML: unescape it, so escapeHtml()
  // in the tags does not escape it twice.
  return match ? unescapeHtml(match[1].replace(/\s+/g, " ").trim()) : "";
}

/**
 * The landing page's structured data: a free web and desktop app, which
 * search engines can show as such.
 * @param {string} url
 * @param {string} description
 */
function landingJsonLd(url, description) {
  const data = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    url,
    description,
    applicationCategory: "DesignApplication",
    operatingSystem: "Web, macOS, Windows",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    image: `${url}${SOCIAL_CARD.path}`,
    sameAs: [REPO_URL],
  };
  // "<" escaped so no string in the data can close the script element.
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>`;
}

/**
 * The tags for a page's <head>.
 * @param {string} html the page as written, with its <title> and description
 * @param {string} page the page's path from the site's root ("/index.html", "/docs/cli/index.html")
 * @param {string} base Vite's base
 */
export function metaTags(html, page, base) {
  const title = read(html, /<title>([\s\S]*?)<\/title>/);
  const description = read(html, /<meta\s+name="description"\s+content="([^"]*)"/);
  const own = read(html, OWN_CARD);
  if (own && !CARD_PATH.test(own))
    throw new Error(`site-meta: ${page} names a picture that is no path: ${own}`);
  const image = `${ORIGIN}${base}${own || SOCIAL_CARD.path}`;
  const alt = (own && read(html, OWN_CARD_ALT)) || SOCIAL_CARD_ALT;
  const shared = [
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="${SOCIAL_CARD.width}" />`,
    `<meta property="og:image:height" content="${SOCIAL_CARD.height}" />`,
    `<meta property="og:image:alt" content="${escapeHtml(alt)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ];
  // A missing page is not a page to index or to point anywhere as canonical.
  if (page === NOT_FOUND_PAGE) return [`<meta name="robots" content="noindex" />`, ...shared].join("\n    ");
  const url = pageUrl(page, base);
  const isLanding = page === "/index.html" || page === "/";
  return [
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:type" content="${page.startsWith("/docs/") ? "article" : "website"}" />`,
    `<meta property="og:url" content="${url}" />`,
    ...shared,
    ...(isLanding ? [landingJsonLd(url, description)] : []),
  ].join("\n    ");
}

/**
 * The page with its tags added at the end of its <head>. Tags the page
 * already writes for itself (og:*, twitter:*, canonical) are replaced, so
 * every page has one set, built the same way; its note of its own
 * picture (site:*) has been read by then and goes too.
 * @param {string} html
 * @param {string} page
 * @param {string} base
 */
export function withMeta(html, page, base) {
  if (!html.includes("</head>")) return html;
  const own =
    /\s*<meta\s+(?:property="og:[^"]*"|name="(?:twitter|site):[^"]*")\s+content="[^"]*"\s*\/>|\s*<link\s+rel="canonical"[^>]*>/g;
  return html.replace(own, "").replace("</head>", `  ${metaTags(html, page, base)}\n  </head>`);
}

/**
 * sitemap.xml: every page a search engine should list, the landing page
 * first.
 * @param {string[]} pages the pages' paths from the site's root
 * @param {string} base
 */
export function sitemap(pages, base) {
  const urls = pages
    .filter((page) => page !== NOT_FOUND_PAGE)
    .map((page) => `  <url><loc>${escapeHtml(pageUrl(page, base))}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/**
 * robots.txt: everything may be crawled; the sitemap says what there is.
 * @param {string} base
 */
export function robots(base) {
  return `User-agent: *\nAllow: /\n\nSitemap: ${ORIGIN}${base}sitemap.xml\n`;
}

// Origin-trial tokens for the app's page. A browser feature in an origin
// trial is on for a site's visitors, without a flag, while the page
// carries a token the browser vendor issued for that origin. WebMCP is in
// one (Chrome 149 and newer; Edge runs its own): with a token here,
// lib/webmcp.js's tools reach the agent of every Chrome that opens the
// app. Registering is the site owner's step, at
// https://developer.chrome.com/origintrials/ for https://connectorfoundry.org;
// the token is public (it is in the page) and names the origin, so it
// does nothing on another host, in the desktop app or on localhost.
// One entry a trial and vendor; a token runs out with its trial, and a
// stale one is ignored.
/** @type {readonly { trial: string, token: string }[]} */
export const ORIGIN_TRIALS = Object.freeze([
  // { trial: "WebMCP (Chrome)", token: "…" },
]);

/**
 * The page with a tag for each origin-trial token at the start of its
 * <head>, where a browser must find one before the feature is first used.
 * A token that is not base64 stops the build: pasted wrong, it would
 * otherwise ship and do nothing, with no one told.
 * @param {string} html
 * @param {readonly { trial: string, token: string }[]} [trials]
 */
export function withOriginTrials(html, trials = ORIGIN_TRIALS) {
  if (!trials.length) return html;
  const tags = trials.map(({ trial, token }) => {
    if (typeof token !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(token))
      throw new Error(`site-meta: the origin-trial token for ${trial} is not a base64 token`);
    return `<meta http-equiv="origin-trial" content="${token}" />`;
  });
  const charset = /<meta\s+charset="[^"]*"\s*\/?>/i;
  if (!charset.test(html))
    throw new Error("site-meta: no <meta charset> to put the origin-trial tokens after");
  return html.replace(charset, (tag) => `${tag}\n    ${tags.join("\n    ")}`);
}

/** Where the AI catalog is, from the site's root: the path the Server Cards extension names. */
export const AI_CATALOG_PATH = ".well-known/ai-catalog.json";

/**
 * llms.txt: what the site is and what there is to read, as Markdown for an
 * AI agent that has the address and nothing else (llmstxt.org's layout: a
 * title, a summary, then lists of links). How an agent works the app
 * comes first, because that is what such a reader can do with it.
 * @param {{ title: string, docs: { slug: string, label: string, lede: string }[] }[]} groups
 *   the guides (build-docs.mjs's guideSummaries())
 * @param {string} base
 */
export function llmsTxt(groups, base) {
  const site = `${ORIGIN}${base}`;
  const line = (/** @type {string} */ label, /** @type {string} */ url, /** @type {string} */ text) =>
    `- [${label}](${url}): ${text.replace(/\s+/g, " ").trim()}`;
  const guides = groups.map(
    (group) =>
      `## Guides: ${group.title}\n\n${group.docs.map((doc) => line(doc.label, `${site}docs/${doc.slug}/`, doc.lede)).join("\n")}`,
  );
  return (
    [
      `# ${SITE_NAME}`,
      "> A free, open-source designer for 3D-printable connector parts: parametric mounting parts for Gridfinity, openGrid, Skådis, Honeycomb Storage Wall, MOLLE, GoPro, Arca-Swiss and more, with one slot convention so any part attaches to any other. It runs in the browser or as a desktop app and exports STL, 3MF and OpenSCAD.",
      "The app is a web page that renders with OpenSCAD in the browser, and it needs no account. An AI agent can work it through tools the app offers (search the parts, open one with parameters, attach parts, drill holes, export): in a browser through WebMCP, and in the desktop app through its MCP server.",
      [
        "## For AI agents",
        "",
        line(
          "AI agents",
          `${site}docs/ai-agents/`,
          "The three ways an agent reaches the app, the setup for each, and the tools.",
        ),
        line(
          "The app",
          `${site}app/`,
          "Registers its tools with WebMCP where the browser has it; a coding agent reads them through Chrome DevTools for agents (list_webmcp_tools, execute_webmcp_tool).",
        ),
        line(
          "AI catalog",
          `${site}${AI_CATALOG_PATH}`,
          "The desktop app's MCP server, as an MCP Server Card: a local server at 127.0.0.1 that needs the app running and its token.",
        ),
      ].join("\n"),
      ...guides,
      [
        "## Parts",
        "",
        line(
          "Parts",
          `${site}parts/`,
          "Every part and ready-made setup by system, each with a page of its own: its settings, print note, source and licence, and the link that opens it in the app.",
        ),
      ].join("\n"),
      [
        "## Source",
        "",
        line(
          "GitHub",
          REPO_URL,
          "The OpenSCAD sources of every part, the app and a command line that renders the same parts.",
        ),
      ].join("\n"),
    ].join("\n\n") + "\n"
  );
}

/**
 * /.well-known/ai-catalog.json: the MCP servers this site knows of, for a
 * client that looks a domain up before it connects. One entry, the
 * desktop app's server, with its card inline, since the server that
 * would serve the card runs on the reader's own computer or not at all.
 * @param {string} version the app's version (package.json's)
 */
export function aiCatalog(version) {
  const catalog = {
    specVersion: "1.0",
    entries: [
      {
        identifier: `urn:air:${new URL(SITE_URL).hostname}:mcp:desktop`,
        type: CARD_TYPE,
        data: serverCard({ serverInfo: { ...SERVER, version }, card: CARD, port: DEFAULT_PORT }),
      },
    ],
  };
  return `${JSON.stringify(catalog, null, 2)}\n`;
}
