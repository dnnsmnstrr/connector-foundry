import { useEffect, useId, useRef, useState } from "react";
import { clipBox, tipOpensUp } from "../lib/tipPlacement.js";

// A small "?" beside a label that shows `text` on hover, on keyboard
// focus, or — since a finger can do neither — toggled by a tap: open, it
// stays until a tap elsewhere, Escape, or another tap on it. A real
// button so it can be focused; the text is its accessible description.
// `focusable` false keeps the button out of the tab order (FieldHint.jsx,
// whose tip a screen reader already has as the field's description).
//
// The text opens below the field it belongs to, or above it when it
// would run out of the dialog or the window there (lib/tipPlacement.js):
// the last field of a scrolling dialog has no room below.
/** @param {{ text: string, label?: string, focusable?: boolean }} props */
export default function InfoTip({ text, label = "More information", focusable = true }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [opensUp, setOpensUp] = useState(false);
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  const textRef = useRef(/** @type {HTMLElement | null} */ (null));

  // Measured each time the tip is about to show (hover, focus, tap), not
  // once: the dialog may have scrolled since. The text is laid out while
  // hidden (visibility, not display), so its height is there to read; it
  // hangs from its offsetParent, the field, not from the "?".
  const place = () => {
    const text = textRef.current;
    const anchor = text?.offsetParent;
    if (!text || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const clip = clipBox(text);
    setOpensUp(
      tipOpensUp({
        anchorTop: rect.top,
        anchorBottom: rect.bottom,
        tipHeight: text.offsetHeight,
        clipTop: clip.top,
        clipBottom: clip.bottom,
      }),
    );
  };

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (!ref.current?.contains(/** @type {Node} */ (e.target))) setOpen(false);
    };
    // Escape closes the tip and nothing more: the dialog it sits in
    // would otherwise close on the same key (a native <dialog>'s cancel
    // is the key's default action, which preventDefault() stops).
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  return (
    <span
      ref={ref}
      className={`info-tip${open ? " is-open" : ""}${opensUp ? " opens-up" : ""}`}
      onPointerEnter={place}
      onFocus={place}
    >
      <button
        type="button"
        className="info-tip-button"
        aria-label={label}
        aria-describedby={id}
        aria-expanded={open}
        tabIndex={focusable ? undefined : -1}
        // A click inside a <label> would otherwise toggle the checkbox or
        // focus the field the label belongs to.
        onClick={(e) => {
          e.preventDefault();
          place();
          setOpen((was) => !was);
        }}
      >
        ?
      </button>
      <span ref={textRef} role="tooltip" id={id} className="info-tip-text">
        {text}
      </span>
    </span>
  );
}
