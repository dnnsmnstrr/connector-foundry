// Which way an InfoTip's text opens: below the field it belongs to, or
// above when it would not fit below. Pure, so the rule has a test; the
// component (components/InfoTip.jsx) does the measuring.

/**
 * The gap the stylesheet leaves between the field and the tip's text
 * (.info-tip-text: 0.35rem), in px, with the rounding in its favour.
 */
export const TIP_GAP_PX = 6;

/**
 * Whether a tip should open above its anchor. Below is the default and
 * stays unless the text would run past the bottom of the box that clips
 * it (a scrolling dialog, or the window) and there is more room above:
 * a tip too tall for either side goes where more of it shows.
 *
 * @param {object} box all in the same px coordinates (viewport)
 * @param {number} box.anchorTop top of the field the tip hangs from
 * @param {number} box.anchorBottom its bottom
 * @param {number} box.tipHeight the tip's own height
 * @param {number} box.clipTop top of what clips the tip
 * @param {number} box.clipBottom its bottom
 * @returns {boolean}
 */
export function tipOpensUp({ anchorTop, anchorBottom, tipHeight, clipTop, clipBottom }) {
  const values = [anchorTop, anchorBottom, tipHeight, clipTop, clipBottom];
  // A measurement that failed (a detached node, a zero-size dialog) must
  // not flip the tip: below is where it has always opened.
  if (!values.every(Number.isFinite)) return false;
  const below = clipBottom - anchorBottom;
  const above = anchorTop - clipTop;
  if (tipHeight + TIP_GAP_PX <= below) return false;
  return above > below;
}

/**
 * The box that clips an absolutely positioned child of `element`: the
 * nearest ancestor that scrolls or hides its overflow, cut to the
 * window. Top and bottom only, which is all a tip's placement needs.
 *
 * @param {Element} element
 * @returns {{ top: number, bottom: number }}
 */
export function clipBox(element) {
  let top = 0;
  let bottom = window.innerHeight;
  for (let node = element.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if (overflow === "visible") continue;
    const rect = node.getBoundingClientRect();
    top = Math.max(top, rect.top);
    bottom = Math.min(bottom, rect.bottom);
  }
  return { top, bottom };
}
