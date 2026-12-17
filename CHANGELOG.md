# Changelog

What changed in each release of Connector Foundry: the web app, the desktop apps, the CLI and the
parts themselves. The desktop downloads are on the
[releases page](https://github.com/dnnsmnstrr/connector-foundry/releases); the web version always
runs the latest `main` at https://connectorfoundry.org/app/.

## Unreleased

## 0.8.0 — 2026-12-17

- **Pictures to post.** https://connectorfoundry.org/marketing/ has the project's pictures for
  posts and stories: a card for each audience (Gridfinity, wall systems, cameras, bikes, desks,
  the workshop, OpenSCAD, AI agents) in square, wide and story sizes, a five-picture carousel,
  and a 4:3 set with annotated screenshots and a GIF for Printables. Each has a Download, and on
  a phone a Share button that hands the picture to another app. The page is not linked from the
  site or listed for search engines.
- **Part pictures that look like the printed part.** Every part's picture (the README's table, the
  app's part rows, the website's part cards) was OpenSCAD's own screenshot: flat blue with orange,
  teal or red wherever a part's source cut or coloured something, and mostly a view of the plain
  face a part mounts by. They are now photographs from one studio: one plastic in the app's own
  blue, a soft key light, the shadows a room gives (dark in holes and corners, soft on the table),
  and each part turned to show the side that does the work: a bin base its feet, a snap its
  clips, a ball stud its ball. `node scripts/gallery-renders.mjs` in `web/` draws them, from the
  browser build of OpenSCAD and three.js in a headless browser, so no native OpenSCAD is needed;
  `make preview` runs it for every part. The Multiboard peg has a picture now too. `foundry
  preview`, which made the old ones, is gone, and with it the CLI's need for Pillow.
  The intro video's two cuts are filmed again, so the part picker in them shows the new pictures.
- **Every part and every preset has a page on the website.** `connectorfoundry.org/parts/gridfinity-base/`
  is the bin base, `…/parts/opengrid-lite-snap/` the Lite snap: the same names as the short links
  into the app. A page shows the part's picture, its print note, the settings you can change, where
  its geometry comes from and its licence, and **Open it in the app** opens exactly that part or
  setup. A link to one, shared in a chat or a post, now shows that part's name and picture rather
  than the same card for every link, and a search for a part by name has a page to land on.
  `…/parts/` lists them all by system, and the front page's gallery cards lead to these pages (they
  opened the app directly); the site map names every one.
- **Presets: find a setup by the name you know it by.** Some things people ask for are a part with
  one setting changed, which no search found: openGrid Lite is the board and the snaps with
  **Variant** on lite. The catalogue now names such setups. Type `lite` in the command palette
  (Cmd/Ctrl+K) or in the Library's **Search parts…** and **openGrid Lite snap**, **openGrid Lite
  board** and the Lite openConnect and MultiConnect snaps are there, each opening the part with
  that setting made; the Bench's and Holes' own part pickers find them too. The first fourteen also include the openGrid Heavy board, a solid Gridfinity
  bin to cut your own pockets into, a bin base with magnets, a MagSafe mount for a magnet ring,
  and assemblies that open on the Bench: a MagSafe mount with a GoPro buckle and the five pairs
  from the website's front page.
- **Short links to parts and presets.** Every part and every preset has a link you can read and
  type: `connectorfoundry.org/app/#gridfinity-base` opens the bin base on the Bench,
  `…/app/#opengrid-lite-snap` the Lite snap, `…/app/#magsafe-gopro` the assembly. The address bar
  shows the short link for as long as the bench is exactly that and changes to the full link at
  your first edit, as before. `#bench=gridfinity-base` and `#mode=bench&bench=gridfinity-base` say
  the same, a preset's palette row has **Copy link**, and the website's front page's "open on the
  Bench" button uses the short links. A link with a bench in it now opens on
  the Bench when it names no tab (it opened the Library, with the bench waiting on the next tab).
- **The website's parts gallery comes a page at a time.** Every part at once was a wall of about
  sixty cards, on a phone a scroll of sixty. A page is now three full rows of the grid (fifteen
  cards on a wide screen), six cards on a phone, with Previous and Next under them; a system filter
  starts on its first page, and resizing the window keeps the cards you were looking at.
- **AI agents: find it, and get in from a browser too.** Settings has a new section, **AI agents**
  (in the command palette: **AI agents…**, or type `mcp`), which says which way in is open and
  copies the setup for each. In a browser it shows whether the browser hands the app's tools to
  its own agent (WebMCP) and how to switch that on in Chrome, and it copies the setup that lets a
  coding agent (Claude Code, Codex, Cursor and others) work the web app through Chrome DevTools
  for agents, with no desktop app. In the desktop app the section replaces **Coding agents**: the
  setup is now written out for Claude Code, Codex, Gemini CLI and as JSON for the rest, shown
  before you copy it. Both say what an agent last did. A new guide, **AI agents**, has all of it
  step by step, and the landing page says the app can be driven at all.
- **AI agents: current standards.** The web app registers its tools with the WebMCP draft's
  current API (`window.toolManager`) as well as the one Chrome 150 to 159 has, so they keep
  working when Chrome moves; every tool now declares what it returns (an output schema), and the
  browser is asked to wait for the tools before its agent first looks at the page. The desktop
  app's MCP server speaks the stateless 2026-07-28 revision beside the older ones, returns
  structured results, marks which tools change or replace something, and describes itself with an
  MCP Server Card (`/mcp/server-card`, to programs on your computer only). The website has an
  `llms.txt` and an AI catalog (`/.well-known/ai-catalog.json`) for agents that read the site. The
  server's part needs the full app update, not only the interface's.
- **The licence, where the download is.** Under each tab's **Export** heading is now the licence
  of what you are about to download, as a link to its section of the
  [licences guide](docs/LICENCES.md): one part's in the Library, every fused part's on the Bench,
  and in the Holes tab the part's plus that of a DeckMate, KLIPPT or openConnect cutout. Until now
  only the website's part cards and the OpenSCAD project's README said it.
- **On a phone, the Library's buttons stay put.** **Download STL** and **Print with EasyPrint** no
  longer slide up the view when the drawer opens: they stay over the closed drawer, and the open
  one covers them.
- **Website: open the hero's pair on the Bench.** A pencil button beside the pause under the landing
  page's 3D view opens the pair on show in the app, already attached and ready to change.
- **The website has a Content-Security-Policy.** Every page now says where its scripts, frames
  and data may come from: the site itself, YouTube's no-cookie player for the guides' videos, and
  EasyPrint for **Print with EasyPrint**. If a shared bench link or an imported file ever got
  markup past the app's checks, the browser would refuse to run it or send anything elsewhere.
  Nothing changes for anyone using the site.
- **Light theme.** Choose **Appearance** in Settings → General to switch between dark and light
  themes. The choice is saved in this browser; **Toggle dark / light mode** is also in the command
  palette.
- **Print with EasyPrint opens directly.** The extra sheet is gone: Library and Holes upload their
  STL, and the Bench uploads all bodies together as one 3MF, after reserving the EasyPrint tab during
  the click. A branded EasyPrint button now sits beneath **Download STL** for prominence. Desktop and
  store apps open EasyPrint and keep manual upload available because their web views cannot post the
  model into a new tab.
- **Desktop app: pick the slicer.** Settings → Printer has a **Default slicer**: the program
  **Open in slicer** starts, from the slicers found installed on the computer (OrcaSlicer, Bambu
  Studio, PrusaSlicer, SuperSlicer, UltiMaker Cura, and on a Mac ElegooSlicer, Creality Print and
  AnycubicSlicerNext). **System default**, the program the computer opens `.3mf` files with, is
  what it did before and still does until one is picked. "Default slicer…" in the command
  palette sets the same. A picked slicer that is later removed opens the system's own again.
  This needs the full app update, not only the interface's.
- **AI agents can drill holes.** A new tool, `add_holes`, for the browser's AI agent (WebMCP)
  and for coding agents in the desktop app (MCP): holes in the Holes tab's model by a side of it
  (top, bottom, front, back, left, right) and the coordinates across that side, where a person
  clicks a face. They are of the tab's type for new holes, or one named for the call (an M3
  screw, a Skådis slot), which can be turned on its face and given its own sizes (a rectangular
  cutout 23 mm square and 2 mm deep is a pocket). A spot off the model, on a slope or on
  a hole already there takes none, and the agent is told which and why. A call is one step to
  undo, and its holes end up selected. `get_app_state` now gives an agent what it needs to aim:
  the model's box, the type new holes get, and each hole's side and position. Before, an agent
  could open a model in Holes and pick a hole type, but not place a hole.
