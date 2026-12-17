// Builds the marketing kit: pictures to post and share, for the places
// the link preview (../social-card.mjs) and the intro video
// (../intro-video/) do not cover. cards.mjs says what each picture is and
// who it is for; README.md has what the kit needs and how to change it.
//
//   npm run sync-scad && node scripts/marketing/build.mjs
//
// writes, under out/marketing/ at the repository's root (which git
// ignores; --out <folder> writes somewhere else):
//
//   social/square/   1080 x 1080   feeds: Instagram, Facebook, LinkedIn, Mastodon
//   social/wide/     1600 x 900    X, Bluesky, Mastodon, LinkedIn, Reddit, Discord
//   stories/         1080 x 1920   stories and other full-screen vertical places
//   carousel/        1080 x 1350   one swipe-through post of five pictures,
//                                  and the same five as stories
//   printables/      1600 x 1200   Printables' gallery, which is 4:3: a cover,
//                                  the three tabs with notes on them, and a GIF
//
// A card's id after the options builds only the cards whose id contains
// it; --no-gif leaves the GIF out; --force renders the parts' pictures
// again (renders.mjs keeps them otherwise). --publish then copies the
// pictures to post into web/site-only/marketing/, which is committed and
// is what the website's /marketing/ page offers (kit.mjs has the list).
//
// The screenshots and the GIF are the intro video's footage of the app
// (out/intro-video/footage/, from `node scripts/intro-video/build.mjs`):
// the kit shows the app as that footage was filmed. The GIF needs ffmpeg.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { thumbnailName } from "../sync-scad.mjs";
import { landingData } from "../vite-plugin-site.mjs";
import { readPublic } from "../wasm-render.mjs";
import { FORMATS, GIF_SCENES, GIF_SIZE, cardPage, cards, carousel, gifPage, printables } from "./cards.mjs";
import { KIT_DIR, kitSections, publishKit } from "./kit.mjs";
import { renderShots } from "./renders.mjs";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const REPO = path.resolve(WEB, "..");

const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const OUT = outAt < 0 ? path.join(REPO, "out", "marketing") : path.resolve(args.splice(outAt, 2)[1]);
const force = args.includes("--force");
const gif = !args.includes("--no-gif");
const publish = args.includes("--publish");
const only = args.filter((arg) => !arg.startsWith("--"));
const wanted = (id) => !only.length || only.some((word) => id.includes(word));

const data = landingData(readPublic("catalogue.json"));
const sources = {
  gallery: path.join(REPO, "docs", "img"),
  renders: path.join(OUT, "renders"),
  footage: path.join(REPO, "out", "intro-video", "footage"),
  icon: path.join(WEB, "desktop", "icon.svg"),
  catalogue: {
    parts: data.parts.length,
    systems: data.systems.size,
    exact: data.exactCount,
    pictures: data.parts.map((part) => thumbnailName(part.id)).filter(Boolean),
  },
};
if (!fs.existsSync(path.join(sources.footage, "library", "0000.png"))) {
  console.error(`no footage in ${sources.footage}: run \`node scripts/intro-video/build.mjs short\` first`);
  process.exit(1);
}

await renderShots(sources.renders, { force });

// The pages are files, so that their pictures can be: a page opened from
// a string may not load file: addresses.
const PAGES = path.join(OUT, ".pages");
fs.mkdirSync(PAGES, { recursive: true });

const browser = await chromium.launch().catch(() => chromium.launch({ channel: "chrome" }));

async function shoot(html, { width, height }, file) {
  const page = await browser.newPage({ viewport: { width, height } });
  const source = path.join(PAGES, `${path.basename(file, ".png")}-${width}x${height}.html`);
  fs.writeFileSync(source, html);
  await page.goto(pathToFileURL(source).href);
  await page.waitForFunction(() => globalThis.ready === true, null, { timeout: 30000 });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file, type: "png" });
  await page.close();
  console.log(`wrote ${path.relative(OUT, file)}`);
}

