import { memo, useId, useMemo, useRef, useState } from "react";
import { threadOf } from "../../lib/screwHoles.js";
import { presetCategories } from "../../lib/screwPresets.js";
import { getPresetGroupsOpen, setPresetGroupOpen } from "../../lib/uiPrefs.js";
import ScrewIcon from "./ScrewIcon.jsx";

// The screw presets as a grid of cross-section icons, grouped by kind
// (socket cap, countersunk, heat-set insert, …). `value` is the preset
// id currently in effect; picking one calls onPick(preset) and the
// caller copies its spec into whatever it is editing (the next hole, or
// the selected one).
//
// The groups stand under their category (Drill & Cut, Tap & Thread,
// Standards & Systems, Things: screwPresets.js's PRESET_CATEGORIES), a label that
// neither opens nor closes: four of them fit a sidebar, and they are the
// way in. A search box over them filters by name, short label, group and
// category; every word typed has to match, and a category with nothing
// left is not shown. Each group's heading opens and closes it. Closed by default, except the group holding the preset in effect;
// a group opened or closed by hand stays that way (uiPrefs.js). While
// searching, every group with a match shows open.
//
// Memoised (the export below): an open group is a grid of SVG icons, and
// the Holes tab re-renders on every snap change under the pointer; with
// an `onPick` that keeps its identity, the grid re-renders only when the
// preset in effect does.
/** @param {{ value: string | null, onPick: (preset: any) => void }} props */
function PresetPicker({ value, onPick }) {
  const id = useId();
  const searchRef = useRef(null);
  const [query, setQuery] = useState("");
  const [openByHand, setOpenByHand] = useState(getPresetGroupsOpen);
  const categories = useMemo(() => presetCategories(), []);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown = (
    words.length
      ? categories.map((category) => ({
          ...category,
          groups: category.groups
            .map(({ group, presets }) => ({
              group,
              presets: presets.filter((preset) => matches(preset, `${group} ${category.title}`, words)),
            }))
            .filter(({ presets }) => presets.length),
        }))
      : categories
  ).filter(({ groups }) => groups.length);

  return (
    <div className="holes-presets">
      <div className="holes-preset-search">
        <input
          ref={searchRef}
          type="search"
          className="search-input holes-preset-search-input"
          placeholder="Search hole types…"
          aria-label="Search hole types"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && query) {
              e.preventDefault();
              e.stopPropagation();
              setQuery("");
            }
          }}
        />
        {query ? (
          <button
            type="button"
            className="holes-preset-search-clear"
            aria-label="Clear search"
            title="Clear search (Esc)"
            onClick={() => {
              setQuery("");
              // The button goes with the text it clears, and would take
              // the focus with it: back to the field, where a native
              // search field's own ✕ leaves it.
              searchRef.current?.focus();
            }}
          >
            ✕
          </button>
        ) : (
          // The key that gets here (Holes.jsx's focusTypeSearch), where
          // the Library's part search shows its own.
          <kbd
            className="shortcut-hint holes-preset-search-hint"
            aria-hidden="true"
            title="Press / to search hole types"
          >
            /
          </kbd>
        )}
      </div>
      {shown.length === 0 && (
        <p className="muted no-results" role="status">
          No hole types match "{query}".
        </p>
      )}
      {shown.map((category) => (
        <section key={category.id} className="holes-preset-category" aria-label={category.title}>
          <h4 className="holes-preset-category-title">{category.title}</h4>
          {category.groups.map(({ group, presets }) => {
            const holdsValue = presets.some((preset) => preset.id === value);
            const open = words.length > 0 || (openByHand[group] ?? holdsValue);
            const gridId = `${id}-${slug(group)}`;
            return (
              <section
                key={group}
                className={open ? "holes-preset-group is-open" : "holes-preset-group"}
                aria-label={group}
              >
                <h5>
                  <button
                    type="button"
                    className="holes-preset-group-toggle"
                    aria-expanded={open}
                    aria-controls={gridId}
                    disabled={words.length > 0}
                    onClick={() => setOpenByHand(setPresetGroupOpen(group, !open))}
                  >
                    <span className="holes-preset-group-caret" aria-hidden="true" />
                    <span>{group}</span>
                    <span className="holes-preset-group-count">{presets.length}</span>
                  </button>
                </h5>
                {open && (
                  <div id={gridId} className="holes-preset-grid" role="listbox" aria-label={group}>
                    {presets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        role="option"
                        aria-selected={preset.id === value}
                        className={
                          preset.id === value ? "holes-preset-button is-active" : "holes-preset-button"
                        }
                        onClick={() => onPick(preset)}
                        aria-label={preset.name}
                        title={`${preset.name} — ${describe(preset.spec)}`}
                      >
                        <ScrewIcon spec={preset.spec} screw={preset.screw} />
                        <span className="holes-preset-name">{shortName(preset)}</span>
                      </button>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </section>
      ))}
    </div>
  );
}

export default memo(PresetPicker);

// Every word somewhere in the preset's name, short label, group or
// category (`group` here carries both).
function matches(preset, group, words) {
  const text = `${preset.name} ${preset.short ?? ""} ${group}`.toLowerCase();
  return words.every((word) => text.includes(word));
}

function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

// "M3" under the icon when the group already says what kind it is; a
// preset that names its own short form (the connector slots) uses that.
function shortName(preset) {
  if (preset.short) return preset.short;
  const m = preset.name.match(/^(M\d+(?:\.\d+)?)\b/);
  if (m) return m[1];
  const mm = preset.name.match(/(\d+(?:\.\d+)?) mm/);
  if (mm) return `${mm[1]} mm`;
  return preset.name;
}

function describe(spec) {
  if (spec.kind === "slice")
    return "Cuts off everything on one side of a plane square to the face, through the point you click";
  if (spec.kind === "openconnect")
    return `openConnect slot, lock nub ${spec.lock}, ${spec.sideClearance} mm side / ${spec.depthClearance} mm depth clearance`;
  if (spec.kind === "thread")
    return `${threadOf(spec).label}, ${spec.depth > 0 ? `${spec.depth} mm deep` : "through"}, ${spec.clearance} mm clearance`;
  if (spec.kind === "extrusion")
    return `Socket for a 2020 extrusion's end, ${spec.depth > 0 ? `${spec.depth} mm deep` : "through"}, ${spec.clearance} mm clearance${spec.keys ? ", keyed into its slots" : ""}${spec.bolt ? ", M5 bolt hole" : ""}`;
  if (spec.kind === "klippt")
    return `KLIPPT clip channel: slides onto a KLIPPT base; ${spec.pocket ? "a drop-in pocket at the entry" : `open, ${spec.runout} mm lead-in`}, ${spec.clearance} mm clearance a side`;
  if (spec.kind === "deckmate")
    return `A DeckMate Innie's own socket, cut into the part: a DeckMate Outie pushes in and slides along to seat, as in an Innie; the floor ${spec.extraDepth} mm deeper than an Innie's`;
  if (spec.kind === "magsafe")
    return spec.insert === "ring"
      ? `Pocket for a MagSafe metal or magnet ring: Ø${spec.diameter} mm, the middle standing Ø${spec.innerDiameter} mm, ${spec.depth} mm deep`
      : `Pocket for Apple's MagSafe charger: Ø${spec.diameter} mm, ${spec.depth} mm deep, with a ${spec.cable} mm channel for its cable`;
  if (spec.kind === "pinhole")
    return `BitBeam pin hole: Ø4.8 with the groove a Technic pin clicks into, ${spec.depth > 0 ? `${spec.depth} mm deep` : "through"}`;
  if (spec.kind === "cylinder")
    return `Round Ø${spec.diameter} mm, ${spec.depth > 0 ? `${spec.depth} mm deep` : "through"}`;
  if (spec.kind === "octagon")
    return `Multiboard octagonal peg socket: ${spec.acrossFlats} mm across flats, ${spec.depth > 0 ? `${spec.depth} mm deep` : "through"}, ${spec.clearance} mm clearance`;
  if (spec.kind === "rectangle")
    return `${spec.width} × ${spec.height} mm cutout${spec.cornerRadius > 0 ? `, ${spec.cornerRadius} mm corner radius` : ""}, ${spec.depth > 0 ? `${spec.depth} mm deep` : "through"}`;
  if (spec.kind === "multiconnect")
    return `MultiConnect slot, ${spec.length} mm channel${spec.onRamp ? (spec.rampEvery ? " with on-ramps every 28 mm" : " with on-ramp") : ", open-ended"}${spec.detent ? ", detent" : ", no detent"}`;
  const bits = [`Ø${spec.diameter} mm`, spec.depth > 0 ? `${spec.depth} mm deep` : "through"];
  if (spec.head === "counterbore") bits.push(`counterbore Ø${spec.headDiameter} × ${spec.headDepth}`);
  if (spec.head === "countersink") bits.push(`countersink Ø${spec.headDiameter}, ${spec.sinkAngle}°`);
  if (spec.head === "hex") bits.push(`hex pocket ${spec.headDiameter} × ${spec.headDepth}`);
  return bits.join(", ");
}
