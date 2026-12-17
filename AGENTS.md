# Working on Connector Foundry

Read this before changing anything. It is the map: what the pieces are, which command proves a
change, and the rules that are easy to break without noticing. The detail lives in the documents
it points to. (`CLAUDE.md` imports this file, so Claude Code and other agents read the same text.)

## What the pieces are

One set of OpenSCAD sources, three consumers:

```
catalogue.yaml ──┬─> cli/foundry.py ──> openscad (native, Manifold backend) ──> STL / PNG
 (what exists,   ├─> tests/*.py      ──> renders every catalogue entry and probes it
  its defaults)  └─> web/scripts/sync-scad.mjs ──> web/public/{scad-bundle,scad-assets,catalogue}.json
                                                      └─> web app: openscad-wasm in a Worker
lib/*.scad ──── shared conventions (slots, joints, constants), included by parts/
parts/<system>/*.scad ── one file per part; thin wrappers around vendor/ where an upstream exists
vendor/ ─────── upstream libraries as git submodules (BOSL2, gridfinity-rebuilt, ...). Never edit.
references.yaml + tools/ ── `make verify`: compare parts against other people's models
web/ ────────── the website: landing page (/), React app (/app/: Library, Bench, Holes),
                 guides (/docs/, rendered from docs/*.md); Electron wrapper (web/desktop/);
                 iOS and Android store apps (web/ios/, web/android/: Capacitor)
```