- **Side to side on the Bench.** A part with side slots of its own (a BitBeam beam or plate)
  attached to a slot that faces sideways now goes on by one of them, so the two lie flat beside
  each other with their holes in line, instead of standing on end on that face. "Attached by"
  in the part's sidebar entry picks another of its sides, or its top. A BitBeam beam has a slot
  on each long side now.
- **One slot on each side of a BitBeam plate**, on its middle hole, in place of one on every
  side hole and another at the edge's center: four markers round a plate instead of four per
  edge. A part goes anywhere along the edge with its shift, the arrow keys or Measure's pin. On
  a plate with an even number of holes along an edge the slot moved half a hole, off the gap
  between two holes and onto one, and a part a saved bench has there moves with it. A part a
  saved bench has on one single side hole stays where it is.
- **The arrow keys nudge the selected part on the Bench.** One step of the Grid setting across
  its slot per press, ten with Shift, in the direction the key points in the scene whichever way
  the part is turned, as they already move a hole in the Holes tab. Stepping a part to the next
  open slot with the arrows now needs Move armed first (`M`), and keeps it armed.
- **Measure, on the Bench.** The toolbar's Measure (or `E`) shows how far each side of the
  selected part is from the same side of the part it sits on, live while the arrow keys nudge
  it. With nothing selected, the face under the pointer shows its size, guides and the distances
  to its edges, and a click pins that exact spot: click the pin to attach a part there.
- **Parts on a side face can be clicked in the scene.** A catalogue part attached to the side of
  another is selected by a click on it, and outlined, like a part on top; before, only its name
  in the sidebar selected it.
- **The intro video has a page.** https://connectorfoundry.org/intro/ plays the 22-second video,
  in the vertical layout on a phone held upright and the landscape one everywhere else (turn the
  phone and it follows, carrying on where it was). A Layout field picks either by hand, and
  "Copy link" and "Download" give the direct link to, or the file of, the version shown.
- **The web app's update notice names the version.** "Version 0.8.0 is ready. Reload to update."
  in place of "A new version is ready", as the desktop app's has it, and "Updated to version
  0.8.0" after the reload. Between two releases the site still gets newer builds of the same
  version, and the notice says so ("A newer build of version 0.7.0 is ready"). The button's
  tooltip and the palette's **Reload to update** say the same.
- **The desktop app's menu bar has the app's own items, under the keys other apps use.**
  **Cmd+,** opens Settings from the app's menu on a Mac, **Ctrl+,** on Windows and Linux.
  **Cmd/Ctrl+O** (File → Open…) asks for an STL, STEP or 3MF model or a bench file and opens it
  as a file dropped on the window is; **Cmd/Ctrl+E** (File → Export STL…) downloads the open
  tab's STL, as `D` does. **Cmd/Ctrl+F** goes to the search, as `/` does (Edit → Find…), and
  **Cmd/Ctrl+1**, **2** and **3** switch to the Library, the Bench and Holes (View, with the
  open tab ticked). They work while typing in a field too. The single keys (`S`, `D`, `1` to
  `3`, `/`) stay as they are, and in a browser those chords remain the browser's own. Installed
  apps get this with the full update, not an interface update.
- **Settings is a preferences window.** Twice as wide, with its sections listed down the left
  (General, Printer, Part list and, in the desktop app, Coding agents and Updates) and one shown
  at a time; on a phone the list is a row of tabs over it. A section's settings are grouped in
  cards, and a setting with one value is a row with its control at the right. The grid sizes are
  under Printer; the Grid, the Bench's start and the backup are under General. A × at the top
  right closes it, as Esc and a click outside do.
- **The desktop app's GitHub link is in Settings**, beside Guides, instead of in the header,
  which is the window's title bar there. The web app keeps it in the header.
- **Cmd/Ctrl+A selects every hole in the Holes tab**, as `A` does, and no longer every word on
  the page anywhere else. In a text field it still selects the field's text.
- **Open a file…, in the command palette.** One file chooser for a model or a bench file from
  any tab: a model goes to the Bench's import (to Holes's, when that is the open tab), a bench
  file loads that bench.

## 0.7.0 — 2026-12-06

- **The front page's 3D view can be paused.** A pause button after the example pairs holds the
  parts, the turning and the headline where they are; pressed again, they carry on from there. A
  paused view still turns under the pointer, and a pair picked meanwhile is shown joined.
- **A part's note in the Library is three lines.** The longer ones ran to seventeen and pushed the
  parameters and the preview down the page; the rest is behind "Show more" under the note.
- **The GoPro buckles are the Double-prong and the Triple-prong buckle.** `gopro/male` and
  `gopro/female` are now `gopro/double` and `gopro/triple` (files `parts/gopro/double.scad` and
  `triple.scad`, modules `gopro_double()` and `gopro_triple()`); searching for "male", "female",
  "two-prong" or "three-prong" still finds them. A saved bench, link or script that names an old
  id has to be changed to the new one.
- **Slice, in the Holes tab.** A preset in the Plain group that cuts off everything on one side
  of a plane: square to the face you click, through the point you click, the side the arrow
  points to. A button on its label swaps the side that goes; turn it for a cut at an angle.
- **The hole types are sorted into four categories.** Drill & Cut, Tap & Thread, Standards &
  Systems and Things head the Holes tab's groups, which were one list of 27; the palette's
  "Hole type…" follows the same order, and a category's name finds everything under it.
- **`/` in the Holes tab searches the hole types.** With a model open it focuses the search over
  the presets (opening the sidebar if needed) instead of leaving for the Library's part search;
  "Search the hole types" in the command palette does the same, and the empty box shows the key.
- **Holes for batteries.** A Batteries group in the Holes tab: holes that stand an AAA, AA, C, D,
  CR123A, 18650 or 21700 cell or a 9 V block half in, and pockets for CR2032, CR2025, CR2016,
  CR2450 and LR44 coin cells, each 0.5 mm over the largest cell of its size.
- **A Picatinny rail and a clip for it.** The slotted accessory rail of MIL-STD-1913, any number
  of slots long, for lights and other clamp-on accessories, and a clip that snaps onto the rail
  from above, held in a recoil slot by a rib (or sliding, without one). Parametric: not yet tried
  on a real rail or in a real clamp.
- **More camera parts.** A cold shoe and the foot that slides into one (ISO 518), a ball joint in
  the usual ball sizes (a ball stud, a socket and the threaded collar that closes it), an
  Arca-style clamp for the plate the catalogue already had, a clamp for one Ø15 rig rod or a pair
  60 mm apart, and a 5/8" light-stand spigot with its receiver. The clamps lock with an M5 screw
  and nut. All are marked parametric: none has been checked against bought gear yet.
- **Bike parts.** A new Bike system: a two-piece clamp for a handlebar, a seatpost or any round
  tube, a plate that bolts onto a frame's bottle cage bosses, a clamp across a saddle's rails, and
  both halves of the quarter-turn mount bike computers twist into. Fuse a GoPro buckle, a ball stud
  or a cold shoe onto one on the Bench. Also parametric, and not yet checked on a bike.
- **A VESA plate and a DIN rail clip.** A plate with a monitor's 75 mm or 100 mm hole pattern (or
  both), and a clip that snaps onto a 35 mm top-hat rail. Both parametric, neither tried on the
  real thing yet.
- **Download OpenSCAD project.** Every tab can now save the model as a zip that opens in OpenSCAD
  on its own: the model's source, every file it includes (and only those), the meshes it imports,
  any models you imported, and your printer and grid settings, with a README that says which file
  to open and what each part's licence is. **Download .scad** alone only ever worked inside a
  checkout of the repository. A bench too deeply nested to preview in the browser renders from its
  project in the OpenSCAD desktop app, and the error now says so.
