// Renders the compositor (compositor/) frame by frame, into out/intro-video/.
// usage: node render.mjs [--long] [--v]            every frame, to frames[-long][-v]/NNNN.png
//        node render.mjs [--long] [--v] 45 130 ... only those frames, to stills/<cut>/
import path from "node:path";
import fs from "node:fs";
import { HERE, WORK, serve, origin, launch } from "./lib.mjs";

const flags = process.argv.slice(2).filter((a) => a.startsWith("--"));
const only = process.argv
  .slice(2)
  .filter((a) => !a.startsWith("--"))
  .map(Number);
const long = flags.includes("--long"),
  tall = flags.includes("--v");
const cut = [long ? "long" : "", tall ? "v" : ""].filter(Boolean).join("-");
const out = only.length
  ? path.join(WORK, "stills", cut || "first")
  : path.join(WORK, cut ? `frames-${cut}` : "frames");
fs.mkdirSync(out, { recursive: true });

const site = path.join(WORK, "site");
// The compositor's own files at the root, and from the built site what it
// borrows: the landing page (its stylesheets, brand and system pills).
const server = await serve([
  ["/footage/", path.join(WORK, "footage") + "/"],
  ["/assets/", path.join(site, "assets") + "/"],
  ["/site.html", path.join(site, "index.html")],
  ["/", path.join(HERE, "compositor") + "/"],
]);
const browser = await launch();
const viewport = tall ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, colorScheme: "dark" });
const page = await ctx.newPage();
page.on("console", (m) => {
  if (m.type() === "error") console.log("console:", m.text().slice(0, 300));
});
page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 300)));
await page.goto(`${origin(server)}/?v=${long ? "long" : "first"}&fmt=${tall ? "v" : "h"}`);
await page.evaluate(() => window.ready);
const TOTAL = await page.evaluate(() => window.TOTAL);

const frames = only.length ? only : Array.from({ length: TOTAL }, (_, f) => f);
const t0 = Date.now();
for (const f of frames) {
  await page.evaluate((f) => window.seek(f), f);
  await page.screenshot({ path: path.join(out, `${String(f).padStart(4, "0")}.png`) });
  if (!only.length && f % 60 === 0) console.log(`frame ${f} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
await browser.close();
server.close();
console.log("rendered", frames.length, "frame(s) to", out);
