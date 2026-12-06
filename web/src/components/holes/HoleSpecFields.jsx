import { useEffect, useId, useRef, useState } from "react";
import { HEAD_STYLES, LOCK_SIDES, MAGSAFE_INSERT_OPTIONS, getPreset } from "../../lib/screwPresets.js";
import { DECKMATE, EXTRUSION, KLIPPT, PINHOLE, THREAD, isPill, threadOf } from "../../lib/screwHoles.js";
import DecimalInput from "../DecimalInput.jsx";
import FieldHint from "../FieldHint.jsx";
import RotationInput from "../RotationInput.jsx";

// The numeric side of a hole. For a screw hole: shank diameter, through
// or blind (and how deep), the head pocket (none / counterbore /
// countersink / hex) with its diameter, how far it sinks, and a
// countersink's angle. For a connector slot: the few choices the
// system leaves open (an openConnect slot's lock side and clearances;
// a MultiConnect slot's channel length, on-ramp, detent and
// clearance) and which way on the face is up. For the openGrid thread:
// how deep, its clearance, and which way a screwed-in head points. For a
// generic shape: its size and depth, and a rectangle's corner radius
// (up to a pill) and which way it is turned. For a 2020 socket: how far
// the rail goes in, the clearance, the keys and which way it is turned.
// For a DeckMate socket: how much deeper than the Innie, and which way
// it is turned. For a MagSafe pocket: the insert (a charger puck or a
// ring), its size and depth, and a puck's cable channel and the way it
// runs.
//
// One component for the "new holes" spec, a selected hole's own, and
// several selected holes at once:
//   spec       the values to show; with several holes, only the fields
//              they share (screwHoles.js's sharedSpec())
//   mixed      the fields they don't share (a Set) — shown empty with
//              "mixed", an indeterminate checkbox, or a "Mixed" menu
//              entry, and left alone until the user sets one
//   onChange   (patch) with just the fields that changed
//   onRotate   (delta) from the direction's quarter-turn buttons — kept
//              apart from onChange so several slots each turn from
//              their own direction
//   count      how many holes this edits, for the slot's button labels
const NOTHING_MIXED = new Set();

/**
 * @param {{
 *   spec: Record<string, any>,
 *   mixed?: Set<string>,
 *   onChange: (patch: Record<string, any>) => void,
 *   onRotate?: (delta: number) => void,
 *   count?: number,
 * }} props
 */
