// The marketing kit's pictures as pages: what each card says, who it is
// for, and the HTML a browser photographs (build.mjs). Drawn in the
// website's colours and fonts, like the link preview (../social-card.mjs),
// from the gallery's studio pictures (docs/img/), this folder's larger
// ones (renders.mjs) and frames of the real app (the intro video's
// footage, out/intro-video/footage/).
//
// Every figure a card states (parts, systems) is read from the catalogue
// when the card is built, as the landing page's are.
import path from "node:path";
import { pathToFileURL } from "node:url";

// What each platform shows uncropped.
export const FORMATS = {
  // Instagram and Facebook feeds, LinkedIn, Mastodon.
  square: { width: 1080, height: 1080, layout: "rows" },
  // Instagram's tallest feed post: the carousel.
  portrait: { width: 1080, height: 1350, layout: "rows" },
  // Stories and other full-screen vertical places. The top and bottom
  // 13% are under the app's own controls, so nothing sits there.
  story: { width: 1080, height: 1920, layout: "rows" },
  // X, Bluesky, Mastodon, LinkedIn, Reddit and Discord previews.
  wide: { width: 1600, height: 900, layout: "cols" },
  // Printables' gallery: its picture box and its thumbnails are 4:3.
  p43: { width: 1600, height: 1200, layout: "cols" },
};

// Type and spacing per format, in px: sized so the smallest line is still
// read on a phone, where a post is a third of these widths.
const VARS = {
  square: {
    pad: 64,
    top: 60,
    bottom: 54,
    brand: 28,
    eyebrow: 22,
    h1: 72,
    sub: 28,
    url: 25,
    facts: 21,
    gap: 28,
  },
  portrait: {
    pad: 64,
    top: 64,
    bottom: 58,
    brand: 30,
    eyebrow: 24,
    h1: 84,
    sub: 32,
    url: 28,
    facts: 23,
    gap: 34,
  },
  story: {
    pad: 72,
    top: 215,
    bottom: 240,
    brand: 34,
    eyebrow: 27,
    h1: 98,
    sub: 38,
    url: 33,
    facts: 27,
    gap: 44,
  },
  wide: {
    pad: 64,
    top: 60,
    bottom: 56,
    brand: 30,
    eyebrow: 22,
    h1: 76,
    sub: 29,
    url: 25,
    facts: 21,
    gap: 28,
  },
  p43: {
    pad: 76,
    top: 72,
    bottom: 68,
    brand: 40,
    eyebrow: 30,
    h1: 108,
    sub: 40,
    url: 36,
    facts: 30,
    gap: 40,
  },
};

const FACTS = ["Free", "Open source", "No account"];
const SITE = "connectorfoundry.org";

/**
 * @typedef {object} Sources where the pictures are
 * @property {string} gallery docs/img/
 * @property {string} renders this kit's own renders
 * @property {string} footage the intro video's footage
 * @property {string} icon the app's icon
 * @property {{ parts: number, systems: number, exact: number, pictures: string[] }} catalogue
 */

const esc = (text) =>
  String(text).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const url = (file) => pathToFileURL(file).href;

// A picture by name: "gallery:gridfinity_bin" is the gallery's, anything
// else one of renders.mjs's.
function picture(name, sources) {
  if (name.startsWith("gallery:")) return url(path.join(sources.gallery, `${name.slice(8)}.png`));
  return url(path.join(sources.renders, `${name}.png`));
}

const frame = (scene, n, sources) =>
  url(path.join(sources.footage, scene, `${String(n).padStart(4, "0")}.png`));

// --------------------------------------------------------------- the cards
// A card: `id` names its files, `for` says who it speaks to (the words
// posted with it are written for them), `formats` which sizes it is drawn
// in. `title` is HTML: <em> is the orange half. A `link` into the app is
// a part's or a preset's short link, which a unit test holds to the
// catalogue.

const SOCIAL = ["square", "wide", "story"];

