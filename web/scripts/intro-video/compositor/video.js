// The compositor: window.seek(frame) lays out one video frame, and
// resolves once its images are decoded. Everything on screen is a pure
// function of the frame number: no timers, no CSS animation.
//
// Two cuts and two frames, chosen in the address: ?v=long is the slower
// cut (112.5 BPM, three bars a highlight; the first is 120 BPM and two),
// ?fmt=v the vertical frame (1080 x 1920).
const FPS = 30;
const query = new URLSearchParams(location.search);
const LONG = query.get("v") === "long";
const TALL = query.get("fmt") === "v";
const BEAT = LONG ? 16 : 15; // frames: 112.5 or 120 BPM
const HERO = BEAT * 8; // the hook and the outro: two bars each
const HIGHLIGHT = BEAT * (LONG ? 12 : 8);
const SCENES = {
  hook: 0,
  reveal: HERO,
  library: HERO + BEAT * 4,
  bench: HERO + BEAT * 4 + HIGHLIGHT,
  holes: HERO + BEAT * 4 + HIGHLIGHT * 2,
  outro: HERO + BEAT * 4 + HIGHLIGHT * 3,
  end: HERO * 2 + BEAT * 4 + HIGHLIGHT * 3,
};
// Where each cut's footage is: the app's by pace, the hero's by pace and frame.
const APP_FOOTAGE = `/footage/${LONG ? "long/" : ""}`;
const HERO_FOOTAGE = `/footage/${[LONG ? "long" : "", TALL ? "v" : ""].filter(Boolean).join("-")}/`.replace(
  "//",
  "/",
);
// A frame number of the first cut, or of the slower one. The slower cut's
// are written for a beat of 18 frames (its first tempo) and brought to BEAT.
const at = (short, long) => (LONG ? Math.round((long * BEAT) / 18) : short);
const CUTS = [SCENES.reveal, SCENES.library, SCENES.bench, SCENES.holes, SCENES.outro];

const $ = (id) => document.getElementById(id);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeOut = (x) => 1 - (1 - clamp01(x)) ** 3;
const easeInOut = (x) => ((x = clamp01(x)), x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const span = (f, from, len) => clamp01((f - from) / len);
const lerp = (a, b, u) => a + (b - a) * u;
const pad = (n) => String(n).padStart(4, "0");

// The app footage is 1120 x 750 CSS px (at 2x); the card shows it as wide
// as itself at zoom 1. The vertical frame's card is taller than the
// footage at that zoom, so its camera never goes under COVER.
const APP = { w: 1120, h: 750 };
const CARD = TALL ? { w: 1000, h: 900 } : { w: 1200, h: 804 };
const FIT = CARD.w / APP.w;
const COVER = CARD.h / (APP.h * FIT);

// Each highlight: its caption (the page's own words, cut to a glance) and
// its camera — keyframes of zoom and the app point at the card's centre.
const HIGHLIGHTS = {
  library: { tab: "Library", key: "1", verb: "Size", sub: "Drag a handle. It snaps to the grid." },
  bench: { tab: "Bench", key: "2", verb: "Combine", sub: "Click a slot. Attach any other system." },
  holes: { tab: "Holes", key: "3", verb: "Drill", sub: "Click a face. It comes back drilled." },
};
// The app's own geometry, in its CSS px: the 3D view is x 560-1120 in the
// Library and x 280-1120 in the Bench and the Holes tab; its toolbar ends
// at y 232, and the Holes tab's snap bar starts at y 695. (Measured when
// the Library showed a part's whole note. It shows three lines of it now,
// which puts the Bin's view 15 px higher: the Library's cameras still
// frame it, with a little more of the parameters below.)
const CAMERAS = TALL
  ? {
      // The whole height first, then the 3D view alone.
      library: [
        { f: 0, z: COVER, x: 703, y: 375 },
        { f: at(5, 8), z: COVER, x: 703, y: 375 },
        { f: at(26, 34), z: 2, x: 840, y: 498 },
      ],
      bench: [
        { f: 0, z: COVER, x: 700, y: 375 },
        { f: at(58, 106), z: COVER, x: 700, y: 375 },
        { f: at(82, 138), z: 2, x: 700, y: 492 },
      ],
      holes: [
        { f: 0, z: COVER, x: 700, y: 375 },
        // The whole view while the holes go in: closer, and the snap hint
        // at the view's left edge would be cut mid-word.
        { f: at(66, 100), z: COVER, x: 700, y: 375 },
        { f: at(94, 134), z: 2.22, x: 700, y: 462 },
      ],
    }
  : {
      // Parameters and 3D view, from the parameter column's left edge.
      library: [
        { f: 0, z: 1, x: 560, y: 375 },
        { f: at(5, 8), z: 1, x: 560, y: 375 },
        { f: at(26, 34), z: 1.35, x: 705, y: 472 },
      ],
      // The whole 3D view with the part picker, then in on the finished pair.
      bench: [
        { f: 0, z: 1, x: 560, y: 375 },
        { f: at(3, 6), z: 1, x: 560, y: 375 },
        { f: at(18, 26), z: 1.333, x: 700, y: 356 },
        { f: at(58, 106), z: 1.333, x: 700, y: 356 },
        { f: at(82, 138), z: 1.6, x: 700, y: 462 },
      ],
      holes: [
        { f: 0, z: 1, x: 560, y: 375 },
        { f: at(3, 6), z: 1, x: 560, y: 375 },
        { f: at(14, 24), z: 1.333, x: 700, y: 469 },
        { f: at(70, 104), z: 1.333, x: 700, y: 469 },
        { f: at(94, 134), z: 1.7, x: 700, y: 455 },
      ],
    };

function cameraAt(keys, f) {
  let at = keys[0];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1];
    const b = keys[i];
    if (f <= a.f) break;
    if (f >= b.f) {
      at = b;
      continue;
    }
    const u = easeInOut((f - a.f) / (b.f - a.f));
    return { z: lerp(a.z, b.z, u), x: lerp(a.x, b.x, u), y: lerp(a.y, b.y, u) };
  }
  return at;
}

