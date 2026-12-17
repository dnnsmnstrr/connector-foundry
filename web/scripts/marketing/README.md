# The marketing kit

These scripts draw the pictures to post and share: one card per audience at each platform's
size, a five-picture carousel, and a set for Printables' gallery with annotated screenshots and
a GIF. Only the scripts are in the repository. Everything they write goes to `out/marketing/` at
the repository's root, which git ignores, and can be deleted and made again.

The link preview (`../social-card.mjs`) and the intro video (`../intro-video/`) are separate:
those are committed or deployed, and this kit is neither.

## Building

From `web/`:

```bash
npm run sync-scad && node scripts/marketing/build.mjs   # everything
node scripts/marketing/build.mjs gridfinity camera      # only the cards whose id contains a word
node scripts/marketing/build.mjs carousel- --no-gif     # the carousel alone
node scripts/marketing/build.mjs printables-            # the Printables set
node scripts/marketing/build.mjs --force                # render the parts' pictures again too
node scripts/marketing/build.mjs --out ~/Desktop/kit    # somewhere else than out/marketing/
```

| Folder in `out/marketing/` | Size | For |
| --- | --- | --- |
| `social/square/` | 1080×1080 | Instagram, Facebook, LinkedIn and Mastodon feeds |
| `social/wide/` | 1600×900 | X, Bluesky, Mastodon, LinkedIn, Reddit, Discord |
| `stories/` | 1080×1920 | stories; the top 215 px and bottom 240 px stay clear of the app's own controls |
| `carousel/`, `carousel/stories/` | 1080×1350, 1080×1920 | one swipe-through post of five pictures, and the same five as stories |
| `printables/` | 1600×1200 | Printables' gallery, whose picture box and thumbnails are 4:3 |
| `renders/` | 1280×960 | the parts' pictures the cards use, on a transparent background |

`printables/` also gets `05-how-it-works.gif` (960×720, 15 frames a second), a 640 px copy of it
and the same loop as an `.mp4`.

## What it needs

- The catalogue and the bundled sources in `public/` (`npm run sync-scad`), and Playwright's
  Chromium or Google Chrome, as the gallery's pictures do (`../gallery-renders.mjs`).
- The intro video's footage of the app in `out/intro-video/footage/`: the screenshots and the GIF
  are frames of it. `node scripts/intro-video/build.mjs short` films it; that folder's
  `README.md` says what filming needs. `build.mjs` here stops with a message when there is none.
- ffmpeg on `PATH`, for the GIF (`--no-gif` does without).

## Where things are

- `cards.mjs`: every card's words, who it is for, its picture and the page a browser
  photographs. `cards()` is the set drawn in the three social sizes, `carousel()` the
  swipe-through, `printables()` the Printables set, `GIF_SCENES` the GIF's captions. The figures
  a card states (parts, systems) are read from the catalogue when it is built.
- `renders.mjs`: `SHOTS`, the pictures the gallery does not have: a part at other parameters than
  its defaults, and a preset's parts fused. They are photographed in the gallery's studio at
  twice its size and kept; `--force` renders them again after a part or the studio changed.
- `build.mjs`: shoots each card at each of its sizes and makes the GIF.

## Changing a card

A card's `visual` is one of six kinds: `equation` (two parts and what they make), `trio`,
`tiles`, `wall` (every part in the gallery), `code` (a terminal and a part) and `shot` (the app,
in a window).

A `shot` names a take of the footage (`library`, `bench`, `holes`), a frame of it and the part of
that frame to show, in the footage's own pixels (1120×750). The window is sized to exactly that
crop, so nothing of the interface is cut through unless the crop cuts it. A crop can differ per
format. `callouts` are notes on the screenshot: `x`, `y` is what the note points at and `lx`,
`ly` the middle of its label, in the same pixels.

The frames, crops and callouts were chosen by eye on the footage as it was filmed. After the
footage is filmed again from a changed app, look at every `shot` card before posting it: a
button that moved is a callout pointing at nothing.

`tests/unit/marketing-cards.test.js` holds the cards to the catalogue: every picture a card
names exists or is one of `SHOTS`, every short link printed on a card opens a part or a preset,
and every crop and callout is inside the frame.

## Before posting

- "One printable part" on a card means the two parts fused, as the preset's short link opens
  them. Say so when a caption could be read as one of the systems' own parts.
- The cards name other people's systems (Gridfinity, MagSafe, GoPro and the rest) to say what a
  part fits. `docs/LEGAL.md` has how the project uses those names; a caption follows it too.