/** @param {Sources["catalogue"]} c */
export function cards(c) {
  return [
    {
      id: "any-to-any",
      for: "everyone with a printer",
      eyebrow: "Printable mounting parts",
      title: "Connect any mounting system to <em>any other.</em>",
      text: `${c.parts} parts across ${c.systems} systems, on one slot convention. Size it, combine it, drill it, download the STL.`,
      link: `${SITE}`,
      visual: {
        kind: "equation",
        a: { img: "gallery:gridfinity_base", label: "Gridfinity" },
        b: { img: "gallery:gopro_triple", label: "GoPro" },
        result: { img: "gridfinity-gopro", label: "One printable part" },
      },
      formats: [...SOCIAL, "p43"],
    },
    {
      id: "gridfinity",
      for: "Gridfinity users",
      eyebrow: "For Gridfinity",
      title: "The bin you need, <em>in the size you need.</em>",
      text: "Drag a handle and it snaps to 42 mm cells and 7 mm heights. Compartments, magnet holes, label tabs, or a solid block to cut your own pockets into.",
      link: `${SITE}/app/#gridfinity-bin`,
      visual: {
        kind: "trio",
        small: [
          { img: "bin-1x1", label: "1 × 1 × 3" },
          { img: "bin-2x1", label: "2 × 1 × 3, divided" },
        ],
        big: { img: "bin-3x2", label: "3 × 2 × 6, magnet holes" },
      },
      formats: SOCIAL,
    },
    {
      id: "walls",
      for: "people with a wall system",
      eyebrow: "For wall systems",
      title: "Two wall systems? <em>Print the adapter.</em>",
      text: "openGrid, Skådis, Honeycomb Storage Wall, Multiboard, GOEWS and MOD-GRID parts that attach to each other, like a Honeycomb insert with an openConnect head.",
      link: `${SITE}/app/#hsw-opengrid`,
      visual: {
        kind: "equation",
        a: { img: "gallery:hsw_insert", label: "Honeycomb Wall" },
        b: { img: "gallery:opengrid_openconnect", label: "openGrid" },
        result: { img: "hsw-opengrid", label: "One printable part" },
      },
      formats: SOCIAL,
    },
    {
      id: "camera",
      for: "people who film with a phone or an action camera",
      eyebrow: "For phones and cameras",
      title: "Your phone, on <em>anything a GoPro goes on.</em>",
      text: "A MagSafe mount fused to a GoPro buckle, printed as one piece. Arca-Swiss, cold shoe, tripod threads and ball joints are in the catalogue too.",
      link: `${SITE}/app/#magsafe-gopro`,
      visual: {
        kind: "equation",
        a: { img: "magsafe-ring", label: "MagSafe" },
        b: { img: "gallery:gopro_double", label: "GoPro" },
        result: { img: "magsafe-gopro", label: "One printable part" },
      },
      formats: SOCIAL,
    },
    {
      id: "bike",
      for: "cyclists",
      eyebrow: "For bikes",
      title: "Mounts sized for <em>your bars.</em>",
      text: "A bar clamp at your handlebar's diameter, quarter-turn tabs and sockets, a saddle rail clamp, a bottle boss plate. Put a light or a camera buckle on any of them.",
      link: `${SITE}/app/#bike-bar-clamp`,
      visual: {
        kind: "tiles",
        cols: { square: 2, wide: 2, story: 2 },
        tiles: [
          { img: "gallery:bike_bar_clamp", label: "Bar clamp" },
          { img: "gallery:bike_quarter_turn_socket", label: "Quarter-turn" },
          { img: "gallery:bike_saddle_rail_clamp", label: "Saddle rail" },
          { img: "gallery:bike_bottle_boss_plate", label: "Bottle bosses" },
        ],
      },
      formats: SOCIAL,
    },
    {
      id: "desk",
      for: "DeckMate owners",
      eyebrow: "For your desk",
      title: "DeckMate, <em>meet Gridfinity.</em>",
      text: "A DeckMate socket fused to a Gridfinity base: whatever carries the DeckMate rail slides in. Or put the socket on openGrid, Skådis or a VESA plate instead.",
      link: `${SITE}/app/#gridfinity-deckmate`,
      visual: {
        kind: "equation",
        a: { img: "gallery:gridfinity_base", label: "Gridfinity" },
        b: { img: "gallery:deckmate_innie", label: "DeckMate" },
        result: { img: "gridfinity-deckmate", label: "One printable part" },
      },
      formats: SOCIAL,
    },
    {
      id: "holes",
      for: "people who bolt things together",
      eyebrow: "For the workshop",
      title: "Holes <em>exactly where they belong.</em>",
      text: "Click a face and the hole snaps to its centre, quarters and corners. Socket caps, countersinks, heat-set inserts and nut traps, in a part or a model of your own.",
      link: `${SITE}/app/`,
      visual: {
        kind: "shot",
        scene: "holes",
        frame: 72,
        crop: {
          square: { x: 280, y: 200, w: 840, h: 410 },
          wide: { x: 280, y: 60, w: 840, h: 690 },
          story: { x: 280, y: 190, w: 840, h: 500 },
        },
      },
      formats: SOCIAL,
    },
    {
      id: "openscad",
      for: "OpenSCAD users and developers",
      eyebrow: "For OpenSCAD people",
      title: `${c.parts} parts. <em>One slot convention.</em>`,
      text: `Parametric OpenSCAD on BOSL2. ${c.exact} parts come from the standards' own libraries or published numbers, and CI checks them against other people's models.`,
      link: "github.com/dnnsmnstrr/connector-foundry",
      visual: {
        kind: "code",
        lines: [
          ["prompt", "$ "],
          ["cmd", "foundry render gridfinity/bin \\\n    --gx 2 --magnets -o out/\n"],
          ["out", "wrote out/gridfinity_bin.stl"],
        ],
        tile: { img: "bin-2x1", label: "gridfinity/bin" },
      },
      formats: SOCIAL,
    },
    {
      id: "private",
      for: "people tired of sign-ups",
      eyebrow: "Runs in your browser",
      title: "No account. <em>Nothing uploaded.</em>",
      text: "OpenSCAD runs in your browser as WebAssembly, so every part is made on your own machine. Also a desktop app for macOS and Windows that works offline.",
      link: `${SITE}/app/`,
      visual: {
        kind: "shot",
        scene: "library",
        frame: 100,
        crop: {
          square: { x: 0, y: 55, w: 1120, h: 500 },
          wide: { x: 281, y: 55, w: 839, h: 695 },
          story: { x: 0, y: 55, w: 1120, h: 695 },
        },
      },
      formats: SOCIAL,
    },
    {
      id: "agents",
      for: "people who work with AI agents",
      eyebrow: "For AI agents",
      title: "Or ask an agent <em>to make it.</em>",
      text: "The app offers its commands to AI agents as tools: WebMCP in the browser, MCP in the desktop app. It happens in the window in front of you, and undo takes it back.",
      link: `${SITE}/docs/ai-agents/`,
      visual: {
        kind: "code",
        lines: [
          ["prompt", "> "],
          ["cmd", "a 3 by 2 Gridfinity bin with magnets\n"],
          ["tool", "search_parts "],
          ["out", '{ "query": "gridfinity bin" }\n'],
          ["tool", "open_part "],
          [
            "out",
            '{ "partId": "gridfinity/bin",\n  "params": { "gx": 3, "gy": 2,\n              "magnets": true } }',
          ],
        ],
        tile: { img: "bin-3x2", label: "gridfinity/bin" },
      },
      formats: SOCIAL,
    },
    {
      id: "catalogue",
      for: "everyone with a printer",
      eyebrow: "The catalogue",
      title: `${c.parts} parts across <em>${c.systems} systems.</em>`,
      text: "Gridfinity, openGrid, Skådis, Honeycomb Storage Wall, Multiboard, MOLLE, GoPro, Arca-Swiss, MagSafe, VESA, DIN rail, 2020 extrusion and more. Every one parametric.",
      link: `${SITE}/parts/`,
      visual: { kind: "wall" },
      formats: [...SOCIAL, "p43"],
    },
  ];
}

