// Writes a page of the website for every part the app lists and every
// catalogue preset: parts/<slug>/index.html under web/, plus
// parts/index.html listing them all. A part or a preset opens in the app
// from a link that is only a hash (/app/#gridfinity-base), which no
// server, search engine or link preview ever sees; these pages are what
// those read instead — the part's name, picture, print note and licence
// at an address of its own, and a button that opens it in the app.
//
// The slug is the short link's (lib/cataloguePresets.js: partSlug() for a
// part, a preset's own id), so /parts/<slug>/ and /app/#<slug> name the
// same thing and there is one naming scheme. The pages are generated,
// like the guides (build-docs.mjs) and public/catalogue.json: ignored by
// Git, rewritten by vite-plugin-site.mjs whenever Vite starts and, under
// `npm run dev`, whenever the catalogue changes.
//
// Every word a page shows comes from catalogue.yaml and goes through
// escapeHtml(); a link leaves the site only for a `source_url` that is
// plain http(s). The site's header and footer are not here:
// vite-plugin-site.mjs puts the same ones into every page, and fills
// {{base}} in the links.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SHORT_LINK_RE,
  isAssemblyPreset,
  listedPresets,
  partSlug,
  presetParts,
  presetSubtitle,
  usablePresets,
} from "../src/lib/cataloguePresets.js";
import { optionLabel, paramLabel } from "../src/lib/labels.js";
import { escapeHtml, githubSlug, page } from "./build-docs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB = path.resolve(__dirname, "..");
// Where the pages are, from the site's root: /parts/gridfinity-base/.
export const PARTS_ROUTE = "parts";
export const PARTS_OUT = path.join(WEB, PARTS_ROUTE);
// The index's group of presets, after the systems'.
const SETUPS_ID = "setups";
// The gallery renders' size (cli/foundry.py's render_preview()).
const RENDER = { width: 640, height: 480 };
// What a part with no `license` is under: the repository's own.
const DEFAULT_LICENCE = "MIT";

/**
 * @typedef {object} PartEntry one page: a part's, or a preset's
 * @property {"part" | "preset"} kind
 * @property {string} slug the short link, and the page's folder
 * @property {string} name what the page is headed
 * @property {string} title the name read out of context: with its system
 * @property {any[]} parts the catalogue parts it is made of, its own first
 * @property {any} [preset] a preset's own entry
 * @property {string | null} card its link-preview picture, from the site's root, or null for the site's own
 */

/**
 * A part's name read out of context: with its system, unless the name
 * says it already ("Gridfinity Bin base", "MagSafe mount"). The same rule
 * as cataloguePresets.js's presetSubtitle() names an assembly's parts by.
 * @param {{ name: string, system: string }} part
 */
export function partTitle(part) {
  return part.name.includes(part.system) ? part.name : `${part.system} ${part.name}`;
}

/** A page's address from the site's root, as a link writes it. */
const pageHref = (/** @type {string} */ slug) => `{{base}}${PARTS_ROUTE}/${slug}/`;
/** The link that opens a part or a preset in the app: its short link. */
const appHref = (/** @type {string} */ slug) => `{{base}}app/#${slug}`;

/**
 * Where a part's or a preset's link-preview picture is written
 * (scripts/part-cards.mjs), from the site's root.
 * @param {string} slug
 */
export function cardPath(slug) {
  return `${PARTS_ROUTE}/${slug}/card.png`;
}

/**
 * Every page there is to write, the parts in catalogue order and then
 * the presets: the parts the app lists (not the `hidden` ones, as the
 * landing page's gallery) and the presets it offers. Throws for a slug
 * that is not a short link (it becomes a folder and an address) or that
 * two entries share, rather than write one page over another.
 * @param {{ parts: any[], presets?: any[] }} catalogue
 * @returns {PartEntry[]}
 */
