// The licence a download carries, for the note under a sidebar's Export
// heading (components/ExportHeading.jsx). catalogue.yaml names each part's
// licence by its SPDX id (no `license` means the repository's own MIT);
// the licences guide (docs/LICENCES.md) says in plain words what each
// lets someone do with the file. The note links the one to the other,
// where the download is: someone about to put a print up for sale has to
// see "CC BY-NC" before they do, and the catalogue is not where they look.
//
// This only names licences. Which of several applies to a fused part (the
// strictest: the guide's "When you combine parts") is the guide's to
// explain, and one part's upstream grants more than its licence does
// (openGrid's printed tiles), so nothing here is boiled down to "may be
// sold" or "may not".

import { guideUrl } from "./commandCatalog.js";

/** The licence of a part whose catalogue entry names none. */
export const DEFAULT_LICENCE = "MIT";

// SPDX id -> the name the guide's heading uses, and that heading's id
// (GitHub's slug of it, as scripts/build-docs.mjs makes them). A unit
// test holds every id in the catalogue to a row here and every row to a
// heading in the guide.
const LICENCES = Object.freeze({
  MIT: { label: "MIT", anchor: "mit" },
  "BSD-3-Clause": { label: "BSD 3-Clause", anchor: "bsd-3-clause" },
  "Apache-2.0": { label: "Apache 2.0", anchor: "apache-20" },
  "CC-BY-4.0": { label: "CC BY 4.0", anchor: "cc-by-40" },
  "CC-BY-SA-4.0": { label: "CC BY-SA 4.0", anchor: "cc-by-sa-40" },
  "CC-BY-NC-4.0": { label: "CC BY-NC 4.0", anchor: "cc-by-nc-40" },
  "CC-BY-NC-SA-4.0": { label: "CC BY-NC-SA 4.0", anchor: "cc-by-nc-sa-40" },
});

/** The SPDX ids the guide has a section for. */
export const KNOWN_LICENCES = Object.freeze(Object.keys(LICENCES));

// The Holes tab's cutouts that come from someone else's design, by the
// hole's kind (lib/screwHoles.js): the README's "Licensing" table and
// each library's header say which. A part with one cut into it carries
// that licence beside its own.
const CUTOUT_LICENCES = Object.freeze({
  openconnect: "CC-BY-4.0",
  klippt: "CC-BY-SA-4.0",
  deckmate: "CC-BY-NC-4.0",
});

/**
 * @typedef {{ id: string, label: string, url: string }} Licence `id` as
 *   the catalogue writes it, `label` as the guide does, `url` the guide's
 *   section on it (the guide's top for one it has no section for).
 */

/**
 * A part's licence, as the catalogue names it.
 * @param {any} part a catalogue part, or an imported model
 * @returns {string | null} an SPDX id; null for an imported model, which
 *   is its owner's to license, and for no part at all
 */
export function partLicence(part) {
  if (!part || part.kind === "imported") return null;
  return typeof part.license === "string" && part.license.trim() ? part.license.trim() : DEFAULT_LICENCE;
}

/**
 * The licence a Holes cutout brings with it, if it is someone else's
 * design.
 * @param {any} spec a hole's spec (lib/screwHoles.js)
 * @returns {string | null} an SPDX id, or null for a cutout of this
 *   repository's own
 */
export function cutoutLicence(spec) {
  const kind = spec?.kind;
  if (typeof kind !== "string") return null;
  // The openGrid thread is openGrid-projects' (CC BY 4.0), and what a
  // thread with no known profile is cut as (threadOf()); Multiboard's two
  // are this repository's own.
  if (kind === "thread") return spec.profile === "mb-big" || spec.profile === "mb-small" ? null : "CC-BY-4.0";
  return Object.hasOwn(CUTOUT_LICENCES, kind) ? CUTOUT_LICENCES[kind] : null;
}

/**
 * A licence's name and where the guide explains it.
 * @param {string} id an SPDX id
 * @returns {Licence} one the guide has no section for keeps its id as
 *   its name, and links to the guide's top
 */
export function licenceInfo(id) {
  const known = Object.hasOwn(LICENCES, id) ? LICENCES[id] : null;
  const guide = guideUrl("licences");
  return known ? { id, label: known.label, url: `${guide}#${known.anchor}` } : { id, label: id, url: guide };
}

/**
 * The licences of what a download is made of, each once, in the order
 * given: the Library's one part, the Bench's parts, a Holes model and its
 * cutouts.
 * @param {any[]} parts catalogue or imported parts; empty slots are skipped
 * @param {any[]} [holes] a Holes document's holes
 * @returns {Licence[]} empty when every piece is the user's own model
 */
export function exportLicences(parts, holes = []) {
  const ids = new Set();
  for (const part of parts) {
    const id = partLicence(part);
    if (id) ids.add(id);
  }
  for (const hole of holes) {
    const id = cutoutLicence(hole?.spec);
    if (id) ids.add(id);
  }
  return [...ids].map(licenceInfo);
}