// The carousel: one story over five pictures, for a swipe-through post
// (portrait) and a run of stories.
/** @param {Sources["catalogue"]} c */
export function carousel(c) {
  const slides = [
    {
      id: "1-hook",
      eyebrow: "How it works",
      title: "The adapter nobody sells? <em>Print it.</em>",
      text: "Four steps, in your browser.",
      visual: { kind: "tiles", cols: { portrait: 1, story: 1 }, tiles: [{ img: "gridfinity-gopro" }] },
    },
    {
      id: "2-size",
      eyebrow: "1 · Library",
      title: "Pick a part. <em>Drag it to size.</em>",
      text: "Sizes snap to each system's own steps: a Gridfinity cell is 42 mm.",
      visual: { kind: "shot", scene: "library", frame: 100, crop: { x: 560, y: 225, w: 560, h: 525 } },
    },
    {
      id: "3-combine",
      eyebrow: "2 · Bench",
      title: "Attach a part <em>from another system.</em>",
      text: "Click a slot, pick the part, choose how they join: fused, bolted, snapped, pinned or screwed.",
      visual: { kind: "shot", scene: "bench", frame: 40, crop: { x: 280, y: 60, w: 840, h: 590 } },
    },
    {
      id: "4-drill",
      eyebrow: "3 · Holes",
      title: "Drill holes <em>where they belong.</em>",
      text: "They snap to a face's centre, quarters and corners. Screws, inserts, nut traps, connector slots.",
      visual: { kind: "shot", scene: "holes", frame: 72, crop: { x: 420, y: 250, w: 560, h: 440 } },
    },
    {
      id: "5-print",
      eyebrow: "4 · Print",
      title: "Download the STL. <em>Print.</em>",
      text: `${c.parts} parts across ${c.systems} systems. Free, open source, no account, nothing uploaded.`,
      visual: { kind: "shot", scene: "holes", frame: 119, crop: { x: 420, y: 240, w: 560, h: 450 } },
    },
  ];
  return slides.map((slide, i) => ({
    ...slide,
    for: "everyone with a printer",
    link: SITE,
    page: `${i + 1} / ${slides.length}`,
    formats: ["portrait", "story"],
  }));
}

