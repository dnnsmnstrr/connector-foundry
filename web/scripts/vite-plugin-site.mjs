// The website around the app: the landing page (index.html), the app
// itself (app/index.html), the intro video's page (intro/index.html),
// the marketing kit's (marketing/index.html), the guides (docs/**, rendered from the repository's docs/*.md by
// build-docs.mjs) and a page for every part and preset (parts/**, written
// from the catalogue by build-parts.mjs). This plugin
//
// - renders the guides and the parts' pages whenever Vite starts, and
//   under `npm run dev` again when a guide or the catalogue changes, and
//   hands every page to the build as an input — a multi-page build, so a
//   typo'd path is a 404 rather than the landing page;
// - puts the shared header and footer (src/site/partials/) into every
//   page that asks for them with <!-- site:header --> / <!-- site:footer -->;
// - fills the landing page's catalogue placeholders — the parts gallery,
//   the system list, the counts, the version — from public/catalogue.json
//   (sync-scad.mjs writes it before dev and build), so the page lists
//   exactly the parts the app has, each card leading to that part's page;
// - fills {{base}} (Vite's base: "/" unless BASE_PATH says otherwise) and
//   {{repo}} in links, which Vite does not rewrite the way it rewrites
//   asset URLs;
// - adds every page's canonical address and link-preview tags, and writes
//   robots.txt, sitemap.xml, llms.txt and the AI catalog into the build
//   (scripts/site-meta.mjs);
// - builds the 404 page (404.html), which GitHub Pages serves for any
//   address that has no page;
// - writes the marketing kit's page its list of pictures
//   (scripts/marketing/page.mjs);
// - serves the files only the website has (site-only/: the intro videos
//   and the marketing kit's pictures) under `npm run dev` and
//   `npm run preview`, where the deploy's copy of them into the build has
//   not happened;
// - serves `virtual:site-data` (types in src/site/site-data.d.ts): the
//   catalogue facts the landing page's scripts need — every listed part
//   with its picture and Bench link, and the Gridfinity bin the resize
//   demo drives through the app's own lib/resize.js.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { partSlug } from "../src/lib/cataloguePresets.js";
import { REPO_URL } from "../src/lib/commandCatalog.js";
import { HERO_PAIRS } from "../src/site/heroPairs.js";
import { DOCS_SOURCE, buildDocs, escapeHtml, githubSlug, guideSummaries } from "./build-docs.mjs";
import { buildParts, partPageCard } from "./build-parts.mjs";
import { fillKit } from "./marketing/page.mjs";
import {
  AI_CATALOG_PATH,
  NOT_FOUND_PAGE,
  aiCatalog,
  llmsTxt,
  robots,
  sitemap,
  withMeta,
  withOriginTrials,
} from "./site-meta.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(__dirname, "..");
const PARTIALS = path.join(WEB, "src", "site", "partials");
const CATALOGUE = path.join(WEB, "public", "catalogue.json");
// Files only the website serves, laid out as they are served: the deploy
// (deploy-web.yml) copies the folder into the build.
const SITE_ONLY = path.join(WEB, "site-only");
const SITE_ONLY_TYPES = {
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
};
// The marketing kit's page: built like the others, and left out of the
// sitemap (sitePages() below), since it is for whoever posts about the
// project and not for a visitor.
const KIT_PAGE = "/marketing/index.html";
const SITE_DATA = "virtual:site-data";
const SITE_DATA_ID = `\0${SITE_DATA}`;
// The part the Library demo resizes.
const DEMO_PART = "gridfinity/bin";

function readPartial(name) {
  // The partial's own leading comment is for whoever edits it, not the page.
  return fs.readFileSync(path.join(PARTIALS, `${name}.html`), "utf8").replace(/^\s*<!--[\s\S]*?-->\s*/, "");
}

function readCatalogue() {
  if (!fs.existsSync(CATALOGUE)) throw new Error(`${CATALOGUE} is missing: run \`npm run sync-scad\` first`);
  return JSON.parse(fs.readFileSync(CATALOGUE, "utf8"));
}