export function partEntries(catalogue) {
  const byId = new Map(catalogue.parts.map((part) => [part.id, part]));
  /** @type {PartEntry[]} */
  const entries = catalogue.parts
    .filter((part) => !part.hidden)
    .map((part) => ({
      kind: "part",
      slug: partSlug(part.id),
      name: part.name,
      title: partTitle(part),
      parts: [part],
      card: part.thumbnail ? cardPath(partSlug(part.id)) : null,
    }));
  for (const preset of listedPresets(usablePresets(catalogue.presets, byId), byId)) {
    const parts = presetParts(preset, byId) ?? [];
    entries.push({
      kind: "preset",
      slug: preset.id,
      name: preset.name,
      title: preset.name,
      parts,
      preset,
      card: parts.every((part) => part.thumbnail) ? cardPath(preset.id) : null,
    });
  }
  const seen = new Set();
  for (const entry of entries) {
    if (!SHORT_LINK_RE.test(entry.slug)) throw new Error(`build-parts: "${entry.slug}" is not a short link`);
    if (seen.has(entry.slug)) throw new Error(`build-parts: two pages would be ${entry.slug}`);
    seen.add(entry.slug);
  }
  return entries;
}

// ---------------------------------------------------------------- pieces

/**
 * A card of the parts gallery: the landing page's, the index's and a
 * page's "more parts". `images` are parts' `thumbnail`s (from the site's
 * root): one for a part, each part's for a setup of several, none for
 * the system's initial.
 * @param {{ href: string, images?: (string | null | undefined)[], system: string, name: string,
 *   badges?: string[], open: string, attrs?: string }} card `href`, `badges` and `attrs` are HTML already; the rest is text
 */
export function partCard({ href, images = [], system, name, badges = [], open, attrs = "" }) {
  const shown = images.filter(Boolean);
  const picture = shown.length
    ? shown
        .map(
          (image) =>
            `<img src="/${escapeHtml(image)}" alt="" width="${RENDER.width}" height="${RENDER.height}" loading="lazy" decoding="async" />`,
        )
        .join("")
    : `<span class="part-card-initial" aria-hidden="true">${escapeHtml(system[0])}</span>`;
  const count = shown.length > 1 ? ` data-count="${shown.length}"` : "";
  const badgeRow = badges.length
    ? `
                <span class="part-card-badges">
                  ${badges.join("\n                  ")}
                </span>`
    : "";
  return `
          <li class="part-card"${attrs}>
            <a href="${href}">
              <span class="part-card-image"${count}>${picture}</span>
              <span class="part-card-body">
                <span class="part-card-system">${escapeHtml(system)}</span>
                <span class="part-card-name">${escapeHtml(name)}</span>${badgeRow}
              </span>
              <span class="part-card-open" aria-hidden="true">${escapeHtml(open)} →</span>
            </a>
          </li>`;
}

/** A part's badges: how far to trust its fit, and its licence. */
export function partBadges(part) {
  return [
    `<span class="badge badge-${escapeHtml(part.confidence)}">${escapeHtml(part.confidence)}</span>`,
    `<span class="badge">${escapeHtml(part.license ?? DEFAULT_LICENCE)}</span>`,
  ];
}

/**
 * A part's card, linking to its page.
 * @param {any} part
 * @param {string} [attrs] more attributes for the card, as HTML
 */
export function partPageCard(part, attrs = "") {
  return partCard({
    href: pageHref(partSlug(part.id)),
    images: [part.thumbnail],
    system: part.system,
    name: part.name,
    badges: partBadges(part),
    open: "See the part",
    attrs,
  });
}

function presetCard(entry) {
  return partCard({
    href: pageHref(entry.slug),
    images: entry.parts.map((part) => part.thumbnail),
    system: "Setup",
    name: entry.name,
    open: "See the setup",
  });
}

const gallery = (/** @type {string[]} */ cards) => `
        <ul class="gallery">${cards.join("")}
        </ul>`;

/** A parameter's value as the app's field shows it. */
function valueText(value) {
  if (typeof value === "boolean") return value ? "On" : "Off";
  return optionLabel(value);
}