// Printables' gallery, all 4:3. The cover is the picture a list shows at
// 200 px wide: a headline and three parts, nothing smaller. The three
// screenshots are the app's tabs with what to do in each written on them.
/** @param {Sources["catalogue"]} c */
export function printables(c) {
  return [
    {
      id: "01-cover",
      title: "Printable mounts that fit <em>every system.</em>",
      facts: ["Free", "Open source", "In your browser"],
      vars: { h1: 148, brand: 46, facts: 37, gap: 36, zoom: 1.2 },
      visual: {
        kind: "tiles",
        cols: { p43: 1 },
        tiles: [{ img: "gridfinity-gopro" }, { img: "bin-3x2" }, { img: "magsafe-gopro" }],
      },
      formats: ["p43"],
    },
    {
      id: "02-library",
      layout: "banner",
      eyebrow: "1 · Library",
      title: "Pick a part, <em>drag it to size.</em>",
      visual: {
        kind: "shot",
        scene: "library",
        frame: 100,
        crop: { x: 0, y: 0, w: 1120, h: 750 },
        callouts: [
          { x: 140, y: 397, lx: 250, ly: 560, text: `Parts from ${c.systems} systems` },
          { x: 420, y: 287, lx: 640, ly: 330, text: "Type an exact size" },
          { x: 1028, y: 564, lx: 950, ly: 345, text: "or drag a handle" },
          { x: 976, y: 670, lx: 770, ly: 690, text: "Download the STL" },
        ],
      },
      formats: ["p43"],
    },
    {
      id: "03-bench",
      layout: "banner",
      eyebrow: "2 · Bench",
      title: "Combine parts <em>across systems.</em>",
      visual: {
        kind: "shot",
        scene: "bench",
        frame: 40,
        crop: { x: 0, y: 0, w: 1120, h: 750 },
        callouts: [
          { x: 700, y: 461, lx: 500, ly: 560, text: "Click a slot on the base part" },
          { x: 668, y: 205, lx: 470, ly: 300, text: "Pick what goes on it" },
          { x: 1090, y: 150, lx: 860, ly: 400, text: "Fused, bolted, snap, pin or screwed" },
          { x: 258, y: 612, lx: 440, ly: 690, text: "One STL per printable body" },
        ],
      },
      formats: ["p43"],
    },
    {
      id: "04-holes",
      layout: "banner",
      eyebrow: "3 · Holes",
      title: "Drill holes <em>where they belong.</em>",
      visual: {
        kind: "shot",
        scene: "holes",
        frame: 75,
        crop: { x: 0, y: 0, w: 1120, h: 750 },
        callouts: [
          { x: 808, y: 452, lx: 900, ly: 330, text: "Click a face: holes snap to it" },
          { x: 140, y: 715, lx: 400, ly: 650, text: "Screws, inserts, nut traps, slots" },
          { x: 978, y: 698, lx: 880, ly: 610, text: "Exact inset and radius" },
        ],
      },
      formats: ["p43"],
    },
  ];
}

// The GIF's three scenes: the intro video's takes of the app's tabs, each
// under one line that says what is happening.
export const GIF_SCENES = [
  { scene: "library", tab: "Library", title: "Size it.", text: "Drag a handle. It snaps to the grid." },
  { scene: "bench", tab: "Bench", title: "Combine it.", text: "Click a slot. Attach any other system." },
  { scene: "holes", tab: "Holes", title: "Drill it.", text: "Click a face. It comes back drilled." },
];

