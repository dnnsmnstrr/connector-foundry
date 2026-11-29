// What search engines and link previews read from the website's pages:
// each page's canonical address, its Open Graph and Twitter card tags
// (the title, description and picture a shared link shows), the landing
// page's structured data, and the build's robots.txt and sitemap.xml.
// vite-plugin-site.mjs puts the tags into every page and writes the two
// files; this module only builds the text, so a unit test can read it.
//
// The tags are built from each page's own <title> and description, so a
// page keeps one source for them. Addresses are absolute (link previews
// and sitemaps do not resolve relative ones): the site's address from
// commandCatalog.js's SITE_URL, with Vite's base in place of its path.
import { REPO_URL, SITE_URL } from "../src/lib/commandCatalog.js";
import { escapeHtml } from "./build-docs.mjs";

const ORIGIN = new URL(SITE_URL).origin;
const SITE_NAME = "Connector Foundry";
// The picture a shared link shows, drawn by scripts/social-card.mjs (run
// it again after changing this). 1200 x 630 is the size every preview
// crops least.
export const SOCIAL_CARD = { path: "social-card.png", width: 1200, height: 630 };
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
  const image = `${ORIGIN}${base}${SOCIAL_CARD.path}`;
  const shared = [
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:width" content="${SOCIAL_CARD.width}" />`,
    `<meta property="og:image:height" content="${SOCIAL_CARD.height}" />`,
    `<meta property="og:image:alt" content="Connector Foundry: printable mounts that fit every system" />`,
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
 * every page has one set, built the same way.
 * @param {string} html
 * @param {string} page
 * @param {string} base
 */
export function withMeta(html, page, base) {
  if (!html.includes("</head>")) return html;
  const own =
    /\s*<meta\s+(?:property="og:[^"]*"|name="twitter:[^"]*")\s+content="[^"]*"\s*\/>|\s*<link\s+rel="canonical"[^>]*>/g;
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
