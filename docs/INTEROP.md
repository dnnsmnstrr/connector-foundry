# Other tools

Getting a model out of Connector Foundry into a slicer or a CAD program, and a model from one of those in: which file to use, and what survives the trip. Back to the [README](../README.md).

Every export is in millimetres, and every export is a closed solid. The **Export** section is in the
same place in each tab: at the bottom of the sidebar on the Bench and in Holes, and under the
parameters in the Library. Every action in it is also in the command palette (**Cmd/Ctrl+K**, then
type `download`, `open in` or `send`), and `D` downloads the STL from any tab (on a bench that
prints as several bodies, one 3MF with all of them).

## Which file for which job

| You want to | Use | What you get |
| --- | --- | --- |
| Print it | **Download STL** | One binary STL per printable body. Every slicer opens it. |
| Print a bench that has several bodies | **Download 3MF** | One file with every body as its own named object, with its units. A fifth of the size of the STLs. |
| Skip the Downloads folder (desktop app) | **Open in slicer** | The same 3MF, opened directly in your slicer. |
| Print with EasyPrint | **Print with EasyPrint…** | Uploads the generated model to EasyPrint and opens it ready to slice. |
| Change the model in OpenSCAD | **Download OpenSCAD project** | A zip that opens in OpenSCAD on its own: the model's source, every file it includes, your printer settings. |
| Add the model to a checkout of this repository | **Download .scad** | The one generated file, for the repository's `assemblies/` folder. |
| Keep working on a bench later, or on another device | **Download bench file** | A `.bench.json` with the parts, parameters, joints and any imported models. Only Connector Foundry reads it. |
| Edit the model as a mesh | **Copy for Layerling**, **Send to SolidCraft** | The model handed straight to that app, with no file in between. |

