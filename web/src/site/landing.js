// The landing page (index.html): the hero's headline and 3D view, the
// scroll-in of each section, and the demos. Each demo starts only when
// it comes near the screen; the 3D view loads when the browser is idle.
import "./site.css";
import "./landing.css";
import "./part-card.css";
import siteData from "virtual:site-data";
import { isMacPlatform, paletteShortcut } from "../lib/isEditableTarget.js";
import { publicUrl } from "../lib/publicAsset.js";
import { reducedMotion, svg, watchHeader, whenNear } from "./common.js";
import { mountGallery } from "./demos/gallery.js";
import { mountHoles } from "./demos/holes.js";
import { mountJoints } from "./demos/joints.js";
import { createPaletteDialog, mountPalette } from "./demos/palette.js";
import { mountResize } from "./demos/resize.js";
import { mountTerminal } from "./demos/terminal.js";
import { HERO_PAIRS } from "./heroPairs.js";

/**
 * @typedef {{ show(index: number): void, setStill(still: boolean): void, setPaused(paused: boolean): void }} Hero
 */

const motion = reducedMotion();
// The tour without WebGL: only the headline and the pictures change.
const FALLBACK_PAIR_MS = 4500;

/** @param {string} selector */
const $ = (selector) => /** @type {HTMLElement} */ (document.querySelector(selector));

// The palette demo as the page has it, copied before the demo runs: the
// palette that floats over the page is built from the copy.
const paletteDemo = $('[data-demo="palette"]');
const paletteTemplate = /** @type {HTMLElement} */ (paletteDemo.cloneNode(true));
let paletteMounted = false;
function mountPaletteDemo() {
  if (paletteMounted) return;
  paletteMounted = true;
  mountPalette(paletteDemo, { still: motion.matches });
}
/** @type {ReturnType<typeof createPaletteDialog> | null} */
let floatingPalette = null;

document.documentElement.classList.add("js");
watchHeader();
reveal();
hero();
stageHole();
spotlight();
downloads();
modifierKeys();

whenNear($('[data-demo="resize"]'), () => mountResize($('[data-demo="resize"]')));
whenNear($('[data-demo="joints"]'), () => mountJoints($('[data-demo="joints"]'), { still: motion.matches }));
whenNear($('[data-demo="holes"]'), () => mountHoles($('[data-demo="holes"]')));
whenNear(paletteDemo, mountPaletteDemo);
whenNear($('[data-demo="terminal"]'), () =>
  mountTerminal($('[data-demo="terminal"]'), { still: motion.matches }),
);
mountGallery($("[data-gallery-filters]"), $("[data-gallery]"));

// Cmd/Ctrl+K, the app's palette key (the same chord the app reads,
// lib/isEditableTarget.js): near the palette demo it scrolls there, from
// anywhere else the palette opens over the page — and pressed again, it
// closes, as in the app.
document.addEventListener("keydown", (event) => {
  if (!paletteShortcut(event)) return;
  event.preventDefault();
  if (floatingPalette?.isOpen()) {
    floatingPalette.close();
    return;
  }
  if (isNear(paletteDemo)) {
    mountPaletteDemo();
    const input = /** @type {HTMLInputElement} */ (paletteDemo.querySelector("[data-palette-input]"));
    input.scrollIntoView({ block: "center", behavior: motion.matches ? "auto" : "smooth" });
    input.focus({ preventScroll: true });
    return;
  }
  floatingPalette ??= createPaletteDialog(paletteTemplate);
  floatingPalette.open();
});

/**
 * Whether `element` is within about a screen of the viewport — close
 * enough that scrolling to it beats a palette over the page.
 * @param {Element} element
 */
function isNear(element) {
  const box = element.getBoundingClientRect();
  return box.bottom > -window.innerHeight * 0.5 && box.top < window.innerHeight * 1.5;
}

// Sections fade up as they scroll in. Whatever is on screen at load is
// shown at once.
function reveal() {
  const items = document.querySelectorAll("[data-reveal]");
  if (!("IntersectionObserver" in window)) {
    for (const item of items) item.classList.add("is-visible");
    return;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
  );
  for (const item of items) observer.observe(item);
}