/**
 * The link that opens a part on the Bench: the part's short link
 * (lib/cataloguePresets.js's partSlug(), read by lib/benchUrlState.js),
 * relative to the site's base — app/#gridfinity-base.
 * @param {string} partId
 */
export function benchLink(partId) {
  return `app/#${partSlug(partId)}`;
}

/**
 * The link that opens a hero pair on the Bench as the hero shows it: the
 * catalogue preset of the pair's key (catalogue.yaml's `presets`), which
 * the app sets up as scripts/hero-parts.mjs renders the pair — the base
 * with the pair's parameters, the other part on its "mount" slot by a
 * fused joint with the catalogue's `attached_defaults`, under the
 * preset's name. A pair with no preset of its own fails the build rather
 * than link to nothing; a unit test holds the two to the same parts.
 * @param {import("../src/site/heroPairs.js").HeroPair} pair
 * @param {{ parts: any[], presets?: any[] }} catalogue
 */
export function heroBenchLink(pair, catalogue) {
  const preset = (catalogue.presets ?? []).find((p) => p.id === pair.key);
  if (!preset) throw new Error(`hero pair ${pair.key}: catalogue.yaml has no preset of that id to link to`);
  return `app/#${preset.id}`;
}

/**
 * What the landing page shows of the catalogue: the parts the app lists
 * (not the `hidden` ones), grouped by system in catalogue order.
 * @param {{ parts: any[] }} catalogue
 */
export function landingData(catalogue) {
  const parts = catalogue.parts.filter((part) => !part.hidden);
  /** @type {Map<string, any[]>} */
  const systems = new Map();
  for (const part of parts) {
    if (!systems.has(part.system)) systems.set(part.system, []);
    systems.get(part.system).push(part);
  }
  return {
    parts,
    systems,
    exactCount: parts.filter((part) => part.confidence === "exact").length,
  };
}

// The gallery's cards lead to each part's own page (build-parts.mjs), not
// straight into the app: the page says what the part is, how it prints
// and under which licence before anyone loads OpenSCAD for it, and it is
// the link a search engine follows from here to every part.
function galleryHtml({ parts }) {
  return parts
    .map((part) =>
      partPageCard(part, ` data-system="${githubSlug(part.system)}" data-part="${escapeHtml(part.id)}"`),
    )
    .join("");
}

function filterHtml({ parts, systems }) {
  const chip = (value, label, count, pressed) =>
    `
            <button type="button" class="filter-chip" data-filter="${value}" aria-pressed="${pressed}">
              ${escapeHtml(label)} <span class="filter-chip-count">${count}</span>
            </button>`;
  return [
    chip("all", "All", parts.length, true),
    ...[...systems].map(([system, list]) => chip(githubSlug(system), system, list.length, false)),
  ].join("");
}

// The marquee's row of systems. Written twice, the second copy hidden
// from assistive technology, so the CSS animation can slide by exactly
// one copy's width and loop without a seam.
function systemsHtml({ systems }) {
  const row = (hidden) =>
    `
          <ul class="marquee-row"${hidden ? ' aria-hidden="true"' : ""}>
${[...systems]
  .map(
    ([system, list]) =>
      `            <li><span>${escapeHtml(system)}</span><span class="marquee-count">${list.length} part${list.length === 1 ? "" : "s"}</span></li>`,
  )
  .join("\n")}
          </ul>`;
  return row(false) + row(true);
}

function version() {
  return JSON.parse(fs.readFileSync(path.join(WEB, "package.json"), "utf8")).version;
}

/**
 * The landing page's placeholders, filled.
 * @param {string} html
 * @param {{ parts: any[] }} catalogue
 */
function fillLanding(html, catalogue) {
  const data = landingData(catalogue);
  return html
    .replace("<!-- site:gallery -->", galleryHtml(data))
    .replace("<!-- site:gallery-filters -->", filterHtml(data))
    .replace("<!-- site:systems -->", systemsHtml(data))
    .replaceAll("{{partCount}}", String(data.parts.length))
    .replaceAll("{{systemCount}}", String(data.systems.size))
    .replaceAll("{{exactCount}}", String(data.exactCount))
    .replaceAll("{{version}}", escapeHtml(version()));
}

