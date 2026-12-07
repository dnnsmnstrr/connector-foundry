import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { fillPage, siteOnlyFile } from "../../scripts/vite-plugin-site.mjs";
import {
  INTRO_VIDEOS,
  LAYOUT_LABELS,
  LENGTH_LABELS,
  choicesOf,
  downloadName,
  layoutFor,
  megabytes,
  pickVideo,
} from "../../src/site/introVideos.js";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SITE_ONLY = path.join(WEB, "site-only");

// A JPEG's size is in its first start-of-frame segment (marker FFC0 to
// FFC2): height, then width, big-endian, five bytes into the segment.
function jpegSize(bytes) {
  for (let at = 2; at < bytes.length;) {
    const marker = bytes[at + 1];
    if (marker >= 0xc0 && marker <= 0xc2) {
      return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
    }
    at += 2 + bytes.readUInt16BE(at + 2);
  }
  throw new Error("no start-of-frame segment");
}

test("every listed video is committed, at the size its row says, with a poster of its frame", () => {
  assert.ok(INTRO_VIDEOS.length > 0);
  for (const video of INTRO_VIDEOS) {
    assert.equal(fs.statSync(path.join(SITE_ONLY, video.file)).size, video.bytes, video.file);
    // The poster is the video's first frame, so its size is the video's.
    const poster = jpegSize(fs.readFileSync(path.join(SITE_ONLY, video.poster)));
    assert.deepEqual(poster, { width: video.width, height: video.height }, video.poster);
    assert.equal(video.width > video.height, video.layout === "landscape", video.file);
    assert.ok(LAYOUT_LABELS[video.layout] && LENGTH_LABELS[video.length], video.file);
  }
});

test("no two videos answer the same choice, and the page offers each one", () => {
  const keys = INTRO_VIDEOS.map((video) => `${video.length}/${video.layout}`);
  assert.equal(new Set(keys).size, keys.length);
  for (const video of INTRO_VIDEOS) {
    assert.equal(pickVideo({ length: video.length, layout: video.layout }), video);
  }
  assert.deepEqual(choicesOf("layout"), ["landscape", "vertical"]);
});

test("a choice that has no video keeps the layout, since that is what must fit the screen", () => {
  /** @type {import("../../src/site/introVideos.js").IntroVideo[]} */
  const videos = [
    { ...INTRO_VIDEOS[0], length: "short", layout: "landscape", file: "a" },
    { ...INTRO_VIDEOS[0], length: "long", layout: "landscape", file: "b" },
    { ...INTRO_VIDEOS[0], length: "short", layout: "vertical", file: "c" },
  ];
  assert.equal(pickVideo({ length: "long", layout: "landscape" }, videos).file, "b");
  assert.equal(pickVideo({ length: "long", layout: "vertical" }, videos).file, "c");
  assert.equal(pickVideo({ length: "epic", layout: "square" }, videos).file, "a");
  assert.equal(pickVideo({}, videos).file, "a");
  assert.deepEqual(choicesOf("length", videos), ["short", "long"]);
});

test("an upright phone gets the vertical layout and everything else the landscape one", () => {
  assert.equal(layoutFor(true), "vertical");
  assert.equal(layoutFor(false), "landscape");
});

test("the download says its size and saves under a name that says what it is", () => {
  assert.equal(megabytes(5714889), "5.7 MB");
  assert.equal(megabytes(12_000_000), "12.0 MB");
  assert.equal(downloadName(INTRO_VIDEOS[0]), "connector-foundry-intro-short.mp4");
});

test("the page gets the site's header and footer, and links every video for a visitor without scripts", () => {
  const source = fs.readFileSync(path.join(WEB, "intro", "index.html"), "utf8");
  const page = fillPage(source, "/intro/index.html", "/", () => ({ parts: [] }));
  assert.match(page, /<header class="site-header">/);
  assert.match(page, /<footer class="site-footer">/);
  assert.doesNotMatch(page, /\{\{(base|repo)\}\}/);
  assert.match(page, /<link rel="canonical" href="https:\/\/connectorfoundry\.org\/intro\/" \/>/);
  for (const video of INTRO_VIDEOS) assert.ok(page.includes(`href="/${video.file}"`), video.file);
  // Vite bundles a <video src> or poster it finds in a page, and these
  // files are not part of the build: only the script may name them.
  assert.doesNotMatch(source, /<video[^>]*\s(src|poster)=/);
});

test("the dev and preview servers serve the website's own files, and nothing else by that road", () => {
  assert.equal(siteOnlyFile("/video/intro-short.mp4", "/"), path.join(SITE_ONLY, "video", "intro-short.mp4"));
  assert.equal(
    siteOnlyFile("/sub/video/intro-short.mp4?t=1", "/sub/"),
    path.join(SITE_ONLY, "video", "intro-short.mp4"),
  );
  assert.equal(siteOnlyFile("/video/intro-short.mp4", "/sub/"), null, "outside the site's base");
  assert.equal(siteOnlyFile("/video/missing.mp4", "/"), null);
  assert.equal(siteOnlyFile("/video/", "/"), null, "a folder is not a file");
  // Out of the folder, written plainly, encoded, and with a backslash.
  assert.equal(siteOnlyFile("/video/../../package.json", "/"), null);
  assert.equal(siteOnlyFile("/video/%2e%2e/%2e%2e/public/social-card.png", "/"), null);
  assert.equal(siteOnlyFile("/..%5C..%5Cpackage.json", "/"), null);
  assert.equal(siteOnlyFile("/%E0%A4%A", "/"), null, "an address that cannot be decoded");
});