// What a setting can be set to: its options, or the bounds its field stops at.
function rangeText(part, key) {
  const options = part.options?.[key];
  if (Array.isArray(options)) return options.map(valueText).join(", ");
  const min = part.minimums?.[key];
  const max = part.maximums?.[key];
  if (min !== undefined && max !== undefined) return `${min} to ${max}`;
  if (min !== undefined) return `${min} or more`;
  if (max !== undefined) return `Up to ${max}`;
  return "";
}

function table(head, rows) {
  const cells = (tag, row) => row.map((cell) => `<${tag}>${escapeHtml(cell)}</${tag}>`).join("");
  return `<div class="table-scroll"><table>
            <thead><tr>${cells("th", head)}</tr></thead>
            <tbody>
${rows.map((row) => `              <tr>${cells("td", row)}</tr>`).join("\n")}
            </tbody>
          </table></div>`;
}

// A part's settings as the app lists them, each with where it starts.
function settingsTable(part) {
  const keys = Object.keys(part.defaults ?? {});
  if (!keys.length) return "";
  const rows = keys.map((key) => [
    paramLabel(part, key),
    valueText(part.defaults[key]),
    rangeText(part, key),
  ]);
  const ranged = rows.some((row) => row[2]);
  return table(
    ["Setting", "Starts at", ...(ranged ? ["Choices"] : [])],
    rows.map((row) => (ranged ? row : row.slice(0, 2))),
  );
}

// What a preset sets, part by part: only what it changes from the defaults.
function presetSettings(entry) {
  const set = [
    [entry.parts[0], entry.preset.params ?? {}],
    ...(entry.preset.attach ?? []).map((attached, index) => [entry.parts[index + 1], attached.params ?? {}]),
  ];
  const rows = set.flatMap(([part, params]) =>
    Object.entries(params).map(([key, value]) => [partTitle(part), paramLabel(part, key), valueText(value)]),
  );
  if (!rows.length) return "";
  return table(["Part", "Setting", "Set to"], rows);
}

const ACCURACY = {
  exact:
    "the geometry comes from the standard's own library or published numbers, and where someone else has modelled the same thing, it is checked against theirs.",
  parametric: "a starting point. Measure a print against your hardware before you rely on the fit.",
  unverified:
    "known or suspected to be dimensionally off, and not fit to print as it is. The print note says why.",
};

function accuracy(part) {
  const text = ACCURACY[part.confidence];
  const badge = `<span class="badge badge-${escapeHtml(part.confidence)}">${escapeHtml(part.confidence)}</span>`;
  return `<p>${badge} ${text ? `${escapeHtml(text[0].toUpperCase() + text.slice(1))} ` : ""}<a href="{{base}}docs/accuracy/">How parts are checked</a>.</p>`;
}

/**
 * The section of the licences guide (docs/LICENCES.md) a licence has: its
 * heading's id, which is the SPDX name in lower case without its dots
 * ("CC-BY-NC-SA-4.0" is #cc-by-nc-sa-40). A unit test holds every
 * licence in the catalogue to a heading there.
 * @param {string} licence
 */
export function licenceAnchor(licence) {
  return licence.toLowerCase().replace(/\./g, "");
}

function sourceAndLicence(part) {
  const licence = part.license ?? DEFAULT_LICENCE;
  const source = escapeHtml(part.source ?? "");
  // Out of the site only by a plain web address.
  const linked =
    source && /^https?:\/\//.test(part.source_url ?? "")
      ? `<a href="${escapeHtml(part.source_url)}" rel="noreferrer">${source}</a>`
      : source;
  return `${linked ? `<p>Source: ${linked}</p>\n          ` : ""}<p>Licence: ${escapeHtml(licence)}. <a href="{{base}}docs/licences/#${escapeHtml(licenceAnchor(licence))}">What that allows</a>.</p>`;
}

const section = (/** @type {string} */ title, /** @type {string} */ body) =>
  body
    ? `
          <h2 id="${githubSlug(title)}">${escapeHtml(title)}</h2>
          ${body}`
    : "";

