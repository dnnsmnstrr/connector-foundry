import { useId, useLayoutEffect, useRef, useState } from "react";

// A part's print note under its title, three lines of it (.print-note
// .is-clamped) with "Show more" for the rest: half the notes are over
// 325 characters and the longest is 1178, seventeen lines (306 px) at
// the note's 60ch, which pushed the form and the viewer that far down
// and moved them from part to part. Cut off by CSS, so the whole text is
// still in the page for a screen reader and for find-in-page.
//
// The button is there only when the text does not fit, which is measured
// rather than guessed from its length: where three lines end depends on
// the header's width. Give the component the part's id as its `key`, so
// a note opened on one part is closed again on the next.
//
// `text`: the note; nothing is rendered without one.
/** @param {{ text?: string }} props */
export default function PartNote({ text }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const ref = useRef(/** @type {HTMLParagraphElement | null} */ (null));

  // Only while clamped: opened, the paragraph is as tall as its text and
  // would measure as fitting, taking away the button that closes it.
  // Before paint, so the button doesn't arrive a frame after the text,
  // and again whenever the paragraph's width changes (the sidebar's
  // resizer, the window, a phone turned on its side).
  useLayoutEffect(() => {
    const note = ref.current;
    if (!note || expanded) return undefined;
    // A pixel of slack: a fractional line height rounds up in
    // scrollHeight and down in clientHeight.
    const measure = () => setOverflows(note.scrollHeight > note.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(note);
    return () => observer.disconnect();
  }, [expanded, text]);

  if (!text) return null;
  return (
    <>
      <p id={id} ref={ref} className={expanded ? "print-note" : "print-note is-clamped"}>
        {text}
      </p>
      {(overflows || expanded) && (
        <button
          type="button"
          className="print-note-toggle"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}
    </>
  );
}