// --------------------------------------------------------------- the page

const CSS = `
* { box-sizing: border-box; margin: 0; }
html, body { width: var(--w); height: var(--h); overflow: hidden; }
body {
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  color: #eceef2;
  background:
    radial-gradient(70% 55% at 92% 22%, rgb(255 152 60 / 0.19), transparent 62%),
    radial-gradient(60% 50% at 0% 100%, rgb(142 163 242 / 0.10), transparent 60%),
    #0d0f12;
  padding: var(--top) var(--pad) var(--bottom);
  display: grid; gap: var(--gap);
}
body.rows { grid-template: "copy" auto "visual" minmax(0, 1fr) "foot" auto / minmax(0, 1fr); }
body.cols { grid-template: "copy visual" minmax(0, 1fr) "foot visual" auto / minmax(0, 0.92fr) minmax(0, 1fr); column-gap: calc(var(--gap) * 1.7); }
body.banner { grid-template: "copy" auto "visual" minmax(0, 1fr) / minmax(0, 1fr); padding: 44px 48px 48px; gap: 30px; }
.copy { grid-area: copy; display: flex; flex-direction: column; min-width: 0; }
.visual { grid-area: visual; min-width: 0; min-height: 0; position: relative; }
footer { grid-area: foot; display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 10px 28px; }

.brand { display: flex; align-items: center; gap: 0.5em; font-size: var(--brand); font-weight: 700; letter-spacing: -0.01em; }
.brand img { width: 1.9em; height: 1.9em; }
.brand .page { margin-left: auto; font-weight: 600; color: #7f8796; font-variant-numeric: tabular-nums; }
.eyebrow { margin-top: calc(var(--gap) * 1.15); font-size: var(--eyebrow); font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: #ffbc66; }
h1 { margin-top: 0.22em; font-size: var(--h1); font-weight: 820; line-height: 1; letter-spacing: -0.042em; text-wrap: balance; }
.brand + h1 { margin-top: calc(var(--gap) * 1.3); }
h1 em { font-style: normal; color: #ff983c; }
.sub { margin-top: 0.75em; font-size: var(--sub); line-height: 1.36; color: #b3b9c5; text-wrap: pretty; }
.url { font: 600 var(--url) ui-monospace, "SF Mono", Menlo, monospace; color: #ffbc66; }
.facts { display: flex; white-space: nowrap; gap: 0.9em; font-size: var(--facts); font-weight: 600; color: #b3b9c5; }
.facts span + span::before { content: ""; display: inline-block; width: 0.34em; height: 0.34em; margin: 0 0.9em 0.16em 0; border-radius: 50%; background: #2ecc71; }
body.story footer { flex-direction: column; align-items: flex-start; }
body.cols footer { flex-direction: column; align-items: flex-start; }

body.banner .copy { flex-direction: row; align-items: center; gap: 30px; }
body.banner .eyebrow { margin: 0; flex: none; font-size: 30px; letter-spacing: 0.06em; text-transform: none; color: #0d0f12; background: #ff983c; padding: 12px 24px; border-radius: 999px; }
body.banner h1 { margin: 0; font-size: 76px; white-space: nowrap; }

.tile {
  position: relative; min-width: 0; min-height: 0; overflow: hidden;
  border-radius: 26px; border: 1px solid #252b35;
  background: linear-gradient(180deg, #1c2129, #12151a);
}
.tile img { position: absolute; inset: 3%; width: 94%; height: 94%; object-fit: contain; transform: scale(var(--zoom, 1)); }
.tile.labelled img { top: calc(var(--facts) * 2.2); height: calc(98% - var(--facts) * 2.2); }
.tile .label {
  position: absolute; left: 16px; top: 14px; padding: 0.3em 0.75em; border-radius: 999px;
  font-size: var(--facts); font-weight: 650; color: #eceef2;
  background: rgb(13 15 18 / 0.72); border: 1px solid #343c49;
}
.tile.result { border-color: rgb(255 152 60 / 0.55); box-shadow: 0 0 0 1px rgb(255 152 60 / 0.25), 0 30px 80px rgb(255 152 60 / 0.10); }
.tile.result .label { color: #0d0f12; background: #ff983c; border-color: #ff983c; }

.tiles { display: grid; height: 100%; gap: calc(var(--gap) * 0.6); grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); grid-auto-rows: minmax(0, 1fr); }

.eq { display: grid; height: 100%; gap: calc(var(--gap) * 0.6); position: relative; }
.eq.stack { grid-template: "a b" minmax(0, 0.6fr) "r r" minmax(0, 1fr) / minmax(0, 1fr) minmax(0, 1fr); }
.eq.side { grid-template: "a r" minmax(0, 1fr) "b r" minmax(0, 1fr) / minmax(0, 0.55fr) minmax(0, 1fr); }
.eq .a { grid-area: a; } .eq .b { grid-area: b; } .eq .r { grid-area: r; }
.op {
  position: absolute; z-index: 2; transform: translate(-50%, -50%);
  width: 1.5em; height: 1.5em; border-radius: 50%; display: grid; place-items: center;
  font-size: calc(var(--h1) * 0.5); font-weight: 800; line-height: 1; color: #0d0f12;
  background: #ff983c; border: 0.14em solid #0d0f12;
}
.op span { margin-top: -0.12em; }

.wall { display: grid; height: 100%; align-content: center; justify-content: center; gap: 0; }
.wall img { width: 100%; height: 100%; object-fit: contain; }

.code { display: grid; height: 100%; gap: calc(var(--gap) * 0.6); grid-template-rows: auto minmax(0, 1fr); }
.term {
  font: 500 calc(var(--sub) * 0.86) / 1.5 ui-monospace, "SF Mono", Menlo, monospace;
  white-space: pre; overflow: hidden; padding: 1.1em 1.3em; border-radius: 22px;
  background: #0a0c0f; border: 1px solid #252b35; color: #eceef2;
}
.term .prompt { color: #ff983c; font-weight: 700; }
.term .tool { color: #2ecc71; font-weight: 650; }
.term .out { color: #9aa2b1; }

.visual:has(.window) { display: flex; align-items: center; justify-content: center; }
.window {
  flex: none; display: flex; flex-direction: column; overflow: hidden;
  border-radius: 22px; border: 1px solid #343c49; background: #12151a;
  box-shadow: 0 30px 90px rgb(0 0 0 / 0.55);
}
.bar { flex: none; display: flex; align-items: center; gap: 9px; height: 46px; padding: 0 18px; background: #161a20; border-bottom: 1px solid #252b35; }
.bar i { width: 13px; height: 13px; border-radius: 50%; background: #343c49; }
.bar b { margin-left: 14px; font: 500 19px ui-monospace, "SF Mono", Menlo, monospace; color: #7f8796; }
.view { flex: none; position: relative; overflow: hidden; }
.view > img { position: absolute; max-width: none; }
.view svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
.callout {
  position: absolute; transform: translate(-50%, -50%); white-space: nowrap;
  padding: 13px 24px; border-radius: 16px; font-size: 35px; font-weight: 750; letter-spacing: -0.01em;
  color: #0d0f12; background: #ff983c; box-shadow: 0 0 0 5px #0d0f12, 0 14px 40px rgb(0 0 0 / 0.6);
}
`;