There is no STEP export, and that is on purpose: see [Why no STEP export](#why-no-step-export).

## Slicers

**PrusaSlicer, OrcaSlicer, Bambu Studio, SuperSlicer, UltiMaker Cura** and every other slicer open
both files. Use the STL for a single part. Use the 3MF for a bench that prints as several bodies (a
bolted or snapped joint, a pin): each body arrives as a separate, named object that you can arrange
and give its own settings, where a single STL would fuse them into one lump.

- **In a browser**, download the file and open it in the slicer, or drag it from the browser's
  download bar onto the slicer's window.
- **In the [desktop app](DESKTOP.md)**, **Open in slicer** writes the 3MF to a temporary file and
  opens it in the slicer picked under **Settings → Printer → Default slicer**: the program your
  computer opens `.3mf` files with, unless you pick one of the installed slicers it lists
  (OrcaSlicer, Bambu Studio, PrusaSlicer, SuperSlicer, UltiMaker Cura). Nothing is saved to
  Downloads.
- **From the [command line](CLI.md)**, `foundry render … --open` opens the rendered STL in your
  slicer, and `--slicer` or the `FOUNDRY_SLICER` variable picks which one.
- The branded **Print with EasyPrint** button under **Download STL** uploads the model to Prusa's
  EasyPrint:
  [Print from a phone with EasyPrint](GETTING_STARTED.md#print-from-a-phone-with-easyprint).

A website cannot open a desktop slicer by itself: slicers that accept links only take them from
their own model sites. That is why the browser's way is a download, and the direct way is in the
desktop app.

**Orientation.** A part is modelled the way it is used, which is not always the way it prints. Each
part's print note (under its name in the Library) says which face goes on the bed; "flip it in the
slicer" means exactly that. On the Bench, **Fold for printing** and **Split for printing** lay a
part with an openConnect head on its side for a stronger neck: see [Bench](BENCH.md).

**Tolerances are in the file.** The fit clearance and the grid sizes from **Settings** are part of
the geometry you download. Leave the slicer's XY compensation as you normally have it, and change
the fit in the app instead: [Fit it to your printer](GETTING_STARTED.md#fit-it-to-your-printer).

## CAD programs

A download from Connector Foundry is a mesh: triangles, not editable features. Every CAD program
below imports it, and what you can do with it there depends on the program.

| Program | Bring a model in as | Then |
| --- | --- | --- |
| **OpenSCAD** | **Download OpenSCAD project** | Open the `.scad` in the zip's `assemblies/` folder. Every dimension is a parameter you can change. See below. |
| **Fusion** | STL or 3MF, with Insert > Insert Mesh | A mesh body. Convert Mesh turns a simple part into a solid body you can cut and join. |
| **FreeCAD** | STL or 3MF, with File > Import | A mesh object. The Part workbench can turn it into a shape and then a solid. |
| **Onshape** | STL, imported into a document | A mesh you can reference and combine with solids. |
| **Tinkercad** | STL, with Import | A solid shape you can group with others and cut holes into. |
| **Blender** | STL, with File > Import | A mesh object, in millimetres: set the scene's unit scale to match. |
| **SolidCraft** (desktop) | **Send to SolidCraft** in the desktop app | Mesh bodies in the design you have open, one per body of a bench. In SolidCraft's browser version, drop a downloaded 3MF on it. |
| **Layerling** | **Copy for Layerling**, then paste there | An editable mesh, each body of a bench its own. |

Menu names are each program's own and change between versions; the file types are what matter. If a
program asks for units on import, they are millimetres.

### OpenSCAD

**Download OpenSCAD project** is the way to keep a model parametric outside the app. The zip holds:

- `assemblies/<name>.scad`, the file to open. For a Library part it is two lines: the include and
  the call with your parameters. For a bench it is the whole tree of parts and joints; for Holes,
  the model with each hole cut from it.
- `lib/`, `parts/` and `vendor/`: every source file that one includes, and only those, in the same
  folders as in the repository, so the relative includes resolve.
- `assemblies/imports/`: the models you imported, if the bench or the Holes model uses any.
- Your printer and grid settings, written as assignments at the end of the main file, so the model
  comes out the same size as the app's download. Delete a line to get the default back.
- `README.txt`: which file to open, which bodies a bench has, and each part's licence.

Use a 2025 or later [development snapshot](https://openscad.org/downloads.html#snapshots) of
OpenSCAD with the Manifold backend (Preferences > Advanced > 3D Rendering > Backend). The 2021.01
release has no Manifold backend and can take many minutes on these parts.

A bench that prints as several bodies has a `part = "all";` line near the top. Set it to one of the
names listed beside it (and in the README) to render one body at a time, as the app's own
**Download STL** buttons do.

The sources in the zip have their comments removed to keep it small; each file keeps the copyright
and licence notice at its top. The commented sources are in the
[repository](https://github.com/dnnsmnstrr/connector-foundry). **Download .scad** is the same main
file on its own, for a checkout of the repository: put it in `assemblies/`.

A bench too deeply nested to preview in the browser still renders in the OpenSCAD desktop app from
its project: the limit is the browser's, not the model's.

### Why no STEP export

STEP describes exact surfaces: this face is a cylinder of radius 3. OpenSCAD, which builds every
part here, produces triangles, and a triangle mesh written into a STEP file is still a triangle mesh,
only larger, with no cylinder for a CAD program to find. An export like that would promise
editability it cannot deliver. The two honest routes are the mesh (STL or 3MF, which every CAD
program imports) and the source (the OpenSCAD project, where each dimension is still a number you
can change).

## Bringing a model in

**Import STL / STEP / 3MF…** is on the Bench's and the Holes tab's start screens and in the command
palette; dropping a file on either tab does the same.

| File | What happens |
| --- | --- |
| **STL** | Used as it is, in millimetres. |
| **STEP** (`.step`, `.stp`) | Converted to a mesh in your browser, in millimetres whatever unit the file declares. |
| **3MF** | Unpacked and scaled to millimetres by the unit it declares. A file with several bodies asks which to use. |

The model is checked on the way in: welded, its faces turned the right way out, and refused with
an explanation if it is not a closed solid. Your file never leaves your device and is never changed.

- **On the Bench**, an imported model becomes a part. Click one of its flat faces to put a slot
  there, and anything in the Library attaches to it: [Bench](BENCH.md).
- **In Holes**, it becomes the model you drill: screw holes, heat-set insert bores, magnet pockets
  and connector sockets, snapped to its faces: [Holes](HOLES.md).

A mesh from another program that will not import usually has open edges. Most slicers and mesh
editors have a repair command; export from there again and it goes in.

### Open a file with the app

A model can also come to the app from outside it, without the Import button:

| Where | How | What happens |
| --- | --- | --- |
| **Desktop app, macOS** | Right-click an STL, STEP or 3MF file in Finder > Open With > Connector Foundry, or drop the file on the app's Dock icon | The app opens (or comes to the front) with the model in the Bench's import. |
| **Desktop app, Windows** | Right-click the file > Open with > Choose another app > Connector Foundry | The same. The installer does not make the app the default for these types: your slicer keeps them. |
| **Installed web app, on a computer** (Chrome or Edge) | Right-click the file > Open with > Connector Foundry | The same. The browser asks once whether the app may open such files. |
| **Installed web app, on Android** | Share the file from a file manager or another app, and pick Connector Foundry | The same. |
| **Any of them, from a terminal** (desktop app) | `"Connector Foundry" bracket.stl` | The same. |

The model goes to the Bench as a new base part, or to Holes as the model to drill when Holes is the
open tab. A `.bench.json` opened with the desktop app, or dropped on the Bench, loads that bench.
A bench you are working on is not replaced without a question, and Undo brings it back.

"Installed web app" means the app added with Settings > **Install the app**
([Getting started](GETTING_STARTED.md)); a browser tab cannot be offered by the system's file
manager. iPhones and iPads do not offer web apps as a place to open or share a file: use the
Import button there.

## Between devices and people

- **A link.** The address bar holds your bench as you work. **Send this bench to another device**
  (in the command palette) shares or copies it. Imported models are too big for a link. A part or
  a preset on its own has a short one, such as `connectorfoundry.org/app/#gridfinity-base`
  ([Save and share](GETTING_STARTED.md#save-and-share)).
- **A bench file.** **Download bench file** carries everything, imported models included; **Import
  bench file…** opens it anywhere, in a browser or the desktop app.
- **Settings.** **Export settings…** and **Import settings…** in Settings move your printer
  settings, saved defaults and part list between a browser and the desktop app.

## Scripts and AI agents

- The [command line](CLI.md) renders any part to an STL without a browser, for a Makefile or a
  batch of sizes.
- An AI agent can work the app through tools it offers: a browser's own agent with WebMCP, and a
  coding agent such as Claude Code, Codex or Cursor through Chrome DevTools for agents. See
  [AI agents](AI_AGENTS.md).
- The desktop app serves the same tools to coding agents over MCP, exports included, saved where
  you choose with no dialog: [Let coding agents use it](DESKTOP.md#let-coding-agents-use-it).

## Licences travel with the model

A part's licence applies to its STL, its 3MF and its OpenSCAD project alike, and to anything fused
onto it on the Bench. Some systems' parts are non-commercial or ShareAlike. Before you sell prints
or publish a changed part, read [Licences](LICENCES.md).