export default function HoleSpecFields({ spec, mixed = NOTHING_MIXED, onChange, onRotate, count = 1 }) {
  const id = useId();
  // The depth a blind hole had before "Through" was ticked, so unticking
  // brings it back rather than starting from nothing. (A thread's
  // fallback is one a full-size screw fits; a 2020 socket's, its
  // presets' depth.)
  const fallbackDepth = { thread: 8, extrusion: 15, pinhole: PINHOLE.unit }[spec.kind] ?? 6;
  const [lastDepth, setLastDepth] = useState(spec.depth > 0 ? spec.depth : fallbackDepth);
  const through = !mixed.has("depth") && !(spec.depth > 0);

  const set = (patch) => onChange(patch);
  const isMixed = (key) => mixed.has(key);
  // A number field: its value, or empty with "mixed". Clearing a field
  // that shows a value sets 0, as it always has; clearing a mixed one
  // (already empty) does nothing.
  const numberProps = (key, extra = {}) => ({
    value: isMixed(key) ? "" : spec[key],
    placeholder: isMixed(key) ? "mixed" : extra.placeholder,
    onChange: (value) => set({ [key]: value }),
  });

  function toggleThrough(on) {
    if (on) {
      if (spec.depth > 0) setLastDepth(spec.depth);
      set({ depth: 0 });
    } else {
      set({ depth: lastDepth || fallbackDepth });
    }
  }

  // Which way the slot points on its face: 0 is the face's own "up"
  // (straight up on a wall-like face; the part's Y on a face lying
  // flat), turned counter-clockwise as
  // seen from outside the face. Quarter turns cover every orientation
  // a mount is likely to need; any angle is accepted. A rectangle or a
  // 2020 socket steps by 45° instead, for a cutout set at an angle, and
  // an octagon by 22.5°, the only turn of it that shows.
  // The same field and quarter-turn buttons as a Bench part's rotation
  // (components/RotationInput.jsx).
  const spinTitle =
    spec.kind === "slice"
      ? "Which side of the cut goes: the arrow points into it. 0 is up — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 45°."
      : spec.kind === "magsafe"
        ? "Which way the cable channel runs out of the pocket — towards the edge the cable should leave by. 0 is up — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 90°."
        : spec.kind === "deckmate"
          ? "Which way the Outie slides to seat once it is pushed in. 0 is up — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 90°."
          : spec.kind === "klippt"
            ? "Which way the base slides in to seat. 0 is up — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 90°."
            : spec.kind === "extrusion"
              ? "Which way the socket's square is turned: at 0 its sides run up and across — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 45°."
              : spec.kind === "rectangle"
                ? "Which way the rectangle is turned: at 0 its height runs up — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 45°."
                : spec.kind === "thread" && threadOf(spec) !== THREAD
                  ? "Where the thread starts, so which way a bolt's head ends up turned once it is screwed in. 0 is up — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 90°."
                  : spec.kind === "thread"
                    ? "Which way the head of a screw points once it is screwed in — up, for an openConnect head, the way a slotted item slides on. 0 is up — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 90°."
                    : spec.kind === "octagon"
                      ? "Which way the socket's octagon is turned: at 0 its flats face up and across — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 22.5°, corners where the flats were."
                      : "Which way the head travels to seat — up on the wall. 0 is up — straight up on a vertical face, the part's Y on a face lying flat — turned counter-clockwise as seen from outside the face; the arrows step by 90°.";
  const spinField = (
    <label className="field holes-direction-field" htmlFor={`${id}-spin`} title={spinTitle}>
      <span className="field-label">
        Direction (°)
        <FieldHint text={spinTitle} />
      </span>
      <RotationInput
        id={`${id}-spin`}
        value={isMixed("spin") ? "" : spec.spin}
        placeholder={isMixed("spin") ? "mixed" : undefined}
        onChange={(degrees) => set({ spin: degrees })}
        onRotate={onRotate}
        name={directionName(spec.kind, count)}
        viewedFrom="outside the face"
        // An octagon turned 45° is the same octagon: the one turn that shows
        // is the half of it, corners where the flats were.
        step={
          spec.kind === "octagon" ? 22.5 : ["rectangle", "extrusion", "slice"].includes(spec.kind) ? 45 : 90
        }
      />
    </label>
  );

  if (spec.kind === "openconnect") {
    const sideGapHint = "Added around the head, per side. Increase if the slot feels too tight.";
    return (
      <div className="holes-spec">
        <label className="field" htmlFor={`${id}-lock`}>
          <span className="field-label">Lock nub</span>
          <MixedSelect
            id={`${id}-lock`}
            value={spec.lock}
            mixed={isMixed("lock")}
            options={LOCK_SIDES}
            onChange={(lock) => set({ lock })}
          />
        </label>
        <div className="holes-spec-grid">
          <label className="field" htmlFor={`${id}-side`} title={sideGapHint}>
            <span className="field-label">
              Side gap (mm)
              <FieldHint text={sideGapHint} />
            </span>
            <DecimalInput id={`${id}-side`} min="0" step="0.05" {...numberProps("sideClearance")} />
          </label>
          <label className="field" htmlFor={`${id}-depth`} title="Added under the head's pocket.">
            <span className="field-label">
              Depth gap (mm)
              <FieldHint text="Added under the head's pocket." />
            </span>
            <DecimalInput id={`${id}-depth`} min="0" step="0.05" {...numberProps("depthClearance")} />
          </label>
        </div>
        {spinField}
        <p className="muted holes-params-note">
          The point you click is the centre of the openGrid cell the snap sits in; the head seats 3.6 mm up
          from it. The slot needs about 3 mm of material under the surface.
        </p>
      </div>
    );
  }

  if (spec.kind === "thread") {
    const thread = threadOf(spec);
    const openGrid = thread === THREAD;
    const depthHint = openGrid
      ? `How deep the thread runs. A full-size screw's thread is ${THREAD.fullLength} mm long, a lite one's ${THREAD.liteLength} mm; a little more lets it seat on its head.`
      : `How deep the thread runs. A tile's is ${thread.fullLength} mm; a bolt's thread is longer, so through is usual.`;
    const clearanceHint = openGrid
      ? `Added to the thread's ${THREAD.diameter} mm diameter. ${THREAD.clearance} mm is the original design's value; use more if the screw is hard to turn.`
      : `Added to the thread's ${thread.diameter} mm diameter. 0 cuts it as a tile does; more if the bolt is hard to turn.`;
    return (
      <div className="holes-spec">
        <div className="holes-spec-grid">
          <label className="field" htmlFor={`${id}-depth`} title={depthHint}>
            <span className="field-label">
              Depth (mm)
              <FieldHint text={depthHint} />
            </span>
            <DecimalInput
              id={`${id}-depth`}
              min="0"
              step="0.5"
              {...numberProps("depth", { placeholder: "through" })}
              value={isMixed("depth") || through ? "" : spec.depth}
              disabled={through}
            />
          </label>
          <label className="field" htmlFor={`${id}-clear`} title={clearanceHint}>
            <span className="field-label">
              Clearance (mm)
              <FieldHint text={clearanceHint} />
            </span>
            <DecimalInput id={`${id}-clear`} min="0" step="0.05" {...numberProps("clearance")} />
          </label>
        </div>
        <label className="field field-checkbox holes-through-field" htmlFor={`${id}-through`}>
          <MixedCheckbox
            id={`${id}-through`}
            checked={through}
            mixed={isMixed("depth")}
            onChange={toggleThrough}
          />
          <span className="field-label">Through</span>
        </label>
        {spinField}
        {openGrid ? (
          <p className="muted holes-params-note">
            The female thread of an openGrid threaded snap ({THREAD.diameter} mm, 3 mm pitch): the openConnect
            and MultiConnect snaps' screw body screws into it, and ends up with its head pointing the
            direction above. The point you click is the thread's axis; leave about 2 mm of material around its
            Ø{THREAD.diameter + THREAD.clearance}.
          </p>
        ) : (
          <p className="muted holes-params-note">
            A Multiboard tile's {spec.profile === "mb-big" ? "big" : "small"} hole (Ø{thread.diameter} mm,{" "}
            {thread.pitch} mm pitch), cut as the tile cuts it, so Multiboard's{" "}
            {spec.profile === "mb-big" ? "big" : "small"}-thread bolts screw into the model. The point you
            click is the thread's axis; leave about 2 mm of material around it.
          </p>
        )}
      </div>
    );
  }

  if (spec.kind === "multiconnect") {
    const channelHint =
      "How far the channel runs down from the round end the head rests in. 28 mm is one openGrid cell; Multiboard spaces its slots 25 mm apart.";
    const extraGapHint = "Added to every radius. The published slot already has 0.15 mm on the head.";
    const onRampHint =
      "A funnel at the channel's far end to push the head in through. Without it the channel is open-ended, for an item that slides on from its edge.";
    const rampEveryHint =
      "For an item hung on several heads one above the other, 28 mm apart: an on-ramp every 28 mm down the channel, so the item is pushed onto all the heads at once and slid down one cell. Make the channel a multiple of 28 mm long.";
    const detentHint =
      "The v2 detent: the channel narrows 0.4 mm just below the round end so a seated head clicks in. Off for a quick-release mount.";
    return (
      <div className="holes-spec">
        <div className="holes-spec-grid">
          <label className="field" htmlFor={`${id}-length`} title={channelHint}>
            <span className="field-label">
              Channel (mm)
              <FieldHint text={channelHint} />
            </span>
            <DecimalInput id={`${id}-length`} min="1" step="1" {...numberProps("length")} />
          </label>
          <label className="field" htmlFor={`${id}-clear`} title={extraGapHint}>
            <span className="field-label">
              Extra gap (mm)
              <FieldHint text={extraGapHint} />
            </span>
            <DecimalInput id={`${id}-clear`} min="0" step="0.05" {...numberProps("clearance")} />
          </label>
        </div>
        {spinField}
        <label className="field field-checkbox holes-through-field" htmlFor={`${id}-ramp`} title={onRampHint}>
          <MixedCheckbox
            id={`${id}-ramp`}
            checked={spec.onRamp}
            mixed={isMixed("onRamp")}
            onChange={(onRamp) => set({ onRamp })}
          />
          <span className="field-label">
            On-ramp at the entry
            <FieldHint text={onRampHint} />
          </span>
        </label>
        <label
          className="field field-checkbox holes-through-field"
          htmlFor={`${id}-ramp-every`}
          title={rampEveryHint}
        >
          <MixedCheckbox
            id={`${id}-ramp-every`}
            checked={spec.rampEvery}
            mixed={isMixed("rampEvery")}
            disabled={!isMixed("onRamp") && !spec.onRamp}
            onChange={(rampEvery) => set({ rampEvery })}
          />
          <span className="field-label">
            On-ramp every 28 mm
            <FieldHint text={rampEveryHint} />
          </span>
        </label>
        <label
          className="field field-checkbox holes-through-field"
          htmlFor={`${id}-detent`}
          title={detentHint}
        >
          <MixedCheckbox
            id={`${id}-detent`}
            checked={spec.detent}
            mixed={isMixed("detent")}
            onChange={(detent) => set({ detent })}
          />
          <span className="field-label">
            Detent
            <FieldHint text={detentHint} />
          </span>
        </label>
        <p className="muted holes-params-note">
          The point you click is the round end the head rests in; the channel runs down from it. The slot
          needs about 4.5 mm of material under the surface.
        </p>
      </div>
    );
  }

  const depthField = (
    <label className="field" htmlFor={`${id}-depth`}>
      <span className="field-label">Depth (mm)</span>
      <DecimalInput
        id={`${id}-depth`}
        min="0"
        step="0.5"
        {...numberProps("depth", { placeholder: "through" })}
        value={isMixed("depth") || through ? "" : spec.depth}
        disabled={through}
      />
    </label>
  );
  // Print options. A chamfer on any cutout with an open mouth; a
  // teardrop on a round hole, which matters only on a wall.
  const chamferHint =
    "A 45° bevel this deep round the opening: a lead-in for whatever goes in, and room for the slightly flared first layers of a hole printed opening-down. 0 for none.";
  const chamferField = (
    <label className="field" htmlFor={`${id}-chamfer`} title={chamferHint}>
      <span className="field-label">
        Chamfer (mm)
        <FieldHint text={chamferHint} />
      </span>
      <DecimalInput id={`${id}-chamfer`} min="0" step="0.25" {...numberProps("chamfer")} />
    </label>
  );
  const teardropField = (what, disabled = false) => {
    const teardropHint = `On a wall, ${what} as a teardrop with a 45° point at the top, so it prints without its top sagging. A hole in a face lying flat is vertical and stays round. Up is the model's +Z, the way it prints.`;
    return (
      <label
        className="field field-checkbox holes-through-field"
        htmlFor={`${id}-teardrop`}
        title={teardropHint}
      >
        <MixedCheckbox
          id={`${id}-teardrop`}
          checked={spec.teardrop}
          mixed={isMixed("teardrop")}
          disabled={disabled}
          onChange={(teardrop) => set({ teardrop })}
        />
        <span className="field-label">
          Teardrop on walls
          <FieldHint text={teardropHint} />
        </span>
      </label>
    );
  };
  const throughField = (
    <label className="field field-checkbox holes-through-field" htmlFor={`${id}-through`}>
      <MixedCheckbox
        id={`${id}-through`}
        checked={through}
        mixed={isMixed("depth")}
        onChange={toggleThrough}
      />
      <span className="field-label">Through</span>
    </label>
  );

  if (spec.kind === "cylinder") {
    return (
      <div className="holes-spec">
        <div className="holes-spec-grid">
          <label className="field" htmlFor={`${id}-d`}>
            <span className="field-label">Diameter (mm)</span>
            <DecimalInput id={`${id}-d`} min="0.1" step="0.5" {...numberProps("diameter")} />
          </label>
          {depthField}
          {chamferField}
        </div>
        {throughField}
        {teardropField("cut it")}
      </div>
    );
  }

  if (spec.kind === "klippt") {
    const pocketHint =
      "A pocket at the channel's entry that the base drops into before sliding along to seat — for a channel in the middle of a face. Off, the channel runs out past its entry instead, for one cut at an edge.";
    const klipptClearanceHint =
      "Added to each side of the channel. A KLIPPT clip grips the base's neck by bending its lips, which a rigid part can't: 0 is the clip exactly; 0.3 seats the base free, with a small bump at the entry that holds it in; 0.45 and more slides freely, held only one way by the lock.";
    const runoutHint = `How far the channel runs on past its entry, its lips held clear of the base's neck — far enough to leave the part's edge. At least ${KLIPPT.minRunout} mm.`;
    return (
      <div className="holes-spec">
        <label
          className="field field-checkbox holes-through-field"
          htmlFor={`${id}-pocket`}
          title={pocketHint}
        >
          <MixedCheckbox
            id={`${id}-pocket`}
            checked={spec.pocket}
            mixed={isMixed("pocket")}
            onChange={(pocket) => set({ pocket })}
          />
          <span className="field-label">
            Drop-in pocket
            <FieldHint text={pocketHint} />
          </span>
        </label>
        <div className="holes-spec-grid">
          <label className="field" htmlFor={`${id}-klippt-clear`} title={klipptClearanceHint}>
            <span className="field-label">
              Clearance (mm)
              <FieldHint text={klipptClearanceHint} />
            </span>
            <DecimalInput
              id={`${id}-klippt-clear`}
              min="0"
              max="1"
              step="0.05"
              {...numberProps("clearance")}
            />
          </label>
          {!isMixed("pocket") && !spec.pocket && (
            <label className="field" htmlFor={`${id}-runout`} title={runoutHint}>
              <span className="field-label">
                Run-out (mm)
                <FieldHint text={runoutHint} />
              </span>
              <DecimalInput id={`${id}-runout`} min={KLIPPT.minRunout} step="1" {...numberProps("runout")} />
            </label>
          )}
        </div>
        {spinField}
        <p className="muted holes-params-note">
          A KLIPPT clip's own channel, cut from FH's clip (CC BY-SA 4.0): the part slides onto a KLIPPT base
          like a clip. The point you click is where the seated base's centre goes; the arrow is the way it
          slides in. It needs about 4 mm of material under the surface.
        </p>
      </div>
    );
  }

  if (spec.kind === "slice") {
    return (
      <div className="holes-spec">
        {spinField}
        <p className="muted holes-params-note">
          Cuts the model in two on a plane and keeps one side. The plane stands square on the face, through
          the point you click; everything the way the arrow points is cut off, right through the model. The
          two-arrow button on its label in the 3D view keeps the other side; move it by its handle to set
          where it cuts.
        </p>
      </div>
    );
  }

  if (spec.kind === "deckmate") {
    const extraDepthHint =
      "How much deeper the floor goes than an Innie's, the lips left as they are. Seated in an Innie, the Outie's rail meets the plate with no room to spare, so a print a hair thick won't seat: 0 is the Innie exactly; raise it if the Outie won't go all the way in.";
    return (
      <div className="holes-spec">
        <div className="holes-spec-grid">
          <label className="field" htmlFor={`${id}-dm-depth`} title={extraDepthHint}>
            <span className="field-label">
              Extra depth (mm)
              <FieldHint text={extraDepthHint} />
            </span>
            <DecimalInput id={`${id}-dm-depth`} min="0" max="2" step="0.1" {...numberProps("extraDepth")} />
          </label>
        </div>
        {spinField}
        <p className="muted holes-params-note">
          A DeckMate Innie's own socket, cut from Mechanism's Innie (CC BY-NC 4.0): the part takes a DeckMate
          Outie the way an Innie does. The point you click is the Innie's centre; push the Outie in there and
          slide it {DECKMATE.seat} mm the way the arrow points to seat it. It needs a face at least{" "}
          {Math.ceil(2 * DECKMATE.notchOut)} mm across and about{" "}
          {Math.ceil(DECKMATE.depth + (isMixed("extraDepth") ? DECKMATE.extraDepth : spec.extraDepth))} mm of
          material under the surface, and prints best on a face that is up.
        </p>
      </div>
    );
  }

  if (spec.kind === "magsafe") {
    const insertMixed = isMixed("insert");
    const puck = !insertMixed && spec.insert === "puck";
    const ring = !insertMixed && spec.insert === "ring";
    const insertHint =
      "What goes in the pocket: Apple's MagSafe charger, its cable run out through a channel, or a metal or magnet ring that a MagSafe phone or case holds on to. Switching takes that insert's usual size.";
    const diameterHint =
      "The pocket across: the insert's own size plus the fit (a little more for a charger that comes out again).";
    const innerDiameterHint =
      "The middle left standing inside the ring: its inside diameter, less the fit. 0 cuts the whole disc, for a steel disc.";
    const depthHint =
      "How deep the pocket goes: the insert's thickness and a little, so it sits flush or a hair below.";
    const cableHint =
      "The cable channel's width, as deep as the pocket: wide enough for the cable where it leaves the puck. 0 for none.";
    const cableLengthHint =
      "How far the channel runs on past the pocket's rim — far enough to leave the part's edge.";
    // A switch of insert brings that insert's sizes along (its first
    // preset's): a charger puck's pocket is no size for a ring.
    const setInsert = (insert) => {
      const option = MAGSAFE_INSERT_OPTIONS.find((o) => o.value === insert);
      const sizes = option && getPreset(option.presetId)?.spec;
      set(
        sizes
          ? { insert, diameter: sizes.diameter, innerDiameter: sizes.innerDiameter, depth: sizes.depth }
          : { insert },
      );
    };
    return (
      <div className="holes-spec">
        <label className="field" htmlFor={`${id}-insert`} title={insertHint}>
          <span className="field-label">
            Insert
            <FieldHint text={insertHint} />
          </span>
          <MixedSelect
            id={`${id}-insert`}
            value={spec.insert}
            mixed={insertMixed}
            options={MAGSAFE_INSERT_OPTIONS}
            onChange={setInsert}
          />
        </label>
        <div className="holes-spec-grid">
          <label className="field" htmlFor={`${id}-ms-d`} title={diameterHint}>
            <span className="field-label">
              Diameter (mm)
              <FieldHint text={diameterHint} />
            </span>
            <DecimalInput id={`${id}-ms-d`} min="0.1" step="0.1" {...numberProps("diameter")} />
          </label>
          {ring && (
            <label className="field" htmlFor={`${id}-ms-id`} title={innerDiameterHint}>
              <span className="field-label">
                Inner diameter (mm)
                <FieldHint text={innerDiameterHint} />
              </span>
              <DecimalInput id={`${id}-ms-id`} min="0" step="0.1" {...numberProps("innerDiameter")} />
            </label>
          )}
          <label className="field" htmlFor={`${id}-ms-depth`} title={depthHint}>
            <span className="field-label">
              Depth (mm)
              <FieldHint text={depthHint} />
            </span>
            <DecimalInput id={`${id}-ms-depth`} min="0.1" step="0.1" {...numberProps("depth")} />
          </label>
          {puck && (
            <label className="field" htmlFor={`${id}-ms-cable`} title={cableHint}>
              <span className="field-label">
                Cable channel (mm)
                <FieldHint text={cableHint} />
              </span>
              <DecimalInput id={`${id}-ms-cable`} min="0" step="0.5" {...numberProps("cable")} />
            </label>
          )}
          {puck && (
            <label className="field" htmlFor={`${id}-ms-run`} title={cableLengthHint}>
              <span className="field-label">
                Channel length (mm)
                <FieldHint text={cableLengthHint} />
              </span>
              <DecimalInput id={`${id}-ms-run`} min="0" step="1" {...numberProps("cableLength")} />
            </label>
          )}
        </div>
        {puck && spinField}
        <p className="muted holes-params-note">
          {ring
            ? "A pocket for a MagSafe metal or magnet ring, glued or pressed in flush, the middle left standing: a MagSafe phone or case then holds on to the part. The point you click is the ring's centre."
            : "A pocket Apple's MagSafe charger sits in, flush with the face, so a phone charges on the part. The point you click is the puck's centre; the arrow is the way the cable channel runs — point it at an edge, and make it long enough to leave the part."}
        </p>
      </div>
    );
  }

  if (spec.kind === "pinhole") {
    return (
      <div className="holes-spec">
        <div className="holes-spec-grid">{depthField}</div>
        {throughField}
        {teardropField("cut it")}
        <p className="muted holes-params-note">
          A BitBeam beam's hole: Ø{PINHOLE.diameter}, with the groove a BitBeam / LEGO Technic pin's tip
          clicks into. {PINHOLE.unit} mm deep is one beam, what a pin half is made for; a blind hole gets a
          groove at the bottom too, a through one only at the entry (make the wall {PINHOLE.unit} mm for the
          pin to click at the far side).
        </p>
      </div>
    );
  }

  if (spec.kind === "extrusion") {
    const clearanceHint = `Added to each side of the ${EXTRUSION.profile} mm square, and taken off each side of the keys. More if the rail is hard to push in.`;
    const keysHint = `A key into each of the rail's four slots — ${EXTRUSION.slotOpen} mm mouths, ${EXTRUSION.keyReach} mm in — so it can't turn in the socket. Off for a plain square.`;
    const boltHint = `An M5 clearance hole (Ø${EXTRUSION.boltDiameter}) from the socket's floor out through the far side of the part, for a bolt into the rail's centre bore — tapped M5 on most 20-series profiles. Needs a blind socket: a through one has no floor to pull the rail onto.`;
    return (
      <div className="holes-spec">
        <div className="holes-spec-grid">
          {depthField}
          <label className="field" htmlFor={`${id}-clear`} title={clearanceHint}>
            <span className="field-label">
              Clearance (mm)
              <FieldHint text={clearanceHint} />
            </span>
            <DecimalInput id={`${id}-clear`} min="0" step="0.05" {...numberProps("clearance")} />
          </label>
          {chamferField}
        </div>
        {throughField}
        <label className="field field-checkbox holes-through-field" htmlFor={`${id}-keys`} title={keysHint}>
          <MixedCheckbox
            id={`${id}-keys`}
            checked={spec.keys}
            mixed={isMixed("keys")}
            onChange={(keys) => set({ keys })}
          />
          <span className="field-label">
            Keys into the slots
            <FieldHint text={keysHint} />
          </span>
        </label>
        <label className="field field-checkbox holes-through-field" htmlFor={`${id}-bolt`} title={boltHint}>
          <MixedCheckbox
            id={`${id}-bolt`}
            checked={spec.bolt}
            mixed={isMixed("bolt")}
            disabled={through}
            onChange={(bolt) => set({ bolt })}
          />
          <span className="field-label">
            M5 bolt hole through the floor
            <FieldHint text={boltHint} />
          </span>
        </label>
        {teardropField("cut the bolt hole", through || (!isMixed("bolt") && !spec.bolt))}
        {spinField}
        <p className="muted holes-params-note">
          The end of a 2020 aluminium extrusion pushes into it, along the hole. The point you click is the
          rail's axis; leave a few mm of wall around the {EXTRUSION.profile} mm square. With the bolt hole, an
          M5 bolt from the far side into the rail's centre bore holds it down — choose its length for the
          floor's thickness plus about 10 mm.
        </p>
      </div>
    );
  }

  if (spec.kind === "octagon") {
    return (
      <div className="holes-spec">
        <div className="holes-spec-grid">
          <label
            className="field"
            htmlFor={`${id}-af`}
            title="Distance between opposite flat sides of the octagon."
          >
            <span className="field-label">
              Across flats (mm)
              <FieldHint text="Distance between opposite flat sides of the octagon." />
            </span>
            <DecimalInput id={`${id}-af`} min="0.1" step="0.1" {...numberProps("acrossFlats")} />
          </label>
          <label
            className="field"
            htmlFor={`${id}-clearance`}
            title="Extra width added across the flats for a looser fit."
          >
            <span className="field-label">
              Clearance (mm)
              <FieldHint text="Extra width added across the flats for a looser fit." />
            </span>
            <DecimalInput id={`${id}-clearance`} min="0" step="0.1" {...numberProps("clearance")} />
          </label>
          {depthField}
        </div>
        {throughField}
        {spinField}
      </div>
    );
  }

  if (spec.kind === "rectangle") {
    // A pill: the corner radius at half the narrower side. Only offered
    // when the holes agree on their size, since that sets the radius.
    const sizeMixed = isMixed("width") || isMixed("height");
    const pill = !sizeMixed && !isMixed("cornerRadius") && isPill(spec);
    const cornerRadiusHint = "Rounds the corners. Half the narrower side makes a pill; more is cut as that.";
    return (
      <div className="holes-spec">
        <div className="holes-spec-grid">
          <label className="field" htmlFor={`${id}-w`} title="Across, square to its direction.">
            <span className="field-label">
              Width (mm)
              <FieldHint text="Across, square to its direction." />
            </span>
            <DecimalInput id={`${id}-w`} min="0.1" step="0.5" {...numberProps("width")} />
          </label>
          <label className="field" htmlFor={`${id}-h`} title="Along its direction — up, unturned.">
            <span className="field-label">
              Height (mm)
              <FieldHint text="Along its direction — up, unturned." />
            </span>
            <DecimalInput id={`${id}-h`} min="0.1" step="0.5" {...numberProps("height")} />
          </label>
          <label className="field" htmlFor={`${id}-r`} title={cornerRadiusHint}>
            <span className="field-label">
              Corner radius (mm)
              <FieldHint text={cornerRadiusHint} />
            </span>
            <DecimalInput id={`${id}-r`} min="0" step="0.5" {...numberProps("cornerRadius")} />
          </label>
          {depthField}
          {chamferField}
        </div>
        {throughField}
        <label
          className="field field-checkbox holes-through-field"
          htmlFor={`${id}-pill`}
          title="Round ends: the corner radius at half the narrower side."
        >
          <MixedCheckbox
            id={`${id}-pill`}
            checked={pill}
            mixed={!sizeMixed && isMixed("cornerRadius")}
            disabled={sizeMixed}
            onChange={(on) => set({ cornerRadius: on ? Math.min(spec.width, spec.height) / 2 : 0 })}
          />
          <span className="field-label">
            Pill (round ends)
            <FieldHint text="Round ends: the corner radius at half the narrower side." />
          </span>
        </label>
        {spinField}
      </div>
    );
  }

  const headLabel = { counterbore: "Pocket Ø", countersink: "Head Ø", hex: "Across corners" }[spec.head];
  const depthLabel = { counterbore: "Pocket depth", countersink: "Extra sink", hex: "Pocket depth" }[
    spec.head
  ];
  // Head fields only when the holes agree on a head that has a pocket:
  // with mixed heads, a "Pocket depth" would mean different things.
  const showHead = !isMixed("head") && spec.head !== "none";

  return (
    <div className="holes-spec">
      <div className="holes-spec-grid">
        <label className="field" htmlFor={`${id}-d`}>
          <span className="field-label">Diameter (mm)</span>
          <DecimalInput id={`${id}-d`} min="0.1" step="0.1" {...numberProps("diameter")} />
        </label>
        <label className="field" htmlFor={`${id}-depth`}>
          <span className="field-label">Depth (mm)</span>
          <DecimalInput
            id={`${id}-depth`}
            min="0"
            step="0.5"
            {...numberProps("depth", { placeholder: "through" })}
            value={isMixed("depth") || through ? "" : spec.depth}
            disabled={through}
          />
        </label>
      </div>
      <label className="field field-checkbox holes-through-field" htmlFor={`${id}-through`}>
        <MixedCheckbox
          id={`${id}-through`}
          checked={through}
          mixed={isMixed("depth")}
          onChange={toggleThrough}
        />
        <span className="field-label">Through hole</span>
      </label>
      {teardropField("cut the shank and a counterbore (a hex pocket stands on a corner)")}
      <label className="field" htmlFor={`${id}-head`}>
        <span className="field-label">Head</span>
        <MixedSelect
          id={`${id}-head`}
          value={spec.head}
          mixed={isMixed("head")}
          options={HEAD_STYLES}
          onChange={(head) => set({ head })}
        />
      </label>
      {showHead && (
        <div className="holes-spec-grid">
          <label className="field" htmlFor={`${id}-hd`}>
            <span className="field-label">{headLabel} (mm)</span>
            <DecimalInput id={`${id}-hd`} min="0" step="0.1" {...numberProps("headDiameter")} />
          </label>
          <label className="field" htmlFor={`${id}-hdepth`}>
            <span className="field-label">{depthLabel} (mm)</span>
            <DecimalInput id={`${id}-hdepth`} min="0" step="0.1" {...numberProps("headDepth")} />
          </label>
          {spec.head === "countersink" && (
            <label className="field" htmlFor={`${id}-angle`}>
              <span className="field-label">Angle (°)</span>
              <DecimalInput id={`${id}-angle`} min="10" max="179" step="1" {...numberProps("sinkAngle")} />
            </label>
          )}
        </div>
      )}
    </div>
  );
}