// Lays out what CSS alone cannot: the app's window (exactly the crop
// asked for, as large as fits), the callouts on it, the equation's signs
// between its tiles, and the catalogue wall's columns.
const SCRIPT = `
(async () => {
  await Promise.all([...document.images].map((img) => img.decode().catch(() => {})));
  for (const win of document.querySelectorAll(".window")) {
    const view = win.querySelector(".view");
    const img = view.querySelector("img");
    const crop = JSON.parse(view.dataset.crop);
    const area = win.parentElement;
    const chrome = win.querySelector(".bar").offsetHeight + 2;
    const s = Math.min((area.clientWidth - 2) / crop.w, (area.clientHeight - chrome) / crop.h);
    Object.assign(view.style, { width: Math.round(crop.w * s) + "px", height: Math.round(crop.h * s) + "px" });
    Object.assign(img.style, { width: 1120 * s + "px", height: 750 * s + "px", left: -crop.x * s + "px", top: -crop.y * s + "px" });
    const svg = view.querySelector("svg");
    for (const label of view.querySelectorAll(".callout")) {
      const at = (name, from) => (Number(label.dataset[name]) - from) * s;
      const [x, y, lx, ly] = [at("x", crop.x), at("y", crop.y), at("lx", crop.x), at("ly", crop.y)];
      Object.assign(label.style, { left: lx + "px", top: ly + "px" });
      svg.insertAdjacentHTML("beforeend",
        '<line x1="' + lx + '" y1="' + ly + '" x2="' + x + '" y2="' + y + '" stroke="#0d0f12" stroke-width="13" stroke-linecap="round"/>' +
        '<line x1="' + lx + '" y1="' + ly + '" x2="' + x + '" y2="' + y + '" stroke="#ff983c" stroke-width="5" stroke-linecap="round"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="13" fill="#ff983c" stroke="#0d0f12" stroke-width="5"/>');
    }
  }
  for (const eq of document.querySelectorAll(".eq")) {
    const o = eq.getBoundingClientRect();
    if (!eq.querySelector(".plus")) continue;
    const box = (name) => eq.querySelector(name).getBoundingClientRect();
    const [a, b, r] = [box(".a"), box(".b"), box(".r")];
    const put = (name, x, y) => Object.assign(eq.querySelector(name).style, { left: x - o.left + "px", top: y - o.top + "px" });
    put(".plus", (a.left + a.right + b.left + b.right) / 4, (a.top + a.bottom + b.top + b.bottom) / 4);
    if (eq.classList.contains("stack")) put(".equals", (r.left + r.right) / 2, (Math.max(a.bottom, b.bottom) + r.top) / 2);
    else put(".equals", (Math.max(a.right, b.right) + r.left) / 2, (r.top + r.bottom) / 2);
  }
  for (const wall of document.querySelectorAll(".wall")) {
    const n = wall.children.length;
    const [w, h] = [wall.clientWidth, wall.clientHeight];
    let best = { width: 0, cols: 1 };
    for (let cols = 1; cols <= n; cols++) {
      const width = Math.min(w / cols, (h / Math.ceil(n / cols)) * (4 / 3));
      if (width > best.width) best = { width, cols };
    }
    wall.style.gridTemplateColumns = "repeat(" + best.cols + ", " + Math.floor(best.width) + "px)";
    wall.style.gridAutoRows = Math.floor(best.width * 0.75) + "px";
  }
  window.ready = true;
})();
`;

