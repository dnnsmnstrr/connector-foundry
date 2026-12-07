// Shared helpers for the intro video's scripts: where things are, a static
// server for the built site, and a Chromium with real WebGL.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const WEB = path.resolve(HERE, "../..");
export const REPO = path.resolve(WEB, "..");
// Everything the scripts write: the built site, the footage, the frames,
// the soundtrack and the finished videos. The repository's out/ is in
// .gitignore, and outside web/, so neither git nor the web folder's lint
// and format checks ever read the two gigabytes that land here.
export const WORK = path.join(REPO, "out", "intro-video");
fs.mkdirSync(WORK, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".wasm": "application/wasm",
  ".ico": "image/x-icon",
  ".bin": "application/octet-stream",
  ".txt": "text/plain",
  ".yaml": "text/plain",
  ".woff2": "font/woff2",
  ".wav": "audio/wav",
};

// Serves folders (and single files) under the prefixes given, first match
// first, on a port of the system's choosing: two scripts can run at once.
// Resolves to the server; its address is origin(server).
export function serve(roots) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    for (const [prefix, dir] of roots) {
      if (!url.startsWith(prefix)) continue;
      let file = path.join(dir, url.slice(prefix.length));
      if (!file.startsWith(dir)) break;
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, "index.html");
      if (!fs.existsSync(file)) continue;
      res.writeHead(200, {
        "content-type": MIME[path.extname(file)] ?? "application/octet-stream",
        "cache-control": "no-store",
      });
      fs.createReadStream(file).pipe(res);
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

export const origin = (server) => `http://127.0.0.1:${server.address().port}`;

// The 3D views are WebGL: on a Mac, ANGLE's Metal backend draws them on
// the GPU. Elsewhere Chromium picks its own backend, which these scripts
// have not been run on.
export async function launch() {
  const angle = process.platform === "darwin" ? ["--use-angle=metal"] : [];
  return chromium.launch({
    headless: true,
    args: [
      ...angle,
      "--enable-gpu",
      "--ignore-gpu-blocklist",
      "--hide-scrollbars",
      "--force-color-profile=srgb",
    ],
  });
}

// ---------------------------------------------------------------- staging
// Runs in the page before anything else. __scrub(vt) pins every CSS
// transition and animation to the capture's virtual time, so a frame is a
// function of that time and not of how long a screenshot took. The Worker
// gate can hold OpenSCAD render requests back until a chosen frame.
export const INIT_SCRIPT = `
(() => {
  const seen = new Map();
  window.__scrub = (vt) => {
    for (const a of document.getAnimations()) {
      let start = seen.get(a);
      if (start === undefined) { start = vt; seen.set(a, start); }
      try { a.pause(); a.currentTime = vt - start; } catch {}
    }
  };
  const post = Worker.prototype.postMessage;
  window.__hold = false;
  window.__held = [];
  Worker.prototype.postMessage = function (msg, ...rest) {
    const render = msg && msg.id != null && !msg.type && !msg.position;
    if (window.__hold && render) window.__held.push([this, msg, rest]);
    else post.call(this, msg, ...rest);
  };
  window.__release = () => {
    window.__hold = false;
    for (const [w, msg, rest] of window.__held.splice(0)) post.call(w, msg, ...rest);
  };
})();
`;

export const sleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

// A page whose clock only moves when step() says so.
export async function stagedPage(browser, { width, height, dpr }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    serviceWorkers: "block",
    colorScheme: "dark",
    acceptDownloads: true,
  });
  await ctx.addInitScript(INIT_SCRIPT);
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error") console.log("console:", m.text().slice(0, 300));
  });
  page.on("pageerror", (e) => console.log("pageerror:", String(e).slice(0, 300)));
  await page.clock.install({ time: new Date("2026-12-06T10:00:00") });
  let vt = 0;
  return {
    ctx,
    page,
    get vt() {
      return vt;
    },
    async pause() {
      await page.clock.pauseAt(new Date("2026-12-06T10:10:00"));
    },
    // Advance the virtual clock and pin the animations to it.
    async step(ms) {
      await page.clock.runFor(ms);
      vt += ms;
      await page.evaluate((t) => window.__scrub(t), vt);
    },
    async scrub() {
      await page.evaluate((t) => window.__scrub(t), vt);
    },
  };
}
