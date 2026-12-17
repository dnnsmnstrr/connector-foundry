# Getting started

From opening the app to a part on your print bed: the three tabs, and how to save and share what you make. Back to the [README](../README.md).

Connector Foundry is a catalogue of printable mounting parts — Gridfinity bins and baseplates,
openGrid snaps, Skådis pegs, Honeycomb Storage Wall inserts, MOLLE panels, GoPro buckles, Arca
plates, tripod sockets, MagSafe mounts, Flic button holders, 2020 extrusion fittings and more — written as parametric
OpenSCAD. Every part follows the same slot convention, so any of them can be attached to any other:
a GoPro buckle on a Gridfinity base, an openConnect head on a Honeycomb Storage Wall insert. You set
the sizes, check the part in 3D and download an STL for your slicer.

## Open the app

The web app runs at
[connectorfoundry.org/app/](https://connectorfoundry.org/app/) in
any current browser, on a computer, a tablet or a phone (Safari or iOS 15.4, Chrome 93, Firefox 114,
Samsung Internet 17, or newer). There is nothing to install and no account to make. Parts render on
your own device, with OpenSCAD compiled to WebAssembly, and nothing you make is uploaded anywhere.
The first render of a visit takes a few seconds longer while the engine loads; after that most parts
render in a second or two on a computer, a few seconds on a phone.

On a phone or tablet the 3D view comes first. The part list (and on the Bench and Holes tabs,
everything that is in the sidebar on a computer) is a drawer at the bottom of the screen: tap its
handle to open it, or drag the handle to pull it up or push it down (**Find a part** opens it at its
search). The part's settings are in the drawer too, on a **Parameters** tab beside the **Parts**
list; the tabs show on the closed drawer, and tapping one opens the drawer on it. Drag with one finger to turn the view, pinch to zoom, and tap a handle
to type a size.

**Skip the front page.** Once you know your way around, turn on Settings → **Open the app
directly**: opening connectorfoundry.org then goes straight to the app in that browser. A link to
the front page from a guide still shows it, as does adding `?home` to its address.

**Install it like an app.** Settings → **Install the app** (or the command palette's) adds it to
your home screen: on Android, Chrome asks to install it; on an iPhone or iPad, tap **Share** and
**Add to Home Screen**. It then opens from its own icon, full screen, and once it has rendered a
part it opens again without a connection. It keeps itself up to date: when a new version is out,
**Reload to update** (**Update** on a phone) appears at the top, and the next time you open it
fresh it is there anyway. Installed on a computer or an Android phone, it is also offered when you
open or share an STL, STEP or 3MF file: [Open a file with the app](INTEROP.md#open-a-file-with-the-app).

Want it in a window of its own, or offline? The [desktop app](DESKTOP.md) is the same app for macOS
and Windows. To render parts from scripts, there is a [command line](CLI.md).

The app has three tabs, at the top of the window (or the keys `1`, `2` and `3`):

| Tab | For |
| --- | --- |
| **Library** | One part on its own: pick it, set its parameters, download it. |
| **Bench** | Several parts as one: attach parts to a base part's slots, with a joint each. |
| **Holes** | Screw holes, connector slots and cutouts in a part, in a model of your own, or in the bench. |

## Print your first part

1. **Pick a part.** The Library lists every part by system on the left; type in **Search parts…**
   to narrow it down. If you are not sure where to start, try **Gridfinity → Bin**. The part renders
   with its catalogue defaults, and the line under its name says how to print it: which side goes
   on the bed, and whether it needs supports. The search also finds **presets**, listed above the
   parts: a part with a setting already made, under the name people know it by. `lite` finds the
   **openGrid Lite snap** and **board**, which are the Snap and the Board with **Variant** on lite.
2. **Set its size.** Change a parameter in the sidebar and the part renders again. A dot marks a
   value you changed, and the ↺ beside it puts that one back; **Reset all** puts every
   one back. Most parts can also be resized in the 3D view: drag one of the small square handles, as in
   TinkerCAD. An outline shows the new size before you let go, with a label such as
   "W 126 mm · 3 cells", and the part renders once you do. Parts on a grid grow in the grid's own
   steps — a Gridfinity unit is 42 mm. To type an exact size instead, click a handle.
3. **Check the outside dimensions** under the part's name: width, height and depth in millimetres, as
   rendered.
4. **Download STL** (under the 3D view) and open the file in your slicer, or upload it to EasyPrint
   to print it from a phone (below). In the [desktop app](DESKTOP.md), **Open in slicer** opens the
   model directly in your slicer without saving a file first; in a browser, **Download 3MF** (on the
   Bench, Holes and in Cmd/Ctrl+K) saves a compact `.3mf` with millimetre units and part names (all
   bodies in one file on the Bench). The branded **Print with EasyPrint** button sits below
   **Download STL** in the Export section. With
   [Layerling](https://layerling.com/), **Copy for Layerling** skips the file and pastes the part in
   directly; in the desktop app, **Send to SolidCraft** does the same for a design open in
   [SolidCraft](https://solidcraft.io/).

Each part says how far to trust it. **exact** parts come from the standard's reference
implementation or its published specification, and are checked against someone else's model of the
same standard (see [Accuracy checks](ACCURACY.md)). **parametric** parts are a good starting point:
measure your hardware — the webbing on your bag, the slot in your rail — and print a test piece first.

## Print from a phone with EasyPrint

Prusa's [EasyPrint](https://www.printables.com/slice) slices a model in the cloud and sends it to a
printer on Prusa Connect. **Print…** uploads the generated model directly when its render is ready,
and opens EasyPrint immediately. Library parts and Holes upload as STL; the Bench uploads every
body together as a 3MF. Sign in with a Prusa Account if prompted, choose a printer and press
**Print**. **Download STL** remains available separately.

The desktop app and iOS and Android apps open EasyPrint directly; use the separate download action to
save a model, then choose **Models → Add… → Upload model** there.

The part was set up on your computer and the printer is next to your phone? On the Bench, **Send this
bench to another device** (in the command palette) shares the bench's link, or copies it: open it on the
phone and print from there.

## Fit it to your printer

Two settings change every part, under **⚙ Settings** at the top right (or the `s` key):

- **Fit clearance** is the gap left where two printed parts slide or snap together, 0.15 mm by
  default. If snaps are too tight on your printer, raise it a little; if they rattle, lower it.
- **Circle detail** is how finely curves are faceted: **Draft** renders faster, **Fine** gives rounder
  holes.
- **Grid sizes** changes the Gridfinity cell size and MOD-GRID hole spacing for a printer or a
  nonstandard grid. The same values affect part previews, Bench attachments and the Holes tab.

In the [desktop app](DESKTOP.md), **Default slicer** in the same section picks the program **Open in
slicer** starts, from the slicers installed on your computer.

To keep your own values for one part — "my Gridfinity bins always have magnet holes" — set them and
click **Save as my default**. [User overrides](OVERRIDES.md) has the details. Settings can hide the
systems you never print from the part lists, and **Export settings…** saves all of this to a file, to
move it to another browser or to the desktop app.

## Combine parts on the Bench

The Bench builds one part out of several:

1. **Choose a base part** (or **Open in Bench** from the Library, which brings its parameters along).
2. **Click a green slot marker** on it. A picker opens over the scene: pick the part to attach, and the
   joint beside the search — **Fused** into one piece, **Bolted** with heat-set inserts,
   **Snap-fit**, **Pinned** or **Screwed**. [Joints](JOINTS.md) explains each one.
3. **Adjust the attached part** in the sidebar: its own parameters, an offset, a shift across the slot,
   a rotation. Click it in the scene to turn it in 90° steps, move it to another slot (`M`), or delete
   it.
4. **Export.** Every printable body of the bench gets its own **STL** button: a fused bench is one
   body, a bolted one is two halves you print separately and bolt together.

A bench can start from a model of your own, too: **Import STL / STEP / 3MF…**, or drop the file on
the empty Bench. The [Bench guide](BENCH.md) covers resizing the base part, cropping, presets and
importing.

## Drill holes into anything

The Holes tab takes a part from the catalogue, a model of your own or the bench as it stands, and
cuts into it. Click a face and a hole snaps to the useful places on it: the middle, the middle of
each quarter, a point set in from each corner, the middle of a hole already there, and the guide
lines between them. Pick what to cut from the presets: socket cap screws from M2 to M6, countersunk and
button heads, heat-set insert bores, nut traps, wood screws, magnet and bearing pockets, and the
slots that take openConnect, MultiConnect, Skådis and MOLLE hardware. Select a hole to move it, or
drag a cutout's handles to resize it. The [Holes guide](HOLES.md) lists every preset.

For custom Gridfinity storage, start Holes from **Gridfinity → Bin** with `filled` on: a bin that is
solid up to its stacking lip, ready for pockets shaped like your tools.

## Find anything with Cmd/Ctrl+K

**Cmd+K** on a Mac, **Ctrl+K** elsewhere, or the magnifier (Search) button at the top right on a
phone or tablet, opens the command palette: type a few letters to switch
tabs, find a part or a preset (`lite snap`, `magsafe gopro`), pick a hole type, attach, export,
undo, change a setting or open a guide like this one (`holes guide`). The first letters of words work too — `oib` is **Open in Bench**. Press
`?` for every keyboard shortcut and the mouse and trackpad controls. A few worth knowing: `1`, `2`
and `3` switch tabs, `D` downloads the model, `F` fits the view, and **Cmd/Ctrl+Z** undoes in every
tab.

## Let an AI agent use it

The app tells an AI agent what it can do: the command palette's commands, the parts catalogue with
each part's parameters, opening a part in any tab, attaching parts on the Bench, drilling holes in
the Holes tab, what each tab shows, and loading a whole bench. Ask the agent for "a 3 by 2
Gridfinity bin with magnets", "attach a flat plate to this board's corner slot" or "four M3 holes
in the corners of this plate" and it works the app as you would. Opening a part over your bench
or holes asks you first, and anything the agent does to a bench or to holes can be undone with
**Cmd/Ctrl+Z**.

**Settings → AI agents** shows whether your browser hands the app's tools to its own agent
([WebMCP](https://developer.chrome.com/docs/ai/webmcp); in Chrome 150 and newer, behind
`chrome://flags/#enable-webmcp-testing`), and copies the setup that lets a coding agent such as
Claude Code, Codex or Cursor reach them through a Chrome of its own. In the
[desktop app](DESKTOP.md#let-coding-agents-use-it) the same section connects a coding agent to the
open window. [AI agents](AI_AGENTS.md) has all three ways in, step by step.

## Save and share

- **The address bar is a link to your bench.** The app keeps the bench in the URL as you work, so a
  reload comes back to it and the link opens the same bench for someone else. The app also
  remembers the whole workspace — the tab, the Library's selected part, the bench with its imported
  meshes, and the Holes document — in this browser, so closing and reopening it (or relaunching the
  desktop app) comes back to what you were doing. Imported meshes are too big for a link: they stay
  in this browser, and a bench file moves them to another device. **Send this bench to another
  device** (in Cmd/Ctrl+K) shares the link through your device's share sheet, or copies it; from the
  desktop app, the link opens the bench in the web app.
- **A part or a preset has a short link.** `connectorfoundry.org/app/#gridfinity-base` opens the
  Gridfinity bin base on the Bench, and `…/app/#opengrid-lite-snap` the openGrid Lite snap: the
  part's system and name (or the preset's), in lower case with dashes. The address bar shows that
  link for as long as the bench is exactly that part or preset, and the full link once you change
  something. A preset's row in Cmd/Ctrl+K has **Copy link** among its actions. A short link opens
  the part with your own saved defaults, as picking it does; the full link is the bench as it was.
- **Download bench file** (on the Bench) saves the whole bench to a `.bench.json` file, imported meshes
  included, to open again later from **Import bench file…**.
- **Presets** keep benches you reuse in this browser.

## Next steps

- [Desktop app](DESKTOP.md): install it on macOS or Windows.
- [Command line](CLI.md): render parts without a browser, with your saved defaults.
- [Bench](BENCH.md), [Holes](HOLES.md) and [Joints](JOINTS.md): everything each tab can do.
- [Other tools](INTEROP.md): which file to use for your slicer or CAD program, the OpenSCAD project
  export, and bringing your own models in.
- Found a problem, or a part that does not fit?
  [Open an issue](https://github.com/dnnsmnstrr/connector-foundry/issues/new) — measurements of the
  real thing help most.