- **An [Other tools](https://connectorfoundry.org/docs/interop/) guide.** Which file to use for
  which slicer or CAD program (PrusaSlicer, OrcaSlicer, Bambu Studio, Cura, Fusion, FreeCAD,
  Onshape, Tinkercad, Blender, OpenSCAD, SolidCraft, Layerling), what each import format does, how
  a bench moves between devices, and why there is no STEP export.
- **Tips that stay in view.** The explanation behind a **?** opens above its field when there is
  no room for it below, instead of running out of the bottom of the dialog.
- **Open the app directly.** A new setting (Settings, under Editing, and in the command palette)
  sends you from the website's front page straight to the app when you open it again, in that
  browser. The front page stays reachable: from a guide, from a link to one of its sections, or
  with `?home` after its address.
- **Open a model with the app.** The desktop app takes an STL, STEP or 3MF file from Finder's
  **Open With** menu, a drop on its Dock icon, Windows' **Open with** or the command line, and a
  `.bench.json` the same way. The installed web app is offered for those model files by the file
  manager on a computer (Chrome, Edge) and in Android's share sheet. The model opens in the Bench's
  import, or in Holes's when that is the open tab. Neither app makes itself the default for these
  types. A bench file dropped on the Bench now loads too. See
  [Other tools](https://connectorfoundry.org/docs/interop/#open-a-file-with-the-app).
- **One Export section, the same in every tab.** The Bench's and the Holes tab's stack of buttons
  is now one filled **Download STL** with two short lists under it, **Other formats** and **Send
  to**; the Library has the same section under its parameters, which gives it **Download 3MF** as a
  button for the first time. "Download config" and "Import config…"
  are now **Download bench file** and **Import bench file…** (searching the palette for "config"
  still finds them).
- **More keys.** `D` downloads the model in every tab (a bench that prints as several bodies: one
  3MF with all of them). On the Bench, `B` selects the base part and `R` / `Shift+R` turn the
  selected part a quarter turn. In Holes, `A` selects every hole and `R` repeats the selected one.
  All are on the `?` sheet and beside their commands in the palette.
- **Clearer words.** Hints name the key your keyboard has (Alt on Windows and Linux, Option on a
  Mac) instead of always "Option". An imported file is a "model" and a Library part a "Library
  part" everywhere; holes are "deleted" and bench parts "removed", in buttons, tooltips and undo
  alike. The "exact" and "parametric" badges say what they mean when you rest the pointer on them,
  and the errors for a bench too complex for the browser say what to do next.
- **A tidier look.** Every button now answers the pointer with a hover state, a disabled button
  no longer shows the "busy" cursor, an empty tab has one filled button and one outlined one
  instead of two filled, checkboxes use the app's blue, and section headings and the palette's
  secondary text are light enough to read (they were under the 4.5:1 contrast WCAG asks for). The
  command palette's field, the sidebar's resize handle and the collapsed sidebar's button show
  keyboard focus, which they did not. Under it, the app's colours, corner radii, type sizes and
  shadows are now one short list of design tokens instead of some 80 colours and 18 sizes written
  out rule by rule, many a shade or a fraction of a pixel apart: keycaps, the pills over the 3D
  view, error messages and section headings each look the same wherever they appear, and a
  disabled control looks disabled the same way everywhere. **Open in Slicer** is now **Open in
  slicer**, like the other buttons, and "catalogue default" is plainly "the default".

- **Send to SolidCraft.** With [SolidCraft](https://solidcraft.io/)'s desktop app running, the
  desktop app's **Send to SolidCraft** (in the Library, Bench and Holes, and in the command palette)
  inserts the model into the design you have open there, each body of a bench as a mesh body of its
  own, with no file to save and drag over. It needs SolidCraft's Preferences > Assistant > "Let AI
  agents connect" on.
- **A [Licences](https://connectorfoundry.org/docs/licences/) guide.** Each licence in the
  catalogue in plain words: whether you may sell prints or files, when to credit the designer,
  what ShareAlike asks of a changed part, and which licence a part combined on the Bench carries.
- **A [Legal and privacy](https://connectorfoundry.org/docs/legal/) page.** That Connector
  Foundry is independent of the companies and designers whose systems its parts fit, that printed
  parts are not load rated, and what the site and the apps store: nothing leaves your device, and
  there are no cookies, accounts or analytics. The footer links to both.
- **The website has a `favicon.ico`**, for the browsers, feed readers and link previews that ask
  for one at the site's root instead of reading the page's SVG icon.
- **The website moved to [connectorfoundry.org](https://connectorfoundry.org/).** Its pages and
  navigation were broken there at first: the build still pointed every asset and link at the old
  GitHub Pages path, `/connector-foundry/`. Old `dnnsmnstrr.github.io/connector-foundry/` links
  redirect to the new address, bench links included.
- **Links to the website show a preview.** Shared on Discord, Slack, Reddit, X or Mastodon, a
  link to the site, the app or a guide now shows a picture card with the page's title and
  description. Search engines get each page's canonical address, a sitemap and robots.txt, and a
  mistyped address shows Connector Foundry's own 404 page with links back to the app, the parts
  and the guides.
- **The landing page's headline turns over sooner on a phone.** Its 3D view sits below the fold
  there, and the headline used to wait for it, unchanged until you scrolled down. While the view is
  mostly out of sight, the headline now moves on every 3.4 seconds, then slows to the view's own
  pace once you scroll to it.

## 0.6.0 — 2026-11-22

### Parts and Holes

- **Holders for every Flic device** (Flic): the Flic 2 button, the Duo (and the Cue and Mic,
  which share its housing), the Twist, the Hub Mini and the Hub LR. Each one is sized from the
  model Flic published of that device, and each device's model has been checked to fit in its
  holder. The button, Duo and Hub Mini snap into a cup whose lip catches the device's rounded
  front edge. The Duo's cup has a pocket for the steel wall plate its magnets hold on to, and the
  Hub Mini's has a slot for its USB-C cable. The Twist stands in a low ring that stops short of
  its turning ring. The Hub LR slides into a sleeve that is open at the end with its ports.
  Attach any of them to a board, a wall plate or another part on the Bench. None has been
  printed yet.

- **A Bolt, in every system's thread** (Basics): one part whose **Thread** is openGrid's snap
  thread, a Multiboard tile's big or small thread, GOEWS's M14 × 2 (the bolt that locks a hanger
  plate) or a tripod's 1/4"-20 or 3/8"-16, at any length, under a hex, knurled or round head with
  an optional screwdriver slot, or with no head at all: a threaded stud to fuse onto another part
  (attached on the Bench, it starts that way), or with the slot a grub screw. The head is sized from the thread, so one **Head overhang** suits
  them all; fuse a knob or a hook onto it on the Bench and it screws in with the bolt. Each thread
  is checked in its system's hole (and the small Multiboard one in Underware's threaded mounting
  hole); none has been tried against a printed part yet, so print one bolt before a batch.
- **The openGrid snaps can be attached to another part on the Bench**: the Snap, and the
  openConnect and MultiConnect snaps with their snap body (set **Body** back from "none"). On a
  Gridfinity bin base, or on anything else, the preview failed with "This combination nests too
  deep for this browser's OpenSCAD build" (in every browser and in the desktop and phone apps):
  the snaps' models were nested so deeply that they only just rendered on their own. They are now
  built flat. The shapes are the same, checked against the originals in every variant.
- **The BitBeam axle renders in a third of a second in the browser, every time.** At some lengths
  (which ones changed from build to build) it took nearly four seconds: the browser's OpenSCAD failed
  on the way the axle's edges were rounded and started over with its slow method. The same shape is
  now built without that step.
- Added a Multiboard **Peg** and a matching adjustable octagonal socket preset in Holes.
- **The BitBeam axle no longer resets curve detail to nothing.** It set OpenSCAD's `$fa` and `$fs`
  from constants it never loaded, so every render of it warned about unknown variables, and a bench
  or script that included the axle before any other part drew every curve in 0.01 mm facets (a
  10 mm sphere: 19.7 million triangles, a minute and a half). The axle's own shape is unchanged.

### App

- **Open in Slicer and direct 3MF export.** The desktop app now has **Open in Slicer** in the Library,
  Bench and Holes (and in the command palette), writing a temporary 3MF — with every body in one file
  on the Bench — and opening it directly in your default or installed slicer without a Save dialog.
  The web and desktop apps also offer **Download 3MF** directly in the Bench, Holes and the command
  palette, and `foundry render` accepts `--open` and `--slicer` on the command line.
- **The Bench gives the selected part's size too.** With a part selected, the line under the
  Bench's title follows the whole bench's outside size with that part's own: "Outside: W 25.58 ×
  H 16.8 × D 25.58 mm · Bolt: W 16 × H 10 × D 16 mm".
- **Previews render sooner, most of all on a phone and on the Bench.** A render used to read the
  BOSL2 library once for every file that includes it; now once. A simple part's preview takes
  about half as long (a plate 300 ms → 125 ms on a laptop, a GoPro mount 235 → 140 ms), and each
  Bench edit about a third (attaching a part 1.2 s → 0.5 s); a phone saves several times those
  amounts. The models are the same.
- **The app downloads a third less before its first preview.** The DeckMate and KLIPPT meshes
  (1.1 of the 2.9 MB of OpenSCAD sources the app fetched) now load only when a part, a bench or a
  Holes socket uses them, so a phone opening any other part skips them.
- **Hole sizes read whole on a phone.** The Holes fields sat three to a row beside their finger-sized
  + and − buttons, which left room for one digit: a 20 mm width read "2". They are two to a row on
  touch screens now.
- **Field explanations on phones and tablets.** About fifty fields in Holes and on the Bench explained
  themselves only on mouse hover, which a touch screen never shows; there they now have a "?" to tap.
- **A tick or a choice in the Bench's sidebar renders at once**, as it already did in the Library;
  a typed value still waits a moment for the next keystroke.
- **Bench and Holes edits render sooner in Safari** (on iPhone and iPad too). Safari's background
  renderer runs out of room on most benches and Holes models, so the app has been rendering those
  a second time on the page; it now goes straight there for the rest of the session once a bench
  has needed it, about a fifth sooner per edit.
- **Importing a large model no longer freezes the page while it is checked.** The watertightness
  and winding check (over a second for a 200,000-triangle scan on a phone) runs in the background,
  so the "Checking…" message shows and the page keeps responding.
- **Large imported models freeze the page for less long.** Importing a detailed STL, STEP or 3MF
  and drilling holes into it merges the mesh's corners about seventeen times faster: for a
  200,000-triangle model on a phone-class processor, the pause after **Use this mesh** went from
  0.9 s to 0.3 s and the one after each new hole from 0.6 s to 0.15 s.
- **A tick or a choice renders at once.** In the Library, ticking a checkbox or picking from a
  list starts the preview straight away instead of after the 0.4 s pause that typing a number
  waits for.
- **Mobile touch target accessibility and UI improvements.** All landing page and website links (`.text-link`, `.download-more a`, `.hero-release`) and interactive inputs now meet the 44 px minimum touch target sizing on coarse pointer devices; desktop-only keyboard cues are hidden on touch screens.
- **Bench joints no longer hit OpenSCAD stack limits.** Bolted, snap-fit, and pin joints un-nest intermediate flanges into sibling attachments off the parent slot, eliminating WebAssembly recursion crashes (`original is not a function`, `memory access out of bounds`) when bolting rounded parts like the Basics plate or stacking multiple joints.
- **Holes keeps the view while editing.** Moving a hole no longer changes the camera position to fit the updated mesh.
- **Precise slot placement on imported models.** Face guides and snap points appear before the first slot; add multiple slots on a face, and use Measure or hold Option to see distances to its edges and center.
- **Parameters, slots and joints in plain words.** A part's fields say what they set and in what
  unit (**Width (cells)** rather than `gx`, **Corner radius (mm)** rather than `r`); the parameter's
  own name shows when the pointer rests on its label, and is still what the CLI, bench files and
  links use. A Bench slot is named by where it is (**Centre**, **1 right, 2 front of centre**) rather than
  `mount_1_-2`, joints read **Fused (one piece)**, **Bolted**, **Snap-fit**, and a resize label
  counts "3 cells" rather than "gx 3".
- **One main button per view.** In the Bench's Export, Download config is outlined beside the
  filled Download STL; Start over and Holes' Pick another model are quiet text buttons; on a phone,
  Find a part is outlined beside Print….
- **Drawer tabs on the handle.** On a phone or a tablet, the Library's Parameters and Parts tabs and
  Holes' Holes and Hole types tabs sit on the drawer's handle instead of a title that repeated them.
  They show while the drawer is closed, and a tap on one opens the drawer on that tab. Tablets get
  the tabs too: the Library's form moves from beside the view into the drawer, as on a phone.
- **The model stays in sight on a phone.** With the drawer open, the 3D view centres and fits the
  model in the part of the screen the drawer leaves, instead of behind it.
- **Plainer wording across the app and Settings.** Shorter hints in the Bench and Holes headers and
  sidebars, and shorter explanations in Settings. The Bench calls its first part the base everywhere
  (**Select base**, **Base parameters**), and its export buttons name each body's part instead of
  an id (**Download STL** when there is only one). In Settings, System units is now **Grid sizes**
  (Gridfinity cell size, MOD-GRID hole spacing), and the Bench option moved under Editing.
- **Questions in the app's own dialog.** Replacing a bench or your holes, deleting a preset,
  importing settings and making a new MCP token now ask in the app's own dialog instead of the
  browser's. Some browsers answer the browser's "no" without showing it, which made **Add Holes**
  (and Pick another model, Open in Bench over a bench) look like it did nothing.
- **System pitches are adjustable.** Settings can tune Gridfinity's cell pitch and MOD-GRID's hole spacing; the Library, Bench and Holes tab use the same saved values.
- **Part search shows its `/` shortcut.** A small key hint beside the search field makes the quick
  search key easier to discover.
- **Settings shows the interface version.** In the desktop app, Updates lists the running app
  version and the interface version separately, even when they match.
- **Find a part opens the phone drawer fully.** The search list reaches the top of the screen before
  the keyboard appears, keeping the results visible.
- **Settings has a custom gear icon.** The Settings button and command palette now use a drawn
  icon instead of a system emoji, so its appearance stays consistent across platforms.
- **The command palette's Back and Close buttons have tooltips**, with the Escape key where it
  does the same.
- **Mobile releases build on EAS.** A version tag now starts cloud builds for iOS and Android, with
  the current web app synced into each Capacitor package.
- **Coding agents export without a Save dialog.** In the desktop app, a Download or Export command an
  agent runs over MCP saves its file straight away and tells the agent where: to the folder or file
  the agent names (`saveTo`), or else to the folder shown in **Settings → Coding agents**, Downloads
  unless you change it there. A second file of the same name is numbered rather than replacing the
  first.

### Workspace

- **Your work comes back after a relaunch.** Closing and reopening the app — in a browser, or the
  desktop app updating itself — now returns to the tab you were on, the Library's selected part,
  the bench with its imported meshes, and the model and holes on the Holes tab. The workspace is
  kept in the browser's storage, written as you work and when the page goes away; a bench link
  still wins over it, and settings backups leave it out. Imported meshes too large for that
  storage aren't kept between launches (export a config to keep one). The update warnings about
  losing the Holes tab or imported meshes are gone, since nothing is lost.

### Parts

- **GOEWS.** A new system: `goews/tile`, the Greatly Over Engineered Wall System's wall tile, as
  hex cells (42 mm across, every other row half a cell over) or GOEWS GRID's 42 × 36.373 mm
  rectangles, any number each way; and `goews/hanger`, the hanger plate every GOEWS accessory
  hangs by, any number of units wide, to fuse onto any part so it hangs on a GOEWS wall. Rebuilt from
  MrExo3D's files and checked against them; CC-BY 4.0, like GOEWS itself.
- **Underware cable channels.** Hands on Katie and BlackjackDuck's under-desk cable channels:
  a straight channel and an L corner, each as its base and its snap-on top, sized in 25 mm units,
  with the top's inside height and the base's mounting (threaded snap, Multiboard or Multipoint
  screw, magnet, wood screw or flat) as upstream offers them. Their profiles are upstream's own
  (QuackWorks, CC-BY-NC-SA). Cut cable exits into them on the Holes tab, or fuse a hook or a
  connector onto a top's roof slots or a base's underside on the Bench.
- **Underware for openGrid.** David D's one-piece channels, whose walls end in grips that snap
  straight into an openGrid board, with no base: `underware/opengrid_i_channel` and
  `underware/opengrid_l_channel`, sized in openGrid's 28 mm cells, any length, width and height.
  They come first in the Underware list. The geometry is Pedro Leite's Monokini (CC-BY-NC-SA),
  checked against Monokini's scripts and David D's own files. The L's curved wall is solid all the
  way up, where Monokini's turns into thin slots above about 10 mm.
- **MOD-GRID pin styles.** The Library and Bench's MOD-GRID pin now offer the existing compliant
  snap, a screw-expanded dowel with an adjustable screw diameter, and a 4 mm BitBeam-inspired
  square fork pin. The two new styles are fit prototypes; the compliant style remains the default.
- **BitBeam pin.** Attach a one-sided BitBeam pin to a part; it defaults to one unit (8 mm), has a
  solid mounting end, and a flexible fork only at its projecting tip. Enter any length from half
  a unit through 16 units. Part searches also match catalogue keywords, so
  BitBeam parts appear when searching for Technic or LEGO.
- **Multiboard threads.** Two parts that screw into a Multiboard tile: a big-thread snap with an
  octagonal head to fuse a hook or holder onto, and a small-thread peg for the holes between
  cells. They carry only the tile's threads, from the community's measurements, and no Multiboard
  design, whose licence allows personal use only; `parametric` until checked against a printed
  tile.

- **Folded openConnect snaps and screws.** The openConnect snap has a new `layout`: `folded` lays
  it out to print on its side, the head's half on its cut face and the rest of the snap (or the
  screw's thread) beside it on a one-layer hinge, to fold up after printing — stronger at the
  neck, where a standing print splits along its layers. `split` prints the two halves apart, to
  glue. Both match openGrid-projects' own "openConnect (Folded)" snap and screw, checked against
  them like the upright versions.

### Bench

- **Fold for printing.** A part with an openConnect head — a head fused onto a hook, a plate, a
  GoPro mount — can export its whole body folded the same way: cut just in front of the head,
  both halves on their cut faces, joined by a hinge or split in two. Choose it under the part's
  Crop box or from the command palette. The scene keeps showing the bench as it goes together;
  **Folded** (or **Split**) in the viewer's toolbar shows the body as it will export. The export says
  when a part can't fold (Split still can).

### Holes tab

- **The hole type search has a clear button.** A ✕ in the field empties it, as Escape does, and
  leaves the cursor there.
- **Multiboard threads.** Two new presets cut a Multiboard tile's big and small threaded holes into
  any part, so Multiboard's own bolts screw into it, and Measure steps them on Multiboard's 25 mm
  grid.
- **Pegboard and VESA.** Hole presets for a US pegboard's 1/4" and 3/16" holes and for VESA
  monitor-mount screws (M4, M6), and their spacings for Measure and Repeat: a US pegboard's inch,
  and the VESA 75, 100, 200 × 100 and 200 patterns, whose 2 × 2 Repeat is a mount's four screws.
- **A dragged hole snaps.** Dragging a hole by its middle handle catches it on the face's snap
  points and guide lines, as a click does, and on the face's center from further off. The label by
  the hole names what it snapped to beside the distance moved ("12 mm right · face center"), and the
  point lights up.
- **Guides set for the model.** The snapping bar's Inset and Radius start out right for the
  model picked instead of 5 and 10 mm for everything: a Gridfinity part's corner points sit on its
  magnet holes on whichever face is picked (its top, a foot's bottom, a baseplate's underside) and
  its circle runs through the quadrant centers, as an openGrid snap's and a SOLDR base's do, a round part's circle goes half way out, and any other part's circle stays 6 mm
  inside its face (a face too small for that starts with none). A value you type holds until you pick another model.
- **The guides stay put over a selected hole.** Hovering inside the selected hole (its bore, its
  floor, a counterbore) no longer moves the guide lines and snap points to that inner face, so
  they are still there when you grab the hole to drag it.
- **Repeat round a hole.** A Repeat row or grid can be centred on the selected hole instead of
  starting from it: **Centre on this hole** lays the pattern out round the hole's spot, keeping the
  hole in the middle when the pattern has one there.

### Library

- **No Render button.** The preview already renders on its own whenever the part, its parameters
  or the printer settings change, so the header's **Render** button only ran the same render
  again. It is gone; after a failed or cancelled render, **Retry preview** sits by the error
  (and the command palette's **Render again** runs it any time).
- **No Print… in the Library on a computer.** EasyPrint can't be sent a model from another site,
  so there the Library's print sheet could only hand over the file **Download STL** already saves.
  The button and its palette command are gone from the Library on a computer (a phone or tablet
  has it, below); the Bench and Holes keep **Print with EasyPrint…**, which there gathers the
  bench's bodies or renders the holed part.

### Phones and tablets

- **The sidebar is a drawer.** On a phone (and in any browser window under 900 px wide) the part
  list, the Bench's parts and the Holes list are a sheet over the foot of the 3D view instead of a
  section at the bottom of the page behind a "Hide sidebar" button. Drag its handle up to half the
  screen or nearly all of it, push it back down, or tap the handle to open and close it; the list
  in it scrolls on its own, and the view keeps its one-finger orbit. The Bench and Holes views now
  run to the bottom of the screen, under their header, and the selected part's controls move up
  to stay clear of the sheet. It starts closed on a first visit and then
  remembers whether you left it open, as the sidebar does on a computer; `[` and the command
  palette's **Open the drawer** work too.
- **The Library's form is in the drawer on a phone.** Under 600 px wide the drawer has two tabs,
  **Parameters** and **Parts**, and the 3D view runs from the part's header to the bottom of the
  screen. A part picked from the list turns to its parameters; **Find a part** and `/` turn to the
  list. A render error shows under the header, where it stays in sight. Tablets keep the form
  beside the view.
- **The Holes drawer has tabs.** On a phone, as in the Library, the drawer has two tabs: **Holes**
  for the hole being edited, the list and the export, and **Hole types** for the picker. A type
  picked there turns back to its fields. The snapping bar is a tab on the drawer's top edge that
  rides up and down with it, a divider between the two, on one row with compact − and + steppers in its Inset and Radius
  fields, which now have the app's field style everywhere.
- **Print… is in the header.** On a phone or tablet the Bench's and the Holes tab's **Print…** sit
  to the right of the title instead of over the foot of the 3D view. The Library has one there too,
  in **Download STL**'s place: it opens the print sheet, whose **Share STL…** gets the file to
  EasyPrint (and whose **Download STL** saves it). On a computer the Library keeps **Download STL**
  and has no print sheet.
- **Number fields for a finger.** On a touch screen a number field's arrows are a − and a +
  beside it, each as tall as the field, instead of two half-height arrows stacked in its edge. A
  tap steps the value without focusing the field, so the keyboard stays down; holding still
  repeats, and a finger that starts scrolling the list over them changes nothing. Every field is
  at least 16 px, so iOS no longer zooms the page in when one is focused (the Holes snapping
  bar's Inset and Radius did).
- **An even viewer toolbar.** Under 900 px wide the Helpers toggle lost its label and shrank to
  half the height of Undo, Redo, Fit and View beside it; it is now as tall as they are.

### iOS and Android apps

- **Apps for the App Store and Google Play** (`web/ios/`, `web/android/`, built with Capacitor):
  the same app, from the device's own files. **Exports save straight into the app's folder**
  instead of asking where every time: on an iPhone or iPad, Files › On My iPhone › **Foundry**; on
  Android, **Documents › Connector Foundry**. A file of the same name is never replaced (the next
  is "name 2.stl"). Not yet in the stores: docs/MOBILE.md has the build and release steps.

### Install it like an app

- **Install the app.** Settings (while it can be installed) and the command palette have
  **Install the app**. On Android, Chrome, Edge and other Chromium browsers show their own install
  dialog; on an iPhone or iPad, and in Android browsers without one, a sheet shows the steps (Share,
  **Add to Home Screen**). Installed, it opens from its own icon, full screen.
- **A launch screen on iPhone and iPad.** The installed app starts on its icon on the app's dark
  background, at the same place the loading screen then shows it, instead of a blank white screen.
- **Updates reach an app left open.** A phone keeps an installed app suspended for days, and it
  used to show the version it was opened with until it was closed for good. It now checks for a
  new version when it comes back to the front (at most every ten minutes) and every hour it stays
  open; when one is out, the nav shows **Reload to update** (**Update** on a phone), and after the
  reload it says it updated. It asks first if the reload would lose the Holes tab's model. The
  palette's **Check for updates** asks the server there and then. A fresh start always opens the
  newest version, as before.
- **Feels like an app.** Swiping past the end of a list no longer bounces the whole page on iOS or
  pulls Android's refresh over it; text doesn't grow when an iPhone turns sideways; a tapped control
  dims while held instead of flashing grey; holding a finger on a button or a part's picture no
  longer selects its text or offers to save the image; and the installed app no longer zooms when
  a pinch misses the 3D view. Every dialog has a × at the top on a touch screen, and Android's back
  gesture puts the drawer away instead of leaving the app.

### Guides

- **Systems.** A new guide with an entry for every system in the catalogue: who made it, its
  website, the designer's own files on Printables, MakerWorld or Thangs, its subreddit, the other
  OpenSCAD libraries and web generators that model it (Perplexing Labs among them), and related
  projects. It ends with the systems that share a unit: three openGrid cells are two Gridfinity
  cells (84 mm), BitBeam, LEGO Technic and MOD-GRID are all on 8 mm, Skådis lines up with them
  every 40 mm, and Gridfinity and SOLDR take the same magnets.
- **Videos.** The guides can show a video, such as Zack Freedman's Gridfinity introduction or
  David D's openGrid one, under its own thumbnail. It loads from YouTube only when you press
  play.

### Website

- **Part pictures without the white box.** Every part's picture — on the landing page's part
  cards and hero, in the command palette, and in the README — is cut out on a transparent
  background with smoothed edges, so the part stands on the dark card instead of in a near-white
  rectangle. `foundry preview --all` renders them that way (it now needs Pillow, which
  `pip install -e .` brings).

## 0.5.0 — 2026-10-28

### Parts

- **SOLDR module base.** A new part, `soldr/base`: the bottom of a module for the SOLDR
  soldering station, any number of units each way (30.5 mm apart), with the designer's tapered
  feet and two 6 mm magnet holes per unit, or one in the middle, or four on a regular grid. Fuse
  it under a part and the part stands on a SOLDR frame. On the Bench, every unit has a slot, and
  from 2 × 2 up so does the base's middle. Rebuilt from the designer's module files
  and checked against them; CC BY-NC-SA 4.0, like SOLDR's own files.

### Bench

- **Resize handles on attached parts.** Select a part attached to the base (or to another
  attached part) and it gets the same handles as the base: drag, step with the arrow keys, or
  click one to type a size, and it renders once. The handles stand on the part's own faces
  however it sits — on a side face, turned to any angle, shifted, on a joint — and the face it is
  attached by stays on its slot, so height grows outward and width and depth about its centre.
  Parts attached to it keep their slots, as with the base, and its controls move to the foot of
  the viewer, out of the handles' way. Imported models still have none.
- **Alt-drag to turn.** Hold Alt (Option on a Mac) and drag an attached part's handle to turn it
  on its slot. A dial shows the angle: on the dial it snaps to 15° steps (the long ticks are the
  quarter turns), past it to whole degrees, and the part renders once when you let go. `Esc`
  cancels, and Undo turns it back.

### Phones and tablets

- **Safari renders what the Bench and the Holes tab make.** In Safari (iPhone, iPad and Mac),
  combining parts on the Bench or adding a hole failed with "Maximum call stack size exceeded",
  and a part could fail the first time it rendered: Safari gives the render worker a twelfth of
  the stack Chrome does. A render that runs out of it is now redone on the page's own thread,
  which has room for as much as Chrome manages. The page pauses while that runs.
- **The web app works on a phone or a tablet.** The 3D view now comes first, with the part's
  settings under it and the part list last (**Find a part** goes there); before, the part list
  pushed the view below the fold on every phone. A tablet in portrait shows the settings beside
  the view instead of a 290 px sliver of it. Every button, field and checkbox a finger uses is at
  least 44 px, the header and the 3D view's toolbar fit one row, nothing sits under a notch or the
  home indicator, and the nav keeps the Settings gear on screen while a part renders.
- **Touch where a mouse used to be needed.** A tap near a slot marker or a Holes snap point takes
  it (a fingertip's reach, not the dot's few pixels); the "?" beside a setting opens on a tap; the
  Holes tab has a **Measure** toggle for what holding Option shows, and a long press on a hole in
  the list adds it to the selection. A new part is framed to fit a narrow view, so its handles are
  on screen. In the Holes tab the first tap on a face shows its guide lines and snap points and the
  second drills; they stay up after the hole renders (the re-render used to take them away), and
  tapping or dragging a hole shows its face's, to aim it by.
- **Add to Home Screen** opens the app like an app, and once it has rendered a part it opens again
  without a connection.

### Printing

- **Print with EasyPrint…** on the Library, the Bench and the Holes tab (and in Cmd/Ctrl+K): the
  file goes to your device — through the share sheet on an iPhone, iPad or Mac (**Save to Files**),
  as a download in Chrome, whose share sheet refuses model files — then **Open EasyPrint**, sign in,
  and upload it there to slice and print on a Prusa Connect printer. EasyPrint has no way for a
  website to send it a model, so this is as direct as it gets. Each file also comes as a 3MF, a
  fifth of the size, and on the Bench every body in one 3MF.
- **Send this bench to another device** (Cmd/Ctrl+K) shares the bench's link, or copies it: set it
  up on the computer, print it from the phone. From the desktop app the link opens the bench in the
  web app.

### Faster

- **A third less to download, and once.** The OpenSCAD engine is downloaded as WebAssembly instead
  of a 13.8 MB script and compiles while it downloads (3.2 MB instead of 4.5 on the wire), and the
  part sources come without their comments (0.7 MB instead of 1.2): about 6 s sooner to a first
  part on a slow phone connection. A returning visit loads what it has already seen from the
  browser's cache, also after an update to the site.
- **Edits on the Bench show sooner.** The preview renders before the edited part's own measuring
  render, rather than after it, and parts rendered earlier are no longer rendered again after five
  minutes.
- On touch screens the 3D view draws at most 2.2 million pixels a frame, so turning a part on a
  large tablet stays smooth; hovering is cheaper on big imported meshes.

### Browsers

- **iOS and Safari 15.4 to 16.3 no longer show a blank page.** A pattern in the app's code needed
  Safari 16.4. Browsers older than Safari 15.4, Chrome 93, Firefox 114 or Samsung Internet 17 now
  say what to update instead of showing nothing, and a page whose code failed to download says to
  reload. Every build now checks its own output against that floor.
- A render that runs out of memory (a big bench on a phone) says so, a download on an iPhone no
  longer fails when its confirmation takes more than a second, and the 3D view redraws when a
  phone gives its graphics back after the tab was in the background.

### Website

- On phones and tablets the landing page's buttons, chips, handles and footer links are
  finger-sized, keyboard-only hints (⌘ K, esc, ↑ ↓ ↵) give way to touch wording, the 3D hero draws
  fewer pixels and 30 frames a second while idle, and with Data Saver or a 2G connection it stays on
  the pictures; the page keeps clear of a notch in landscape, and older browsers no longer scroll
  it sideways.

### Desktop

- **The desktop app updates itself.** It checks GitHub for a new release shortly after it starts
  and twice a day, downloads it in the background, checks it against the release's checksums and
  shows **Restart to update** in the header; the restart installs it and reopens the app on the tab
  and bench you had, and otherwise it installs when you quit. **Settings → Updates** shows the
  version, checks by hand and turns the automatic checks off; on a Mac it is also **Check for
  Updates…** in the app menu, and the command palette has all three. Releases now include the
  macOS ZIPs and a `latest.json` for the updater. Updating from 0.4.0 still takes a download by
  hand, since 0.4.0 has no updater.
- **Interface updates without reinstalling.** When a release leaves the app itself as it was and
  only changes its interface, the app downloads just that, about 8 MB instead of about 120, and
  **Reload to update** loads it in a moment, without a restart. An interface update that doesn't
  start is dropped for the app's own. **Update the interface without reinstalling** in **Settings →
  Updates** turns it off. A release that does change the app comes as the full update; where the
  app can't install that itself, the header's **Update the app** links the release page, since its
  interface stops updating until then. Settings shows the interface's version when it differs from
  the app's. Releases now include `Connector-Foundry-web.zip` for this.

### Holes tab

- **MagSafe pockets.** A new MagSafe preset group: a pocket Apple's MagSafe charger sits in flush,
  with a channel for its cable that turns to run out to whichever edge you point it at, and grooves
  for the 56 × 46 mm and 55 × 45 mm metal rings that make a case MagSafe-compatible, the middle left
  standing. The sidebar's **Insert** menu switches a pocket between puck and ring; sizes, depth and
  the cable channel's width and length are all editable.
- **Export, reordered.** In the Holes tab and on the Bench, the downloads come first (Download STL;
  the Bench's STL per body and its config), Copy for Layerling and Print with EasyPrint follow as
  outlined buttons, and Download .scad is a link under them.
- **Snapping moved to the viewer.** A bar in its bottom right corner has the Snap toggle, the
  corner inset and the center circle's radius; the sidebar's Snapping section is gone, so the hole
  list starts higher. The Grid is in the viewer's toolbar, as before, and in Settings.
- **`M` turns Measure on and off** in the Holes tab, as the toolbar's Measure button does.
- **System spacings in Measure.** While measuring, the selected hole can show a system's next
  holes as snap points with their distances, so a click drills the next one on pitch and the points
  move on with it: Gridfinity's magnet and screw holes (26 mm), openGrid (28 mm), Skådis
  (40 × 20 mm, staggered), MOD-GRID (8 mm), BitBeam (8 mm) or MOLLE. A **Spacing** menu beside
  Measure picks one, and a hole from a system's preset (a MOD-GRID hole, a Skådis slot, a BitBeam
  pin hole, an openGrid connector, a 6 × 2 mm Gridfinity magnet, MOLLE) picks its own. Repeat's
  standard spacings are the same list, so Gridfinity, openGrid and BitBeam are there too.
- **MOD-GRID holes.** A **MOD-GRID hole** preset (the grid's 5 × 5 mm square, through) and a
  **MOD-GRID** standard spacing in Repeat's grid (8 mm both ways) turn any face 3 mm thick into a
  MOD-GRID grid that MOD-GRID accessories and the `modgrid/connector` pin snap into. A part cut
  this way carries MOD-GRID's CC BY-NC-SA 4.0 terms, as the MOD-GRID parts do.

### Parts

- **MagSafe mount.** A new part: a round plate (60mm by default) with an optional pocket on its
  bottom for an aftermarket MagSafe magnet ring (recess **ring**, which leaves the middle standing)
  or steel disk (recess **disk**), so a phone snaps onto whatever the plate is fused to. Set the
  insert's outside and inside diameter and its thickness (the pocket depth) to the ring you bought;
  those come at 54 x 46, 55 x 45 and 56 x 46mm. The plate's thickness is adjustable, and **hole**
  opens the middle right through, for a donut.
- **MOD-GRID pin, reshaped so it bends instead of breaking.** The designer's pin has barbs 6.9mm
  across for a 5mm hole, so each leg had to bend almost a millimetre on a leg 3mm long: printed in
  PLA, the legs snapped off rather than going in. The pegs keep the designer's layout but now have
  thinner, longer legs, barbs 0.3mm proud of the hole, a gentle 30° lead-in and a 45° latch that
  stays pressed on the hole's back edge, so the part pulls flush onto the grid and doesn't rattle.
  Going in takes about a sixth of the force, and the strain in the legs is about a quarter of what
  it was. Pegs are 4.8mm deep now (5 before), with room in the hole. The pin part, and the bit
  holders that use it, still fit grids printed from the designer's file; the grid is unchanged, so
  accessories printed from the designer's files still fit it too.

## 0.4.0 — 2026-10-18

### Website

- **A landing page** at https://dnnsmnstrr.github.io/connector-foundry/ that shows what Connector
  Foundry does: real catalogue parts from Gridfinity, openGrid, the Honeycomb Storage Wall,
  DeckMate, KLIPPT and GoPro joining in 3D (drag to turn them), the Library's resize handles, the
  Bench's five joints and the Holes tab's snapping to try out on the page — the resize and
  command palette demos run the app's own code, and Cmd/Ctrl+K opens that palette anywhere on
  the page — the whole parts gallery with a filter by system, and the downloads for your
  computer.
- **The web app moved to `/app/`**: https://dnnsmnstrr.github.io/connector-foundry/app/. Links
  from before — a shared bench, a bookmark of a tab — are forwarded there, bench and all. The
  desktop app is unchanged.
- **Guides**, on the website and in `docs/`:
  [getting started](https://dnnsmnstrr.github.io/connector-foundry/docs/getting-started/),
  [installing the desktop app](https://dnnsmnstrr.github.io/connector-foundry/docs/desktop/) and
  [the command line](https://dnnsmnstrr.github.io/connector-foundry/docs/cli/) are new; the Bench,
  Holes, Joints, user overrides and accuracy pages are on the website too. They are the Markdown
  files in `docs/`, so GitHub shows the same text.
- **The guides and the website from the app**: **Open the guides** in the command palette (type
  `docs`) and the **Guides** link at the top of Settings open them in a new tab — from the desktop
  app, in your browser. Each guide is in the palette too, by its name (type `holes guide`), and
  **Open the website** goes to the landing page.

### AI agents

- **WebMCP.** In a browser with [WebMCP](https://webmachinelearning.github.io/webmcp/) — for now
  Chrome, with `chrome://flags/#enable-webmcp-testing` or its origin trial — the app offers the
  browser's AI agent seven tools: list and run the command palette's commands (whatever the
  palette offers on the tab you are on), search the parts catalogue with each part's parameters,
  open a part with parameters in the Library, the Bench or Holes, attach a part to an open slot on
  the Bench, read what each tab shows — how its preview render went included, so the agent sees a
  render fail — and load a bench config. Opening a part over a bench or placed holes asks you
  first, as the buttons do, and whatever the agent does to a bench is a step you can undo. In
  other browsers nothing changes.
- **Coding agents in the desktop app.** **Settings → Coding agents** lets a coding agent on your
  computer, like Claude Code, use the open window over MCP, with the same seven tools. Copy the
  Claude Code command or a JSON config from there. It is off until you turn it on, listens only
  on this computer (port 47811), needs the token Settings shows, and refuses web pages.

### New systems and parts

- **MOD-GRID** (by 3dedc / TinyToolShop, CC BY-NC-SA 4.0): the grid, any number of holes each
  way; the pin its accessories snap in with — the designer's 2x1 pin, or a single peg for one
  hole — to fuse onto any part on the Bench so it plugs into a MOD-GRID grid; and a bit holder for
  4mm hex, 1/4" ("6mm") hex or Leatherman flat bits, one or more grid rows long. Rebuilt from the
  designer's own files and checked against them.

## 0.3.0 — 2026-10-16

### Command palette

- **Cmd/Ctrl+K** (or the new **Search** button) opens a command palette, as in Raycast: type a
  few letters to switch tabs, open Settings, set the grid or the circle detail, find a part (and
  open it in the Library, the Bench or Holes), pick a hole type, attach a part, export, undo,
  change the view, or open the GitHub page — or Layerling, on its own, as a bookmark. The first
  letters of words work too — `oib` is **Open in Bench** — and what you ran lately comes first.
  Each row shows its key where it has one. `Enter` runs a command, `Cmd/Ctrl+Enter` and
  `Alt/Option+Enter` its second and third actions (a part: open it in the Bench, or drill holes
  in it; a link: copy it), `→` lists all of them, `Esc` clears, goes back, then closes.
- **The part pickers float over the workspace**: starting a bench, starting in Holes and
  attaching a part are the same searchable list, with each part's picture, over the scene
  instead of a page of their own. `Esc` puts one away and `Cmd/Ctrl+K` brings it back; typing in
  it finds the app's other commands too. Attaching keeps the slot you clicked in view, with the
  joint beside the search.
- **Drop a model file to import it**: an STL, STEP or 3MF dropped on a part picker is imported
  there — as the base part, onto the slot being attached to, or as the model to drill. The empty
  Bench and Holes tabs take a dropped file too, and so does `Cmd/Ctrl+K` over a running bench or
  a model in Holes, which starts again on the file (it asks first, and Undo goes back).
- **Your own commands and hotkeys** — a part with your parameters in a tab, a bench preset, a
  hole type, a link — can be added to an exported settings file by hand, with an alias to type
  and a Cmd/Ctrl+Shift hotkey; an editor for them will follow. See the web app's README.

### Editing

- **Resize handles**, as in TinkerCAD: the part in the Library, and the base part on the Bench,
  get small square handles to drag. An outline shows the new size, with a label ("W 126 mm · gx 3
  (+21 each side)"), and the part renders once, when you let go. Width and depth grow on both
  sides, so the part stays centred, height grows upward, and a corner changes width and depth
  together. `Esc` cancels a drag. Every part with a size to drag has them: the Gridfinity parts,
  openGrid and Skådis boards, HSW walls, MOLLE spines and panels, BitBeam, the Basics plate,
  post and dovetails, the Arca plate, the 2020 rail.
- **Type a size**: click a handle (or Tab to it and press Enter) to enter an exact size in mm —
  any but a corner, which changes two sizes and only drags. With a handle focused, the arrow
  keys step it (Shift: ten steps of a length); resting the pointer on one shows its size.
- **Grid**: lengths snap to it as you drag or step them — Off, or 0.1 to 5 mm (0.5 mm by
  default) — set in the viewer's toolbar or under Settings → Editing.
- **Undo and redo** everywhere: Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z (or Ctrl+Y off the Mac), and
  Undo/Redo buttons in each viewer's toolbar that say what they would undo — a resize, a
  parameter typed (one step per field), a part switched, a part attached or removed, a hole
  drilled or moved. Each tab keeps its own history through tab switches, and the Bench's
  **Start over** and a loaded config, and Holes' **Pick another model**, can be undone too.
- **Keyboard shortcuts**: `?` (or **Keyboard shortcuts** at the top of Settings, or the command
  palette) lists every key, what the handles do, and the mouse, trackpad and touch controls —
  searchable: type "redo", "alt" or "bench delete" to see just those.

### Holes

- **DeckMate Innie socket**: cut Mechanism's Innie into any part, so a DeckMate Outie pushes in
  and slides along to seat. Its floor sits 0.3 mm deeper than an Innie's by default (an **Extra
  depth** field), so a printed Outie seats.
- Presets are **grouped under headings** that open and close, closed but for the group of the
  preset in use, with a **search box** over names and groups.
- **MOLLE** presets: a rigid panel's opening and a slit panel's slit, and the Repeat grid's
  standard spacings now include MOLLE rigid panel (50.8 mm both ways) and MOLLE slit panel
  (38.1 × 25.4 mm) next to Skådis.
- **Resize cutouts by dragging**: a selected round or rectangular cutout has handles on its
  edges (and a rectangle's corners). The opposite edge stays where it is; hold Option (Alt) to
  resize from the centre. Click an edge's handle to type the size.
- **Drag a hole to move it**, by the round handle in its middle, in Grid steps (Shift: freely),
  and **nudge** the selected holes along their face with the arrow keys (Shift: ten steps). A
  hole that would leave its face stays put, with a note saying why.
- A click away from the snap points lands on the **Grid** setting, 0.5 mm as before unless you
  change it, or exactly where you click with it Off; the Snapping section has the Grid too.

### Bench

- **Select the base part** by clicking it in the scene, or with **Select root** in the sidebar:
  its name, Crop and Deselect sit in the viewer's toolbar. It has resize handles (attached parts
  are resized in the sidebar for now), and they never take a slot from an attached part: such a
  size is skipped (2 → 4 cells on an openGrid board with a part on it), and the label says why.
- Selecting a part in the scene opens its parameters in the sidebar, and `F` frames it.

### Viewer

- A **Helpers** button (or `H`) hides the grid, markers, guides, labels and handles in every
  viewer, to see just the model.
- A toolbar in each viewer's corner: **Fit** (or `F`), a **View** menu (Home, Top, Front, Right),
  the Grid where it applies, and Helpers. The wheel **zooms toward the pointer**.
- Editing a part keeps the camera where you put it, backing out only when the part, or its
  handles, would leave the view.

### Settings

- **Export and import settings**: every preference, bench preset and part default as one
  `.settings.json` file, to move them to another browser or machine. Import replaces what is
  there, after a confirm.

### Parts

- **GoPro**: `leg_dia` sets the leg-end diameter (14 to 20 mm, standard 15) on both the male and
  female halves.
- **MOLLE**: the insert's boss is now `boss_w` × `boss_h` (38 × 25.3 mm by default, a tenth
  under the nominal 1.5" × 1"), and the rigid panel's openings are 0.5 mm over nominal so a
  printed insert fits.
- New minimums, the floors the modules already assert: Gridfinity bin `gz` 1, HSW wall and Skådis
  board `cols` and `rows` 1, Arca plate `length` 20. The sidebar field and the CLI now stop there
  instead of failing the render.

### Fixes

- A part option picked from a dropdown keeps its type: Skådis peg's **Pegs: 2** used to reach
  OpenSCAD as the text "2" and fail the render (and could be saved that way as a default).
- Keyboard shortcuts no longer act on the page behind an open dialog (Backspace with Settings
  open deleted the selected bench part) or with Cmd/Ctrl/Alt held.
- Holes: a slow **Use the current bench** no longer replaces a model picked in the meantime; a
  click while the base is re-rendering no longer drills at the old geometry; a revised mesh with
  the same file name no longer shows the previous render from the cache; a very large Skådis
  fill radius no longer freezes the tab; big flat faces (finely meshed imports) snap again; a
  click on the floor of a rectangular or round pocket drills into it instead of selecting the
  pocket; a Shift-click on a selected hole takes it out of the selection even where a snap point
  sits on it.
- Bench: **Start over** clears the old model; a `.scad` export error is shown instead of
  failing silently; stack markers and click targets are right for parts on side and bottom
  slots; a second STEP import is not overwritten by a slower first one; ←/→ on the focused
  sidebar edge no longer also step the selected part to another slot.
- Bench configs and shared links can no longer put arbitrary code into the generated `.scad`
  through part, slot or parameter names, and are checked for non-finite numbers and duplicate
  ids.
- A failing tab shows an error with **Try again** instead of a blank page; the 3D viewer
  releases its WebGL context when it closes.
- CLI: `foundry render` works from any directory; `foundry defaults` no longer overwrites a
  config file it cannot parse, and saved defaults for two parts can no longer share a file.

### Under the hood

- The OpenSCAD bundle the browser loads is a third smaller (only the files the parts actually
  include), the catalogue ships as JSON, and the console no longer logs a spurious error after
  every render.
- CI runs the desktop tests on Windows on every push, and the Pages deploy retries once.
- **Faster**: the render engine loads while the app is idle, and again after a render is
  abandoned, so the next render skips that (up to about half a second); hovering over a model in
  Holes no longer recompiles a shader each time the snap point changes; dragging the sidebar's
  edge, and a render starting or finishing, no longer re-render the whole tab; the 3D view's
  pixel ratio is capped at 2; an undo back to something already rendered, and typing the bench's
  name, show at once instead of rendering again.
- The catalogue's **`resize`** field says which parameter each of a part's handles drives and
  how much it grows the part (read by the web app only); `tests/test_resize.py` renders each entry
  one step on and holds the mesh to the outline the handle showed.
- Contributor and agent guide (`AGENTS.md`); Python is linted with ruff, the web app is
  type-checked (libraries, workers, components with JSDoc-typed props, hooks), `make check` runs
  every check that needs neither OpenSCAD nor a browser, and a schema test guards
  `catalogue.yaml`.

## 0.2.1 — 2026-10-10

### Holes

- **USB ports**: openings for USB-C, USB-A, Micro-USB, Mini-USB and USB-B, sized for a port that
  sits at the opening, and USB-C and USB-A with room for the plug, for a port set back behind a
  wall.
- **Memory cards**: through slots for SD and microSD in a case, and holder slots that stand an SD,
  miniSD, microSD, CompactFlash or CFexpress Type A / Type B (XQD) card half in, for printing a
  card holder.

### Library and number fields

- Number fields have their **arrow buttons** back: a step a click, half a step with Shift, and
  holding one repeats. The **scroll wheel** steps a focused field too, a tenth of a step with
  Shift.
- **Add Holes** next to Open in Bench takes the selected part, with its parameters, to the Holes
  tab.
- **`/`** jumps to the Library's part search from any tab.

## 0.2.0 — 2026-10-10

### New systems and parts

- **MOLLE / PALS**: a **spine** that slides behind backpack or vest webbing and clicks in under
  the bottom row, so any part can ride on MOLLE gear; a printed **slit panel** that takes MOLLE
  pouches, like a laser-cut panel; a **rigid panel** with open windows in a grid you set (count,
  size, corner radius, pitch), like the steel panels in trucks; and a **panel insert** that plugs
  into one window of a rigid panel and gives a face to bolt or fuse things onto. All parametric:
  measure your gear.
- **Skådis**: a board with IKEA Skådis's slot pattern, and a peg with one or two hook tabs to
  hang any part on a real board.
- **Honeycomb Storage Wall**: a wall panel and a clip-in insert, on geru's OpenSCAD libraries.
- **KLIPPT**: the base, plain and with screw holes, and a clip mount to fuse onto a part.
- **Camera**: an Arca-style quick-release plate and a 1/4"-20 or 3/8"-16 tripod socket.
- **openGrid connectors**: openConnect and MultiConnect snaps, each also with a screw body.
- **Gridfinity bin**, with compartments, lip, magnets and screws, and a filled option to cut your
  own cavities into.
- **DeckMate Outie**: a slim variant, from Mechanism's own Adhesive Puck.

### Holes — a new tab

A third tab, next to Library and Bench, drills into a catalogue part, an imported mesh or the whole
bench:

- Click a face to place a hole; clicks snap to the face's centre, its quarters, set-in corners and
  holes already there, with guide lines, a bolt circle and measurements on the face.
- 34 fastener presets drawn as cross-sections (ISO cap, countersunk and button-head screws,
  heat-set inserts, thread-forming holes, nut traps, wood screws and pilots), or type your own.
- Connector slots so any part mounts on something else: openConnect and MultiConnect slots, the
  openGrid thread, a 2020 extrusion socket keyed into the rail (with an optional M5 bolt hole), a
  BitBeam / Technic pin hole, a KLIPPT channel, a Skådis slot and tripod nut traps.
- Generic round and rectangle / pill cutouts; magnet and bearing pockets (including a 25 × 4.5 mm
  pot magnet); teardrop holes on walls; chamfered openings.
- **Repeat** a hole as a row, a grid (optionally staggered, with a Skådis spacing button) or a
  circle.
- Select several holes with Shift to edit what they share, turn slots in quarter turns, or delete
  them together.

### Bench and Library

- Import **STEP** files (and 3MF) on the Bench and in Holes, with a body picker for multi-body
  files.
- **Copy for Layerling**: paste a part or a whole bench into Layerling without an STL round trip.
- A sideways shift for attached parts, and benches are named before export, so files say what
  they are.
- An openConnect head attached to a side face starts with its slide direction up.
- The Library re-renders its preview as you change parameters, and neither Library nor Bench
  shifts its layout while a render runs.
- A global **circle detail** setting (draft, normal, fine); Gridfinity holes now come out round.
- Number fields take a comma or a period as the decimal separator and no longer jump to 0 while
  you type.
- The sidebar can be resized by dragging its edge.

### Part changes

- GoPro female: a symmetric option, "mount" over the middle prong, and `outer_w` sets the far
  prong's width, down to equal prongs.
- openGrid board: connector holes centred, and the lite and screw-mounting options now render in
  the browser.
- Flat plate: 42 × 42 mm with 4 mm corners by default (one Gridfinity unit), and every size now
  renders in the browser.

### Desktop

- **Windows**: an installer for 64-bit Windows, and one for Windows on ARM (Snapdragon laptops,
  Surface Pro), next to the macOS DMGs. Per-user install without an administrator prompt, removable
  from Settings → Apps.
- The header sheds its labels at narrow window widths.

## 0.1.1 — 2026-09-23

- macOS: the DMGs' names carry no version, so the latest download has a stable link, and the
  release holds only the DMGs.

## 0.1.0 — 2026-09-23

- First release: the web app (Library and Bench) as a macOS app for Apple Silicon and Intel.