// What the direction field's turn buttons say they turn.
function directionName(kind, count) {
  const [one, many] = {
    thread: ["thread", "threads"],
    rectangle: ["rectangle", "rectangles"],
    extrusion: ["socket", "sockets"],
    klippt: ["channel", "channels"],
    deckmate: ["socket", "sockets"],
    slice: ["cut", "cuts"],
    magsafe: ["cable channel", "cable channels"],
  }[kind] ?? ["slot", "slots"];
  return count > 1 ? `the ${count} ${many}` : `the ${one}`;
}

// A checkbox that can say "some are, some aren't" (indeterminate) for
// several holes that disagree; ticking it sets them all.
/**
 * @param {{ id: string, checked: boolean, mixed: boolean, disabled?: boolean, onChange: (checked: boolean) => void }} props
 */
function MixedCheckbox({ id, checked, mixed, disabled = false, onChange }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = mixed;
  }, [mixed]);
  return (
    <input
      ref={ref}
      id={id}
      type="checkbox"
      checked={!mixed && Boolean(checked)}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}

// A <select> with a "Mixed" entry while the holes disagree — shown, not
// pickable — so picking any real option sets them all.
/**
 * @param {{
 *   id: string,
 *   value: string,
 *   mixed: boolean,
 *   options: readonly { value: string, label: string }[],
 *   onChange: (value: string) => void,
 * }} props
 */
function MixedSelect({ id, value, mixed, options, onChange }) {
  return (
    <select id={id} value={mixed ? "" : value} onChange={(e) => onChange(e.target.value)}>
      {mixed && (
        <option value="" disabled>
          Mixed
        </option>
      )}
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
