# Connector Foundry

Printable mounting interfaces — Gridfinity, openGrid, Honeycomb Storage Wall, GOEWS, Skådis, MOLLE,
MOD-GRID, GoPro, Arca-style plates and tripod threads, MagSafe, Flic, DeckMate, BitBeam, 2020
extrusion — as parametric OpenSCAD parts that share one slot convention, so any of them can be
combined with any other. Export a single part as STL, or compose several in the browser and export
the result.

**Website: [connectorfoundry.org](https://connectorfoundry.org/)**
— what it does, the parts, the downloads and the guides. New here? Start with
[Getting started](docs/GETTING_STARTED.md).

Three ways to get a part from the same `.scad` sources:

- **Browser app** ([open it](https://connectorfoundry.org/app/); source in
  `web/`) — pick a part, set parameters, preview, export STL; combine parts on the Bench. Runs
  entirely client-side via `openscad-wasm`. The primary way to use this, also as a
  [desktop app](docs/DESKTOP.md) for macOS and Windows. As in TinkerCAD, the selected part has
  square handles to drag to a new size, or click to type one (on the Bench, the base part; in the
  Holes tab, a cutout); Cmd/Ctrl+Z undoes in every tab, and `?` lists every shortcut. The 3D
  view's **Helpers** button (or `H`) hides the grid, slot markers, hole outlines, guides and
  handles to show just the model.
- **CLI** (`cli/foundry.py`) — `foundry render gridfinity/base --gx 2 --magnets -o out/`; see
  [the command line guide](docs/CLI.md).
- **OpenSCAD** — open anything under `parts/` or `assemblies/` in the GUI.

## Where the geometry comes from

Where a standard has a reference implementation, this repo calls it instead of re-deriving it.
Those upstreams are vendored under `vendor/` and the files in `parts/` are thin wrappers that add
only the slot convention:

| Upstream | Licence | Used by |
| --- | --- | --- |
| [BOSL2](https://github.com/BelfrySCAD/BOSL2) | MIT | everything (attachments) |
| [gridfinity-rebuilt-openscad](https://github.com/kennetek/gridfinity-rebuilt-openscad) | MIT | `gridfinity/base`, `gridfinity/bin`, `gridfinity/baseplate` |
| [GoProScad](https://github.com/ridercz/GoProScad) | MIT | `gopro/*` |
| [QuackWorks](https://github.com/AndyLevesque/QuackWorks) | CC-BY-NC-SA 4.0 | `opengrid/board`, `opengrid/snap` |
| [Monokini](https://github.com/pleite/Monokini) | CC-BY-NC-SA 4.0 (its files; the repository's LICENSE says AGPL-3.0) | `underware/opengrid_i_channel`, `underware/opengrid_l_channel` |
| [openGrid-projects](https://github.com/mitufy/opengrid-projects) | CC-BY 4.0 | `opengrid/openconnect`, `opengrid/multiconnect`, `basics/bolt` (its openGrid thread), the Holes tab's openConnect slot and openGrid thread |
| [3d-scad-hsw-customizable](https://github.com/geru/3d-scad-hsw-customizable) | CC-BY 4.0 | `hsw/wall` |
| [3d-scad-hsw-clip](https://github.com/geru/3d-scad-hsw-clip) | MIT | `hsw/insert` |
| [bitbeam-lib](https://github.com/ondratu/bitbeam-lib) | BSD-3-Clause | `bitbeam/beam`, `bitbeam/plate` |
| [BitBeam](https://bitbeam.cc/en/how-to/screws-pins-shafts) | CC-BY-NC-SA 4.0 | `bitbeam/pin`, `bitbeam/pin-joint`, `bitbeam/half-pin` |
| [technic.scad](https://github.com/cfinke/technic.scad) | MIT | `bitbeam/axle` |
| [AluminumExtrusionProfile](https://github.com/ServerNinja/OpenSCAD_AluminumExtrusionProfile_Library) | Apache-2.0 | `extrusion2020/rail` |
| [Mechanism](https://getmechanism.com/pages/digital-files) (STL files; the Adhesive Puck from [their Printables account](https://www.printables.com/model/1337452-mechanismdeckmate-adhesive-puck)) | CC BY-NC 4.0 | `deckmate/*` |

The 2020 fittings are modelled here from dimensions measured off
[NopSCADlib](https://github.com/nophead/NopSCADlib)'s E2020t (GPL, so measured against, never
vendored). Specifications consulted: [gridfinity.xyz](https://gridfinity.xyz/specification/),
[opengrid.world](https://www.opengrid.world/guides/board/), [bitbeam.cc](https://bitbeam.cc/). The
MultiConnect head and slot (`lib/multiconnect.scad`) are modelled here from the published numbers —
openGrid-projects' head, QuackWorks' slot profile — since no permissively licensed implementation
exists to vendor. The Skådis slot, pattern and hook tab (`lib/skadis.scad`) are this repo's
too, for the same reason: the community's Skådis libraries are GPL or unlicensed, and
[parametric-skadis-tower](https://github.com/breckenedge/parametric-skadis-tower) (CC-BY-SA) is
measured against, not vendored. The MOLLE spine, panels and insert (`lib/molle.scad`) are this repo's
from scratch: PALS is defined by its webbing (25.4 mm rows, 25.4 mm apart, bar-tacked every
38.1 mm), rigid panels have no standard at all, and there is no open model to check against, so all are
`parametric`. The MOD-GRID grid and bit holders (`lib/modgrid.scad`) are rebuilt here from
measurements of the designer's own STLs, which sit behind a MakerWorld login: they are not shipped,
and `references.yaml` checks the parts against them once they are in `refs/manual/modgrid/`. The
pin keeps the designer's layout but is reshaped so its legs bend instead of snapping off, and is
checked to fit the designer's grid. The Multiboard parts (`lib/multiboard.scad`) carry only a
tile's two threads, from the community's measurements as
[multiboard-parametric](https://github.com/shaggyone/multiboard-parametric) cuts them: no
Multiboard design is used or modelled, since MultiBuild's licence allows personal use only.
Each catalogue entry links its own source; see "Licensing" for what the non-MIT ones mean for you.
[Systems](docs/SYSTEMS.md) has an entry per system: its designer, website, community, other
OpenSCAD implementations, and which systems share a unit.

## Quick start

```bash
git clone --recurse-submodules <repo-url>
cd connector-foundry
python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
.venv/bin/python cli/foundry.py list
.venv/bin/python cli/foundry.py render gridfinity/base --gx 2 --magnets -o out/
.venv/bin/python -m pytest tests/
```

The CLI needs an OpenSCAD development snapshot; [the command line guide](docs/CLI.md) says where
to get one and how to point `foundry` at it.

Web app: `cd web && npm install && npm run dev`. No local OpenSCAD needed — it compiles the same
sources in a Web Worker. The dev server opens on the website's landing page; the app is at
`/app/` and the guides at `/docs/`. See `web/README.md` for the internals. Already cloned without
submodules? `git submodule update --init --recursive`.

Desktop app ([installing it](docs/DESKTOP.md)): download it for
[Apple Silicon](https://github.com/dnnsmnstrr/connector-foundry/releases/latest/download/Connector-Foundry-mac-apple-silicon.dmg)
or [Intel](https://github.com/dnnsmnstrr/connector-foundry/releases/latest/download/Connector-Foundry-mac-intel.dmg)
Macs, or the Windows installer for
[x64](https://github.com/dnnsmnstrr/connector-foundry/releases/latest/download/Connector-Foundry-windows-x64-setup.exe)
or [ARM](https://github.com/dnnsmnstrr/connector-foundry/releases/latest/download/Connector-Foundry-windows-arm64-setup.exe)
PCs (all versions: [releases](https://github.com/dnnsmnstrr/connector-foundry/releases)),
or run it from source with `cd web && npm ci && npm run desktop`. `npm run desktop:dist` builds the
app for the machine it runs on: a `.app`, DMG and ZIP on a Mac, an installer on Windows (and
`npm run desktop:dist -- --win --x64` builds that installer from a Mac). Native Open/Save dialogs
support STL and bench config files. On a Mac, build and install (or update) the app with
`npm run desktop:install` from `web/`. See [macOS packaging and runtime evaluation](docs/MACOS.md)
and [the Windows build](docs/WINDOWS.md).

## Slot convention

- A part's functional face is its **BOTTOM**, which is also its print orientation.
- The default mount point is a named anchor `"mount"` on **TOP**; larger parts add a
  `mount_<i>_<j>` grid, and parts with more faces add `bot`, `xpos`, `xneg`, `ypos`, `yneg`.
- Attaching through a slot spends it.

Physical constants live in `lib/constants.scad`, or upstream where the geometry is vendored (a
duplicated constant can drift; the few that must be restated are checked). Two are global
settings: printer fit tolerance, `FIT_CLEARANCE`, and how finely curves are faceted,
`CIRCLE_DETAIL` (`draft`, `normal` or `fine`). At `normal` every part renders with the detail it
was written for (Gridfinity and the openGrid connectors with their upstream generators' own
settings); `draft` doubles the facet size for faster renders, `fine` halves it for rounder holes.

## Joints

`lib/joints.scad` mates two parts through their mount slots in five ways: fused, bolted, snap, pin
and screwed. What each one is, and what it exports: [docs/JOINTS.md](docs/JOINTS.md).

## Bench

The web app's Bench tab is a visual editor: pick a base part, click a slot marker, attach a part
with a joint, repeat. Its controls, resizing the base part, undo, STL/STEP/3MF import, export
naming, bench files and presets: [docs/BENCH.md](docs/BENCH.md).

## Other tools

Models leave as STL or 3MF for any slicer, as a self-contained OpenSCAD project (a zip with the
model's source and every file it includes), or straight into a slicer, SolidCraft or Layerling;
STL, STEP and 3MF files come in. Which file suits which slicer or CAD program, and why there is no
STEP export: [docs/INTEROP.md](docs/INTEROP.md).

## Holes

The web app's Holes tab puts screw holes, connector slots and cutouts into a model: a catalogue
part, a mesh of your own or the bench as it stands. The snap points, resizing and moving holes,
every preset group and the print options: [docs/HOLES.md](docs/HOLES.md).

## Catalogue

`catalogue.yaml` is the single source of truth: id, system, module, defaults, confidence, source,
print note. The CLI, the tests, the web app and the table below are generated from it (`foundry
readme` after adding a part). Confidence:

- `exact` — from a reference implementation or a published spec, and checked in `references.yaml`
  (or the `source` field says why there is nothing to check against).
- `parametric` — a starting point; verify against your hardware.
- `imported` — Bench-only, for a mesh you brought in.

The one-ended BitBeam pin is available in the part list. Its two-ended pin-joint helper and the
BitBeam axle stay hidden; the bench uses the helper for pin joints. The broad fork slots are
designed to print more reliably than fine Technic ridges.

<!-- CATALOGUE:START -->
| Part | System | Confidence | Licence | Source | Print note |
| --- | --- | --- | --- | --- | --- |
| ![Bin base](docs/img/gridfinity_base.png)<br>Bin base | Gridfinity | exact | MIT | [gridfinity-rebuilt-openscad (kennetek, MIT), vendored](https://github.com/kennetek/gridfinity-rebuilt-openscad) | Feet down, no supports. For a nonstandard Gridfinity grid, change the 42mm cell size in Settings → Grid sizes. |
| ![Bin](docs/img/gridfinity_bin.png)<br>Bin | Gridfinity | exact | MIT | [gridfinity-rebuilt-openscad (kennetek, MIT), vendored — its bin generator's new_bin()/bin_render()](https://github.com/kennetek/gridfinity-rebuilt-openscad) | Feet down, no supports. gz is the height in 7mm units, the stacking lip on top. filled makes it solid up to the lip, with a flat top to cut your own cavities into in the Holes tab; divx/divy, scoop and tabs apply to a bin with compartments. The 42mm cell size can be changed in Settings → Grid sizes. |
| ![Baseplate](docs/img/gridfinity_baseplate.png)<br>Baseplate | Gridfinity | exact | MIT | [gridfinity-rebuilt-openscad (kennetek, MIT), vendored](https://github.com/kennetek/gridfinity-rebuilt-openscad) | Modelled pockets down so the flat back is the "mount" face; flip it in the slicer to print back-down. Magnets and screw holes only apply to the weighted, skeletonized and screw-together styles. The 42mm cell size can be changed in Settings → Grid sizes. |
| ![Board](docs/img/opengrid_board.png)<br>Board | openGrid | exact | CC-BY-NC-SA-4.0 | [QuackWorks openGrid.scad (openGrid by David D, OpenSCAD by BlackjackDuck), vendored. CC-BY-NC-SA — see README "Licensing".](https://github.com/AndyLevesque/QuackWorks) | Grid face up, flat on the bed. A board is exactly cells x 28mm with no border, so boards butt together. lite is 4mm, full 6.8mm, heavy 13.8mm (two halves back to back, with a sealed cavity per cell). |
| ![Snap](docs/img/opengrid_snap.png)<br>Snap | openGrid | exact | CC-BY-NC-SA-4.0 | [QuackWorks opengrid-snap.scad (openGrid by David D, snap by metasyntactic), vendored. CC-BY-NC-SA — see README "Licensing".](https://github.com/AndyLevesque/QuackWorks) | Print in PETG or another filament with some flex so the wings can compress; no supports. The lite snap is half height (3.4mm), which is not the same as a lite board. |
| ![openConnect snap](docs/img/opengrid_openconnect.png)<br>openConnect snap | openGrid | exact | CC-BY-4.0 | [openGrid-projects (mitufy, CC-BY 4.0), vendored — its snap body and openConnect head, as its parametric snap generator renders them (text label off).](https://github.com/mitufy/opengrid-projects) | Snap on the bed, head up; no supports (the head's taper is 45°). Goes into any openGrid board cell; anything with an openConnect slot (Holes tab) or a MultiConnect slot hangs on it. The lite snap is half height (3.4mm) for lite boards. directional is the body for a wall-mounted board — its deeper back nub takes the load — symmetric for a horizontal one. body none is the head alone, for fusing onto another part (the Bench's default when attaching it). body screw is the head on openGrid's 16mm snap thread instead of a snap (upstream's openConnect screw): print it thread down, then screw it into a threaded openGrid snap or into the openGrid thread the Holes tab cuts, turning it by the coin slot in its face. Screwed home, the head points the way a snap's does. variant picks the thread length (full 6.8mm, lite 3.4mm). layout folded prints it on its side, which is stronger at the neck: the head's half on its cut face and the rest of the body beside it, joined by a one-layer hinge. Fold it up after printing (and glue it, for a screw); it wants a 0.2mm first layer. split is the same as two pieces, to glue. On the Bench, Fold for printing does this to a whole assembly. |
| ![MultiConnect snap](docs/img/opengrid_multiconnect.png)<br>MultiConnect snap | openGrid | exact | CC-BY-4.0 | [openGrid-projects (mitufy, CC-BY 4.0), vendored, for the snap body; the MultiConnect head is this repo's own, from the published numbers (lib/constants.scad), checked against the head that generator renders.](https://github.com/mitufy/opengrid-projects) | Snap on the bed, head up; no supports. Hangs any Multiboard accessory — or anything with a MultiConnect slot from the Holes tab — off an openGrid board. variant and body as for the openConnect snap, body none being the head alone for fusing onto another part, body screw the head on openGrid's snap thread (a coin slot across the disc instead of the dimple). |
| ![Big-thread snap](docs/img/multiboard_snap.png)<br>Big-thread snap | Multiboard | parametric | MIT | [lib/multiboard.scad: a Multiboard tile's big thread (Ø22.5mm, 2.5mm pitch) from the community's measurements as shaggyone's multiboard-parametric cuts it. Multiboard compatible: no Multiboard file is used. Not yet checked against a printed tile.](https://github.com/shaggyone/multiboard-parametric) | Thread down, head up; no supports (the head's 1mm ledge bridges). Screws into a Multiboard tile's big hole until the head seats; the octagonal head is 24mm across, so snaps fit in neighbouring holes. Fuse a hook or holder onto "mount". clearance is how much narrower the thread is than the tile's: more if it binds, less if it wobbles. |
| ![Small-thread peg](docs/img/multiboard_peg.png)<br>Small-thread peg | Multiboard | parametric | MIT | [lib/multiboard.scad: a Multiboard tile's small thread (Ø7.03mm, 3mm pitch) from the community's measurements as shaggyone's multiboard-parametric cuts it. Multiboard compatible: no Multiboard file is used. Not yet checked against a printed tile.](https://github.com/shaggyone/multiboard-parametric) | Thread down, head up; no supports. Screws into one of a tile's small holes, at the corners between cells, until the head seats. A head up to 9mm across clears a big-thread snap in each hole round it. |
| Peg | Multiboard | parametric | MIT | [A plain extruded octagon based on the supplied 25 mm push-fit peg example. The across-flats size is adjustable for a tile's fit.](https://www.multiboard.io/generator/) | Print the peg upright. This is a plain octagonal push fit; adjust clearance to suit the printer and tile. Fuse the supported part to the top face, or cut an octagonal socket with the Holes tab preset. |
| ![Two-prong male buckle](docs/img/gopro_male.png)<br>Two-prong male buckle | GoPro | exact | MIT | [GoProScad (ridercz, MIT), vendored](https://github.com/ridercz/GoProScad) | Legs down; use a brim. Mates with any GoPro three-prong buckle. leg_dia is the round leg ends' diameter: the standard 15, from 14 to 20 for a little less or more material around the bolt; over 17, raise leg_h to at least leg_dia so a mating buckle clears the plate. |
| ![Three-prong female buckle](docs/img/gopro_female.png)<br>Three-prong female buckle | GoPro | exact | MIT | [GoProScad (ridercz, MIT), vendored](https://github.com/ridercz/GoProScad) | Legs down; use a brim. outer_w is the far outer leg's width: the standard 3mm leg plus a captive pocket for an M5 hex nut in the rest. 3 makes all three prongs the same width, with a plain through-hole and no pocket. nut_sides 4 with nut_dia 11.5 takes a square nut instead. A far leg wider than the near one runs the plate further to that side; "mount" sits over the middle prong regardless. symmetric pads the near leg to outer_w too, for a plate centred on the prongs. leg_dia is the round leg ends' diameter: the standard 15, from 14 to 20 for a little less or more material around the bolt; over 17, raise leg_h to at least leg_dia so a mating buckle clears the plate. |
| ![Innie](docs/img/deckmate_innie.png)<br>Innie | DeckMate / Mechanism | exact | CC-BY-NC-4.0 | [Mechanism's Universal Grip STL — the manufacturer's own model, imported unmodified. CC BY-NC 4.0 — see README "Licensing".](https://getmechanism.com/pages/digital-files) | The socket half. Flat back up as "mount" (where Mechanism puts the adhesive); the socket side has undercuts, so flip it in the slicer. "bot" sits over the socket recess, not on material. |
| ![Outie](docs/img/deckmate_outie.png)<br>Outie | DeckMate / Mechanism | exact | CC-BY-NC-4.0 | [Mechanism's Bot Print STL — the manufacturer's own model, imported unmodified; slim is cut from Mechanism's Adhesive Puck STL (printables.com/model/1337452, also unmodified). CC BY-NC 4.0 — see README "Licensing".](https://getmechanism.com/pages/digital-files) | The rail half; slides into an Innie. Base up as "mount". Fuse it, or use the screwed joint on its three-hole pattern and print the rail on its own, rail up. fill_holes plugs the holes on a fused one. slim is Mechanism's own slim Outie, from its Adhesive Puck: no ears for the side holes and the U's outer edge brought in, 30.6mm wide instead of 35.3mm, holes solid — for fusing onto something, not for the screwed joint. |
| ![Universal base](docs/img/deckmate_universal.png)<br>Universal base | DeckMate / Mechanism | exact | CC-BY-NC-4.0 | [Mechanism's Deck Mate Universal STL — the manufacturer's own model, imported unmodified. CC BY-NC 4.0 — see README "Licensing".](https://getmechanism.com/pages/digital-files) | Mechanism's 56.7 x 28.4 x 3mm base plate: hole pattern down as "bot", adhesive face up as "mount". Stack an Outie on "bot" with the screwed joint (no flange needed). Prints flat either way up. |
| ![Base](docs/img/klippt_base.png)<br>Base | KLIPPT | exact | CC-BY-SA-4.0 | [KLIPPT by FH (printables.com/@bequ3) — the designer's own base models (the base STEP, tessellated; the screw base STL), imported unmodified. CC BY-SA 4.0 — see README "Licensing".](https://www.printables.com/model/424351-klippt-locking-cable-clip) | Flange on the bed, no supports. A KLIPPT clip slides on from the side, its lips under the 20mm flange, gripping the 18mm neck. The neck's flat face is "mount": stick or fuse it onto a part, or with screw use the countersunk hole (head on the flange side, under the clip). |
| ![Clip mount](docs/img/klippt_clip_mount.png)<br>Clip mount | KLIPPT | exact | CC-BY-SA-4.0 | [KLIPPT by FH (printables.com/@bequ3) — cut at render time from the designer's own "cable clip small smooth" STL (unmodified): its lips, flange gap and lock as they are, the top filled flat. CC BY-SA 4.0 — see README "Licensing".](https://www.printables.com/model/424351-klippt-locking-cable-clip) | The counterpart of the KLIPPT base: fuse its flat top ("mount") onto a part, and the part slides onto a base like a clip. Lips down as "bot". plate is the solid above the clip's floor. On its own, print it on its end (slide direction up), the way KLIPPT prints its clips: the floor's arch then needs no bridge. |
| ![Wall panel](docs/img/hsw_wall.png)<br>Wall panel | Honeycomb Storage Wall | exact | CC-BY-4.0 | [Honeycomb Storage Wall by RostaP; each cell is halfhex() from geru's 3d-scad-hsw-customizable (after Xander and EdwinEesting, CC-BY 4.0), vendored, laid out to match its own grid().](https://github.com/geru/3d-scad-hsw-customizable) | Front face on the bed (the 20mm openings), no supports. Columns are rows cells tall, every other one half a cell lower. flat_edges trims the panel to a rectangle with a flat wall all round, so panels butt together; the end columns are then half cells. "mount" is the back, against the wall. |
| ![Insert](docs/img/hsw_insert.png)<br>Insert | Honeycomb Storage Wall | exact | MIT | [geru's 3d-scad-hsw-clip (Hugh Kern, MIT, after KYZ's V2 clips), vendored](https://github.com/geru/3d-scad-hsw-clip) | Base on the bed, clip up, no supports. A one-way clip: push it into any HSW cell and its spring snaps it behind the lip; press the spring to take it out. The base's top is "mount", for fusing a hook or holder onto. base hex covers the cell, a millimetre short of its neighbours; rect is a bar across it. |
| ![Tile](docs/img/goews_tile.png)<br>Tile | GOEWS | exact | CC-BY-4.0 | [GOEWS by MrExo3D, Printables model 1090032 — rebuilt from the designer's single hex tile and 3x3 GOEWS GRID tile STLs, measured, and checked against them. CC-BY 4.0 — see README "Licensing".](https://www.printables.com/model/1090032-goews-greatly-over-engineered-wall-system) | Print it back down (turned over from how it renders), no supports. hex is the designer's hex tile, 42mm across each cell's flats, every other row half a cell over; grid is GOEWS GRID, 42 x 36.373mm cells. Every cell has a window a hanger plate hangs in, an M14 x 2 thread above it for the bolt that locks the plate, and a countersunk hole for a 4mm wall screw below it (two on grid). "mount" is the back, against the wall. |
| ![Hanger plate](docs/img/goews_hanger.png)<br>Hanger plate | GOEWS | exact | CC-BY-4.0 | [GOEWS by MrExo3D, Printables model 1090032 — rebuilt from the designer's 2x and 3x hanging plate blank STLs, measured, and checked against them and in the tile. CC-BY 4.0 — see README "Licensing".](https://www.printables.com/model/1090032-goews-greatly-over-engineered-wall-system) | The plate every GOEWS accessory hangs by, for fusing onto any part so it hangs on a GOEWS tile; "mount" is the plate's front, the hangers' flat bottom edge down. units puts that many hangers side by side, one per cell of a row; plate is the plate's thickness (3). Push a hanger into the top of a cell's window and drop it onto the cleats; a GOEWS bolt through the notch above it locks it there. Print it on its side, a long edge on the bed, so the layers run along the hangers. |
| ![Board](docs/img/skadis_board.png)<br>Board | Skådis | exact | MIT | [lib/skadis.scad: Skådis's 5 x 15mm slots in a checkerboard on a 20mm grid, checked against breckenedge's parametric-skadis-tower (CC-BY-SA 4.0, measured against, not vendored).](https://github.com/breckenedge/parametric-skadis-tower) | Flat on the bed, no supports. 5mm thick, slots 40mm apart along a row and rows 20mm apart, every other row shifted 20mm, as on a Skådis board; cols counts the slots in a row, in halves: 2.5 is five 20mm cells across, which makes the board symmetric left to right (a whole number leaves one side starting on a gap). The slots are cut 5.2mm wide, so moulded Skådis hooks go in. A board is exactly 2 x cols x rows 20mm cells, so boards butt together. "mount" is the back, against the wall. |
| ![Peg](docs/img/skadis_peg.png)<br>Peg | Skådis | exact | MIT | [lib/skadis.scad's hook tab, checked against this repo's Skådis board (itself checked against parametric-skadis-tower).](https://github.com/breckenedge/parametric-skadis-tower) | Print it on its side, a tab flat on the bed, so the layers run along the arm. Each tab goes straight through a slot, drops 6mm and hangs behind the board; lift it to take it off. pegs 2 puts two tabs 40mm apart, for two slots in a row, so the part cannot turn. The plate's front is "mount", for fusing a holder or shelf onto. |
| ![Grid](docs/img/modgrid_grid.png)<br>Grid | MOD-GRID | exact | CC-BY-NC-SA-4.0 | [MOD-GRID by 3dedc (TinyToolShop), MakerWorld model 2811701 — rebuilt from the designer's 4x12 grid STL, measured, and checked against it. CC BY-NC-SA 4.0 — see README "Licensing".](https://makerworld.com/en/models/2811701-mod-grid) | Flat on the bed, no supports. 5mm square holes on an 8mm default pitch through a 3mm plate, cols across and rows up. For a nonstandard grid, change the hole spacing in Settings → Grid sizes; the holes stay 5mm. By default, the panel is cols x 8 + 3 by rows x 8 + 3mm, so 12 x 4 is 99 x 35. Accessories plug into two neighbouring holes of a row. "mount" is the back, for fusing the grid onto a case or a lid. |
| ![Pin](docs/img/modgrid_connector.png)<br>Pin | MOD-GRID | parametric | CC-BY-NC-SA-4.0 | [MOD-GRID by 3dedc (TinyToolShop), MakerWorld model 2811701 — the compliant style is the designer's "Modular connector", reshaped so its legs bend instead of breaking and checked to fit the designer's grid. The dowel and BitBeam styles are fit prototypes for user testing; the BitBeam fork follows its published pin guide, also CC BY-NC-SA 4.0. CC BY-NC-SA 4.0 — see README "Licensing".](https://makerworld.com/en/models/2811701-mod-grid) | The snap pin MOD-GRID accessories plug in with, for fusing onto any part so it plugs into a MOD-GRID grid; on the Bench it attaches with plate 0, the pegs straight on the part's face. pegs 2 is the 2x1 pin, for two neighbouring holes of a row; pegs 1 a single peg for one hole. rows repeats them in that many rows; depth is how deep each goes along its 5mm hole (4.8). style selects compliant spring legs, the screw-expanded dowel prototype, or the 4mm BitBeam-style forked square pin. screw_diameter tunes the dowel's tapered bore (1.5–2.6mm); start with a screw near that major diameter. On its own, plate puts a carrier behind the pins. The compliant style snaps in and stays pressed on the hole's back edge. Print the compliant pegs on their side, their profile flat on the bed; print either prototype carrier-down with the pins upright, or rotate it for stronger layer direction if the printer needs it. |
| ![Bit holder](docs/img/modgrid_bit_holder.png)<br>Bit holder | MOD-GRID | exact | CC-BY-NC-SA-4.0 | [MOD-GRID by 3dedc (TinyToolShop), MakerWorld model 2811701 — the designer's 4mm, 6mm and Leatherman flat bit holders, rebuilt from their v4 STLs, measured, and checked against them, on the reshaped pin of the MOD-GRID pin part. CC BY-NC-SA 4.0 — see README "Licensing".](https://makerworld.com/en/models/2811701-mod-grid) | Holds driver bits on a MOD-GRID grid: bit 4mm takes three 4mm hex precision bits, 6mm two 1/4" (6.35mm) hex bits, leatherman three Leatherman flat bits. The bits lie along the holder and slide in from an end. rows makes it that many grid rows long, 8mm and a pin each, to hold longer bits further along. Print it on its side, an end face on the bed, as the designer does; no supports. |
| ![Module base](docs/img/soldr_base.png)<br>Module base | SOLDR | exact | CC-BY-NC-SA-4.0 | [SOLDR by soldr.pro, Printables model 1471127 — rebuilt from the designer's 1x1 and 1x2 module STLs, measured, and checked against them. CC BY-NC-SA 4.0 — see README "Licensing".](https://www.printables.com/model/1471127-soldr-modular-usb-c-powered-soldering-station) | Feet down, no supports. One tapered foot per unit on a 30.5mm pitch under a 1mm plate: a base is exactly units x 30.5 - 1.7mm each way and 3mm tall, so the designer's 1x2 is 28.8 x 59.3. magnets two is the designer's pair of 6mm magnets per unit; one puts a single magnet in the middle of each, four puts four in each, every hole 15.25mm from the next both ways. The holes are open at the top: press the magnets in before anything covers them (fused onto a part, pause the print at 3mm). |
| ![Spine](docs/img/molle_spine.png)<br>Spine | MOLLE | parametric | MIT | [lib/molle.scad, from the PALS grid as the webbing defines it: 25.4mm (1") rows with a 25.4mm gap, bar-tacked every 38.1mm (1.5"). No published geometry drawing or open model to check against.](https://en.wikipedia.org/wiki/Pouch_Attachment_Ladder_System) | Print it on its side, the profile flat on the bed, so the layers run along the tongue; PETG flexes better than PLA. Slide the tongue down behind rows rows of webbing from above, until the barb clicks in under the bottom row; press the tip back to take it off. cols 2 puts two tongues 38.1mm apart, for two columns, so the part cannot swing. webbing is the gap the webbing sits in: measure yours, and go tighter for a firmer grip. The plate's front is "mount". |
| ![Panel](docs/img/molle_panel.png)<br>Panel | MOLLE | parametric | MIT | [lib/molle.scad: a laser-cut MOLLE panel's slits, every 25.4mm up and 38.1mm across, with a channel behind each column for the strap. No published geometry drawing or open model to check against.](https://en.wikipedia.org/wiki/Pouch_Attachment_Ladder_System) | Front down, ribs up, no supports. A pouch strap goes in at one slit, behind the strip, out at the next; the 30 x 5mm slits take a 1" strap, and channel is the room behind the skin for it to run in (0 for a bare slotted skin). rows counts strips, rows + 1 rows of slits. A panel is exactly cols x 38.1 by (rows + 1) x 25.4mm, so panels butt together. "mount" is the back. |
| ![Rigid panel](docs/img/molle_rigid_panel.png)<br>Rigid panel | MOLLE | parametric | MIT | [lib/molle.scad: rigid panels have no standard; the default opening is DV8 Offroad's published 1.5" x 1" (38.1 x 25.4mm), on PALS spacing up and a 12.7mm bar across. No open model to check against.](https://nomadicsupply.com/dv8-offroad-universal-molle-panel-23x15-unmp-06/) | Flat on the bed, no supports. Open windows that pouch straps wrap round and molle/insert plugs into. cols x rows openings, each open_w x open_h with open_r corners, centred in pitch_x x pitch_y cells: a panel is exactly cols x pitch_x by rows x pitch_y, so panels butt together. The openings are 0.5mm over the nominal 38.1 x 25.4, since printed holes come out narrow; a molle/insert at its defaults has 0.3mm a side. To match a truck panel, measure its openings and the distance between their centres. Mounting holes come from the Holes tab. "mount" is the back. |
| ![Panel insert](docs/img/molle_insert.png)<br>Panel insert | MOLLE | parametric | MIT | [lib/molle.scad's rigid-panel opening: a base plate behind the panel and a boss that fits the opening, a tenth under its nominal 38.1 x 25.4. Rigid panels have no standard, so the boss and the panel's thickness are parameters.](https://nomadicsupply.com/dv8-offroad-universal-molle-panel-23x15-unmp-06/) | Base down, boss up, no supports. boss_w x boss_h is the part that goes into the opening: 38 x 25.3 by default, a tenth under a real panel's nominal 1.5" x 1" and 0.3mm a side clear of molle/rigid_panel's printed opening. For another panel, measure its opening and take a little off. panel_t is its thickness (2mm for a typical steel panel, 4 for molle/rigid_panel's default); the boss stands 0.2mm short of the panel's front, so a bolted part clamps the panel. The base goes in from behind the panel. hole drills one centre through-hole; for heat-set inserts, nut traps or a grid of holes, use the Holes tab on the boss face. "mount" is the boss face. |
| ![Arca-style plate](docs/img/camera_arca_plate.png)<br>Arca-style plate | Camera | parametric | MIT | [lib/camera.scad, from Wimberley's published figure of the Arca-Swiss style dovetail (45° flanks, 38mm real and 41.9mm sharp width); flank height and thickness are this repo's choice. No published standard or open model to check against.](https://www.tripodhead.com/products/product-details2.cfm?product=arca-swiss-geometry) | Clamp face on the bed, flanks up, no supports. Makers differ by tenths of a millimetre: print a short one first and try it in your clamp. It is FIT_CLEARANCE a side narrower than nominal. screw cuts a slot for a 1/4"-20 camera screw, its head sunk from the clamp face; leave it off for a plate fused onto a part. "mount" is the top, where the camera or part sits. |
| ![Tripod socket](docs/img/camera_tripod_socket.png)<br>Tripod socket | Camera | exact | MIT | [BOSL2's UTS threads (threaded_rod() as a mask) and its hex nut table, vendored; checked with BOSL2's own screw and nut.](https://github.com/BelfrySCAD/BOSL2) | Mouth on the bed, no supports. A part fused onto its top ("mount") screws onto a tripod, light stand or camera rig. size 1/4 is the camera thread (1/4"-20), 3/8 the tripod-head one (3/8"-16). style thread prints the thread, opened up by FIT_CLEARANCE; nut is a pocket for a real hex nut, pressed in from the mouth, for weight a printed thread will not hold. |
| ![MagSafe mount](docs/img/magsafe_mount.png)<br>MagSafe mount | MagSafe | parametric | MIT | Generic geometry, sized for the aftermarket MagSafe rings sold to go in it (54 x 46, 55 x 45 and 56 x 46mm); Apple's own ring is about 54.1mm across. No published standard for the inserts to check against. | A round plate with an optional pocket on its bottom for a MagSafe magnet ring or steel disk, glued or pressed in; the phone goes on that face, and "mount" on top is where the plate is fused to something. recess ring leaves the middle standing, disk cuts it all; set insert_od, insert_id and recess_depth to your insert's own size (the pocket is FIT_CLEARANCE bigger) and diameter to leave a rim round it. hole opens the middle right through, for a donut. Print it pocket up (flip it in the slicer); a plain plate prints either way up. |
| ![Flic 2 button holder](docs/img/flic_button_holder.png)<br>Flic 2 button holder | Flic | parametric | MIT | [lib/flic.scad, sized from Flic's own outside model of the Flic 2 (flic.io/3d-print-community, 2026), which the fit checks in references.yaml seat in it. The lip and slits are this repo's design.](https://flic.io/3d-print-community) | A cup a Flic 2 snaps into face out; "mount" on top is its back, where it is fused to a board or a wall plate. Print it mouth up (flip it in the slicer): the lip's underside is a 45° overhang. The lip catches the button's rounded front edge, and slits let it spring open as the button goes in; the notch is where a fingernail levers it out. lip 0 makes a plain pocket for the button's adhesive pad or a press fit. |
| ![Flic Duo holder](docs/img/flic_duo_holder.png)<br>Flic Duo holder | Flic | parametric | MIT | [lib/flic.scad, sized from Flic's own outside models of the Duo (its housing is the Cue's and the Mic's too) and of its steel wall plate (flic.io/3d-print-community, 2026), which the fit checks in references.yaml seat in it. The lip and slits are this repo's design.](https://flic.io/3d-print-community) | A cup a Flic Duo, Cue or Mic snaps into face out; "mount" on top is its back. Print it mouth up (flip it in the slicer). plate cuts a pocket in the floor for the steel wall plate the Duo comes with: glue it in flush, and the Duo's magnets hold on to it as on a wall. The lip catches the Duo's rounded front edge, and four slits let it spring open as the Duo goes in; lip 0 leaves the plate (or a press fit) to hold it. |
| ![Flic Twist holder](docs/img/flic_twist_holder.png)<br>Flic Twist holder | Flic | parametric | MIT | [lib/flic.scad, sized from Flic's own outside model of the Twist (flic.io/3d-print-community, 2026), which the fit check in references.yaml stands in it.](https://flic.io/3d-print-community) | A shallow ring the Twist's stationary core stands in, so it stays put while its ring turns; "mount" on top is its back. Prints either way up. depth is how much of the core's 3.75mm band below the ring it takes: at most 3.2, so the rim never rubs the ring. It holds by friction, enough to twist against; on a wall, glue the Twist in. |
| ![Flic Hub Mini holder](docs/img/flic_hub_mini_holder.png)<br>Flic Hub Mini holder | Flic | parametric | MIT | [lib/flic.scad, sized from Flic's own outside model of the Hub Mini (flic.io/3d-print-community, 2026), which the fit checks in references.yaml seat in it. The lip, slits and cable slot are this repo's design.](https://flic.io/3d-print-community) | A cup the Hub Mini snaps into face out, with a slot (+Y) for its USB-C cable; "mount" on top is its back. Print it mouth up (flip it in the slicer). Turn the hub so the cable channel under it meets the slot; on a wall, put the slot at the bottom. cable is the slot's width: the hub's own channel is 9.9mm, and a plug's overmould can be wider. |
| ![Flic Hub LR holder](docs/img/flic_hub_lr_holder.png)<br>Flic Hub LR holder | Flic | parametric | MIT | [lib/flic.scad, sized from Flic's own outside model of the Hub LR (flic.io/3d-print-community, 2026), which the fit check in references.yaml slides into it.](https://flic.io/3d-print-community) | A sleeve the Hub LR slides into face out, lips over the edges of its face; "mount" on top is its back. Open at +X, where all the hub's ports are. Print it standing on its closed end, so the lips need no support. On a wall, put the open end up or to one side. |
| ![Beam](docs/img/bitbeam_beam.png)<br>Beam | BitBeam | exact | BSD-3-Clause | [bitbeam-lib (ondratu, BSD-3-Clause), vendored; dimensions per bitbeam.cc](https://github.com/ondratu/bitbeam-lib) | Print flat, no supports. 4.8mm holes on an 8mm pitch through top and bottom, and through the sides with side_holes on. LEGO Technic-compatible. |
| ![Pin](docs/img/bitbeam_pin.png)<br>Pin | BitBeam | parametric | CC-BY-NC-SA-4.0 | [BitBeam's published pin dimensions and forked-end design, adapted for this parametric model. CC BY-NC-SA 4.0 — see README "Licensing".](https://bitbeam.cc/en/how-to/screws-pins-shafts) | One-ended pin: smooth 4.6mm shaft, 4.9mm forked projecting tip and a solid mounting end. Broad slits are easier to print than fine ridges. Length is in 8mm BitBeam units; 0.5 is a trial half-unit and the available lengths extend to 16 units. Print in PET or PETG for flex. |
| ![Plate](docs/img/bitbeam_plate.png)<br>Plate | BitBeam | exact | BSD-3-Clause | [bitbeam-lib (ondratu, BSD-3-Clause), vendored; dimensions per bitbeam.cc. Nobody publishes a model of a plate like this, so there is no reference geometry to check against.](https://github.com/ondratu/bitbeam-lib) | Flat on the bed, no supports. Every hole is a real BitBeam hole, top and side. Side holes need height 1 (8mm); go thinner and turn side_holes off. Sizes are in 8mm units. |
| ![Flat plate](docs/img/basics_plate.png)<br>Flat plate | Basics | exact | MIT | Generic geometry, not tied to an external spec | Flat on the bed, no supports. Anchors on all six faces. 42 x 42mm with 4mm corners by default — one Gridfinity unit, so it lines up with a Gridfinity base or baseplate. |
| ![Round post](docs/img/basics_post.png)<br>Round post | Basics | exact | MIT | Generic geometry, not tied to an external spec | Stands on its flat end ("bot"), no supports. |
| ![Bolt](docs/img/basics_bolt.png)<br>Bolt | Basics | parametric | CC-BY-4.0 | lib/threads.scad: each system's thread as this catalogue already builds it — openGrid's snap thread (openGrid-projects, mitufy, CC-BY 4.0), a Multiboard tile's two (the community's measurements, lib/multiboard.scad), GOEWS's M14 x 2 (MrExo3D, CC-BY 4.0) and the tripod screws (BOSL2's UTS threads). Each is checked in its own hole here (references.yaml); none against a printed part yet. | Print it head down, thread up: no supports. thread picks the hole it screws into: opengrid a threaded openGrid snap or the Holes tab's openGrid thread; multiboard-big and multiboard-small a Multiboard tile's holes (the small one also fits Underware's Threaded Snap Connector mounting); goews a GOEWS tile's M14 x 2, which locks a hanger plate; tripod-1/4 and tripod-3/8 a camera or a tripod head. length is the thread under the head: what the bolt clamps plus its reach into the hole. overhang is how far the head stands out beyond the thread, so one value suits every thread; keep a GOEWS head under 19mm across (knurled, overhang 2) so a hanger plate passes it. clearance takes that much more off the thread's diameter if it binds; a negative one fattens a thread that wobbles. Fuse a knob or a hook onto "mount", the head's face. head none leaves the thread alone, a stud to fuse onto another part's face (or, with slot, a grub screw); head height and overhang then do nothing. Attached to another part on the Bench it starts headless, as that stud. |
| ![Dovetail rail](docs/img/basics_dovetail_rail.png)<br>Dovetail rail | Basics | exact | MIT | Generic geometry, not tied to an external spec | Tip down, no supports. A generic dovetail, not DeckMate-compatible — import Mechanism's own model for that. |
| ![Dovetail channel](docs/img/basics_dovetail_channel.png)<br>Dovetail channel | Basics | exact | MIT | Generic geometry, not tied to an external spec | Mouth down, no supports. Mates with the dovetail rail. |
| ![T-slot tab (hammer-head)](docs/img/extrusion2020_tab.png)<br>T-slot tab (hammer-head) | 2020 Extrusion | parametric | MIT | [Slot geometry measured off NopSCADlib's E2020t (GPL-3.0 — measured against, not vendored)](https://github.com/nophead/NopSCADlib) | Check EX_* in lib/constants.scad against your rail. tab_len up to 6mm drops into the slot face-first and twists to lock; a longer head feeds in from an open end. |
| ![Snap-in clip](docs/img/extrusion2020_clip.png)<br>Snap-in clip | 2020 Extrusion | parametric | MIT | [Slot geometry measured off NopSCADlib's E2020t (GPL-3.0 — measured against, not vendored)](https://github.com/nophead/NopSCADlib) | Check EX_* in lib/constants.scad against your rail. Pushes straight into the slot mid-rail. Print in PETG or nylon so the legs can flex. |
| ![End-face plate](docs/img/extrusion2020_endcap.png)<br>End-face plate | 2020 Extrusion | parametric | MIT | [Slot geometry measured off NopSCADlib's E2020t (GPL-3.0 — measured against, not vendored)](https://github.com/nophead/NopSCADlib) | Check EX_* in lib/constants.scad against your rail. Keys print face-down; the plate corners overhang them, so add a brim. |
| ![Corner bracket](docs/img/extrusion2020_corner-bracket.png)<br>Corner bracket | 2020 Extrusion | parametric | MIT | [Slot geometry measured off NopSCADlib's E2020t (GPL-3.0 — measured against, not vendored)](https://github.com/nophead/NopSCADlib) | Check EX_* in lib/constants.scad against your rail. Base flange down; check the bore spacing against your T-nuts. |
| ![Profile C-clip](docs/img/extrusion2020_c-clip.png)<br>Profile C-clip | 2020 Extrusion | parametric | MIT | [Slot geometry measured off NopSCADlib's E2020t (GPL-3.0 — measured against, not vendored)](https://github.com/nophead/NopSCADlib) | Check EX_* in lib/constants.scad against your rail. Snaps over the outside of the profile; print with the ring axis vertical. |
| ![T-slot rail (printable stand-in)](docs/img/extrusion2020_rail.png)<br>T-slot rail (printable stand-in) | 2020 Extrusion | parametric | Apache-2.0 | [AluminumExtrusionProfile (Jen Reed, Apache-2.0), vendored — its 2020 preset, which is close to but not E2020t; references.yaml records the gap.](https://github.com/ServerNinja/OpenSCAD_AluminumExtrusionProfile_Library) | A printable stand-in for real rail, for trying fittings and Bench layouts. Lies flat by default; "vertical" stands it on end. Slots along the top at 20mm pitch, on both ends and on the bottom. slot "v" is a V-slot profile. |
| ![openGrid straight channel](docs/img/underware_opengrid_i_channel.png)<br>openGrid straight channel | Underware | exact | CC-BY-NC-SA-4.0 | [Underware for openGrid (David D, after Underware by Hands on Katie and BlackjackDuck), from Pedro Leite's Monokini, vendored — called by lib/underware_opengrid.scad. CC-BY-NC-SA — see README "Licensing".](https://github.com/pleite/Monokini) | Roof down on the bed (flip it in the slicer), no supports. One piece: no base, the walls end in grips that snap straight into an openGrid board's cells. length_units x 28mm long and width_units cells wide, each wall 0.8mm in from the grid line so channels side by side clear each other; two grips per 28mm square, one on each outside wall. height is the whole channel, the 3.4mm grips included: 22 as standard, upstream offers steps of 6 from 10 to 70. The roof carries a slot per 28mm square, for a hook or clip along the channel. |
| ![openGrid L channel](docs/img/underware_opengrid_l_channel.png)<br>openGrid L channel | Underware | exact | CC-BY-NC-SA-4.0 | [Underware for openGrid (David D, after Underware by Hands on Katie and BlackjackDuck), from Pedro Leite's Monokini, vendored — its channel and corner, assembled by lib/underware_opengrid.scad. CC-BY-NC-SA — see README "Licensing".](https://github.com/pleite/Monokini) | Roof down on the bed (flip it in the slicer), no supports. A 90° corner that grips into an openGrid board like the straight channel: a rounded corner square with legs x_units and y_units x 28mm long beyond it, width_units cells wide, grips on the outside walls of the legs; height as for the straight channel. "mount" sits over the corner square, not the empty inside of the L. |
| ![Straight channel base](docs/img/underware_i_channel_base.png)<br>Straight channel base | Underware | exact | CC-BY-NC-SA-4.0 | [QuackWorks Underware (Underware by Hands on Katie and BlackjackDuck), vendored — upstream's channel profile, swept by lib/underware.scad. CC-BY-NC-SA — see README "Licensing".](https://github.com/AndyLevesque/QuackWorks/tree/main/Underware) | Flat on the bed, no supports. The half that mounts under the desk: a straight channel length_units x 25mm long and width_units x 25mm wide, with one mounting hole per 25mm square. mounting Threaded Snap Connector is threaded for Underware's snap connector, a Multiboard snap that screws in (upstream's Underware_Connectors.scad, under Multiboard's licence, so not in this catalogue); the direct screw options seat a Multiboard or Multipoint screw head in the floor; Magnet pockets a 4 x 1.5mm magnet from underneath; Wood Screw countersinks a 3.5mm screw; Flat has no holes, for tape. The top snaps on. "bot" is the underside. |
| ![Straight channel top](docs/img/underware_i_channel_top.png)<br>Straight channel top | Underware | exact | CC-BY-NC-SA-4.0 | [QuackWorks Underware (Underware by Hands on Katie and BlackjackDuck), vendored — upstream's channel profile, swept by lib/underware.scad. CC-BY-NC-SA — see README "Licensing".](https://github.com/AndyLevesque/QuackWorks/tree/main/Underware) | Modelled as fitted, roof up; print it roof down (flip it in the slicer), no supports. Snaps onto a straight channel base of the same length_units and width_units. height is the room inside the channel, in mm: 12 as standard, upstream offers steps of 6 up to 72. A top wider than one unit or taller than 18mm is drawn 1% narrower, as upstream's is, so it grips harder. The roof carries a slot per 25mm square, for a hook or clip along the channel. |
| ![L channel base](docs/img/underware_l_channel_base.png)<br>L channel base | Underware | exact | CC-BY-NC-SA-4.0 | [QuackWorks Underware (Underware by Hands on Katie and BlackjackDuck), vendored — upstream's channel profile and L path, swept by lib/underware.scad. CC-BY-NC-SA — see README "Licensing".](https://github.com/AndyLevesque/QuackWorks/tree/main/Underware) | Flat on the bed, no supports. A 90° corner: a corner square with legs x_units and y_units x 25mm long beyond it, width_units x 25mm wide, one mounting hole per 25mm square along the channel; mounting as for the straight base. "mount" and "bot" sit over the corner square, not the empty inside of the L. The L top snaps on. |
| ![L channel top](docs/img/underware_l_channel_top.png)<br>L channel top | Underware | exact | CC-BY-NC-SA-4.0 | [QuackWorks Underware (Underware by Hands on Katie and BlackjackDuck), vendored — upstream's channel profile and L path, swept by lib/underware.scad. CC-BY-NC-SA — see README "Licensing".](https://github.com/AndyLevesque/QuackWorks/tree/main/Underware) | Modelled as fitted, roof up; print it roof down (flip it in the slicer), no supports. Snaps onto an L channel base of the same x_units, y_units and width_units; height as for the straight top (upstream's L top has no 1% flex compensation). "mount" sits over the corner square. |
<!-- CATALOGUE:END -->

## User overrides

Saved overrides are a layer on top of the catalogue defaults, in the CLI (`foundry defaults`,
`foundry settings`) and in the web app. The resolution order and the commands:
[docs/OVERRIDES.md](docs/OVERRIDES.md).

## Accuracy

`references.yaml` compares each `exact` part against someone else's model of the same standard;
`make refs` fetches the sources and `make verify` runs them. What the shape and fit checks
measure: [docs/ACCURACY.md](docs/ACCURACY.md).

## Licensing

This repository's own files are MIT. Twenty-nine parts are not, and each catalogue entry says so.
[Licences](docs/LICENCES.md) explains each licence in plain words: whether you may sell prints, when
to credit the designer, and what happens when parts are combined. The table below says why each
part carries the licence it does:

| Parts | Licence | Why |
| --- | --- | --- |
| `opengrid/board`, `opengrid/snap` | **CC-BY-NC-SA 4.0** | They run `vendor/QuackWorks` code (the snap through `lib/ogsnap.scad`, which rewrites upstream's module to nest less deeply; the same solid). NonCommercial applies to that use, ShareAlike to adaptations. Upstream licenses *generated tiles* CC-BY, so what you print is unrestricted. |
| `underware/i_channel_base`, `underware/i_channel_top`, `underware/l_channel_base`, `underware/l_channel_top` | **CC-BY-NC-SA 4.0** | They run `vendor/QuackWorks` code (Underware's channel profiles, by Hands on Katie and BlackjackDuck; `lib/underware.scad` sweeps them). Upstream licenses the code *and all parts derived from it* under these terms, so NonCommercial applies to prints too, and ShareAlike to adaptations — a channel with holes cut into it or parts fused onto it is one. |
| `underware/opengrid_i_channel`, `underware/opengrid_l_channel` | **CC-BY-NC-SA 4.0** | They run `vendor/Monokini` code: Pedro Leite's OpenSCAD version of David D's Underware for openGrid ([Printables model 1214427](https://www.printables.com/model/1214427), itself after Hands on Katie and BlackjackDuck's Underware); `lib/underware_opengrid.scad` re-expresses its modules. Monokini's files license the code *and all parts derived from it* under these terms, as David D's model does, so NonCommercial applies to prints too, and ShareAlike to adaptations. Its repository's LICENSE file says AGPL-3.0 instead; the files' own notice, which travels with them into the web app's bundle, is what is followed here. |
| `opengrid/openconnect`, `opengrid/multiconnect` | **CC-BY 4.0** | They run `vendor/opengrid-projects` code (the openConnect head; the snap body, `lib/opengrid.scad`, and the screw body's thread, `lib/ogthread.scad`, both rewritten from it to nest less deeply). Attribution to mitufy, nothing else. The Holes tab's openConnect slot and openGrid thread come from the same library; its MultiConnect slot and the MultiConnect head are this repo's MIT code. |
| `deckmate/innie`, `deckmate/outie`, `deckmate/universal`, the Holes tab's DeckMate socket | **CC BY-NC 4.0** | Mechanism's own STLs (the slim Outie is cut, at render time, from their Adhesive Puck STL), redistributed unmodified under the terms they publish their files under; the Holes tab's DeckMate socket (`lib/deckmate.scad`) is cut from the Innie at render time. NonCommercial applies to the files, to prints of them, to anything fused onto them, and to a part with a DeckMate socket cut into it. The screw pattern's dimensions in `lib/constants.scad` are facts; the generated flange is this repo's MIT code. |
| `klippt/base`, `klippt/clip_mount`, the Holes tab's KLIPPT channel | **CC BY-SA 4.0** | KLIPPT by FH ([printables.com/@bequ3](https://www.printables.com/@bequ3), [model 424351](https://www.printables.com/model/424351-klippt-locking-cable-clip)): the designer's own files (the base STEP tessellated, the screw base and "cable clip small smooth" STLs as published), redistributed unmodified with that credit; the clip mount and the Holes tab's KLIPPT channel (`lib/klippt.scad`) are cut from the clip at render time. ShareAlike applies to adaptations — a part with a base or a clip mount fused onto it, or a KLIPPT channel cut into it, is one, so share it under BY-SA. |
| `modgrid/grid`, `modgrid/connector`, `modgrid/bit_holder` | **CC BY-NC-SA 4.0** | MOD-GRID by 3dedc (TinyToolShop, [MakerWorld model 2811701](https://makerworld.com/en/models/2811701-mod-grid)): rebuilt from measurements of the designer's own STLs (none of which ships here), so adaptations of the design under its terms. NonCommercial applies to the files, to prints of them and to a part with a MOD-GRID pin fused onto it; ShareAlike to adaptations — such a part is one, so share it under BY-NC-SA. |
| `soldr/base` | **CC BY-NC-SA 4.0** | SOLDR by soldr.pro ([Printables model 1471127](https://www.printables.com/model/1471127-soldr-modular-usb-c-powered-soldering-station)): rebuilt from measurements of the designer's own module STLs (none of which ships here), so an adaptation of the design under its terms. NonCommercial applies to the file, to prints of it and to a part with a SOLDR base fused onto it; ShareAlike to adaptations — such a part is one, so share it under BY-NC-SA. |
| `bitbeam/pin`, `bitbeam/pin-joint`, `bitbeam/half-pin`; the BitBeam-style fork option in `modgrid/connector` | **CC BY-NC-SA 4.0** | BitBeam's published pin shape and dimensions ([official guide](https://bitbeam.cc/en/how-to/screws-pins-shafts)), adapted here. NonCommercial applies to the pin files and prints; ShareAlike applies to adaptations. |
| `hsw/wall` | **CC-BY 4.0** | It runs `vendor/hsw-customizable` code (Xander, EdwinEesting, geru). Attribution, nothing else. |
| `goews/tile`, `goews/hanger` | **CC-BY 4.0** | GOEWS by MrExo3D ([goews.ws](https://goews.ws/), [Printables model 1090032](https://www.printables.com/model/1090032-goews-greatly-over-engineered-wall-system)): rebuilt from measurements of the designer's own STLs (none of which ships here), so adaptations of the design under its terms. Attribution to MrExo3D, nothing else; commercial use is fine. |
| `basics/bolt` | **CC-BY 4.0** | One bolt in every system's thread (`lib/threads.scad`). Its openGrid thread is `lib/ogthread.scad`, rewritten from `vendor/opengrid-projects` (mitufy), and its GOEWS thread is sized from MrExo3D's tile (`lib/goews.scad`). Attribution to both, nothing else. Its Multiboard threads are the community's measurements and its tripod threads BOSL2's standard profiles, which carry no terms of their own. |
| `bitbeam/beam`, `bitbeam/plate` | **BSD-3-Clause** | Call into `vendor/bitbeam-lib`. Permissive, just not MIT. |
| `extrusion2020/rail` | **Apache-2.0** | Calls into `vendor/AluminumExtrusionProfile`. Permissive, just not MIT. |
| everything else | MIT | — |

BitBeam's pin shape and dimensions follow its CC-BY-NC-SA guide; its STL pack is not used.
`bitbeam-lib`, a separately and permissively licensed implementation by the same author, supplies
the beam and plate geometry. `technic.scad` supplies the axle profile. NopSCADlib (GPL)
is measured, never called or vendored. The Honeycomb Storage Wall is RostaP's design, whose own
models are CC BY-NC; neither is used here. The wall and the insert run two OpenSCAD
implementations their authors publish under CC-BY 4.0 and MIT. `openscad-wasm` bundles OpenSCAD itself (GPL-2.0) as an
external tool the browser runs, the same way the CLI shells out to `openscad`. The web app's STEP
reader, `occt-import-js`, is Open CASCADE Technology (LGPL-2.1 with the OCCT exception) compiled
to WebAssembly and loaded as a separate file only when a STEP file is imported.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) says how to report a problem, ask for a part and send a change;
security reports go through [SECURITY.md](SECURITY.md).

Start with [AGENTS.md](AGENTS.md): how the pieces fit together, which command proves which kind of
change (`make check` is the minimum before every commit), and the rules that are easy to break.

## Repo layout

```
lib/             constants, slot/joint conventions, shared helpers
parts/           one .scad per part, grouped by system
assemblies/      example compositions of two or more parts
cli/             foundry.py — render/build/preview/goldens/readme CLI
tools/           reference cache + the comparison engine behind `make verify`
references.yaml  what each part is checked against, and how
tests/           soundness, anchors, recorded dimensions, reference checks
web/             browser app (openscad-wasm), and the website around it: landing page, guides
docs/            guides (also published on the website) and packaging notes
vendor/          upstream implementations, as git submodules
refs/            reference cache (gitignored)
```