function tile(entry, sources, cls = "") {
  const label = entry.label ? `<span class="label">${esc(entry.label)}</span>` : "";
  return `<div class="tile ${cls} ${entry.label ? "labelled" : ""}"><img src="${picture(entry.img, sources)}" alt="" />${label}</div>`;
}

function visual(card, format, sources) {
  const v = card.visual;
  if (v.kind === "equation") {
    // Side by side where the space is wider than tall, stacked otherwise.
    const arrangement = format === "square" ? "side" : "stack";
    return `<div class="eq ${arrangement}">${tile(v.a, sources, "a")}${tile(v.b, sources, "b")}${tile(v.result, sources, "r result")}
      <span class="op plus"><span>+</span></span><span class="op equals"><span>=</span></span></div>`;
  }
  if (v.kind === "trio") {
    const arrangement = format === "square" ? "side" : "stack";
    return `<div class="eq ${arrangement}">${tile(v.small[0], sources, "a")}${tile(v.small[1], sources, "b")}${tile(v.big, sources, "r")}</div>`;
  }
  if (v.kind === "tiles") {
    return `<div class="tiles" style="--cols: ${v.cols?.[format] ?? 2}">${v.tiles.map((t) => tile(t, sources)).join("")}</div>`;
  }
  if (v.kind === "wall") {
    return `<div class="wall">${sources.catalogue.pictures.map((file) => `<img src="${url(path.join(sources.gallery, file))}" alt="" />`).join("")}</div>`;
  }
  if (v.kind === "code") {
    const lines = v.lines.map(([cls, text]) => `<span class="${cls}">${esc(text)}</span>`).join("");
    return `<div class="code"><pre class="term">${lines}</pre>${tile(v.tile, sources)}</div>`;
  }
  if (v.kind === "shot") {
    const callouts = (v.callouts ?? [])
      .map(
        (c) =>
          `<span class="callout" data-x="${c.x}" data-y="${c.y}" data-lx="${c.lx}" data-ly="${c.ly}">${esc(c.text)}</span>`,
      )
      .join("");
    return `<div class="window"><div class="bar"><i></i><i></i><i></i><b>${SITE}/app</b></div>
      <div class="view" data-crop='${JSON.stringify(v.crop[format] ?? v.crop)}'><img src="${frame(v.scene, v.frame, sources)}" alt="" /><svg></svg>${callouts}</div></div>`;
  }
  throw new Error(`no such visual: ${v.kind}`);
}

