import test from "node:test";
import assert from "node:assert/strict";

import { ROWS_PER_PAGE, SMALL_PAGE, pageSizeFor, pageSlice } from "../../src/site/demos/gallery.js";

test("a page is whole rows: three of the grid's columns, or six cards where one or two fit", () => {
  assert.equal(ROWS_PER_PAGE, 3);
  assert.equal(SMALL_PAGE, 6);
  assert.equal(pageSizeFor(1), 6);
  assert.equal(pageSizeFor(2), 6);
  assert.equal(pageSizeFor(3), 9);
  assert.equal(pageSizeFor(5), 15);
  for (const bad of [0, -1, Number.NaN, Infinity]) assert.equal(pageSizeFor(bad), 6, String(bad));
});

test("a slice is the page's cards, the last one the remainder, and out-of-range pages clamp", () => {
  assert.deepEqual(pageSlice(14, 0, 6), { pages: 3, current: 0, start: 0, end: 6 });
  assert.deepEqual(pageSlice(14, 2, 6), { pages: 3, current: 2, start: 12, end: 14 });
  assert.deepEqual(pageSlice(14, 9, 6), { pages: 3, current: 2, start: 12, end: 14 });
  assert.deepEqual(pageSlice(14, -1, 6), { pages: 3, current: 0, start: 0, end: 6 });
  assert.deepEqual(pageSlice(6, 0, 6), { pages: 1, current: 0, start: 0, end: 6 });
  assert.deepEqual(pageSlice(0, 0, 15), { pages: 1, current: 0, start: 0, end: 0 });
});
