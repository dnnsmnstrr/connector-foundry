import test from "node:test";
import assert from "node:assert/strict";

import { TIP_GAP_PX, tipOpensUp } from "../../src/lib/tipPlacement.js";

// A dialog body from 100 to 600, and a 20 px tall field somewhere in it.
const clip = { clipTop: 100, clipBottom: 600 };
const field = (/** @type {number} */ top) => ({ anchorTop: top, anchorBottom: top + 20 });

test("a tip that fits below opens below", () => {
  assert.equal(tipOpensUp({ ...field(200), tipHeight: 80, ...clip }), false);
  // Exactly fitting, gap included, still counts as fitting.
  assert.equal(tipOpensUp({ ...field(480), tipHeight: 100 - TIP_GAP_PX, ...clip }), false);
});

test("a tip that would run past the bottom opens above", () => {
  // The last field of a dialog: 30 px left below it, 450 above.
  assert.equal(tipOpensUp({ ...field(550), tipHeight: 80, ...clip }), true);
  // One pixel short of fitting is enough.
  assert.equal(tipOpensUp({ ...field(480), tipHeight: 101 - TIP_GAP_PX, ...clip }), true);
});

test("a tip too tall for either side goes where there is more room", () => {
  // Near the top: more room below, so it stays below though it is cut.
  assert.equal(tipOpensUp({ ...field(150), tipHeight: 500, ...clip }), false);
  // Near the bottom: more room above.
  assert.equal(tipOpensUp({ ...field(450), tipHeight: 500, ...clip }), true);
});

test("a measurement that failed leaves the tip below", () => {
  assert.equal(tipOpensUp({ ...field(550), tipHeight: NaN, ...clip }), false);
  assert.equal(
    tipOpensUp({ ...field(550), tipHeight: 80, clipTop: 100, clipBottom: /** @type {any} */ (undefined) }),
    false,
  );
});