// The headline's two words, the buttons under the 3D view and the view
// itself move through HERO_PAIRS together.
function hero() {
  const stage = $("[data-hero-stage]");
  const canvas = /** @type {HTMLCanvasElement} */ (stage.querySelector("canvas"));
  const pager = $("[data-hero-pager]");
  // What each pair puts in each reel. A word two pairs share (openGrid) is
  // one span, so it stays put when the pairs change rather than sliding
  // out and back in as itself.
  const wordOf = {
    base: (/** @type {number} */ i) => HERO_PAIRS[i].base.words,
    attached: (/** @type {number} */ i) => `${HERO_PAIRS[i].attached.words}.`,
  };
  const reels = {
    base: $('[data-reel="base"]'),
    attached: $('[data-reel="attached"]'),
  };
  for (const [kind, reel] of Object.entries(reels)) {
    // Every word is in the reel from the start, so its width (the longest
    // word's) never changes; index.html has the first pair's.
    const words = [...new Set(HERO_PAIRS.map((_, i) => wordOf[kind](i)))];
    for (const text of words.slice(1)) {
      const word = document.createElement("span");
      word.className = "reel-word";
      word.textContent = text;
      reel.append(word);
    }
  }
  const buttons = HERO_PAIRS.map((pair, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = pair.label;
    button.setAttribute("aria-label", `${pair.base.words} with ${pair.attached.words}`);
    button.setAttribute("aria-pressed", String(i === 0));
    button.addEventListener("click", () => {
      if (view) view.show(i);
      else {
        show(i);
        restartFallback();
      }
    });
    pager.append(button);
    return button;
  });

  // The tour's pause button, after the pairs: it holds the 3D view and
  // the headline where they are until it is pressed again. A visitor who
  // asked for reduced motion has no tour to stop, so no button.
  const PAUSE_ICON = "M3 2h3v10H3zM8 2h3v10H8z";
  const PLAY_ICON = "M4 2l8 5-8 5z";
  let paused = false;
  const pause = document.createElement("button");
  pause.type = "button";
  pause.className = "hero-pause";
  const pauseIcon = svg("path", {}, svg("svg", { viewBox: "0 0 14 14", "aria-hidden": "true" }, pause));
  function showPaused() {
    const label = paused ? "Play the animation" : "Pause the animation";
    pause.setAttribute("aria-label", label);
    pause.title = label;
    pauseIcon.setAttribute("d", paused ? PLAY_ICON : PAUSE_ICON);
    // The glow under the parts stops breathing too (landing.css).
    stage.classList.toggle("is-paused", paused);
    pause.hidden = motion.matches;
  }
  pause.addEventListener("click", () => {
    paused = !paused;
    showPaused();
    if (view) view.setPaused(paused);
    else restartFallback();
  });
  motion.addEventListener("change", showPaused);
  showPaused();
  pager.append(pause);

  // Beside the pause, the way into the app with what is on show: the pair
  // on the Bench, ready to change (the link is built with the page,
  // vite-plugin-site.mjs's heroBenchLink()). It follows the pair, and
  // stays under reduced motion, where there is still a pair to open.
  const EDIT_ICON = "M9.2 1.8l3 3-7.4 7.4H1.8v-3zM7.8 3.2l3 3";
  const edit = document.createElement("a");
  edit.className = "hero-edit";
  svg("path", { d: EDIT_ICON }, svg("svg", { viewBox: "0 0 14 14", "aria-hidden": "true" }, edit));
  /** @param {number} index */
  function showEdit(index) {
    const pair = HERO_PAIRS[index];
    const label = `Open ${pair.base.words} with ${pair.attached.words} on the Bench`;
    edit.href = `${import.meta.env.BASE_URL}${siteData.heroBench[pair.key]}`;
    edit.setAttribute("aria-label", label);
    edit.title = label;
  }
  showEdit(0);
  pager.append(edit);

  let current = 0;
  function show(index) {
    for (const [kind, reel] of Object.entries(reels)) {
      const words = [...reel.children];
      const from = words.find((word) => word.textContent === wordOf[kind](current));
      const to = words.find((word) => word.textContent === wordOf[kind](index));
      if (!from || !to || from === to) continue;
      from.classList.remove("is-current");
      from.classList.add("is-leaving");
      window.setTimeout(() => from.classList.remove("is-leaving"), 700);
      to.classList.remove("is-leaving");
      to.classList.add("is-current");
    }
    current = index;
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    showEdit(index);
    // The pictures shown before (or instead of) the 3D view.
    const pair = HERO_PAIRS[index];
    const images = stage.querySelectorAll(".hero-fallback img");
    [pair.base.part, pair.attached.part].forEach((id, i) => {
      const thumbnail = siteData.parts.find((part) => part.id === id)?.thumbnail;
      if (thumbnail && images[i]) /** @type {HTMLImageElement} */ (images[i]).src = publicUrl(thumbnail);
    });
  }

  /** @type {Hero | null} */
  let view = null;
  let fallbackTimer = 0;
  function restartFallback() {
    clearInterval(fallbackTimer);
    if (motion.matches || paused) return;
    fallbackTimer = window.setInterval(() => show((current + 1) % HERO_PAIRS.length), FALLBACK_PAIR_MS);
  }

  async function load() {
    if (!webgl() || slowNetwork()) {
      restartFallback();
      return;
    }
    try {
      const { createHero } = await import("./hero.js");
      view = await createHero({
        canvas,
        stage,
        pairs: HERO_PAIRS,
        chips: {
          base: /** @type {HTMLElement} */ (stage.querySelector('[data-chip="base"]')),
          attached: /** @type {HTMLElement} */ (stage.querySelector('[data-chip="attached"]')),
        },
        still: motion.matches,
        onPair: show,
        // On a phone the view starts below the fold: the headline turns over
        // on its own until it scrolls into view.
        headline: $("#hero-title"),
      });
      motion.addEventListener("change", () => view?.setStill(motion.matches));
      // A button pressed while the view was loading started the pictures'
      // tour, which would go on turning the headline over beside the
      // view's own; and a pause pressed then is the view's to keep.
      clearInterval(fallbackTimer);
      if (paused) view.setPaused(true);
    } catch (error) {
      console.warn("The 3D view could not start; showing pictures instead.", error);
      restartFallback();
    }
  }

  // After the first paint and once the browser has a moment: three.js and
  // the meshes are not what the page is waiting for.
  const idle = window.requestIdleCallback ?? ((callback) => window.setTimeout(callback, 600));
  idle(() => load(), { timeout: 2500 });
}

