// The website's /marketing/ page (web/marketing/index.html): its list of
// the kit's committed pictures, written into the page when the site is
// built, so the downloads are links that work without scripts.
// vite-plugin-site.mjs calls fillKit() for that page.
//
// A picture's address is written as data-src and set by the page's script
// (src/site/marketing.js): the files are the website's alone
// (site-only/), and Vite would try to bundle an <img src> it finds in a
// page.
import fs from "node:fs";
import path from "node:path";
import { megabytes } from "../../src/site/introVideos.js";
import { escapeHtml } from "../build-docs.mjs";
import { KIT_DIR, KIT_ROUTE, downloadName, kitSections } from "./kit.mjs";

const KINDS = { "image/png": "PNG", "image/gif": "GIF", "video/mp4": "MP4" };

/** @param {import("./kit.mjs").KitFile} entry @param {string} dir */
function itemHtml(entry, dir) {
  const { size } = fs.statSync(path.join(dir, entry.file));
  const address = `{{base}}${KIT_ROUTE}/${entry.file}`;
  const name = downloadName(entry);
  const shot = entry.preview
    ? `
            <img class="kit-shot" data-src="${address}" alt="${escapeHtml(entry.title)}" width="${entry.width}" height="${entry.height}" loading="lazy" decoding="async" />`
    : "";
  return `
          <li class="kit-item${entry.preview ? "" : " kit-item-plain"}" data-file="${address}" data-name="${name}" data-type="${entry.type}">${shot}
            <h3>${escapeHtml(entry.title)}</h3>
            <p class="kit-note">${escapeHtml(entry.note)}</p>
            <p class="kit-facts">${KINDS[entry.type]} · ${entry.width}×${entry.height} · ${megabytes(size)}</p>
            <div class="kit-actions">
              <a class="button button-secondary button-small" href="${address}" download="${name}">Download</a>
              <button type="button" class="button button-primary button-small kit-share" hidden>Share</button>
            </div>
          </li>`;
}

/**
 * The page with its list filled in.
 * @param {string} html the page as written, with its placeholders
 * @param {Parameters<typeof kitSections>[0]} figures the catalogue's figures, for the cards' titles
 * @param {string} [dir] where the files are
 */
export function fillKit(html, figures, dir = KIT_DIR) {
  const sections = kitSections(figures);
  const nav = sections
    .map(
      (section) =>
        `
          <a class="kit-chip" href="#${section.id}">${escapeHtml(section.title)} <span>${section.files.length}</span></a>`,
    )
    .join("");
  const list = sections
    .map(
      (section) => `
      <section class="kit-section" id="${section.id}" data-shape="${section.shape}" aria-labelledby="${section.id}-title">
        <div class="kit-section-head">
          <h2 id="${section.id}-title">${escapeHtml(section.title)}</h2>
          <p>${escapeHtml(section.where)}</p>
        </div>
        <ul class="kit-grid" role="list">${section.files.map((entry) => itemHtml(entry, dir)).join("")}
        </ul>
      </section>`,
    )
    .join("");
  return html.replace("<!-- site:kit-nav -->", nav).replace("<!-- site:kit -->", list);
}