/**
 * The catalogue's figures as the marketing kit's cards state them
 * (scripts/marketing/cards.mjs): the page's captions are the cards' titles.
 * @param {{ parts: any[] }} catalogue
 */
function kitFigures(catalogue) {
  const data = landingData(catalogue);
  return { parts: data.parts.length, systems: data.systems.size, exact: data.exactCount, pictures: [] };
}

/**
 * What `virtual:site-data` exports.
 * @param {{ parts: any[] }} catalogue
 */
export function siteData(catalogue) {
  const { parts } = landingData(catalogue);
  const demo = catalogue.parts.find((part) => part.id === DEMO_PART);
  if (!demo?.resize) throw new Error(`${DEMO_PART} has no resize entry for the landing page's demo`);
  return {
    parts: parts.map((part) => ({
      id: part.id,
      name: part.name,
      system: part.system,
      confidence: part.confidence,
      thumbnail: part.thumbnail ?? null,
      bench: benchLink(part.id),
    })),
    heroBench: Object.fromEntries(HERO_PAIRS.map((pair) => [pair.key, heroBenchLink(pair, catalogue)])),
    resizePart: {
      id: demo.id,
      name: demo.name,
      defaults: demo.defaults,
      resize: demo.resize,
      minimums: demo.minimums,
      maximums: demo.maximums,
    },
  };
}

/**
 * A page of the website with its placeholders filled: the shared header
 * and footer, the catalogue's figures on the landing page, and the links'
 * base. The app's own page has none: it only gains the link-preview tags,
 * which every page has, and its origin-trial tokens (site-meta.mjs).
 * @param {string} html
 * @param {string} page the page's path from the site's root ("/index.html", "/docs/cli/index.html")
 * @param {string} base Vite's base
 * @param {() => { parts: any[] }} catalogue read for the landing page only
 */
export function fillPage(html, page, base, catalogue) {
  if (page.startsWith("/app/")) return withOriginTrials(withMeta(html, page, base));
  let out = withMeta(html, page, base)
    .replace("<!-- site:header -->", readPartial("header"))
    .replace("<!-- site:footer -->", readPartial("footer"));
  if (page === "/index.html" || page === "/") out = fillLanding(out, catalogue());
  if (page === KIT_PAGE) out = fillKit(out, kitFigures(catalogue()));
  // The guides mark their own section of the header as the current one.
  if (page.startsWith("/docs/")) out = out.replace('data-nav="docs"', 'data-nav="docs" aria-current="page"');
  return out.replaceAll("{{base}}", base).replaceAll("{{repo}}", REPO_URL);
}

/**
 * The file under site-only/ that an address names, or null: an address
 * outside the site's base, one that climbs out of the folder, a kind of
 * file the folder does not hold, or no file at all.
 * @param {string} url the request's path and query
 * @param {string} base Vite's base
 */
export function siteOnlyFile(url, base) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(url, "http://localhost").pathname);
  } catch {
    return null;
  }
  if (!pathname.startsWith(base)) return null;
  // join() has resolved every "..": what is left names the file.
  const file = path.join(SITE_ONLY, pathname.slice(base.length));
  if (!file.startsWith(SITE_ONLY + path.sep) || !(path.extname(file) in SITE_ONLY_TYPES)) return null;
  return fs.statSync(file, { throwIfNoEntry: false })?.isFile() ? file : null;
}

/**
 * Serves site-only/ from a dev or preview server, as the deployed site
 * does. With byte ranges: Safari asks for a video in ranges and will not
 * play one from a server that answers with the whole file, and seeking
 * needs them everywhere.
 * @param {import("vite").Connect.Server} middlewares
 * @param {() => string} base
 */
