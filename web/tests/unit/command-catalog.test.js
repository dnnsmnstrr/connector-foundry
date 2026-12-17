import test from "node:test";
import assert from "node:assert/strict";

import { DOC_GROUPS } from "../../scripts/build-docs.mjs";
import {
  BUILTIN_COMMANDS,
  GUIDES,
  GUIDES_URL,
  SECTION_ORDER,
  builtin,
  guideCommands,
  partCommand,
  presetCommand,
} from "../../src/lib/commandCatalog.js";
import { rankCommands } from "../../src/lib/commands.js";
import { SHORTCUT_SECTIONS, isKnownToken } from "../../src/lib/shortcuts.js";

test("every built-in command has a title and a section the palette orders", () => {
  for (const [id, meta] of Object.entries(BUILTIN_COMMANDS)) {
    assert.ok(meta.title, id);
    assert.ok(SECTION_ORDER.includes(meta.section), `${id}: section "${meta.section}"`);
  }
  assert.equal(new Set(SECTION_ORDER).size, SECTION_ORDER.length);
});

test("every key hint is a chord the shortcuts sheet lists", () => {
  // The palette shows these next to a command; the sheet is what the
  // listeners actually do (shortcuts.js). A hint that isn't on the sheet
  // is a key that does something else, or nothing.
  const sheet = new Set(
    SHORTCUT_SECTIONS.flatMap((s) => s.rows.flatMap((r) => [...r.keys, ...(r.macKeys ?? [])])).map((chord) =>
      chord.join("+"),
    ),
  );
  for (const [id, meta] of Object.entries(BUILTIN_COMMANDS)) {
    for (const chord of meta.keys ?? []) {
      for (const token of chord) assert.ok(isKnownToken(token), `${id}: unknown token "${token}"`);
      assert.ok(sheet.has(chord.join("+")), `${id}: ${chord.join("+")} is not on the shortcuts sheet`);
    }
  }
});

test("builtin() binds behaviour to the catalogue's metadata", () => {
  const ran = [];
  const settings = builtin("app.settings", { run: () => ran.push("settings"), keywords: ["gear"] });
  assert.equal(settings.title, "Open Settings");
  assert.equal(settings.section, "Settings");
  assert.deepEqual(settings.keys, [["S"]]);
  assert.ok(settings.keywords.includes("preferences") && settings.keywords.includes("gear"));
  assert.equal(settings.actions[0].title, "Open");
  settings.actions[0].run();
  assert.deepEqual(ran, ["settings"]);
  // The catalogue's arrays are copies: a binding can't change the table.
  settings.keys[0].push("X");
  assert.deepEqual(BUILTIN_COMMANDS["app.settings"].keys, [["S"]]);

  assert.equal(builtin("app.cancelRenders", { when: false }), null);
  // A binding left undefined keeps the catalogue's value.
  assert.equal(builtin("app.settings", { title: undefined }).title, "Open Settings");
  const renamed = builtin("app.github", { id: "app.github:2", title: "Somewhere else" });
  assert.equal(renamed.id, "app.github:2");
  assert.equal(renamed.title, "Somewhere else");
});

test("a part row reads as the part lists do: name, then its confidence", () => {
  const part = { id: "basics/plate", name: "Flat plate", system: "Basics", confidence: "exact" };
  const row = partCommand(part, { id: "part:basics/plate", actions: [], searchOnly: true });
  assert.equal(row.title, "Flat plate");
  assert.equal(row.badge, "exact");
  assert.equal(row.subtitle, "Basics");
  assert.ok(row.keywords.includes("basics/plate"));
  assert.equal(row.searchOnly, true);
  // An imported mesh has no system.
  const mesh = partCommand(
    { id: "import:1", name: "bracket.stl", confidence: "imported" },
    { id: "m", actions: [] },
  );
  assert.equal(mesh.subtitle, "Imported");
});

