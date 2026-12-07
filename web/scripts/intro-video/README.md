# The intro video

These scripts make the intro video's four cuts from this checkout: they build the site, film its
landing page and its app, write the soundtrack and encode the files. Only the scripts are in the
repository. Everything they write goes to `out/intro-video/` at the repository's root, which git
ignores, and can be deleted and made again.

`PLAN.md` is the storyboard: what is on screen and in the music at every bar, for every cut.

## Building

From `web/`:

```bash
node scripts/intro-video/build.mjs                    # all four cuts
node scripts/intro-video/build.mjs short vertical     # only the cuts named
node scripts/intro-video/build.mjs long --from=frames # keep the footage, redo the rest
```

| Cut | File in `out/intro-video/` | Frame | Length |
| --- | --- | --- | --- |
| `short` | `intro-short.mp4`, `.jpg` | 1920×1080 | 22.0 s, 120 BPM |
| `vertical` | `intro-vertical.mp4`, `.jpg` | 1080×1920 | 22.0 s |
| `long` | `intro-long.mp4`, `.jpg` | 1920×1080 | 29.87 s, 112.5 BPM |
| `long-vertical` | `intro-long-vertical.mp4`, `.jpg` | 1080×1920 | 29.87 s |

The `.jpg` is the cut's poster, and also its first frame.

The steps, in order, each a script that also runs on its own (its header says how):

| Step (`--from=`) | Script | Writes |
| --- | --- | --- |
| `site` | `sync-scad.mjs`, then `vite build` | `site/`: this checkout's website, which the next steps film |
| `footage` | `capture-hero.mjs`, `capture-app.mjs` | `footage/`: one screenshot per video frame of the landing page's hero and of the app's three tabs, and where the pointer was |
| `audio` | `audio.py` | `audio.wav`, `audio-long.wav` and their stems |
| `frames` | `render.mjs` shooting `compositor/` | `frames*/`: every frame of every cut, as it is in the video |
| `encode` | ffmpeg, from `build.mjs` | the `.mp4` and `.jpg` files |

## What it needs

- The web folder set up as for any build: `npm ci`, the `vendor/` submodules, and Playwright's
  Chromium (`npx playwright install chromium`).
- `ffmpeg` and `ffprobe` on `PATH`, with libx264 and AAC.
- Python with numpy and scipy for the soundtrack. The repository's `.venv` has both and is used
  when it exists; `python3` otherwise.
- A GPU. The footage is of WebGL views, and the scripts have only been run on a Mac (Apple
  silicon, Chromium on ANGLE's Metal backend).
- About 17 minutes for all four cuts on an Apple M2, and 1.7 GB in
  `out/intro-video/`, nearly all of it footage and frames. The two Holes captures take two and
  a half minutes each (they sweep the pointer over the view to find the corners); rendering a
  cut's frames takes a minute and a half to two.

## Putting a cut on the site

The site serves the videos from `web/site-only/video/` (`web/README.md`, "The website"). Copy the
`.mp4` and its `.jpg` there, and give the file its row in `web/src/site/introVideos.js`, or
update the row's `bytes`: `tests/unit/intro-videos.test.js` holds each row to its file's size and
its poster to the video's frame. Only the two 22 s cuts are published today.

## When the app or the landing page changes

A rebuild films the site as it is now, so the video follows the catalogue (the reveal's "77 parts
across 23 systems" is read from the built page) and the interface. What it leans on:

- **The takes find things by what they are called.** `capture-app.mjs` clicks "Download STL",
  the `Width (gx)` handle, the Bench's green slot marker (found by its colour in a screenshot)
  and the Holes tab's corner snaps (found by sweeping the pointer until the hint says so), and
  types "magsafe", "gopro" and "bin base" into the part pickers. A take that cannot find its
  target stops with an error. One that finds something else films it: look at the result.
- **The hero is restyled for the frame.** `capture-hero.mjs` hides the header and sets type sizes
  over the page's own classes (`.hero-title`, `.hero-actions`, `.hero-facts`), and replays the
  pairs through the pager's buttons.
- **The timing is in frames, in four places.** A beat is 15 frames (16 in the slower cut) in
  `capture-hero.mjs`, `capture-app.mjs`, `compositor/video.js` and `audio.py`, and `build.mjs`
  knows each cut's length. Every action in a take, every camera move and every sound is placed
  on that grid, so a change of tempo or of a scene's length is a change to all of them.

## Checking a build

`build.mjs` stops if a cut does not have exactly its number of frames, before and after
encoding. The rest is looking and measuring:

```bash
node scripts/intro-video/render.mjs --long 48 130 300 500 700 890
```

writes those frames of a cut to `out/intro-video/stills/`, for a look at every scene and at the
frames around a cut without rendering all of it.

```bash
ffmpeg -hide_banner -nostats -i ../out/intro-video/intro-short.mp4 -af ebur128=peak=true -f null -
```

prints the loudness: about −14.6 LUFS integrated, with a true peak under −1 dBFS.

Two builds of the same checkout are not the same bytes. The soundtrack is: its noise is seeded,
and a rebuild's `.wav` files are identical. The pictures are close but not equal, since the 3D
views are drawn by the GPU and the takes wait on real renders. And the footage follows the app:
the first rebuild from these scripts, a day after the published cuts were made, matched them at
an SSIM of 0.985 to 0.993 over a whole cut, with the Library scene alone lower (0.93 to 0.96),
because the Library had started to show three lines of a part's note where it had shown all of
it, and everything under the note sat 15 px higher.