// ------------------------------------------------------------------ setup
const meta = {};

async function setup() {
  document.body.classList.toggle("fmt-v", TALL);
  // The stylesheets, the brand, the catalogue's figures and the system
  // pills are the built landing page's own.
  const page = new DOMParser().parseFromString(await (await fetch("/site.html")).text(), "text/html");
  await Promise.all(
    [...page.querySelectorAll('link[rel="stylesheet"]')].map((theirs) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = theirs.getAttribute("href");
      const arrived = new Promise((resolve, reject) => {
        link.onload = resolve;
        link.onerror = () => reject(new Error(`no stylesheet at ${link.href}`));
      });
      $("own-styles").before(link);
      return arrived;
    }),
  );
  // "77 parts across 23 systems": the page's own heading says how many.
  const [parts, systems] = page.querySelector(".systems-title").textContent.match(/\d+/g);
  document.querySelector('[data-count="parts"]').dataset.count = parts;
  document.querySelector('[data-count="systems"]').dataset.count = systems;
  const brand = page.querySelector(".site-brand");
  brand.removeAttribute("href");
  $("brand").append(document.importNode(brand, true));
  const row = page.querySelector(".marquee-row");
  for (const [holder, count] of [
    [".rows-top", TALL ? 3 : 2],
    [".rows-bottom", TALL ? 3 : 2],
  ]) {
    for (let i = 0; i < count; i++) {
      const marquee = document.createElement("div");
      marquee.className = "marquee";
      // Three copies end to end, and each row starts at a different pill.
      const items = [...row.children];
      const offset = (holder === ".rows-top" ? 0 : 11) + i * 6;
      for (let copy = 0; copy < 3; copy++) {
        const list = document.createElement("ul");
        list.className = "marquee-row";
        for (let k = 0; k < items.length; k++)
          list.append(document.importNode(items[(k + offset) % items.length], true));
        marquee.append(list);
      }
      document.querySelector(holder).append(marquee);
    }
  }
  for (const name of Object.keys(HIGHLIGHTS))
    meta[name] = await (await fetch(`${APP_FOOTAGE}${name}/meta.json`)).json();
  await Promise.all([...document.images].filter((img) => img.src).map((img) => img.decode().catch(() => {})));
  await document.fonts.ready;
}

function show(img, src) {
  if (img.dataset.src === src) return Promise.resolve();
  img.dataset.src = src;
  img.src = src;
  return img.decode();
}

// ------------------------------------------------------------------ scenes
function drawReveal(l) {
  const lines = document.querySelectorAll("#reveal [data-line]");
  [2, BEAT].forEach((from, i) => {
    const u = easeOut(span(l, from, 9));
    lines[i].style.opacity = String(u);
    lines[i].style.transform = `translateY(${(1 - u) * 46}px)`;
    const number = lines[i].querySelector("[data-count]");
    const target = Number(number.dataset.count);
    number.textContent = String(Math.round(target * easeOut(span(l, from, 11))));
  });
  // Four rows of pills, alternate rows sliding opposite ways.
  document.querySelectorAll("#reveal .marquee").forEach((marquee, i) => {
    const direction = i % 2 ? 1 : -1;
    const travel = 520 + l * (5.2 + i * 0.9);
    const width = marquee.firstElementChild.offsetWidth;
    marquee.style.transform = `translateX(${direction < 0 ? -travel : travel - width * 1.4}px)`;
    const u = easeOut(span(l, i * 2, 10));
    marquee.style.opacity = String(u * 0.92);
  });
}