- `catalogue.yaml` is the single source of truth for what parts exist, and for the `presets` that
  name setups of them (`web/src/lib/cataloguePresets.js`: found by name in the palette and the
  Library's search, each with a short link, as every part has one). Its header documents every
  field; `tests/test_catalogue_schema.py` rejects unknown keys and wrong types.
- The web app never reimplements geometry. It generates small `.scad` stubs (or whole assemblies,
  `web/src/lib/assembly.js`) and compiles them with the same sources the CLI uses.
- Where the web app needs to know a geometric fact without rendering (slot positions, mount
  offsets, where a resize handle's next render will land), it mirrors the `.scad` logic in
  `web/src/lib/` and a Python test holds the two together. Change both sides or neither.
- The website is one Vite build with six kinds of page: the landing page at the root, the app
  at `/app/` (old `/#mode=…` links are forwarded there; the desktop shell serves the app at its
  own root), the intro video's page at `/intro/`, the marketing kit's at `/marketing/`, the guides at `/docs/`, generated from
  `docs/*.md` (`DOC_GROUPS` in `web/scripts/build-docs.mjs` says which), and a page for every
  listed part and every preset at `/parts/<slug>/`, generated from `catalogue.yaml`
  (`web/scripts/build-parts.mjs`; the slug is the short link's, `/app/#<slug>`). The landing page's catalogue figures are filled in at
  build time, and its demos import the app's `lib/` code; its 3D hero shows committed meshes
  (`web/scripts/hero-parts.mjs` re-renders them). `web/README.md`, "The website", has the rest.

Deeper reading, by topic:

| Topic | Document |
| --- | --- |
| Using it: the app, the desktop app, the CLI | `docs/GETTING_STARTED.md`, `docs/DESKTOP.md`, `docs/CLI.md` (also on the website) |
| Parts, slot convention, catalogue table, licensing | `README.md` |
| Web app internals, module-by-module table, the WASM limits, the website | `web/README.md` |
| The systems: designers, links, communities, shared units | `docs/SYSTEMS.md` (keep it in step when adding a system) |
| Joints, Bench, Holes, overrides, accuracy checks | `docs/JOINTS.md`, `docs/BENCH.md`, `docs/HOLES.md`, `docs/OVERRIDES.md`, `docs/ACCURACY.md` |
| AI agents working the app: WebMCP, Chrome DevTools for agents, the desktop MCP server | `docs/AI_AGENTS.md` (a new tool gets its row there) |
| Slicers, CAD programs, file formats in and out, opening files with the app | `docs/INTEROP.md` (a new export or import format gets its row there) |
| Desktop packaging | `docs/MACOS.md`, `docs/WINDOWS.md` |
| iOS and Android apps (Capacitor) | `docs/MOBILE.md` |
| Deferred work | `docs/IMPROVEMENTS.md` |
| What changed | `CHANGELOG.md` (add user-visible changes under **Unreleased**) |

## Setup

```bash
git submodule update --init --recursive    # vendor/ — nothing renders without it
python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
cd web && npm ci                           # Node >= 22.12 (see web/package.json engines)
```

Rendering natively needs an **OpenSCAD dev snapshot** (the stable release has no Manifold
backend): put it on `PATH` as `openscad` or point `OPENSCAD_BIN` at it. Without one, only the
tests that do not render can run (`tests/test_catalogue*.py`). A fresh git worktree has empty
`vendor/` directories: run the submodule command there too, or the web build bundles no BOSL2
and the one real-WASM browser test fails for a reason that looks like a code regression.

## Proving a change

Run the narrowest check that covers the change while working, and `make check` before calling
it done. CI (`.github/workflows/ci.yml`) runs all of the rows below on every push to `main`, which
each merge is. On a pull request it runs only the jobs the changed files can reach: nothing under
`web/` or `docs/` starts the render suite, and nothing Python-only starts the web jobs
(`tools/ci_scope.py` has the lists; a path on neither list runs everything). A job that starts
reading a folder it did not before comes off that job's list there. To run all of it on a branch
anyway, start the CI workflow by hand.

| Command | What it covers | Needs |
| --- | --- | --- |
| `make check` | ruff, the non-rendering pytest files, and `npm run check` (ESLint, `tsc` type check, Prettier, unit tests) | nothing extra — **the minimum before every commit** |
| `make lint` / `make format` | Python lint + format (ruff, config in `pyproject.toml`) | — |
| `cd web && npm run lint` / `typecheck` / `format` / `test` | the parts of `npm run check` one at a time | — |
| `make test` | the full pytest suite: renders every catalogue entry and variant, and every `resize` slope one step on (~4 min, plus about a minute for `tests/test_resize.py`) | OpenSCAD snapshot |
| `make verify` | reference comparisons and fit checks (`make refs` fetches the references first) | OpenSCAD, network once |
| `cd web && npm run test:browser` | Playwright against the built app (its `pretest` builds; don't call bare `playwright test`, it reuses a stale bundle) | Playwright's Chromium |
| `cd web && npm run test:desktop` | Electron smoke test against `dist/` (build first) | — |

Which ones to add on top of `make check`:

- Changed a `.scad` file or `catalogue.yaml`: `make test` (or at least the affected part's tests,
  `pytest tests -k <part>`, which picks up its `tests/test_resize.py` cases too), and
  `make verify` for an `exact` part. A recorded bounding box that moved on purpose:
  `make goldens`.
- Changed web UI behaviour: `npm run test:browser`. A new test that clicks an export button must
  name the bench first (the name prompt opens otherwise and `waitForEvent("download")` times out).
  Service workers are blocked in the browser tests (`playwright.config.js`: a response a worker
  serves bypasses `page.route()`); only `sw.spec.js` allows them. A change to the layout under
  900 px or for touch: `mobile.spec.js` covers it.
- Changed `web/desktop/` or anything the packaged app loads: `npm run test:desktop`. A change to
  the shell (`desktop/*.cjs`, `electron-builder.yml`, the Electron version) also needs
  `npm run desktop:shell`, which moves `desktop/shell.cjs`'s version on: installed apps take
  interface updates only for their own shell version, and `npm test` fails until it is done. The
  updater's Windows install (`tests/desktop/update.test.mjs`) runs only in `desktop.yml`'s
  Windows x64 job: dispatch it for a change to `updates.cjs` or the NSIS settings.
- Changed a guide the website publishes, or the landing page: `npm test` checks every link and
  `#fragment` in the published guides and that the hero's meshes match its pair list
  (`web/tests/unit/build-docs.test.js`, `hero-meshes.test.js`); `npm run test:browser` runs
  `site.spec.js`. The parts' pages link into the guides too (a licence's section, "When you
  combine parts"): `build-parts.test.js` fails for a heading renamed under them. Changed a hero part or the pair list: `node scripts/hero-parts.mjs` in `web/`.
  Added a video to a guide (a paragraph that is only a YouTube link): `node
  scripts/video-thumbnails.mjs` in `web/`, and commit the thumbnail it writes. Changed what a
  shared link's picture shows (`public/social-card.png`): `node scripts/social-card.mjs` in `web/`.
  Remaking the intro videos (`web/site-only/video/`): `node scripts/intro-video/build.mjs` in
  `web/`; that folder's `README.md` has the rest.
  Remaking the pictures to post and share (the marketing kit, written to `out/marketing/`):
  `node scripts/marketing/build.mjs` in `web/`, after the intro video's footage exists, and
  `--publish` to copy them into `web/site-only/marketing/`, which the site's `/marketing/` page
  offers (commit what it changed); that folder's `README.md` has the rest.

## Rules that are easy to break

**Generated OpenSCAD source.** Every value or name that ends up in generated `.scad` goes through
`web/src/lib/scadLiteral.js` (`scadLiteral`, `callArgs`, `defineArgs`) — on the CLI side,
`openscad_value()` in `cli/foundry.py`. Never interpolate a string into source with a template
literal: part names, anchor names and parameter keys come from config files and shared URLs that
anyone can write. Non-finite numbers must throw, not be emitted.

**The browser's OpenSCAD is not the native one.** `openscad-wasm` 0.0.4 runs out of stack about
70 nested module levels deep (each `attach()`, joint flange or BOSL2 attachable adds levels),
still runs `hull()` through CGAL (which asserts on some BOSL2 rounded cuboids), and can run
`callMain` once per instance. A part that renders natively can fail in the browser. Details and
the measured numbers: `web/README.md`, "Known limit — nesting depth", and the worker's header.
The browser's render also includes each file once (`web/src/lib/scadIncludes.js`; the CLI
includes them as written), which is the same model unless a repeated `include` decides which
file's definition of a name wins: put an override after the last include of what it overrides.
`web/tests/unit/scad-includes.test.js` fails for a part that depends on the repeat.

**Mirrored logic.** `web/src/lib/slots.js` mirrors `lib/slots.scad`; `scadLiteral.js` mirrors
`openscad_value()`; `mount_offset` is evaluated in both `cli/foundry.py` and `slots.js`;
`resize.js`'s `resizeAxes()` (a `resize` entry's handle bounds, and whether its `when` applies)
is mirrored by `tests/conftest.py`'s `resize_bounds()` and `resize_applies()`, which
`test_catalogue.py` and `test_resize.py` use. Python tests render the geometry and check the
formulas; when you change one side, change the other.

**Catalogue fields have two readers.** The CLI (PyYAML) and the web build (js-yaml) parse
`catalogue.yaml`. A new field must be documented in the file's header, added to the schema test's
allowed keys, and handled by both readers (or explicitly only one, with a comment saying so —
`resize` is read only by the web app's handles, and `check_minimums()` in the CLI says why it
ignores its bounds). Quote strings like `yes`, `on`, `1e3`: the two parsers read them differently.

**The website's pages have a Content-Security-Policy** (`web/scripts/vite-plugin-csp.mjs`, a
`<meta>` tag added at build time). A feature that loads, frames, fetches or posts to another host
adds that host there, or the browser blocks it with nothing but a console line; inline event
handlers and `javascript:` URLs fail the build. `tests/browser/csp.spec.js` watches for
violations; `npm run dev` has no policy, so check a change like that in the built site.

**Persisted and shared state is untrusted.** localStorage, sessionStorage, the URL hash
(`#bench=`), imported `.bench.json` / `.settings.json` files: validate the shape *and* the values
(finite numbers, string names, known keys) before use, and keep the app working when storage
throws (private mode, quota). `benchConfig.js`'s `checkBenchConfig` is the pattern.

**WebMCP tools are the palette.** `web/src/lib/webmcp.js` offers the browser's AI agent the
command registry (`list_commands`, `run_command`) and a few tools for what has no command. A new
command reaches agents on its own; a new tool is for something the palette can't do, its input
checked like any shared file's (an agent acts on pages anyone can write), its failures returned
as a message rather than thrown, an `outputSchema` every result of its fits (the draft requires
one), and a test in `web/tests/unit/webmcp.test.js`. What only a
mounted tab knows (its render status, the Bench's slots and attach) reaches the tools through
`useWebMcpTab()`, called with the tab's own handlers rather than a copy of their logic. The
desktop app serves the same tools to coding agents over MCP (`web/desktop/mcp.cjs`, through the
window's preload): a tool needs nothing more to reach them, and the preload stays the page's only
line to the main process.

**Keyboard shortcuts** go through the shared guard in `web/src/lib/isEditableTarget.js`: no
single-key shortcut fires while typing in a field, while a dialog the event did not come from is
open, or with a modifier key held. The Cmd/Ctrl shortcuts are undo and redo (`undoShortcut()`,
`ignoresUndoShortcut()`: a text field keeps them for its own undo, through
`web/src/hooks/useUndoShortcuts.js`), Mod+K for the command palette (`paletteShortcut()`), and a
user's own hotkeys (`ignoresHotkey()`; Mod+Shift or Mod+Alt chords only, checked against
`web/src/lib/hotkeys.js`'s `RESERVED_CHORDS`). The desktop app's menu bar adds the platform's
own chords for commands that exist already (`web/desktop/menu.cjs`: Mod+, for Settings, Mod+E,
Mod+F, Mod+1 to 3; Mod+O is the main process's own Open dialog), which a browser tab must leave
to the browser: a new one is an entry in `MENU_COMMANDS` naming the command's id, not a key
listener. Mod+A outside a text field is taken everywhere (`selectAllShortcut()`), for every hole
rather than the page's text. Every key and pointer gesture is listed once, in
`web/src/lib/shortcuts.js` (the `?` sheet): a key added or changed is a row added or changed
there.

**A user action gets a command.** A new button, key or menu entry also gets a command palette
entry: its title, section, keywords and key hint in `web/src/lib/commandCatalog.js` (a unit test
holds every hint to a row of `shortcuts.js`), its behaviour bound with `useCommands()`
(`web/src/hooks/useCommands.js`) in the component that owns the state, before any early return.
A part picker is a `CommandPalette` page, not a `Modal` with a `PartBrowser`; a yes-or-no
question is `askConfirm()` (`web/src/lib/confirm.js`), never `window.confirm()`, which some
browsers answer "no" without showing it. Running a command
closes the palette in the same event, before whatever it opens mounts: never two modal dialogs
at once (`isBehindOpenDialog()` reads the first open one, not the topmost). Anything a user's
command can carry (`web/src/lib/userCommands.js`) is untrusted, like the rest of persisted
state: a new action kind gets its `check` there.

**React conventions.** Plain JSX, no TypeScript; components document their props in a comment
(what each is for) and a JSDoc `@param` (their types, optional ones marked `[name]` / `name?`),
which `tsc` checks at every call site — a new prop goes in both.
Async work in an effect (renders, imports) must ignore stale results, because a slow render
finishing after the user moved on is the common bug here. A preview render goes through
`web/src/hooks/useRender.js`, which does that (and the debounce and cancellation) for every mode;
other async work needs its own guard — a flag the effect's cleanup clears, or an `AbortSignal`.
Record an undo step from the event handler that makes the change, never inside a `setState`
updater: StrictMode runs updaters twice in development, and the step would be recorded twice.
Dispose what three.js allocates. `web/eslint.config.js` switches off
four React-Compiler rules on purpose and says why; don't "fix" those patterns.

**The stylesheet's values are tokens.** `web/src/styles.css` starts with its design tokens:
surfaces, lines, text, the accent and status colours, six radii, eight type sizes, four shadows. A
rule takes its colour, `border-radius`, `font-size` and `box-shadow` from them (`var(--surface-2)`,
`var(--radius)`, `var(--fs-sm)`), never a literal: two greys a shade apart is how the file got 80
colours. A look that exists already (a keycap, a pill over the 3D view, an error box, a section
label) is a selector added to that rule's list, not a copy of its declarations. The landing page
and the guides have their own tokens in `web/src/site/site.css`.

**`vendor/` is upstream.** Don't edit it; wrap or re-express in `lib/` (see `lib/opengrid.scad`
and `lib/ogthread.scad` for how and why). Mind each upstream's licence: README "Licensing".

## Recipes

**Add a part.** Write `parts/<system>/<name>.scad` following the slot convention (functional face
down, a `"mount"` anchor on TOP; see an existing part of the same system). Add its entry to
`catalogue.yaml` (fields: the file's header). Then `make check`, `pytest tests -k <system>`,
`make goldens` for its recorded dimensions (review the diff: only the new part should move),
its gallery image with `node scripts/gallery-renders.mjs <part id>` in `web/` (after
`npm run sync-scad`; no native OpenSCAD needed, and look at the picture: the script chooses the
view, and its `VIEWS` table is where to set a better one), and
`foundry readme` for the README table. The website gives the part a page of its own from the
catalogue entry (`/parts/<slug>/`), with that gallery image as its picture and its link-preview
card: nothing to write, and `npm test` holds the page's links. If it is `exact`, add its check to `references.yaml` and
run `make verify`. If a parameter sets its outside size, give it a `resize` entry (the header
says how; cap `max` at sizes that render in a few seconds in the browser) and run
`pytest tests/test_resize.py -k <part id>`. The web app picks it up from the catalogue; try it
there for the WASM limits.

**Add a web lib module.** Pure logic goes in `web/src/lib/` with no React in it, gets a
`web/tests/unit/<name>.test.js` (Node's test runner; three.js resolves because the test lives
under `web/`), JSDoc on its exports, and a row in `web/README.md`'s module table. It is type
checked automatically (`web/jsconfig.json` includes `src/lib`, the components and the hooks).

**Add a preset.** A setup people look for by name (a part with a parameter set, or parts fused on
the Bench) is an entry in `catalogue.yaml`'s `presets` list, at the end of the file; the header
says what each field is. Its `id` is its short link (`/app/#<id>`), so choose it to last. Then
`make check` (the schema, and `web/tests/unit/catalogue-presets.test.js` builds each one) and
`pytest tests/test_manifold.py -k preset`, which renders its parts as it sets them. Open
`/app/#<id>` in the browser too: an assembly is a Bench render, with the WASM limits above.

**Add a catalogue field, a Holes preset, a joint, a setting.** Find the closest existing one with
`grep`, follow every place it appears (YAML header, CLI, `sync-scad`, web lib, tests, docs), and
do the same for the new one. `docs/HOLES.md` and `docs/JOINTS.md` list what exists.

## Conventions

- **Comments say why**, in full sentences: the constraint, the measured number, the bug the line
  prevents. The code says what. Keep that density in new code.
- **Formatting is automatic**: Prettier for `web/` (110 columns), ruff for Python (110 columns).
  Markdown is formatted by hand.
- **Commit messages**: a short `area: what changed` subject (`web:`, `Holes tab:`, `CI:`,
  `catalogue:` …) and a body that says why. One logical change per commit.
- **Docs move with the code**: a user-visible change gets a line under `CHANGELOG.md`'s
  Unreleased; a new module gets its row in `web/README.md`; a new field, preset or joint gets
  its entry in the matching `docs/` page. The user-facing pages in `docs/` are the website's
  guides too, so a renamed heading is a broken link there as well (the test above says which).
- **Releasing**: bump `web/package.json` and `pyproject.toml`, add the CHANGELOG section, run the
  `desktop.yml` workflow on `main` and wait for it to pass (the Windows desktop tests run nowhere
  else before a tag), then push the `v<version>` tag.