function serveSiteOnly(middlewares, base) {
  middlewares.use((req, res, next) => {
    const file = req.method === "GET" || req.method === "HEAD" ? siteOnlyFile(req.url ?? "", base()) : null;
    if (!file) return next();
    const { size } = fs.statSync(file);
    let start = 0;
    let end = size - 1;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    if (range && (range[1] || range[2])) {
      // "a-b", "a-" (from a to the end) or "-n" (the last n bytes).
      if (range[1]) {
        start = Number(range[1]);
        if (range[2]) end = Math.min(Number(range[2]), end);
      } else {
        start = Math.max(size - Number(range[2]), 0);
      }
      if (start > end) {
        res.writeHead(416, { "Content-Range": `bytes */${size}` });
        return res.end();
      }
      res.statusCode = 206;
      res.setHeader("Content-Range", `bytes ${start}-${end}/${size}`);
    }
    res.setHeader("Content-Type", SITE_ONLY_TYPES[path.extname(file)]);
    res.setHeader("Content-Length", end - start + 1);
    res.setHeader("Accept-Ranges", "bytes");
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(file, { start, end }).pipe(res);
  });
}

function pageInputs(generated) {
  const inputs = {
    main: path.join(WEB, "index.html"),
    app: path.join(WEB, "app", "index.html"),
    intro: path.join(WEB, "intro", "index.html"),
    marketing: path.join(WEB, "marketing", "index.html"),
    404: path.join(WEB, "404.html"),
  };
  for (const page of generated) inputs[page.replace(/\/index\.html$|\.html$/, "")] = path.join(WEB, page);
  return inputs;
}

/**
 * The site's pages as the sitemap lists them, the landing page first:
 * "/index.html", "/app/index.html", "/intro/index.html",
 * "/docs/index.html", …, "/parts/index.html", … (not the 404, and not
 * the marketing kit's page, which no page links to either).
 * @param {string[]} docPages the guides' pages, relative to web/
 * @param {string[]} [partPages] the parts' and presets' pages, relative to web/
 */
export function sitePages(docPages, partPages = []) {
  // buildDocs() and buildParts() name them with the system's separator
  // (backslashes on Windows); an address has slashes.
  const generated = [...docPages, ...partPages].map((page) => `/${page.split(path.sep).join("/")}`);
  return ["/index.html", "/app/index.html", "/intro/index.html", ...generated, NOT_FOUND_PAGE];
}

export default function sitePlugin() {
  let base = "/";
  /** @type {string[]} */
  let docPages = [];
  /** @type {string[]} */
  let partPages = [];
  return {
    name: "foundry-site",
    config() {
      docPages = buildDocs();
      partPages = buildParts(readCatalogue());
      return {
        appType: "mpa",
        build: { rollupOptions: { input: pageInputs([...docPages, ...partPages]) } },
      };
    },
    configResolved(config) {
      base = config.base;
    },
    resolveId(id) {
      return id === SITE_DATA ? SITE_DATA_ID : null;
    },
    load(id) {
      return id === SITE_DATA_ID ? `export default ${JSON.stringify(siteData(readCatalogue()))};` : null;
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: sitemap(sitePages(docPages, partPages), base),
      });
      this.emitFile({ type: "asset", fileName: "robots.txt", source: robots(base) });
      // For AI agents: the site as one page of Markdown, and the desktop
      // app's MCP server where a client looks a domain's servers up.
      this.emitFile({ type: "asset", fileName: "llms.txt", source: llmsTxt(guideSummaries(), base) });
      this.emitFile({ type: "asset", fileName: AI_CATALOG_PATH, source: aiCatalog(version()) });
    },
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        return fillPage(html, ctx.path, base, readCatalogue);
      },
    },
    configurePreviewServer(server) {
      serveSiteOnly(server.middlewares, () => base);
    },
    configureServer(server) {
      serveSiteOnly(server.middlewares, () => base);
      server.watcher.add([DOCS_SOURCE, PARTIALS]);
      const onChange = (file) => {
        if (file.startsWith(DOCS_SOURCE) && file.endsWith(".md")) {
          buildDocs();
          server.ws.send({ type: "full-reload" });
        } else if (file.startsWith(PARTIALS)) {
          server.ws.send({ type: "full-reload" });
        } else if (file === CATALOGUE) {
          // sync-scad rewrote it (vite-plugin-scad-watch.mjs reloads the page).
          const cached = server.moduleGraph.getModuleById(SITE_DATA_ID);
          if (cached) server.moduleGraph.invalidateModule(cached);
          buildParts(readCatalogue());
        }
      };
      server.watcher.on("change", onChange);
      server.watcher.on("add", onChange);
    },
  };
}