function drawHighlight(name, l) {
  const spec = HIGHLIGHTS[name];
  $("cap-tab").textContent = spec.tab;
  $("cap-key").textContent = spec.key;
  $("cap-verb").textContent = spec.verb;
  $("cap-sub").textContent = spec.sub;
  // The caption rises in, a line at a time; the card a little after.
  for (const part of document.querySelectorAll("#highlight [data-in]")) {
    const u = easeOut(span(l, 1 + Number(part.dataset.in) * 3, 9));
    part.style.opacity = String(u);
    part.style.transform = `translateY(${(1 - u) * 30}px)`;
  }
  const cardIn = easeOut(span(l, 0, 10));
  const card = $("card");
  card.style.opacity = String(cardIn);
  card.style.transform = `translateY(${(1 - cardIn) * 44}px) scale(${lerp(0.975, 1, cardIn)})`;

  // The camera: zoom about a point of the app, never showing past its edge.
  const camera = cameraAt(CAMERAS[name], l);
  const k = FIT * camera.z;
  const tx = Math.min(0, Math.max(CARD.w - APP.w * k, CARD.w / 2 - camera.x * k));
  const ty = Math.min(0, Math.max(CARD.h - APP.h * k, CARD.h / 2 - camera.y * k));
  const app = $("app");
  app.style.width = `${APP.w}px`;
  app.style.transform = `translate(${tx}px, ${ty}px) scale(${k})`;

  // Where the zoomed view's top edge cuts a line of the app's text, a
  // short fade takes the sliver away.
  $("fade").style.opacity = String(name === "library" && !TALL ? clamp01((camera.z - 1) / 0.3) : 0);

  // The pointer, where the take had it; a ring on each press.
  const cursors = meta[name].cursor;
  const at = cursors[Math.min(l, cursors.length - 1)];
  const cx = at.x * k + tx;
  const cy = at.y * k + ty;
  $("cursor").style.transform = `translate(${cx - 5}px, ${cy - 2.5}px) scale(${at.down ? 0.86 : 1})`;
  let press = -1;
  for (let i = Math.min(l, cursors.length - 1); i >= 1 && l - i < 14; i--) {
    if (cursors[i].down && !cursors[i - 1].down) {
      press = i;
      break;
    }
  }
  const ripple = $("ripple");
  if (press < 0) ripple.style.opacity = "0";
  else {
    const u = (l - press) / 13;
    const origin = cursors[press];
    ripple.style.opacity = String((1 - u) * 0.9);
    ripple.style.transform = `translate(${origin.x * k + tx}px, ${origin.y * k + ty}px) scale(${0.25 + easeOut(u) * 0.9})`;
  }
  return show(app, `${APP_FOOTAGE}${name}/${pad(Math.min(l, meta[name].frames - 1))}.png`);
}

// ------------------------------------------------------------------- seek
window.seek = async (f) => {
  const scene =
    f < SCENES.reveal
      ? "hook"
      : f < SCENES.library
        ? "reveal"
        : f < SCENES.bench
          ? "library"
          : f < SCENES.holes
            ? "bench"
            : f < SCENES.outro
              ? "holes"
              : "outro";
  const l = f - SCENES[scene];
  const full = scene === "hook" || scene === "outro";
  // display, not visibility: the page's stylesheet sets visibility on some
  // children, which would show through a hidden parent.
  $("full").style.display = full ? "" : "none";
  $("bg").style.display = full ? "none" : "";
  $("reveal").style.display = scene === "reveal" ? "" : "none";
  $("highlight").style.display = scene in HIGHLIGHTS ? "" : "none";

  // A cut on the bar line, softened on the way out: the old scene dips to
  // the background over three frames, and the new one brings itself in.
  let dip = 0;
  for (const cut of CUTS) {
    const d = f - cut;
    if (d >= -3 && d < 0) dip = (d + 4) / 4;
  }
  $("dip").style.opacity = String(dip);
  $("brand").style.opacity = String(scene === "hook" ? easeOut(span(l, 2, 12)) : 1);

  const waits = [];
  if (full) waits.push(show($("full"), `${HERO_FOOTAGE}${scene}/${pad(Math.min(l, HERO - 1))}.png`));
  if (scene === "reveal") drawReveal(l);
  if (scene in HIGHLIGHTS) waits.push(drawHighlight(scene, l));
  await Promise.all(waits);
  return scene;
};

window.TOTAL = SCENES.end;
window.SIZE = TALL ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 };
window.ready = setup();
export { FPS };
