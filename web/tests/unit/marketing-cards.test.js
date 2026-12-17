// The marketing kit's cards (scripts/marketing/) against the catalogue
// and the gallery: a card is built long after the part it shows was
// renamed, and a picture that prints a dead link is posted before anyone
// follows it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import {
  FORMATS,
  GIF_SCENES,
  cardPage,
  cards,
  carousel,
  printables,
} from "../../scripts/marketing/cards.mjs";
import { SHOTS } from "../../scripts/marketing/renders.mjs";
import { GALLERY_DIR, REPO_ROOT } from "../../scripts/sync-scad.mjs";
import { shortLinkTarget, usablePresets } from "../../src/lib/cataloguePresets.js";

const catalogue = yaml.load(fs.readFileSync(path.join(REPO_ROOT, "catalogue.yaml"), "utf8"));
const partsById = new Map(catalogue.parts.map((part) => [part.id, part]));
const presets = usablePresets(catalogue.presets, partsById);

const figures = { parts: 77, systems: 23, exact: 36, pictures: ["gridfinity_base.png"] };
const sources = {
  gallery: GALLERY_DIR,
  renders: "/renders",
  footage: "/footage",
  icon: "/icon.svg",
  catalogue: figures,
};
const every = [...cards(figures), ...carousel(figures), ...printables(figures)];

// Every picture a card's visual names, whichever kind of visual it is.
function pictures(visual) {
  const tiles = [visual.a, visual.b, visual.result, visual.big, visual.tile];
  return [...tiles, ...(visual.small ?? []), ...(visual.tiles ?? [])].filter(Boolean).map((t) => t.img);
}

test("every card is a page in each of its formats", () => {
  const ids = new Set();
  for (const card of every) {
    assert.ok(!ids.has(card.id), `${card.id} names one card`);
    ids.add(card.id);
    assert.ok(card.formats.length, `${card.id} is drawn in some format`);
    for (const format of card.formats) {
      assert.ok(FORMATS[format], `${card.id}: ${format} is a format`);
      const page = cardPage(card, format, sources);
      assert.match(page, /^<!doctype html>/, `${card.id} in ${format}`);
      // What the browser waits for before it photographs the page.
      assert.match(page, /window\.ready = true/);
    }
  }
});

test("a card's pictures are the gallery's or one renders.mjs makes", () => {
  const shots = new Set(SHOTS.map((shot) => shot.name));
  for (const card of every) {
    for (const img of pictures(card.visual)) {
      if (img.startsWith("gallery:")) {
        const file = path.join(GALLERY_DIR, `${img.slice(8)}.png`);
        assert.ok(fs.existsSync(file), `${card.id}: docs/img/ has no ${img.slice(8)}.png`);
      } else {
        assert.ok(shots.has(img), `${card.id}: ${img} is not one of SHOTS`);
      }
    }
  }
});

test("every picture renders.mjs makes is of a part or a preset in the catalogue", () => {
  for (const shot of SHOTS) {
    if (shot.preset) {
      assert.ok(
        presets.some((preset) => preset.id === shot.preset),
        `${shot.name}: no preset ${shot.preset}`,
      );
    } else {
      const part = partsById.get(shot.part);
      assert.ok(part, `${shot.name}: no part ${shot.part}`);
      for (const key of Object.keys(shot.params ?? {})) {
        assert.ok(key in (part.defaults ?? {}), `${shot.name}: ${shot.part} has no parameter ${key}`);
      }
    }
  }
});

test("a short link printed on a card opens a part or a preset", () => {
  let checked = 0;
  for (const card of every) {
    const slug = /\/app\/#(.+)$/.exec(card.link ?? "")?.[1];
    if (!slug) continue;
    assert.ok(shortLinkTarget(slug, partsById, presets), `${card.id}: /app/#${slug} names nothing`);
    checked++;
  }
  assert.ok(checked > 0, "some card carries a short link");
});

test("a screenshot's crop and callouts are inside the footage's frame", () => {
  // The intro video films the app at 1120 x 750 (capture-app.mjs).
  const [width, height] = [1120, 750];
  const scenes = new Set(GIF_SCENES.map((scene) => scene.scene));
  for (const card of every.filter((entry) => entry.visual.kind === "shot")) {
    const { scene, crop, callouts = [] } = card.visual;
    assert.ok(scenes.has(scene), `${card.id}: ${scene} is one of the takes`);
    const crops = "x" in crop ? [crop] : card.formats.map((format) => crop[format]);
    for (const c of crops) {
      assert.ok(c, `${card.id} has a crop for each of its formats`);
      assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= width && c.y + c.h <= height, `${card.id}'s crop`);
      for (const note of callouts) {
        for (const [x, y] of [
          [note.x, note.y],
          [note.lx, note.ly],
        ]) {
          assert.ok(x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h, `${card.id}: "${note.text}"`);
        }
      }
    }
  }
});