function figure(entry) {
  const images = entry.parts.filter((part) => part.thumbnail);
  if (!images.length) {
    return `<div class="part-figure part-card-image"><span class="part-card-initial" aria-hidden="true">${escapeHtml(entry.parts[0].system[0])}</span></div>`;
  }
  const pictures = images
    .map(
      (part) =>
        `<img src="/${escapeHtml(part.thumbnail)}" alt="A render of the ${escapeHtml(partTitle(part))}" width="${RENDER.width}" height="${RENDER.height}" decoding="async" />`,
    )
    .join("\n            ");
  return `<div class="part-figure part-card-image" data-count="${images.length}">
            ${pictures}
          </div>`;
}

function hero(entry, { eyebrow, lede, note = "" }) {
  const [part] = entry.parts;
  const badges =
    entry.kind === "part"
      ? partBadges(part)
      : [
          ...new Set(
            entry.parts.map(
              (each) => `<span class="badge">${escapeHtml(each.license ?? DEFAULT_LICENCE)}</span>`,
            ),
          ),
        ];
  return `
      <div class="part-hero">
        ${figure(entry)}
        <div class="part-summary">
          <p class="eyebrow">${escapeHtml(eyebrow)}</p>
          <h1>${escapeHtml(entry.name)}</h1>
          <p class="part-lede">${escapeHtml(lede)}</p>
          <p class="part-card-badges">${badges.join(" ")}</p>
          <div class="part-actions">
            <a class="button button-primary button-large" href="${appHref(entry.slug)}" data-open-app>Open it in the app</a>
            <a class="button button-secondary button-large" href="{{base}}docs/getting-started/">How the app works</a>
          </div>
          <p class="part-note">${escapeHtml(FREE)}${note ? ` ${escapeHtml(note)}` : ""}</p>
        </div>
      </div>`;
}

function crumbs(trail, current) {
  const links = trail.map(([label, href]) => `<li><a href="${href}">${escapeHtml(label)}</a></li>`);
  return `
      <nav class="part-crumbs" aria-label="Breadcrumb">
        <ol>
          ${links.join("\n          ")}
          <li aria-current="page">${escapeHtml(current)}</li>
        </ol>
      </nav>`;
}

// The head's note of the page's link-preview picture, which
// site-meta.mjs's metaTags() reads (and takes out again).
function cardHead(entry) {
  if (!entry.card) return "";
  return `
    <meta name="site:card" content="${escapeHtml(entry.card)}" />
    <meta name="site:card-alt" content="${escapeHtml(`A render of the ${entry.title}`)}" />`;
}

const NOTE =
  "Generated by web/scripts/build-parts.mjs from catalogue.yaml: edit the catalogue, not this file.";
const SCRIPT = "/src/site/parts.js";
const WHAT_THE_APP_DOES =
  "Set its size in your browser, attach it to parts of other mounting systems and export STL, 3MF or OpenSCAD.";
const FREE = "Free, with no account and nothing to install.";

// ----------------------------------------------------------------- pages

/**
 * A part's page.
 * @param {PartEntry} entry
 * @param {PartEntry[]} entries every page, for the links between them
 */
