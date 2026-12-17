// Draws the gallery's pictures, docs/img/<system>_<part>.png: every
// catalogue part at its defaults, photographed in one studio
// (gallery-renders/studio.js has the look). They are the README's table,
// the app's part rows (sync-scad copies them to public/thumbnails/) and
// the website's part cards.
//
// The mesh comes from the bundled openscad-wasm (wasm-render.mjs), the
// picture from three.js in a headless browser: Playwright's Chromium if
// it is installed, otherwise the system's Google Chrome. No native
// OpenSCAD is needed. The PNGs are committed; run this for a part that
// is new or whose shape changed:
//
//   npm run sync-scad && node scripts/gallery-renders.mjs gridfinity/base
//
// and with --all for every part (a minute or two), after a change to the
// studio. --out <folder> writes somewhere else than docs/img/;
// --candidates writes every view a part was tried in as well, as
// <name>.<n>.png in the order of CANDIDATES, to choose one for VIEWS by eye.
//
// A part is shown from the side that tells it apart. Most parts are
// modelled with the face that does the work down, where a camera above
// the table never sees it, so each part is tried both ways up and from
// four corners (studio.js's detail() scores each view), and chooseView()
// picks. Where that is not the view a person would choose, VIEWS below
// says which to use instead.
//
// A picture's bytes depend on the graphics driver that drew it: the same
// part comes out a few shades apart on another machine. Render the parts
// that changed, not --all, unless the studio itself changed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { encodePalettePng, quantize } from "./png-palette.mjs";
import { GALLERY_DIR, thumbnailName } from "./sync-scad.mjs";
import { partSource, readPublic, renderStl } from "./wasm-render.mjs";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// What every reader of the pictures lays out for: the part cards' 4:3.
export const SIZE = { width: 640, height: 480 };

const ELEVATION = 34;
const AS_MODELLED = [0, 0, 0];
const TURNED_OVER = [180, 0, 0];
// In the order they are preferred: a view further down the list has to
// show more to be chosen.
export const CANDIDATES = [AS_MODELLED, TURNED_OVER].flatMap((rotate) =>
  [35, -35, 145, -145].map((azimuth) => ({ rotate, azimuth, elevation: ELEVATION })),
);
// One way up has to show this much more of the part than the other to be
// chosen for it; short of that, the part lies the way it stands best.
const FAR_MORE = 1.3;
const STANDS_BETTER = 1.1;
// And a corner this much more than the first one of its way up.
const CLEARLY_MORE = 1.15;

// A part's view, where the automatic choice is not the one to show:
// any of rotate (degrees about x, y, z, as OpenSCAD's rotate()), azimuth
// (degrees round from the front, towards the right) and elevation.
// Empty: so far every part's own choice has been the one to show.
export const VIEWS = {};

/**
 * The view to show, from studio.js's detail() of each of `views`: the way
 * up that shows far more of the part, or else the one it rests on most
 * of its footprint in; and of that way's corners the first, unless
 * another shows clearly more.
 * @param {{ rotate: number[] }[]} views
 * @param {{ edges: number, footing: number }[]} scores
 */
export function chooseView(views, scores) {
  const ways = [...new Set(views.map((view) => view.rotate))].map((rotate) => {
    const at = views.flatMap((view, i) => (view.rotate === rotate ? [i] : []));
    return { at, edges: Math.max(...at.map((i) => scores[i].edges)), footing: scores[at[0]].footing };
  });
  let way = ways[0];
  for (const other of ways.slice(1)) {
    if (way.edges > other.edges * FAR_MORE) continue;
    if (other.edges > way.edges * FAR_MORE || other.footing > way.footing * STANDS_BETTER) way = other;
  }
  let best = way.at[0];
  for (const i of way.at) if (scores[i].edges > scores[best].edges * CLEARLY_MORE) best = i;
  return views[best];
}