// The backdrop's grid leaves a hole behind the 3D view (landing.css,
// .hero-backdrop::before), and the hole has to sit on the stage: to the
// right of the copy on a wide screen, under it on a narrow one, at a
// place no stylesheet value gives. So it is measured, and again whenever
// the hero changes size. Offsets, not getBoundingClientRect(): the stage
// rises into place, and its transform must not carry the hole with it.
// Both are laid out against .hero, their offset parent.
function stageHole() {
  const backdrop = $(".hero-backdrop");
  const stage = $("[data-hero-stage]");
  const place = () => {
    const x = stage.offsetLeft - backdrop.offsetLeft + stage.offsetWidth / 2;
    const y = stage.offsetTop - backdrop.offsetTop + stage.offsetHeight / 2;
    backdrop.style.setProperty("--stage-x", `${x}px`);
    backdrop.style.setProperty("--stage-y", `${y}px`);
    backdrop.style.setProperty("--stage-w", `${stage.offsetWidth}px`);
    backdrop.style.setProperty("--stage-h", `${stage.offsetHeight}px`);
  };
  place();
  new ResizeObserver(place).observe(backdrop);
}

function webgl() {
  try {
    const probe = document.createElement("canvas");
    return Boolean(probe.getContext("webgl2") ?? probe.getContext("webgl"));
  } catch {
    return false;
  }
}

// Data Saver on, or a 2G-class connection, where the browser says
// (Chromium's Network Information API; the others say nothing and load the
// view): three.js is 125 KB gzipped and the meshes 80 KB more, for a view
// the pictures stand in for.
function slowNetwork() {
  const connection = /** @type {any} */ (navigator).connection;
  return connection?.saveData === true || /2g$/.test(String(connection?.effectiveType ?? ""));
}

// A soft light follows the pointer over each demo (landing.css, .demo::after).
function spotlight() {
  for (const demo of document.querySelectorAll(".demo")) {
    demo.addEventListener("pointermove", (event) => {
      const box = demo.getBoundingClientRect();
      const e = /** @type {PointerEvent} */ (event);
      /** @type {HTMLElement} */ (demo).style.setProperty("--mx", `${e.clientX - box.left}px`);
      /** @type {HTMLElement} */ (demo).style.setProperty("--my", `${e.clientY - box.top}px`);
    });
  }
}

/**
 * The visitor's computer, as far as the browser says: "mac", "windows" or
 * "other" (Linux, a phone, a tablet — an iPad calls itself a Mac).
 */
function platform() {
  const name = /** @type {any} */ (navigator).userAgentData?.platform ?? navigator.platform ?? "";
  if (/^Mac/i.test(name)) return navigator.maxTouchPoints > 1 ? "other" : "mac";
  if (/^Win/i.test(name)) return "windows";
  return "other";
}

// The download for this computer: its card is marked, the hero's button
// names it, and where the browser tells (Chromium only) an Intel Mac or an
// ARM PC gets its own build first.
function downloads() {
  const os = platform();
  const card = document.querySelector(`.download-card[data-os="${os}"]`);
  if (!card) return;
  card.classList.add("is-detected");
  const badge = document.createElement("span");
  badge.className = "download-detected";
  badge.textContent = os === "other" ? "For this device" : "For this computer";
  card.prepend(badge);
  const cta = document.querySelector("[data-download-cta]");
  if (cta && os === "mac") cta.textContent = "Download for macOS";
  if (cta && os === "windows") cta.textContent = "Download for Windows";

  const hints = /** @type {any} */ (navigator).userAgentData;
  hints
    ?.getHighEntropyValues?.(["architecture"])
    .then(({ architecture }) => {
      const swap = (os === "mac" && architecture === "x86") || (os === "windows" && architecture === "arm");
      if (!swap) return;
      const [first, second] = card.querySelectorAll(".download-buttons .button");
      first.classList.replace("button-primary", "button-secondary");
      second.classList.replace("button-secondary", "button-primary");
      second.parentElement.prepend(second);
    })
    .catch(() => {});
}

// "⌘" on a Mac, "Ctrl" elsewhere, wherever the page names the palette key.
function modifierKeys() {
  if (isMacPlatform()) return;
  for (const key of document.querySelectorAll("[data-mod-key]")) key.textContent = "Ctrl";
}
