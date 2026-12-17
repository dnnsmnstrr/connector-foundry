// The part of the marketing kit that is committed and served: the
// pictures to post, as the website's /marketing/ page lists them
// (web/marketing/index.html, filled by page.mjs) and as
// `build.mjs --publish` copies them from out/marketing/ into
// web/site-only/marketing/. One list for both, so the page offers exactly
// the files that are there; a unit test holds the folder to it.
//
// The renders, the pages and the frames build.mjs works from are not in
// it: they are made again from the scripts.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FORMATS, GIF_SIZE, cards, carousel, printables } from "./cards.mjs";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
// Under site-only/, which the deploy copies into the build: the pictures
// are the website's alone, like the intro videos.
export const KIT_DIR = path.join(WEB, "site-only", "marketing");
// Where the page and its files are, from the site's base.
export const KIT_ROUTE = "marketing";

/**
 * @typedef {object} KitFile
 * @property {string} file its path under out/marketing/ and under KIT_DIR, with slashes
 * @property {string} title what it says, as the page's caption and the picture's alt text
 * @property {string} note who it is for, or what it is
 * @property {string} type its media type
 * @property {number} width pixels
 * @property {number} height pixels
 * @property {boolean} preview whether the page shows it (a second copy of a GIF is only listed)
 *
 * @typedef {object} KitSection
 * @property {string} id the section's anchor on the page
 * @property {"square" | "wide" | "tall"} shape its pictures' proportions, for the page's columns
 * @property {string} title
 * @property {string} where the places its size is for
 * @property {KitFile[]} files in the order to post them, where there is one
 */

// A card's title is HTML for its orange half (<em>); a caption is text.
const plain = (/** @type {string} */ html) => html.replace(/<[^>]+>/g, "");

/**
 * The sections of the page, each a folder of the kit.
 * @param {{ parts: number, systems: number, exact: number, pictures: string[] }} c the catalogue's figures (build.mjs)
 * @returns {KitSection[]}
 */
export function kitSections(c) {
  const social = cards(c);
  const swipe = carousel(c);
  const set = printables(c);
  /** @returns {KitFile} */
  const picture = (folder, card, format, note) => ({
    file: `${folder}/${card.id}.png`,
    title: plain(card.title),
    note,
    type: "image/png",
    width: FORMATS[format].width,
    height: FORMATS[format].height,
    preview: true,
  });
  const audience = (card) => `For ${card.for}`;
  const of = (list, format, folder, note) =>
    list
      .filter((card) => card.formats.includes(format))
      .map((card) => picture(folder, card, format, note(card)));
  const step = (card) => `Picture ${card.page.replace("/", "of")}`;
  const loop = { type: "image/gif", ...GIF_SIZE, preview: true };
  return [
    {
      id: "square",
      shape: "square",
      title: "Square",
      where: "Instagram, Facebook, LinkedIn and Mastodon feeds",
      files: of(social, "square", "social/square", audience),
    },
    {
      id: "wide",
      shape: "wide",
      title: "Wide",
      where: "X, Bluesky, Mastodon, LinkedIn, Reddit and Discord",
      files: of(social, "wide", "social/wide", audience),
    },
    {
      id: "stories",
      shape: "tall",
      title: "Stories",
      where: "Stories and other full-screen vertical places",
      files: of(social, "story", "stories", audience),
    },
    {
      id: "carousel",
      shape: "tall",
      title: "Carousel",
      where: "One swipe-through post, in this order",
      files: of(swipe, "portrait", "carousel", step),
    },
    {
      id: "carousel-stories",
      shape: "tall",
      title: "Carousel as stories",
      where: "The same five pictures, full screen",
      files: of(swipe, "story", "carousel/stories", step),
    },
    {
      id: "printables",
      shape: "wide",
      title: "Printables",
      where: "The gallery of the app's entry there, in upload order",
      files: [
        ...of(set, "p43", "printables", (card) =>
          card.layout === "banner"
            ? "A screenshot with notes on it"
            : "The cover: read at a thumbnail's size",
        ),
        {
          ...loop,
          file: "printables/05-how-it-works.gif",
          title: "Size it, combine it, drill it.",
          note: "The three tabs in 15 seconds, as a GIF",
        },
        ...of(social, "p43", "printables", audience),
        {
          ...loop,
          file: "printables/05-how-it-works-small.gif",
          title: "The same GIF, two thirds the size",
          note: "For a place with an upload limit",
          width: Math.round((GIF_SIZE.width * 2) / 3),
          height: Math.round((GIF_SIZE.height * 2) / 3),
          preview: false,
        },
        {
          ...loop,
          file: "printables/05-how-it-works.mp4",
          title: "The same loop as a video",
          note: "For a place that takes a video and loops it",
          type: "video/mp4",
          preview: false,
        },
      ],
    },
  ];
}

/**
 * The name a file is saved under: its folders in it, since a phone's
 * downloads are one folder and five of these are called any-to-any.png.
 * @param {KitFile} entry
 */
export function downloadName(entry) {
  return `connector-foundry-${entry.file.replace(/^social\//, "").replaceAll("/", "-")}`;
}

/**
 * Copies the kit's listed files from a build (out/marketing/) into
 * KIT_DIR, which then holds those and nothing else.
 * @param {string} from the folder build.mjs wrote
 * @param {KitSection[]} sections
 * @param {string} [to]
 * @returns {number} how many files it copied
 */
export function publishKit(from, sections, to = KIT_DIR) {
  const files = sections.flatMap((section) => section.files);
  const missing = files.filter((entry) => !fs.existsSync(path.join(from, entry.file)));
  if (missing.length) {
    throw new Error(`not built, so nothing was published: ${missing.map((entry) => entry.file).join(", ")}`);
  }
  fs.rmSync(to, { recursive: true, force: true });
  for (const entry of files) {
    const target = path.join(to, entry.file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(from, entry.file), target);
  }
  return files.length;
}
