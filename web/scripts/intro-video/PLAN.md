# The intro video: plan

What the video says and when, for all four cuts. The scripts next to this file follow it
(`README.md` says how to run them); a change to the story starts here.

## The answers

- **What is it?** Printable, parametric mounting parts for Gridfinity, openGrid, Skådis, GoPro and
  twenty more systems, built on one slot convention so any part attaches to any other.
- **Who is it for?** People with a 3D printer and a drawer, wall or camera rig to organise. It gives
  them the adapter nobody sells: size it, combine it, drill it, download the STL.
- **What sets it apart?** It crosses systems. Most generators stay inside one standard.
- **Most impressive claim:** "Connect any mounting system to any other", backed by 77 parts across
  23 systems (the built landing page's own figures, read from it at render time: a rebuild shows
  the catalogue's counts as they are then).
- **Visual hook:** the landing page's 3D hero. A GoPro buckle drops onto a Gridfinity base and
  seats with a green flash while the headline names the pair.
- **Real flow to show:** the app's three tabs, each doing its job. Library: drag a handle, the bin
  grows by a Gridfinity cell. Bench: click a green slot marker, attach a GoPro buckle to a MagSafe
  mount. Holes: click a face, the part comes back drilled.
- **Tone:** `default` (punchy, clean), leaning on the site's own dark charcoal and molten orange.
- **Share caption:** "Connect Gridfinity to GoPro. Or anything to anything. 77 printable parts,
  23 mounting systems, one slot convention. Free, open source, runs in your browser."

## Angle

Angle: *the adapter you could never buy is three clicks away*. The headline is the product's own:
"Connect Gridfinity to GoPro." Then the proof, in the real app, to the lede's own rhythm: "Size it,
combine it, drill it and download the STL, right in your browser."

## Identity

Taken from `web/src/site/site.css` and reused, not redrawn: background `#0d0f12`, text `#eceef2`,
orange `#ff983c` (hi `#ffbc66`, lo `#ee6b27`), metal `#e5edf0`, slot-marker green `#2ecc71`, the
system font stack and `ui-monospace` for part ids. The hook and the outro are the real landing page
(built from this checkout) with the navigation and the long paragraph hidden; the three highlights
are frames of the real app, driven through its real UI. Captions use the landing page's own
`hero-title` and `tab-pill` styles from its built stylesheet.

No personal data appears: the app shows parts and dimensions only. Bench and file names are the
app's own defaults ("magsafe-mount_gopro-double"). The GoPro buckles appear under their new
names, `gopro/double` and `gopro/triple`, in every cut.

## Music

120 BPM, 4/4, D minor, 30 fps: a beat is exactly 15 frames, a bar 60. Eleven bars, 22 s. Every
cut is on a bar line; every landing, click and release is on a beat. Sound effects (seat click,
UI ticks, drill ticks) are tuned to D and share the music's reverb.

## Storyboard (22 s, 660 frames)

| # | Bars | Time | Scene | On screen | Sound |
|---|------|------|-------|-----------|-------|
| 1 | 1–2 | 0–4 s | **Hook**: the landing hero | "Connect Gridfinity to GoPro." The buckle lands on beat 3 (1.0 s). Bar 2: the headline turns to "Connect Honeycomb Wall to openGrid.", second pair lands at 3.0 s. | Pad and pulse only; a seat click on each landing |
| 2 | 3 | 4–6 s | **Reveal** | "77 parts across 23 systems" over rows of the page's system pills sliding past | Riser into the drop |
| 3 | 4–5 | 6–10 s | **Size it.** (Library) | Cursor grabs the bin's width handle (6.5 s) and drags; ghost box and "cells" label follow, release at 8.0 s, the bin re-renders three cells wide at 8.25 s, Download STL is pressed at 9.0 s | Full groove; tick on grab and release, chord on render, tick on download |
| 4 | 6–7 | 10–14 s | **Combine it.** (Bench) | Click the green slot marker on a MagSafe mount (10.5 s), type "gopro" (10.75–11.25 s), Enter (11.5 s), the buckle appears on the disc at 12.0 s, then the view orbits it | Tick on click, type ticks, seat click on attach |
| 5 | 8–9 | 14–18 s | **Drill it.** (Holes) | Four clicks on the bin base's corner snaps, one per beat at 14.5, 15.0, 15.5 and 16.0 s; an M5 socket-cap hole appears under each; helpers hide at 16.5 s and the view orbits the drilled part | Drill tick per click, up the D minor chord; chime on the clean part |
| 6 | 10–11 | 18–22 s | **Outro**: the landing hero again | "Your next mount is a few clicks away." connectorfoundry.org, "Free and open source · No account, nothing uploaded · Web, macOS and Windows", a third pair landing at 19.0 s | Final chord at 18.0 s, ring out |

Transitions: hard cuts on the bar line. The outgoing scene dips to the background over its last
three frames and the new scene brings itself in, so two layouts never overlap. The brand lockup
(icon and "Connector Foundry") stays top left throughout.

Poster: the headline settled and the buckle seated, frame 45 (1.5 s) of the first pace and
frame 48 (1.6 s) of the slower one. Each video has its own `.jpg`, which also replaces its frame 0.

The app footage is the real UI driven through real clicks and keys. The OpenSCAD renders are real
too, but each is held and released on its beat, so the wait for a render is compressed.

## The four cuts

One story, two paces, two frames. The words, the scenes and their order are the same in all four.

| File | Frame | Pace | Length |
|------|-------|------|--------|
| `intro-short.mp4` | 1920×1080 | 120 BPM, two bars a highlight | 22.0 s, 660 frames |
| `intro-vertical.mp4` | 1080×1920 | the same | 22.0 s, 660 frames |
| `intro-long.mp4` | 1920×1080 | 112.5 BPM, three bars a highlight | 29.9 s, 896 frames |
| `intro-long-vertical.mp4` | 1080×1920 | the same | 29.9 s, 896 frames |

**The slower cut.** A beat is 16 frames and a bar 2.13 s. The hook and the outro are still two
bars each (4.27 s) and the reveal one (2.13 s); each highlight gets a third bar (6.4 s), so the
caption lands before anything moves and the result is held, turned and looked at. (Its first
version ran at 100 BPM, 33.6 s, and felt a little slow. The slower cut's takes are still written
in that tempo's frame numbers, an 18-frame beat, and scaled to the beat in use.)

| # | Bars | Time | Scene | What happens, and when |
|---|------|------|-------|------------------------|
| 1 | 1–2 | 0–4.27 s | Hook | First pair lands at 1.07 s, the headline turns at 2.13 s, second pair lands at 3.2 s |
| 2 | 3 | 4.27–6.4 s | Reveal | "77 parts across 23 systems" |
| 3 | 4–6 | 6.4–12.8 s | Size it. | Grab at 7.47 s, release at 9.6 s, three cells wide at 9.87 s, the view turns at 10.13 s, Download STL at 11.73 s |
| 4 | 7–9 | 12.8–19.2 s | Combine it. | Marker at 13.87 s, "gopro" typed at 14.4–14.93 s, Enter at 15.47 s, attached at 16.0 s, the view turns from 17.07 s |
| 5 | 10–12 | 19.2–25.6 s | Drill it. | Holes at 20.27, 20.8, 21.33 and 21.87 s, helpers hidden at 22.4 s, the view turns from 22.93 s |
| 6 | 13–14 | 25.6–29.87 s | Outro | Final chord at 25.6 s, the pair lands at 26.67 s |

Its music is the same piece at 112.5 BPM, with a three-bar phrase for each highlight (D minor,
B flat, C; D minor, F, C; B flat, C, C) and two soft claps handing each phrase to the next.

**The vertical frame.** The hook and the outro are the landing page in its own one-column layout
(what it does under 980 px): the headline above, the parts below. In the highlights the caption
sits on one line ("Size it.") over a 1000×900 card, and the camera goes to the 3D view alone.
Everything meant to be read is between y 250 and y 1536, clear of what Reels and Shorts draw over
a video; only the parts and the card's lower edge go below that.

## How it is built

`build.mjs` runs these in order, into `out/intro-video/` at the repository's root:

1. `site/`: a fresh `vite build` of this checkout.
2. `capture-hero.mjs`, `capture-app.mjs` (`--long` for the slower cut, `--v` for the vertical
   hero): Playwright drives the real page and the real app under a paused clock, one screenshot
   per video frame, CSS transitions scrubbed to the same clock so every frame is a function of
   time.
3. `audio.py` (`long` for the slower cut): the soundtrack, synthesised on the beat grid.
4. `compositor/`: a page (the built landing stylesheet plus captions, cursor and camera) rendered
   frame by frame by `render.mjs` (`--long`, `--v`).
5. ffmpeg: frames and audio to the four `.mp4` files (H.264, 30 fps; AAC at −14.6 LUFS at both
   paces, true peak under −1 dBFS).

## Share copy

> Connect Gridfinity to GoPro. Or Honeycomb Wall to openGrid. Connector Foundry is 77 printable,
> parametric parts across 23 mounting systems, all on one slot convention, so any part attaches
> to any other.
>
> Size it, combine it, drill it and download the STL, right in your browser. Free and open
> source, no account: connectorfoundry.org