export function partPage(entry, entries) {
  const [part] = entry.parts;
  const setups = entries.filter((other) => other.kind === "preset" && other.parts.includes(part));
  const siblings = entries.filter(
    (other) => other.kind === "part" && other !== entry && other.parts[0].system === part.system,
  );
  const lede = `A parametric part to 3D-print. ${WHAT_THE_APP_DOES}`;
  const main = `    <main class="docs-index part-main" id="content">${crumbs(
    [
      ["Parts", `{{base}}${PARTS_ROUTE}/`],
      [part.system, `{{base}}${PARTS_ROUTE}/#${githubSlug(part.system)}`],
    ],
    part.name,
  )}${hero(entry, { eyebrow: part.system, lede })}
      <div class="prose part-body">${section("Printing", part.print_note ? `<p>${escapeHtml(part.print_note)}</p>` : "")}${section(
        "What you can change",
        settingsTable(part),
      )}${section("How exact it is", accuracy(part))}${section("Source and licence", sourceAndLicence(part))}
      </div>${
        setups.length
          ? `
      <section class="docs-index-group part-more" aria-labelledby="setups-title">
        <h2 id="setups-title">Setups with this part</h2>${gallery(setups.map(presetCard))}
      </section>`
          : ""
      }${
        siblings.length
          ? `
      <section class="docs-index-group part-more" aria-labelledby="more-title">
        <h2 id="more-title">More ${escapeHtml(part.system)} parts</h2>${gallery(siblings.map((other) => partPageCard(other.parts[0])))}
      </section>`
          : ""
      }
    </main>`;
  return page({
    title: `${entry.title} · Connector Foundry`,
    description: `${entry.title}: a parametric part to 3D-print. ${WHAT_THE_APP_DOES} ${FREE}`,
    bodyClass: "part-page",
    main,
    head: cardHead(entry),
    script: SCRIPT,
    note: NOTE,
  });
}

// "the Lite variant", "Magnet holes on": what a preset sets, in a sentence.
function presetSummary(entry) {
  const [part] = entry.parts;
  const set = Object.entries(entry.preset.params ?? {}).map(
    ([key, value]) => `${paramLabel(part, key)}: ${valueText(value)}`,
  );
  if (isAssemblyPreset(entry.preset)) {
    const others = entry.parts.slice(1).map(partTitle);
    return `The ${partTitle(part)} with the ${others.join(" and the ")} fused onto it, as one part to print.`;
  }
  return `The ${partTitle(part)}${set.length ? `, set up with ${set.join(", ")}` : ""}.`;
}

/**
 * A preset's page.
 * @param {PartEntry} entry
 * @param {Map<string, any>} byId the catalogue's parts
 */
export function presetPage(entry, byId) {
  const { preset, parts } = entry;
  const several = parts.length > 1;
  const summary = presetSummary(entry);
  const notes = parts
    .filter((part) => part.print_note)
    .map(
      (part) =>
        `${several ? `<h3>${escapeHtml(partTitle(part))}</h3>\n          ` : ""}<p>${escapeHtml(part.print_note)}</p>`,
    )
    .join("\n          ");
  const licences = parts
    .map(
      (part) =>
        `${several ? `<h3>${escapeHtml(partTitle(part))}</h3>\n          ` : ""}${sourceAndLicence(part)}`,
    )
    .join("\n          ");
  const combined = several
    ? `\n          <p>A print of the whole carries every part's terms: <a href="{{base}}docs/licences/#when-you-combine-parts">when you combine parts</a>.</p>`
    : "";
  // The renders are of the parts as the catalogue draws them, not of this
  // setup: say so where the two differ.
  const pictured = parts.some((part) => part.thumbnail)
    ? `The picture${several ? "s show the parts" : " shows the part"} at the catalogue's own settings; the app draws this setup.`
    : "";
  const main = `    <main class="docs-index part-main" id="content">${crumbs(
    [
      ["Parts", `{{base}}${PARTS_ROUTE}/`],
      ["Setups", `{{base}}${PARTS_ROUTE}/#${SETUPS_ID}`],
    ],
    preset.name,
  )}${hero(entry, { eyebrow: `Setup · ${presetSubtitle(preset, byId)}`, lede: `${summary} ${WHAT_THE_APP_DOES}`, note: pictured })}
      <div class="prose part-body">${section("What it sets", presetSettings(entry))}${section("Printing", notes)}${section(
        "Source and licence",
        `${licences}${combined}`,
      )}
      </div>
      <section class="docs-index-group part-more" aria-labelledby="made-of-title">
        <h2 id="made-of-title">Made of</h2>${gallery([...new Set(parts)].map((part) => partPageCard(part)))}
      </section>
    </main>`;
  return page({
    title: `${entry.title} · Connector Foundry`,
    description: `${summary} ${WHAT_THE_APP_DOES} ${FREE}`,
    bodyClass: "part-page",
    main,
    head: cardHead(entry),
    script: SCRIPT,
    note: NOTE,
  });
}

/**
 * The index: every part by system, then the presets.
 * @param {PartEntry[]} entries
 */
export function partsIndexPage(entries) {
  /** @type {Map<string, any[]>} */
  const systems = new Map();
  for (const entry of entries) {
    if (entry.kind !== "part") continue;
    const [part] = entry.parts;
    if (!systems.has(part.system)) systems.set(part.system, []);
    systems.get(part.system).push(part);
  }
  const presets = entries.filter((entry) => entry.kind === "preset");
  const partCount = entries.length - presets.length;
  const groups = [...systems].map(([system, parts]) => {
    const id = githubSlug(system);
    // The presets' group has this id: a system of that name would share it.
    if (id === SETUPS_ID) throw new Error(`build-parts: a system named "${system}" takes the setups' id`);
    return `
      <section class="docs-index-group" id="${id}" aria-labelledby="${id}-title">
        <h2 id="${id}-title">${escapeHtml(system)}</h2>${gallery(parts.map((part) => partPageCard(part)))}
      </section>`;
  });
  const setups = presets.length
    ? `
      <section class="docs-index-group" id="${SETUPS_ID}" aria-labelledby="${SETUPS_ID}-title">
        <h2 id="${SETUPS_ID}-title">Setups</h2>${gallery(presets.map(presetCard))}
      </section>`
    : "";
  const main = `    <main class="docs-index" id="content">
      <header class="docs-index-header">
        <p class="eyebrow">The catalogue</p>
        <h1>Parts</h1>
        <p class="docs-index-lede">
          ${partCount} parts across ${systems.size} mounting systems${presets.length ? `, and ${presets.length} setups people ask for by name` : ""}. Each has a page with
          its print note and licence, and opens in the app, where you set its size and export it.
        </p>
      </header>${groups.join("")}${setups}
    </main>`;
  return page({
    title: "Parts · Connector Foundry",
    description: `Every part in Connector Foundry: ${partCount} parametric, printable mounting parts across ${systems.size} systems, each with its print note and licence.`,
    bodyClass: "part-page part-home",
    main,
    script: SCRIPT,
    note: NOTE,
  });
}

