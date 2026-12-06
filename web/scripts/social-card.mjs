// Renders public/social-card.png: the picture a link to the website shows
// on Discord, Slack, Reddit, X, Mastodon and in search results (its
// og:image and twitter:image, scripts/site-meta.mjs). 1200 x 630 is the
// size every one of them crops least.
//
// Drawn as HTML in the site's own colours and fonts, with parts' gallery
// renders (public/thumbnails/), and photographed by a real browser:
// Playwright's Chromium if it is installed, otherwise the system's Google
// Chrome. The PNG is committed, so this runs only when the card should
// change (a new headline, other parts):
//
//   npm run sync-scad && node scripts/social-card.mjs
//
// (sync-scad copies the gallery renders into public/thumbnails/.)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { SOCIAL_CARD } from "./site-meta.mjs";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(WEB, "public", "social-card.png");

// One part from each of six systems people already own, so the card says
// "mounts across systems" without words.
const PARTS = [
  "gridfinity_bin",
  "gopro_triple",
  "opengrid_board",
  "skadis_peg",
  "camera_arca_plate",
  "hsw_insert",
];

const dataUri = (file, type) => `data:${type};base64,${fs.readFileSync(file).toString("base64")}`;

function html() {
  const icon = dataUri(path.join(WEB, "desktop", "icon.svg"), "image/svg+xml");
  const tiles = PARTS.map(
    (name) =>
      `<div class="tile"><img src="${dataUri(path.join(WEB, "public", "thumbnails", `${name}.png`), "image/png")}" alt="" /></div>`,
  ).join("");
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${SOCIAL_CARD.width}px; height: ${SOCIAL_CARD.height}px; overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: #eceef2;
    background:
      radial-gradient(900px 520px at 88% 30%, rgb(255 152 60 / 0.20), transparent 60%),
      radial-gradient(700px 500px at 0% 100%, rgb(142 163 242 / 0.10), transparent 60%),
      #0d0f12;
    display: grid; grid-template-columns: 560px 1fr; gap: 40px; padding: 64px 64px 56px 72px;
  }
  .copy { display: flex; flex-direction: column; }
  .brand { display: flex; align-items: center; gap: 16px; font-size: 30px; font-weight: 700; letter-spacing: -0.01em; }
  .brand img { width: 64px; height: 64px; }
  h1 { margin-top: 56px; font-size: 76px; font-weight: 820; line-height: 0.98; letter-spacing: -0.045em; }
  h1 em { font-style: normal; color: #ff983c; }
  p { margin-top: 28px; font-size: 26px; line-height: 1.35; color: #b3b9c5; }
  .url { margin-top: auto; font: 600 24px ui-monospace, "SF Mono", Menlo, monospace; color: #ffbc66; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; align-content: center; }
  .tile {
    height: 150px; border-radius: 18px; border: 1px solid #252b35;
    background: linear-gradient(180deg, #1c2129, #12151a);
    display: flex; align-items: center; justify-content: center; overflow: hidden;
  }
  .tile img { width: 100%; height: 100%; object-fit: contain; transform: scale(1.12); }
</style></head><body>
  <div class="copy">
    <div class="brand"><img src="${icon}" alt="" />Connector Foundry</div>
    <h1>Printable mounts that fit <em>every system.</em></h1>
    <p>Gridfinity, openGrid, Skådis, GoPro, Arca-Swiss and more. Size them in your browser, export STL.</p>
    <div class="url">connectorfoundry.org</div>
  </div>
  <div class="grid">${tiles}</div>
</body></html>`;
}

async function launch() {
  try {
    return await chromium.launch();
  } catch {
    return chromium.launch({ channel: "chrome" });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: SOCIAL_CARD.width, height: SOCIAL_CARD.height } });
  await page.setContent(html(), { waitUntil: "load" });
  await page.screenshot({ path: OUT, type: "png" });
  await browser.close();
  console.log(`wrote ${path.relative(process.cwd(), OUT)}`);
}
