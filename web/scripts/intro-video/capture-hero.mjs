// The hook and the outro: the real landing page's hero, restaged for the
// video's frame and stepped one video frame at a time.
// usage: node capture-hero.mjs hook|outro|pairs [--long] [--v]
//   --long  the slower cut (112.5 BPM: a beat is 16 frames, the scene 128)
//   --v     the vertical frame (1080 x 1920), the page's own one-column layout
import path from "node:path";
import fs from "node:fs";
import { WORK, serve, origin, launch, stagedPage, sleep } from "./lib.mjs";

const args = process.argv.slice(2);
const mode = args.find((a) => !a.startsWith("--")) ?? "hook";
const long = args.includes("--long");
const vertical = args.includes("--v");
const BEAT = long ? 16 : 15; // frames
const FRAMES = BEAT * 8; // two bars
// Virtual ms per real ms: the pair's 1.95 s descent lands on the third beat.
const SPEED = 1950 / ((BEAT * 2 * 1000) / 30);
const STEP = (1000 / 30) * SPEED;
const set = [long ? "long" : "", vertical ? "v" : ""].filter(Boolean).join("-");
const out = path.join(WORK, "footage", set, mode);
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const server = await serve([["/", path.join(WORK, "site")]]);
const browser = await launch();
const stage = await stagedPage(
  browser,
  vertical ? { width: 720, height: 1280, dpr: 1.5 } : { width: 1280, height: 720, dpr: 1.5 },
);
const { page } = stage;
await page.goto(`${origin(server)}/`);
await page.waitForSelector(".hero-stage.is-3d", { timeout: 30000 });

const COMMON = `
  .site-header, .skip-link, .hero-release, .hero-lede, .hero-controls { display: none !important; }
  body.take-hook .hero-actions, body.take-hook .hero-facts { display: none !important; }
  html { scroll-behavior: auto !important; }
  .no-anim, .no-anim * { animation: none !important; }
`;
const WIDE = `
  .hero { min-height: 100vh; display: grid; align-items: center; padding-block: 0 !important; }
  .hero > .container { max-width: 1216px; width: 100%; }
  .hero-inner { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr) !important; gap: 40px !important; padding-top: 34px; }
  .hero-title { font-size: 5.5rem !important; }
  .hero-chip { font-size: 0.86rem !important; }
  body.take-outro .hero-title { font-size: 4.9rem !important; }
  body.take-outro .hero-actions { margin-top: 2.4rem; }
  body.take-outro .hero-actions .button { font-size: 1.5rem; padding: 0.95rem 1.7rem; font-family: var(--font); }
  body.take-outro .hero-facts { font-size: 1.12rem; gap: 0.6rem 1.6rem; margin-top: 1.9rem; color: var(--text-2); }
`;
// One column, as the page lays itself out under 980 px. Everything meant
// to be read sits between 13% and 80% of the height, clear of what Reels
// and Shorts draw over a video; the parts stand below the words.
const TALL = `
  .hero { min-height: 100vh; display: grid; align-items: start; padding-block: 0 !important; }
  .hero > .container { width: 100%; padding-inline: 43px !important; }
  .hero-inner { grid-template-columns: minmax(0, 1fr) !important; gap: 0 !important; padding-top: 262px; }
  .hero-title { font-size: 5rem !important; }
  .hero-chip { font-size: 0.9rem !important; }
  .hero-stage { max-width: 620px !important; margin-top: 18px; }
  body.take-outro .hero-inner { padding-top: 232px; }
  body.take-outro .hero-title { font-size: 4.7rem !important; }
  body.take-outro .hero-actions { margin-top: 2rem; }
  body.take-outro .hero-actions .button { font-size: 1.6rem; padding: 0.95rem 1.7rem; font-family: var(--font); }
  body.take-outro .hero-facts { font-size: 1.2rem; gap: 0.55rem 1.4rem; margin-top: 1.6rem; color: var(--text-2); }
  body.take-outro .hero-stage { max-width: 540px !important; margin-top: 30px; }
`;
await page.addStyleTag({ content: COMMON + (vertical ? TALL : WIDE) });
await page.evaluate((mode) => {
  document.body.classList.add(`take-${mode === "outro" ? "outro" : "hook"}`);
  if (mode !== "outro") return;
  // The outro's words are the page's own: the call to action's headline,
  // the address, and the hero's three facts.
  document.querySelector(".hero-title-text").innerHTML = `
    <span class="hero-title-line">Your next mount</span>
    <span class="hero-title-line">is a few clicks</span>
    <span class="hero-title-line"><span class="reel reel-attached"><span class="reel-word is-current">away.</span></span></span>`;
  document.querySelector(".hero-actions").innerHTML =
    `<span class="button button-primary button-large">connectorfoundry.org <span aria-hidden="true">→</span></span>`;
}, mode);
await sleep(800);
await stage.pause();

const pager = (i) =>
  page.evaluate((i) => document.querySelectorAll("[data-hero-pager] button")[i].click(), i);

if (mode === "pairs") {
  // Stills of every pair, assembled, to choose from.
  for (let i = 0; i < 5; i++) {
    await pager(i);
    for (let f = 0; f < 60; f++) await stage.step(50);
    await page.screenshot({ path: path.join(out, `pair-${i}.png`) });
  }
} else {
  const first = mode === "outro" ? 1 : 0;
  // Let the camera settle on the first pair's opening framing: each
  // restart keeps the pair at the start of its timeline while the camera
  // eases over.
  for (let i = 0; i < 90; i++) {
    await pager(first);
    await stage.step(16);
  }
  // Replay the page's own entrance (the copy's "rise") from frame 0.
  await page.evaluate(() => {
    const copy = document.querySelector(".hero-copy");
    copy.classList.add("no-anim");
    void copy.offsetWidth;
    copy.classList.remove("no-anim");
  });
  await pager(first);
  await stage.scrub();
  const marks = {};
  // The outro holds to the end of the video: at the descent's speed the
  // pair would leave (6.05 s into its timeline) before then, so the clock
  // slows once the part has landed and settled.
  const settled = Math.round(BEAT * 2.67);
  const slow = Math.min(1000 / 30, (5500 - settled * STEP) / (FRAMES - settled));
  for (let f = 0; f < FRAMES; f++) {
    if (mode === "hook" && f === BEAT * 4) {
      await pager(2);
      await stage.scrub();
      marks.swap = f;
    }
    await page.screenshot({ path: path.join(out, `${String(f).padStart(4, "0")}.png`) });
    await stage.step(mode === "outro" && f >= settled ? slow : STEP);
  }
  fs.writeFileSync(path.join(out, "marks.json"), JSON.stringify(marks));
}
await browser.close();
server.close();
console.log("captured", mode, set || "first cut", fs.readdirSync(out).length, "files");