/**
 * One card in one format, as a page.
 * @param {any} card
 * @param {keyof typeof FORMATS} format
 * @param {Sources} sources
 */
export function cardPage(card, format, sources) {
  const { width, height } = FORMATS[format];
  const layout = card.layout ?? FORMATS[format].layout;
  const vars = { ...VARS[format], ...card.vars };
  const style = [
    `--w: ${width}px`,
    `--h: ${height}px`,
    ...Object.entries(vars).map(([k, v]) => `--${k}: ${k === "zoom" ? v : `${v}px`}`),
  ];
  const banner = layout === "banner";
  const facts = (card.facts ?? FACTS).map((fact) => `<span>${esc(fact)}</span>`).join("");
  return `<!doctype html><html><head><meta charset="utf-8" /><style>${CSS}</style></head>
<body class="${layout} ${format}" style="${style.join("; ")}">
  <div class="copy">
    ${banner ? "" : `<div class="brand"><img src="${url(sources.icon)}" alt="" />Connector Foundry${card.page ? `<span class="page">${card.page}</span>` : ""}</div>`}
    ${card.eyebrow ? `<div class="eyebrow">${esc(card.eyebrow)}</div>` : ""}
    <h1>${card.title}</h1>
    ${card.text ? `<p class="sub">${esc(card.text)}</p>` : ""}
  </div>
  <div class="visual">${visual(card, format, sources)}</div>
  ${banner ? "" : `<footer>${card.link ? `<span class="url">${esc(card.link)}</span>` : ""}<span class="facts">${facts}</span></footer>`}
  <script>${SCRIPT}</script>
</body></html>`;
}

// The GIF's frame: Printables' 4:3, the caption in a strip over the app's
// 3:2 frame. build.mjs sets the frame's picture and the pointer's place
// for each frame in turn (window.show).
export const GIF_SIZE = { width: 960, height: 720 };

/** @param {(typeof GIF_SCENES)[number]} scene @param {Sources} sources */
export function gifPage(scene, sources) {
  return `<!doctype html><html><head><meta charset="utf-8" /><style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: ${GIF_SIZE.width}px; height: ${GIF_SIZE.height}px; overflow: hidden; background: #0d0f12; color: #eceef2;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  header { height: 77px; display: flex; align-items: center; gap: 16px; padding: 0 22px; border-bottom: 1px solid #252b35; }
  header img { width: 40px; height: 40px; }
  header b { font-size: 34px; font-weight: 820; letter-spacing: -0.035em; }
  header b em { font-style: normal; color: #ff983c; }
  header span { font-size: 22px; color: #b3b9c5; }
  header i { margin-left: auto; font-style: normal; font-size: 19px; font-weight: 700; color: #0d0f12; background: #ff983c; padding: 6px 16px; border-radius: 999px; }
  .stage { position: relative; width: 960px; height: 643px; overflow: hidden; }
  .stage > img { position: absolute; left: 0; top: 0; width: 960px; height: 643px; }
  #pointer { position: absolute; width: 26px; height: 26px; margin: -3px 0 0 -3px; filter: drop-shadow(0 2px 3px rgb(0 0 0 / 0.6)); }
  #press { position: absolute; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%; border: 3px solid #ffbc66; opacity: 0; }
</style></head><body>
  <header><img src="${url(sources.icon)}" alt="" /><b>${esc(scene.title.replace(/ it\.$/, ""))} <em>it.</em></b><span>${esc(scene.text)}</span><i>${esc(scene.tab)}</i></header>
  <div class="stage"><img id="shot" alt="" /><div id="press"></div>
    <svg id="pointer" viewBox="0 0 24 24"><path d="M3 2l7.5 19 2.6-7.9L21 10.500z" fill="#fff" stroke="#0d0f12" stroke-width="1.6" stroke-linejoin="round"/></svg>
  </div>
  <script>
    const [shot, pointer, press] = ["shot", "pointer", "press"].map((id) => document.getElementById(id));
    // Footage is 1120 px wide; the stage is 960.
    const k = 960 / 1120;
    window.show = async (src, at) => {
      shot.src = src;
      await shot.decode();
      for (const el of [pointer, press]) Object.assign(el.style, { left: at.x * k + "px", top: at.y * k + "px" });
      press.style.opacity = at.down ? 1 : 0;
    };
  </script>
</body></html>`;
}
