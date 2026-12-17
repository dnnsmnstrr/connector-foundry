// The picture a shared link to a part's page shows (its og:image,
// scripts/site-meta.mjs): the part's gallery render on the site's dark
// background, parts/<slug>/card.png for every page of
// scripts/build-parts.mjs whose parts all have a render. A preset of
// several parts shows each of them.
//
// Why not the render itself: it is 640 x 480 with a transparent
// background. A link preview flattens transparency onto white or black as
// it pleases, and the large previews (X, Facebook, LinkedIn, Slack) crop
// to about 1.91:1, which cuts the top and bottom off a 4:3 picture.
// 1200 x 630 opaque is the size every one of them crops least
// (site-meta.mjs's SOCIAL_CARD), so the card is that, in PNG, which all of
// them take.
//
// Drawn as an SVG and rendered by resvg, as the iOS launch screens are
// (ios-splash.mjs), with no text in it: the preview prints the page's
// title beside the picture, and a card without text needs no font, so it
// comes out the same on every machine.
//
// Not part of `npm run build`: the desktop installers, their interface
// updates and the store apps all package the build whole, and none of
// them has a use for ninety link previews. The website's deploy
// (deploy-web.yml) runs this on the finished build, the way it copies
// site-only/ in:
//
//   node scripts/part-cards.mjs dist
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderAsync } from "@resvg/resvg-js";
import { partEntries } from "./build-parts.mjs";
import { SOCIAL_CARD } from "./site-meta.mjs";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ICON = path.join(WEB, "desktop", "icon.svg");
// site.css's --bg, --surface-2, --bg-raised and --border: the gallery
// card's own backdrop, as a picture.
const COLOURS = { background: "#0d0f12", tileTop: "#1c2129", tileBottom: "#12151a", border: "#252b35" };
const MARGIN = 60;
const GAP = 40;
// A single part's tile leaves the icon its corner; several share the width.
const SINGLE = { width: 760, height: 510 };
// The gallery renders are 4:3.
const RENDER_RATIO = 3 / 4;
const ICON_BOX = { x: 48, y: 40, size: 72 };
// More parts than this would be too small to tell apart at a preview's size.
export const MAX_CARD_PARTS = 3;

const dataUri = (/** @type {Buffer} */ bytes, /** @type {string} */ type) =>
  `data:${type};base64,${bytes.toString("base64")}`;

/**
 * The card as an SVG.
 * @param {Buffer[]} renders each part's gallery render, as PNG bytes
 * @param {Buffer} icon the app icon's SVG
 */
export function cardSvg(renders, icon) {
  const { width: W, height: H } = SOCIAL_CARD;
  const count = renders.length;
  if (count < 1 || count > MAX_CARD_PARTS)
    throw new Error(`part-cards: a card shows 1 to ${MAX_CARD_PARTS} parts`);
  const tileWidth = count === 1 ? SINGLE.width : (W - 2 * MARGIN - (count - 1) * GAP) / count;
  const tileHeight = count === 1 ? SINGLE.height : tileWidth * RENDER_RATIO;
  const left = (W - count * tileWidth - (count - 1) * GAP) / 2;
  // Several tiles sit a little low, clear of the icon above them.
  const top = (H - tileHeight) / 2 + (count === 1 ? 0 : 20);
  const tiles = renders
    .map((render, index) => {
      const x = left + index * (tileWidth + GAP);
      const box = `x="${x}" y="${top}" width="${tileWidth}" height="${tileHeight}"`;
      return `<rect ${box} rx="28" fill="url(#tile)" stroke="${COLOURS.border}" stroke-width="2"/>
  <image ${box} preserveAspectRatio="xMidYMid meet" href="${dataUri(render, "image/png")}"/>`;
    })
    .join("\n  ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${COLOURS.tileTop}"/><stop offset="1" stop-color="${COLOURS.tileBottom}"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="${COLOURS.background}"/>
  ${tiles}
  <image x="${ICON_BOX.x}" y="${ICON_BOX.y}" width="${ICON_BOX.size}" height="${ICON_BOX.size}" href="${dataUri(icon, "image/svg+xml")}"/>
</svg>`;
}

/**
 * The card as a PNG, SOCIAL_CARD's size.
 * @param {Buffer[]} renders
 * @param {Buffer} [icon]
 * @returns {Promise<Buffer>}
 */
export async function renderCard(renders, icon = fs.readFileSync(ICON)) {
  const image = await renderAsync(cardSvg(renders, icon), { font: { loadSystemFonts: false } });
  return image.asPng();
}

/**
 * Every card there is to draw: where it goes, from the site's root, and
 * the renders it shows, from public/. The pages whose og:image is a card
 * of their own are exactly these (build-parts.mjs's `card`).
 * @param {{ parts: any[], presets?: any[] }} catalogue with each part's `thumbnail`, as sync-scad.mjs sets it
 * @returns {{ file: string, renders: string[] }[]}
 */
export function partCards(catalogue) {
  return partEntries(catalogue).flatMap((entry) =>
    entry.card
      ? [{ file: entry.card, renders: entry.parts.slice(0, MAX_CARD_PARTS).map((part) => part.thumbnail) }]
      : [],
  );
}

/**
 * Draws every card into a finished build. Each goes beside the page it is
 * for: a card whose page the build does not have stops the run, since the
 * build and the catalogue would then be two different ones.
 * @param {string} dist the build's folder
 * @param {{ catalogue?: { parts: any[], presets?: any[] }, publicDir?: string }} [options]
 * @returns {Promise<number>} how many were written
 */
export async function writePartCards(dist, { catalogue, publicDir = path.join(WEB, "public") } = {}) {
  const source = catalogue ?? JSON.parse(fs.readFileSync(path.join(publicDir, "catalogue.json"), "utf8"));
  const icon = fs.readFileSync(ICON);
  const cards = partCards(source);
  await Promise.all(
    cards.map(async ({ file, renders }) => {
      const target = path.join(dist, file);
      if (!fs.existsSync(path.join(path.dirname(target), "index.html")))
        throw new Error(`part-cards: ${dist} has no page for ${file}: build the site first`);
      const png = await renderCard(
        renders.map((render) => fs.readFileSync(path.join(publicDir, render))),
        icon,
      );
      fs.writeFileSync(target, png);
    }),
  );
  return cards.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const dist = process.argv[2];
  if (!dist) {
    console.error("usage: node scripts/part-cards.mjs <build folder>");
    process.exit(1);
  }
  const started = Date.now();
  const count = await writePartCards(path.resolve(dist));
  console.log(`part-cards: wrote ${count} link-preview pictures to ${dist} in ${Date.now() - started} ms`);
}