test("a preset row is found by the name people ask for it by", () => {
  const partsById = new Map([
    [
      "opengrid/snap",
      { id: "opengrid/snap", name: "Snap", system: "openGrid", confidence: "exact", thumbnail: "t/snap.png" },
    ],
    [
      "gopro/double",
      { id: "gopro/double", name: "Double-prong buckle", system: "GoPro", confidence: "exact" },
    ],
  ]);
  const lite = {
    id: "opengrid-lite-snap",
    name: "openGrid Lite snap",
    keywords: ["light"],
    part: "opengrid/snap",
  };
  const pair = { id: "opengrid-gopro", name: "openGrid snap with a GoPro buckle", part: "opengrid/snap" };
  const rows = [
    partCommand(partsById.get("opengrid/snap"), { id: "part:opengrid/snap", actions: [], searchOnly: true }),
    presetCommand(lite, partsById, { actions: [] }),
    presetCommand({ ...pair, attach: [{ part: "gopro/double" }] }, partsById, { actions: [] }),
  ];
  const [, row, assembly] = rows;
  assert.equal(row.id, "preset:opengrid-lite-snap");
  assert.equal(row.section, "Presets");
  assert.ok(SECTION_ORDER.includes(row.section));
  assert.equal(row.searchOnly, true, "found by typing, like the parts");
  assert.equal(row.subtitle, "openGrid · Snap");
  assert.equal(row.badge, "exact");
  assert.equal(row.thumbnail, "t/snap.png");
  // An assembly is no one part's confidence.
  assert.equal(assembly.badge, undefined);
  assert.equal(assembly.subtitle, "openGrid Snap + GoPro Double-prong buckle");
  const first = (query) => rankCommands(rows, query)[0]?.command.id;
  assert.equal(first("lite"), "preset:opengrid-lite-snap");
  assert.equal(first("opengrid lite"), "preset:opengrid-lite-snap");
  assert.equal(first("light snap"), "preset:opengrid-lite-snap");
  assert.equal(first("gopro"), "preset:opengrid-gopro");
  // The plain part is still the first answer to its own name.
  assert.equal(first("snap"), "part:opengrid/snap");
});

test("every guide the website publishes has a row, and every row a page", (t) => {
  // build-docs.mjs's list is what becomes docs/<slug>/ on the website.
  const published = DOC_GROUPS.flatMap((group) => group.docs.map((doc) => doc.slug));
  assert.deepEqual(
    GUIDES.map((guide) => guide.slug),
    published,
  );
  const opened = [];
  globalThis.window = /** @type {any} */ ({ open: (url) => opened.push(url) });
  t.after(() => {
    delete globalThis.window;
  });
  const rows = guideCommands();
  assert.equal(new Set(rows.map((row) => row.id)).size, rows.length);
  for (const row of rows) {
    // Found by typing: on an empty query Help lists the index, app.guides.
    assert.equal(row.searchOnly, true, row.id);
    assert.ok(SECTION_ORDER.includes(row.section), row.id);
    assert.ok(row.keywords?.includes("docs"), row.id);
    assert.deepEqual(
      row.actions?.map((action) => action.title),
      ["Open", "Copy link"],
    );
    row.actions?.[0].run?.();
  }
  assert.deepEqual(
    opened,
    published.map((slug) => `${GUIDES_URL}${slug}/`),
  );
});

test("a guide never outranks the command it is named after", () => {
  // As the shell lists them: the guides after the rest, so a tie on a
  // word in both titles goes to the command.
  const ids = /** @type {const} */ (["app.library", "app.bench", "app.holes", "app.guides", "app.website"]);
  const commands = [...ids.map((id) => builtin(id, { run() {} })), ...guideCommands()];
  const first = (query) => rankCommands(commands, query)[0]?.command.id;
  assert.equal(first("bench"), "app.bench");
  assert.equal(first("holes"), "app.holes");
  assert.equal(first("docs"), "app.guides");
  assert.equal(first("guide"), "app.guides");
  assert.equal(first("website"), "app.website");
  assert.equal(first("holes guide"), "guide:holes");
  assert.equal(first("joints"), "guide:joints");
});