/**
 * Every page as text: its path from the site's root and its HTML, the
 * index first.
 * @param {{ parts: any[], presets?: any[] }} catalogue
 * @returns {{ file: string, html: string, entry?: PartEntry }[]}
 */
export function partPages(catalogue) {
  const entries = partEntries(catalogue);
  const byId = new Map(catalogue.parts.map((part) => [part.id, part]));
  return [
    { file: `${PARTS_ROUTE}/index.html`, html: partsIndexPage(entries) },
    ...entries.map((entry) => ({
      file: `${PARTS_ROUTE}/${entry.slug}/index.html`,
      html: entry.kind === "part" ? partPage(entry, entries) : presetPage(entry, byId),
      entry,
    })),
  ];
}

/**
 * Writes every page and returns their paths relative to web/, the index
 * first. Pages of parts no longer in the catalogue are removed.
 * @param {{ parts: any[], presets?: any[] }} catalogue
 * @returns {string[]}
 */
export function buildParts(catalogue) {
  const pages = partPages(catalogue);
  fs.rmSync(PARTS_OUT, { recursive: true, force: true });
  return pages.map(({ file, html }) => {
    const target = path.join(WEB, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, html);
    return path.relative(WEB, target);
  });
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const catalogue = JSON.parse(fs.readFileSync(path.join(WEB, "public", "catalogue.json"), "utf8"));
  const pages = buildParts(catalogue);
  console.log(
    `build-parts: wrote ${pages.length} pages to ${path.relative(process.cwd(), PARTS_OUT) || "."}`,
  );
}