const FOLDER = {
  square: "social/square",
  wide: "social/wide",
  story: "stories",
  portrait: "carousel",
  p43: "printables",
};

const c = sources.catalogue;
for (const card of cards(c).filter((entry) => wanted(entry.id))) {
  for (const format of card.formats) {
    await shoot(
      cardPage(card, format, sources),
      FORMATS[format],
      path.join(OUT, FOLDER[format], `${card.id}.png`),
    );
  }
}
for (const card of carousel(c).filter((entry) => wanted(`carousel-${entry.id}`))) {
  for (const format of card.formats) {
    const folder = format === "story" ? "carousel/stories" : "carousel";
    await shoot(cardPage(card, format, sources), FORMATS[format], path.join(OUT, folder, `${card.id}.png`));
  }
}
for (const card of printables(c).filter((entry) => wanted(`printables-${entry.id}`))) {
  await shoot(cardPage(card, "p43", sources), FORMATS.p43, path.join(OUT, "printables", `${card.id}.png`));
}

// ------------------------------------------------------------------ GIF
// Every second frame of the three takes (15 a second), the pointer drawn
// where the take's meta.json says it was, and each take's last frame held
// for a second: what was made is the frame to read.
if (gif && wanted("printables-gif")) {
  const frames = path.join(OUT, ".gif-frames");
  fs.rmSync(frames, { recursive: true, force: true });
  fs.mkdirSync(frames, { recursive: true });
  const page = await browser.newPage({ viewport: GIF_SIZE });
  let n = 0;
  for (const scene of GIF_SCENES) {
    const source = path.join(PAGES, `gif-${scene.scene}.html`);
    fs.writeFileSync(source, gifPage(scene, sources));
    await page.goto(pathToFileURL(source).href);
    const meta = JSON.parse(fs.readFileSync(path.join(sources.footage, scene.scene, "meta.json"), "utf8"));
    const steps = [];
    for (let f = 0; f < meta.frames; f += 2) steps.push(f);
    for (let hold = 0; hold < 15; hold++) steps.push(meta.frames - 1);
    for (const f of steps) {
      const shot = pathToFileURL(
        path.join(sources.footage, scene.scene, `${String(f).padStart(4, "0")}.png`),
      );
      await page.evaluate(([src, at]) => globalThis.show(src, at), [shot.href, meta.cursor[f]]);
      await page.screenshot({ path: path.join(frames, `${String(n++).padStart(4, "0")}.png`), type: "png" });
    }
    console.log(`gif: ${scene.scene}, ${steps.length} frames`);
  }
  await page.close();
  const input = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-framerate",
    "15",
    "-i",
    path.join(frames, "%04d.png"),
  ];
  // One palette for the whole GIF, and only the pixels that changed in
  // each frame: an interface that mostly stands still stays small.
  const palette = (scale) =>
    `${scale}split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`;
  const target = path.join(OUT, "printables");
  execFileSync("ffmpeg", [...input, "-vf", palette(""), path.join(target, "05-how-it-works.gif")]);
  execFileSync("ffmpeg", [
    ...input,
    "-vf",
    palette("scale=640:-1:flags=lanczos,"),
    path.join(target, "05-how-it-works-small.gif"),
  ]);
  // The same frames as a video, for the places that take one and loop it.
  execFileSync("ffmpeg", [
    ...input,
    ...["-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart"],
    path.join(target, "05-how-it-works.mp4"),
  ]);
  fs.rmSync(frames, { recursive: true, force: true });
  for (const name of ["05-how-it-works.gif", "05-how-it-works-small.gif", "05-how-it-works.mp4"]) {
    console.log(
      `wrote printables/${name} (${(fs.statSync(path.join(target, name)).size / 1e6).toFixed(1)} MB)`,
    );
  }
}

await browser.close();
fs.rmSync(PAGES, { recursive: true, force: true });

if (publish) {
  const count = publishKit(OUT, kitSections(c));
  console.log(`published ${count} files to ${path.relative(REPO, KIT_DIR)}`);
}