// launch() and openStudio() are also how the marketing kit
// (marketing/renders.mjs) photographs its larger pictures.
export async function launch() {
  // The studio is WebGL: on a Mac, ANGLE's Metal backend draws it on the GPU.
  const args = [
    ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--force-color-profile=srgb",
  ];
  try {
    return await chromium.launch({ args });
  } catch {
    return chromium.launch({ args, channel: "chrome" });
  }
}

const ORIGIN = "http://studio.invalid";
const ROOTS = {
  "/three/": path.join(WEB, "node_modules", "three", "build"),
  "/three-addons/": path.join(WEB, "node_modules", "three", "examples", "jsm"),
  "/src/": path.join(WEB, "src"),
  "/scripts/": path.join(WEB, "scripts"),
};
const PAGE = `<!doctype html><meta charset="utf-8" />
<script type="importmap">{ "imports": { "three": "/three/three.module.js", "three/addons/": "/three-addons/" } }</script>
<script type="module" src="/scripts/gallery-renders/studio.js"></script>`;

// A page with the studio loaded. Every request is answered here, from
// this repository's files: the page reaches no network.
export async function openStudio(browser) {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error(`studio: ${error.message}`));
  await page.route("**/*", (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/") return route.fulfill({ contentType: "text/html", body: PAGE });
    const root = Object.keys(ROOTS).find((prefix) => pathname.startsWith(prefix));
    const file = root && path.join(ROOTS[root], pathname.slice(root.length));
    if (!file || !file.startsWith(ROOTS[root]) || !fs.existsSync(file)) return route.fulfill({ status: 404 });
    return route.fulfill({ contentType: "text/javascript", body: fs.readFileSync(file) });
  });
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => "studio" in window, null, { timeout: 30000 });
  return page;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const outAt = args.indexOf("--out");
  const out = outAt < 0 ? GALLERY_DIR : path.resolve(args.splice(outAt, 2)[1]);
  const all = args.includes("--all");
  const candidates = args.includes("--candidates");
  const ids = args.filter((arg) => !arg.startsWith("--"));
  const { parts } = readPublic("catalogue.json");
  const unknown = ids.filter((id) => !parts.some((part) => part.id === id));
  if (unknown.length || (!all && !ids.length)) {
    console.error(
      unknown.length ? `not in the catalogue: ${unknown.join(", ")}` : "name parts, or pass --all",
    );
    process.exit(1);
  }
  fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  const page = await openStudio(browser);
  for (const part of parts.filter((p) => all || ids.includes(p.id))) {
    const started = Date.now();
    const name = thumbnailName(part.id);
    if (!name) throw new Error(`${part.id} does not make a file name`);
    const stl = Buffer.from(await renderStl(partSource(part))).toString("base64");
    const scores = await page.evaluate(([s, v]) => window.studio.detail(s, v), [stl, CANDIDATES]);
    const view = VIEWS[part.id] ? { ...CANDIDATES[0], ...VIEWS[part.id] } : chooseView(CANDIDATES, scores);
    const shots = [[name, view]];
    if (candidates) CANDIDATES.forEach((v, n) => shots.push([name.replace(/png$/, `${n}.png`), v]));
    for (const [file, v] of shots) {
      const pixels = await page.evaluate(
        ([s, w, size]) => window.studio.photograph(s, w, size),
        [stl, v, SIZE],
      );
      const picture = quantize(Buffer.from(pixels, "base64"));
      fs.writeFileSync(path.join(out, file), encodePalettePng(SIZE.width, SIZE.height, picture));
    }
    console.log(
      `${part.id}: ${VIEWS[part.id] ? "set, " : ""}rotate ${JSON.stringify(view.rotate)} from ${view.azimuth}; ` +
        `detail ${scores.map((s) => s.edges).join(" ")}, footing ${scores[0].footing.toFixed(2)} as modelled ` +
        `and ${scores[CANDIDATES.length / 2].footing.toFixed(2)} turned over ` +
        `(${((Date.now() - started) / 1000).toFixed(1)} s)`,
    );
  }
  await browser.close();
}
