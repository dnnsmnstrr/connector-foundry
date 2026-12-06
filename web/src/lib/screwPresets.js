// The Holes tab's presets: one entry per common fastener — and, since
// a connector's slot is a hole too, one per connector system the Holes
// tab can cut a slot for — each carrying what it cuts (`spec`, see
// screwHoles.js for the fields of each kind) and what the fastener
// itself looks like in cross-section (`screw` — what
// components/holes/ScrewIcon.jsx draws). The two are kept apart on
// purpose: the spec is what gets cut, the screw is only ever drawn.
//
// Dimensions: clearance holes are ISO 273 "medium" (M3 → 3.4 mm, M4 →
// 4.5 mm …); socket cap heads ISO 4762, countersunk ISO 10642 (90°),
// button heads ISO 7380; counterbores a little over the head so the
// head drops in without being pressed; heat-set insert bores are the
// usual sizes for the common brass inserts (M3 → 4.0 mm, 5.7 deep),
// which print a hair tight on purpose; thread-forming holes are the
// core sizes for a machine screw cut straight into PLA/PETG; nut traps
// take the ISO 4032 nut across corners plus a 0.3 mm print allowance.
// All starting points for a printed part — print one and measure.
//
// `spec.depth` 0 means "through"; `headDepth` is how far the head sinks
// below the surface (a counterbore's pocket depth, a countersink's extra
// sink, a nut trap's pocket depth); `headDiameter` is the pocket's
// diameter (across corners for a hex pocket); `sinkAngle` is the
// countersink's included angle.
//
// The connector slots (kind "openconnect" / "multiconnect") are cut by
// lib/openconnect.scad's oc_slot() and lib/multiconnect.scad's
// mc_slot() with upstream's own numbers — the fields here are only the
// choices those leave open (lock side, clearances, channel length, the
// on-ramp and detent, and which way is up). The openGrid thread (kind
// "thread", lib/ogthread.scad) is upstream's too; its presets differ
// only in depth, for the full-size and the lite screw.
//
// The generic shapes (kind "cylinder" / "rectangle") are no fastener at
// all: a round or rectangular cutout of any size, the rectangle's
// corners rounded as far as a pill. Their presets are starting sizes,
// and pockets for the usual disc magnets and a 608 skate bearing: the
// part's nominal size plus 0.2 mm across (a press fit that still goes in
// by thumb on most printers) and 0.2 mm deeper, so it sits flush or a
// hair below. A pot magnet (a magnet in a steel cup, screwed down
// through its countersunk centre) gets the same pocket, and a variant
// with a clearance hole through the floor for its screw.
//
// The slice (kind "slice") is in the plain group because it is the plain
// tool it sounds like: no size, only the side of its plane that goes.
//
// The Skådis slot is a pill (kind "rectangle"): the board's 5 × 15 mm slot,
// 0.2 mm wider so a printed one still takes a moulded hook. The Repeat
// form's "Skådis spacing" lays a board's pattern out from it.
//
// The USB and memory card presets are rectangles too, sized from the
// connectors' and cards' published outlines:
//   - A port's opening takes the receptacle's metal shell, 0.35 mm a
//     side over, for a port that sits at the opening (the usual board in
//     a case): USB-C 8.94 × 3.26 (Type-C spec), USB-A 12.5 × 5.12, Micro-B
//     7.5 × 2.5 and Mini-B 7.7 × 3.9 (both trapezoids, taken at their
//     widest), USB-B 12 × 10.9.
//   - A "plug" opening clears the plug's overmould at the spec's maximum
//     (USB-C 12.35 × 6.5, USB-A 16 × 8), for a port set back behind a
//     wall the plug has to reach through. Real overmoulds are mostly
//     smaller.
//   - A card slot in a case is the card's width and thickness, 0.4 mm a
//     side over, through: SD 24 × 2.1, microSD 11 × 1.0. A holder's slot
//     stands a card on its short edge, half its length deep, 0.25 mm a
//     side over: SD 24 × 32 × 2.1, miniSD 20 × 21.5 × 1.4, microSD
//     11 × 15 × 1.0, CompactFlash 36.4 × 42.8 × 3.3 (Type I; Type II is
//     5 mm), CFexpress Type A 20 × 28 × 2.8, Type B (and XQD)
//     29.6 × 38.5 × 3.8.
// Starting points like everything here: makers' shells differ by tenths.
//
// The battery presets stand a cell in a hole half its length deep, as a
// card stands in a holder's slot, 0.25 mm a side over the largest the
// standard allows (IEC 60086 for the primaries), so a cell at the top of
// its tolerance still drops in and tips out:
//   - round cells (kind "cylinder"): AAA Ø10.5 × 44.5, AA Ø14.5 × 50.5,
//     C Ø26.2 × 50, D Ø34.2 × 61.5, CR123A Ø17 × 34.5, and the lithium-ion
//     18650 (Ø18.6 × 65.2) and 21700 (Ø21.7 × 70.2), whose protected
//     versions run a few mm longer, which a half-deep hole does not mind;
//   - the 9 V block (a rectangle): 26.5 × 17.5 × 48.5;
//   - coin cells lie flat in a pocket their own height plus 0.2 mm:
//     CR2032 / CR2025 / CR2016 Ø20 × 3.2 / 2.5 / 1.6, CR2450 Ø24.5 × 5,
//     LR44 Ø11.6 × 5.4.
// They only make room: a contact or a spring is the part's own business.
//
// The MOLLE presets are rectangles too: a rigid panel's opening as
// molle/rigid_panel cuts it (the nominal 1.5" × 1", 38.1 × 25.4, plus the
// 0.5 mm a printed opening needs, so molle/insert fits it), and a
// laser-cut panel's slit as molle/panel cuts it (30 × 5). The Repeat
// form's standard spacings lay either out as a panel (screwHoles.js's
// STANDARD_SPACINGS).
//
// The MOD-GRID hole is a rectangle too: the grid's 5 mm square, sharp,
// through (lib/modgrid.scad's MODGRID_HOLE, as modgrid/grid cuts it), and
// the Repeat form's "MOD-GRID" spacing lays a grid out on its 8 mm pitch
// (MODGRID_PITCH). Only a through cut: an accessory's pin latches by
// springing its barbs out behind the hole's back edge, 3 mm down, so the
// face has to be 3 mm thick there (the pin seats on 2.9 to 3.1) and open
// behind. In a thicker wall the barbs stay squeezed inside the hole and
// never latch, and a blind hole has no edge at all — docs/HOLES.md says
// how to thin a wall to 3 mm first.
//
// The KLIPPT channel (kind "klippt", lib/klippt.scad) is cut from
// KLIPPT's own clip (FH, CC BY-SA 4.0); its presets differ in how the
// base gets in.
//
// The DeckMate socket (kind "deckmate", lib/deckmate.scad) is cut from
// Mechanism's own Innie (CC BY-NC 4.0): there is one, 0.3 mm deeper
// than the Innie so a printed Outie seats.
//
// The 2020 socket (kind "extrusion", lib/exsocket.scad) takes the end of
// a 20-series aluminium extrusion; its presets differ only in the keys
// into the rail's slots.
//
// The MagSafe pockets (kind "magsafe") take a MagSafe insert, so the
// part holds a phone (parts/magsafe/mount.scad is the same thing as a
// part of its own). No published standard covers any of it; the sizes
// are measured ones:
//   - Apple's charger puck: 55.92 × 5.29 mm (the 15 W A2104, as
//     measured for 3D-printed docks; the 25 W A2580 is 55.5 × 4.45 by
//     ChargerLab's teardown, and sits in the same pocket a little
//     below the surface). Its pocket is 0.4 mm over across, not 0.2: a
//     charger is taken out again, so it drops in rather than pressing,
//     and 0.2 mm deeper. Its cable leaves the rim at the back; the
//     5 mm channel clears the cable's 3–4 mm and is worth checking
//     against your own cable's strain relief.
//   - Metal rings, sold to make a case or a mount MagSafe-compatible:
//     56 × 46 × 1 mm steel rings (and magnet rings of the same outline,
//     1.5 or 2.5 mm thick), and 55 × 45 × 0.55 mm stickers. Their
//     pockets follow the disc magnets': 0.2 mm over across (the standing
//     middle 0.2 under) and 0.2 mm deeper.

export const HEAD_STYLES = [
  { value: "none", label: "None (plain hole)" },
  { value: "counterbore", label: "Counterbore" },
  { value: "countersink", label: "Countersink" },
  { value: "hex", label: "Hex pocket (nut trap)" },
];

export const LOCK_SIDES = [
  { value: "left", label: "Left (upstream's default)" },
  { value: "right", label: "Right" },
  { value: "both", label: "Both (tighter, harder to install)" },
  { value: "none", label: "None" },
];

function metric(nominal) {
  // ISO 273 medium clearance
  return { 2: 2.4, 2.5: 2.9, 3: 3.4, 4: 4.5, 5: 5.5, 6: 6.6, 8: 9 }[nominal];
}

// ISO 4762 socket head cap: [head diameter, head height]
const CAP_HEAD = {
  2: [3.8, 2],
  2.5: [4.5, 2.5],
  3: [5.5, 3],
  4: [7, 4],
  5: [8.5, 5],
  6: [10, 6],
  8: [13, 8],
};
// ISO 10642 countersunk: head diameter (the actual, not theoretical sharp)
const CSK_HEAD = { 3: 6.0, 4: 8.0, 5: 10.0, 6: 12.0, 8: 16.0 };
// ISO 7380 button head: [head diameter, head height]
const BUTTON_HEAD = { 3: [5.7, 1.65], 4: [7.6, 2.2], 5: [9.5, 2.75], 6: [10.5, 3.3] };
// Heat-set inserts (common brass, e.g. Ruthex/CNC Kitchen): [bore, length]
const INSERT = {
  2: [3.2, 4.0],
  2.5: [3.6, 5.7],
  3: [4.0, 5.7],
  4: [5.6, 8.1],
  5: [6.4, 9.5],
  6: [8.0, 12.7],
};
// Thread-forming core hole for a machine screw straight into plastic
const TAP = { 2: 1.6, 2.5: 2.05, 3: 2.5, 4: 3.3, 5: 4.2, 6: 5.0 };
// ISO 4032 nut: [across flats, thickness]
const NUT = { 3: [5.5, 2.4], 4: [7, 3.2], 5: [8, 4.7], 6: [10, 5.2] };

function screw(spec) {
  return { kind: "screw", ...spec, teardrop: false };
}

function cap(nominal) {
  const [hd, hh] = CAP_HEAD[nominal];
  return {
    id: `m${nominal}-cap`,
    name: `M${nominal} socket cap`,
    group: "Socket head cap (ISO 4762)",
    spec: screw({
      diameter: metric(nominal),
      depth: 0,
      head: "counterbore",
      headDiameter: round1(hd + 0.6),
      headDepth: hh,
      sinkAngle: 90,
    }),
    screw: { style: "cap", nominal, headDiameter: hd, headHeight: hh },
  };
}

function countersunk(nominal) {
  const hd = CSK_HEAD[nominal];
  return {
    id: `m${nominal}-csk`,
    name: `M${nominal} countersunk`,
    group: "Countersunk (ISO 10642)",
    spec: screw({
      diameter: metric(nominal),
      depth: 0,
      head: "countersink",
      headDiameter: round1(hd + 0.4),
      headDepth: 0,
      sinkAngle: 90,
    }),
    screw: { style: "flat", nominal, headDiameter: hd, headHeight: (hd - nominal) / 2 },
  };
}

function button(nominal) {
  const [hd, hh] = BUTTON_HEAD[nominal];
  return {
    id: `m${nominal}-button`,
    name: `M${nominal} button head`,
    group: "Button head (ISO 7380)",
    spec: screw({
      diameter: metric(nominal),
      depth: 0,
      head: "counterbore",
      headDiameter: round1(hd + 0.6),
      headDepth: hh,
      sinkAngle: 90,
    }),
    screw: { style: "button", nominal, headDiameter: hd, headHeight: hh },
  };
}

function insert(nominal) {
  const [bore, length] = INSERT[nominal];
  return {
    id: `m${nominal}-insert`,
    name: `M${nominal} heat-set insert`,
    group: "Heat-set insert",
    spec: screw({
      diameter: bore,
      depth: round1(length + 1),
      head: "none",
      headDiameter: 0,
      headDepth: 0,
      sinkAngle: 90,
    }),
    screw: { style: "insert", nominal, headDiameter: bore, headHeight: length },
  };
}

function tap(nominal) {
  return {
    id: `m${nominal}-tap`,
    name: `M${nominal} thread-forming`,
    group: "Thread-forming (screw into plastic)",
    spec: screw({
      diameter: TAP[nominal],
      depth: round1(nominal * 3),
      head: "none",
      headDiameter: 0,
      headDepth: 0,
      sinkAngle: 90,
    }),
    screw: { style: "tap", nominal, headDiameter: 0, headHeight: 0 },
  };
}

function nutTrap(nominal) {
  const [af, thick] = NUT[nominal];
  return {
    id: `m${nominal}-nut`,
    name: `M${nominal} nut trap`,
    group: "Nut trap (ISO 4032)",
    spec: screw({
      diameter: metric(nominal),
      depth: 0,
      head: "hex",
      headDiameter: round1(af / Math.cos(Math.PI / 6) + 0.3),
      headDepth: round1(thick + 0.3),
      sinkAngle: 90,
    }),
    screw: { style: "nut", nominal, headDiameter: af, headHeight: thick },
  };
}

// A trap for a tripod-thread (UNC, ISO 1222) hex nut, ASME B18.2.2 —
// lib/camera.scad's numbers: the screw's diameter, the nut's across-flats
// and thickness, all mm. Sized as the metric traps are: clearance for the
// screw, the pocket 0.3 over.
function tripodNut(id, name, short, d, af, thick) {
  return {
    id,
    name,
    short,
    group: "Tripod thread (camera)",
    spec: screw({
      diameter: round1(d * 1.07),
      depth: 0,
      head: "hex",
      headDiameter: round1(af / Math.cos(Math.PI / 6) + 0.3),
      headDepth: round1(thick + 0.3),
      sinkAngle: 90,
    }),
    screw: { style: "nut", nominal: d, headDiameter: af, headHeight: thick },
  };
}

function wood(nominal, headDiameter) {
  return {
    id: `wood-${String(nominal).replace(".", "-")}`,
    name: `Wood screw ${nominal} mm`,
    group: "Wood screw (countersunk)",
    spec: screw({
      diameter: round1(nominal + 0.5),
      depth: 0,
      head: "countersink",
      headDiameter,
      headDepth: 0,
      sinkAngle: 90,
    }),
    screw: {
      style: "wood",
      nominal,
      headDiameter: headDiameter - 0.5,
      headHeight: (headDiameter - nominal) / 2,
    },
  };
}

function pilot(nominal, bore) {
  return {
    id: `pilot-${String(nominal).replace(".", "-")}`,
    name: `Pilot for ${nominal} mm wood screw`,
    group: "Wood screw (countersunk)",
    spec: screw({
      diameter: bore,
      depth: round1(nominal * 4),
      head: "none",
      headDiameter: 0,
      headDepth: 0,
      sinkAngle: 90,
    }),
    screw: { style: "wood-tap", nominal, headDiameter: 0, headHeight: 0 },
  };
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

// An openConnect slot: `lock` is which side of the slot gets the lock
// nub; the clearances are upstream's defaults (0.1 mm each — "increase
// if the slots feel too tight"); `spin` turns the slot on its face, in
// degrees, 0 being the face's own "up" (see screwHoles.js's slotFrame()).
function openConnect(id, name, short, lock) {
  return {
    id,
    name,
    short,
    group: "openConnect (openGrid)",
    spec: { kind: "openconnect", lock, sideClearance: 0.1, depthClearance: 0.1, spin: 0 },
    screw: { style: "openconnect" },
  };
}

// A MultiConnect slot: the channel runs `length` mm down from the
// round end the head rests in (one openGrid cell, 28 mm; Multiboard
// spaces its slots 25 mm apart), with an
// on-ramp funnel at its far end to push the head in through, and the
// v2 detent that clicks a seated head in place.
function multiConnect(id, name, short, { onRamp, detent }) {
  return {
    id,
    name,
    short,
    group: "MultiConnect",
    spec: { kind: "multiconnect", length: 28, onRamp, detent, rampEvery: false, clearance: 0, spin: 0 },
    screw: { style: "multiconnect" },
  };
}

// openGrid's female snap thread, for the openConnect / MultiConnect
// screws: a little deeper than the screw's thread is long, so it seats
// on its head rather than its tip.
function thread(id, name, short, depth) {
  return {
    id,
    name,
    short,
    group: "openGrid thread (screw connectors)",
    spec: { kind: "thread", profile: "opengrid", depth, clearance: 0.5, spin: 0 },
    screw: { style: "thread" },
  };
}

// A Multiboard tile's hole, for Multiboard's own bolts: through, since a
// bolt's thread runs on past a tile's 6.4 mm, cut as the tile cuts it.
function multiboardThread(id, name, short, profile) {
  return {
    id,
    name,
    short,
    group: "Multiboard",
    spec: { kind: "thread", profile, depth: 0, clearance: 0, spin: 0 },
    screw: { style: "thread" },
  };
}

// A US pegboard's hole, `inches` across on 1" centres (1/4" in a 1/4"
// board, 3/16" in a 1/8" one), for printing a pegboard of your own or a
// part its hooks go into. Cut 0.2 mm over, as the Skådis slot is
// (lib/skadis.scad's SKADIS_SLOT_FIT): a printed hole comes out narrow
// and a hook's wire binds in it.
function pegboardHole(id, name, short, inches) {
  return {
    id,
    name,
    short,
    group: "Pegboard (US)",
    spec: round({ diameter: round1(inches * 25.4 + 0.2), depth: 0 }),
    screw: { style: "shape" },
  };
}

// A VESA monitor mount's screw, as the socket cap preset of its size cuts
// it (counterbored, so the head sits below the plate's face): M4 for the
// 75 and 100 mm patterns, M6 for 200 mm and up. Its own group so that
// searching "vesa" finds it; Measure and Repeat lay it out on the
// pattern (SPACING_BY_PRESET below).
function vesaScrew(nominal, patterns) {
  return {
    ...cap(nominal),
    id: `vesa-m${nominal}`,
    name: `VESA M${nominal} screw, counterbored (${patterns} mm patterns)`,
    short: `M${nominal}`,
    group: "VESA (monitor mounts)",
  };
}

// A plain round or rectangular cutout. A rectangle starts unturned: its
// height runs along the face's up (see screwHoles.js's slotFrame()).
function shape(id, name, short, spec) {
  return { id, name, short, group: "Generic shapes", spec, screw: { style: "shape" } };
}

function round(spec) {
  return { kind: "cylinder", chamfer: 0, teardrop: false, ...spec };
}

// A pocket for a round part `d` × `h` mm: 0.2 over on both.
function pocket(id, name, short, d, h) {
  return {
    id,
    name,
    short,
    group: "Magnets & bearings",
    spec: round({ diameter: round1(d + 0.2), depth: round1(h + 0.2) }),
    screw: { style: "shape" },
  };
}

// A hole that stands a round cell `d` × `l` in it, half its length deep,
// 0.25 mm a side over.
function cell(id, name, short, d, l) {
  return {
    id,
    name,
    short,
    group: "Batteries",
    spec: round({ diameter: round1(d + 0.5), depth: round1(l / 2) }),
    screw: { style: "shape" },
  };
}

// A pocket a coin cell `d` × `h` lies flat in: as loose across as a
// standing cell, so it lifts out, and 0.2 mm deeper than the cell is high.
function coinCell(id, name, short, d, h) {
  return {
    id,
    name,
    short,
    group: "Batteries",
    spec: round({ diameter: round1(d + 0.5), depth: round1(h + 0.2) }),
    screw: { style: "shape" },
  };
}

// A pot magnet's pocket over a through hole for the screw that holds it
// down (ISO 273 clearance for M`nominal`): a counterbore the cup's size.
function potMagnet(id, name, short, d, h, nominal) {
  return {
    id,
    name,
    short,
    group: "Magnets & bearings",
    spec: screw({
      diameter: metric(nominal),
      depth: 0,
      head: "counterbore",
      headDiameter: round1(d + 0.2),
      headDepth: round1(h + 0.2),
      sinkAngle: 90,
    }),
    screw: { style: "shape" },
  };
}

// A MagSafe insert's pocket (screwHoles.js's kind "magsafe"). Every field
// is set whichever the insert, so normalizeSpec() keeps the preset as it
// is; a ring's cable fields are the puck's, unused.
function magsafe(id, name, short, insert, sizes) {
  return {
    id,
    name,
    short,
    group: "MagSafe",
    spec: { kind: "magsafe", insert, cable: 5, cableLength: 30, spin: 0, ...sizes },
    screw: { style: "magsafe" },
  };
}

// The sidebar's insert choice, and the preset whose sizes a hole takes
// when it is switched to that insert: a charger's pocket is no size for a
// ring.
export const MAGSAFE_INSERT_OPTIONS = [
  { value: "puck", label: "Charger puck", presetId: "magsafe-puck" },
  { value: "ring", label: "Metal or magnet ring", presetId: "magsafe-ring-56" },
];

// A Skådis slot, upright: a 5 × 15 mm pill, 0.2 mm over across.
function skadis(id, name, short) {
  const width = 5.2;
  return {
    id,
    name,
    short,
    group: "Skådis",
    spec: { kind: "rectangle", width, height: 15, cornerRadius: width / 2, depth: 0, chamfer: 0, spin: 0 },
    screw: { style: "shape" },
  };
}

// An opening `w` × `h` with corner radius `r`, through: a port, or a card
// slot in a case. Unturned, `w` runs across the face — level on a wall.
function opening(id, name, short, group, w, h, r) {
  return {
    id,
    name,
    short,
    group,
    spec: { kind: "rectangle", width: w, height: h, cornerRadius: r, depth: 0, chamfer: 0, spin: 0 },
    screw: { style: "shape" },
  };
}

// A holder's slot for a card `w` × `l` × `t`: stood on its short edge,
// half its length deep, 0.25 mm a side over.
function cardStand(id, name, short, w, l, t) {
  return {
    id,
    name,
    short,
    group: "Memory cards",
    spec: {
      kind: "rectangle",
      width: round1(w + 0.5),
      height: round1(t + 0.5),
      cornerRadius: 0.5,
      depth: round1(l / 2),
      chamfer: 0,
      spin: 0,
    },
    screw: { style: "shape" },
  };
}

// A socket for a 2020 rail's end, 15 mm deep — enough for it to stand.
function extrusion(id, name, short, keys) {
  return {
    id,
    name,
    short,
    group: "2020 extrusion",
    spec: {
      kind: "extrusion",
      depth: 15,
      clearance: 0.15,
      keys,
      bolt: false,
      chamfer: 0.5,
      teardrop: false,
      spin: 0,
    },
    screw: { style: "extrusion" },
  };
}

// A KLIPPT channel: a drop-in pocket for the middle of a face, or an
// open end with a lead-in, for one run out of an edge.
function klippt(id, name, short, pocket) {
  return {
    id,
    name,
    short,
    group: "KLIPPT",
    spec: { kind: "klippt", pocket, runout: 20, clearance: 0.3, spin: 0 },
    screw: { style: "klippt" },
  };
}

export const SCREW_PRESETS = [
  cap(2),
  cap(2.5),
  cap(3),
  cap(4),
  cap(5),
  cap(6),
  countersunk(3),
  countersunk(4),
  countersunk(5),
  countersunk(6),
  button(3),
  button(4),
  button(5),
  insert(2),
  insert(2.5),
  insert(3),
  insert(4),
  insert(5),
  insert(6),
  tap(2.5),
  tap(3),
  tap(4),
  tap(5),
  nutTrap(3),
  nutTrap(4),
  nutTrap(5),
  nutTrap(6),
  tripodNut("tripod-1-4-nut", '1/4"-20 tripod nut trap', '1/4"', 6.35, 11.1125, 5.55625),
  tripodNut("tripod-3-8-nut", '3/8"-16 tripod nut trap', '3/8"', 9.525, 14.2875, 8.334375),
  pegboardHole("pegboard-1-4", 'Pegboard hole, 1/4" (6.35 mm) on 1" centres', '1/4"', 1 / 4),
  pegboardHole("pegboard-3-16", 'Pegboard hole, 3/16" (4.76 mm) on 1" centres', '3/16"', 3 / 16),
  vesaScrew(4, "75 / 100"),
  vesaScrew(6, "200"),
  wood(3.5, 7.0),
  wood(4.0, 8.0),
  wood(5.0, 10.0),
  pilot(3.5, 2.0),
  pilot(4.0, 2.5),
  {
    id: "plain-3",
    name: "Plain 3 mm hole",
    group: "Plain",
    spec: screw({ diameter: 3, depth: 0, head: "none", headDiameter: 0, headDepth: 0, sinkAngle: 90 }),
    screw: { style: "none", nominal: 3, headDiameter: 0, headHeight: 0 },
  },
  {
    id: "bitbeam-pin",
    name: "BitBeam / Technic pin hole",
    short: "BitBeam",
    group: "Plain",
    spec: { kind: "pinhole", depth: 8, teardrop: false },
    screw: { style: "bitbeam-pin" },
  },
  {
    id: "dowel-6",
    name: "6 mm dowel / pin",
    group: "Plain",
    spec: screw({ diameter: 6.1, depth: 12, head: "none", headDiameter: 0, headDepth: 0, sinkAngle: 90 }),
    screw: { style: "pin", nominal: 6, headDiameter: 0, headHeight: 0 },
  },
  {
    id: "slice",
    name: "Slice: cut off one side",
    short: "Slice",
    group: "Plain",
    spec: { kind: "slice", spin: 0 },
    screw: { style: "shape" },
  },
  openConnect("oc-slot", "openConnect slot", "Lock left", "left"),
  openConnect("oc-slot-both", "openConnect slot, lock both sides", "Lock both", "both"),
  openConnect("oc-slot-free", "openConnect slot, no lock", "No lock", "none"),
  multiConnect("mc-slot", "MultiConnect slot", "On-ramp", { onRamp: true, detent: true }),
  multiConnect("mc-slot-open", "MultiConnect slot, open-ended", "Open end", { onRamp: false, detent: true }),
  multiConnect("mc-slot-release", "MultiConnect slot, quick release", "No detent", {
    onRamp: true,
    detent: false,
  }),
  thread("og-thread", "openGrid thread, full-size screw", "Full", 8),
  thread("og-thread-lite", "openGrid thread, lite screw", "Lite", 4.5),
  multiboardThread("mb-thread-big", "Multiboard big thread, for a big-thread bolt", "Big", "mb-big"),
  multiboardThread(
    "mb-thread-small",
    "Multiboard small thread, for a small-thread bolt",
    "Small",
    "mb-small",
  ),
  {
    id: "mb-octagon-peg",
    name: "Multiboard peg socket",
    short: "Peg",
    group: "Multiboard",
    spec: { kind: "octagon", acrossFlats: 14.5, clearance: 0.25, depth: 25, spin: 0 },
    screw: { style: "multiboard-octagon" },
  },
  shape("shape-cylinder", "Round cutout", "Round", round({ diameter: 10, depth: 0 })),
  shape("shape-rect", "Rectangular cutout", "Rectangle", {
    kind: "rectangle",
    width: 20,
    height: 10,
    cornerRadius: 0,
    depth: 0,
    chamfer: 0,
    spin: 0,
  }),
  shape("shape-rounded", "Rounded rectangle cutout", "Rounded", {
    kind: "rectangle",
    width: 20,
    height: 10,
    cornerRadius: 2,
    depth: 0,
    chamfer: 0,
    spin: 0,
  }),
  shape("shape-pill", "Pill cutout", "Pill", {
    kind: "rectangle",
    width: 20,
    height: 8,
    cornerRadius: 4,
    depth: 0,
    chamfer: 0,
    spin: 0,
  }),
  opening("usb-c", "USB-C port", "USB-C", "USB ports", 9.6, 4, 2),
  opening("usb-c-plug", "USB-C, room for the plug", "C plug", "USB ports", 12.9, 7, 2),
  opening("usb-a", "USB-A port", "USB-A", "USB ports", 13.2, 5.8, 0.5),
  opening("usb-a-plug", "USB-A, room for the plug", "A plug", "USB ports", 16.5, 8.5, 1),
  opening("usb-micro", "Micro-USB port", "Micro", "USB ports", 8.2, 3.2, 0.6),
  opening("usb-mini", "Mini-USB port", "Mini", "USB ports", 8.4, 4.6, 0.5),
  opening("usb-b", "USB-B port", "USB-B", "USB ports", 12.7, 11.6, 0.5),
  opening("sd-slot", "SD card slot, through", "SD slot", "Memory cards", 24.8, 2.9, 0.5),
  opening("microsd-slot", "microSD card slot, through", "µSD slot", "Memory cards", 11.8, 1.8, 0.5),
  cardStand("sd-stand", "SD card holder slot", "SD", 24, 32, 2.1),
  cardStand("minisd-stand", "miniSD card holder slot", "miniSD", 20, 21.5, 1.4),
  cardStand("microsd-stand", "microSD card holder slot", "µSD", 11, 15, 1),
  cardStand("cf-stand", "CompactFlash card holder slot (Type I)", "CF", 36.4, 42.8, 3.3),
  cardStand("cfexpress-a-stand", "CFexpress Type A card holder slot", "CFe A", 20, 28, 2.8),
  cardStand("cfexpress-b-stand", "CFexpress Type B / XQD card holder slot", "CFe B", 29.6, 38.5, 3.8),
  skadis("skadis-slot", "Skådis slot (5 × 15 mm)", "Slot"),
  opening("molle-opening", "MOLLE rigid panel opening (38.6 × 25.9 mm)", "Opening", "MOLLE", 38.6, 25.9, 3),
  opening("molle-slit", "MOLLE laser-cut panel slit (30 × 5 mm)", "Slit", "MOLLE", 30, 5, 1),
  opening("modgrid-hole", "MOD-GRID hole (5 × 5 mm, through a 3 mm wall)", "Hole", "MOD-GRID", 5, 5, 0),
  pocket("magnet-6x2", "6 × 2 mm disc magnet", "6×2", 6, 2),
  pocket("magnet-8x3", "8 × 3 mm disc magnet", "8×3", 8, 3),
  pocket("magnet-10x3", "10 × 3 mm disc magnet", "10×3", 10, 3),
  pocket("magnet-pot-25x4-5", "25 × 4.5 mm pot magnet", "Pot 25", 25, 4.5),
  potMagnet("magnet-pot-25x4-5-m4", "25 × 4.5 mm pot magnet, M4 screw through", "Pot 25 M4", 25, 4.5, 4),
  pocket("bearing-608", "608 bearing (22 × 7 mm)", "608", 22, 7),
  cell("battery-aaa", "AAA cell (Ø10.5 mm)", "AAA", 10.5, 44.5),
  cell("battery-aa", "AA cell (Ø14.5 mm)", "AA", 14.5, 50.5),
  cell("battery-c", "C cell (Ø26.2 mm)", "C", 26.2, 50),
  cell("battery-d", "D cell (Ø34.2 mm)", "D", 34.2, 61.5),
  cell("battery-cr123a", "CR123A cell (Ø17 mm)", "CR123A", 17, 34.5),
  cell("battery-18650", "18650 cell (Ø18.6 mm)", "18650", 18.6, 65.2),
  cell("battery-21700", "21700 cell (Ø21.7 mm)", "21700", 21.7, 70.2),
  {
    id: "battery-9v",
    name: "9 V block (26.5 × 17.5 mm)",
    short: "9 V",
    group: "Batteries",
    spec: { kind: "rectangle", width: 27, height: 18, cornerRadius: 2, depth: 24.3, chamfer: 0, spin: 0 },
    screw: { style: "shape" },
  },
  coinCell("battery-cr2032", "CR2032 coin cell (20 × 3.2 mm)", "CR2032", 20, 3.2),
  coinCell("battery-cr2025", "CR2025 coin cell (20 × 2.5 mm)", "CR2025", 20, 2.5),
  coinCell("battery-cr2016", "CR2016 coin cell (20 × 1.6 mm)", "CR2016", 20, 1.6),
  coinCell("battery-cr2450", "CR2450 coin cell (24.5 × 5 mm)", "CR2450", 24.5, 5),
  coinCell("battery-lr44", "LR44 button cell (11.6 × 5.4 mm)", "LR44", 11.6, 5.4),
  magsafe("magsafe-puck", "MagSafe charger puck, with its cable channel", "Puck", "puck", {
    diameter: 56.3,
    innerDiameter: 45.8,
    depth: 5.5,
  }),
  magsafe("magsafe-ring-56", "MagSafe metal ring, 56 × 46 × 1 mm", "Ring 56", "ring", {
    diameter: 56.2,
    innerDiameter: 45.8,
    depth: 1.2,
  }),
  magsafe("magsafe-ring-55", "MagSafe ring sticker, 55 × 45 × 0.55 mm", "Ring 55", "ring", {
    diameter: 55.2,
    innerDiameter: 44.8,
    depth: 0.8,
  }),
  klippt("klippt-pocket", "KLIPPT channel, drop-in pocket", "Pocket", true),
  klippt("klippt-open", "KLIPPT channel, open end", "Run-out", false),
  {
    id: "deckmate-innie",
    name: "DeckMate Innie socket",
    short: "Innie",
    group: "DeckMate",
    spec: { kind: "deckmate", extraDepth: 0.3, spin: 0 },
    screw: { style: "deckmate" },
  },
  extrusion("ex-socket", "2020 socket, keyed into the slots", "Keyed", true),
  extrusion("ex-socket-plain", "2020 socket, plain square", "Plain", false),
];

const byId = new Map(SCREW_PRESETS.map((p) => [p.id, p]));

export function getPreset(id) {
  return byId.get(id) ?? null;
}

// The system spacing (an id of screwHoles.js's STANDARD_SPACINGS) a hole
// placed from `presetId` belongs to, or null: what Measure switches to
// when it is turned on with such a hole selected (or one is selected while
// it is on). The openGrid connectors hang on a board's 28 mm cells; the
// 6 × 2 disc magnet is the one Gridfinity bins take. By preset id, kept
// even once the hole is edited: a MOD-GRID hole made a hair wider for a
// printer is still on its grid.
/** @type {Record<string, string>} */
const SPACING_BY_GROUP = {
  "openConnect (openGrid)": "opengrid",
  MultiConnect: "opengrid",
  "openGrid thread (screw connectors)": "opengrid",
  Multiboard: "multiboard",
  "Pegboard (US)": "pegboard",
  Skådis: "skadis",
  "MOD-GRID": "modgrid",
};
/** @type {Record<string, string>} */
const SPACING_BY_PRESET = {
  "magnet-6x2": "gridfinity",
  "bitbeam-pin": "bitbeam",
  "molle-opening": "molle-rigid",
  "molle-slit": "molle-slit",
  "vesa-m4": "vesa-100",
  "vesa-m6": "vesa-200",
};
/** @param {string | null | undefined} presetId */
export function presetSpacingId(presetId) {
  const preset = presetId ? getPreset(presetId) : null;
  if (!preset) return null;
  return SPACING_BY_PRESET[preset.id] ?? SPACING_BY_GROUP[preset.group] ?? null;
}

// The presets in display order, grouped: [{ group, presets: [...] }].
export function presetGroups() {
  const index = new Map();
  for (const preset of SCREW_PRESETS) {
    let entry = index.get(preset.group);
    if (!entry) {
      entry = { group: preset.group, category: categoryOfGroup(preset.group).title, presets: [] };
      index.set(preset.group, entry);
    }
    entry.presets.push(preset);
  }
  // In the categories' order, so every list of hole types (the sidebar's,
  // the palette's) reads the same way; a group no category names keeps its
  // place at the end, in the last one.
  const rank = new Map(PRESET_CATEGORIES.flatMap((c) => c.groups).map((group, i) => [group, i]));
  return [...index.values()].sort(
    (a, b) => (rank.get(a.group) ?? Infinity) - (rank.get(b.group) ?? Infinity),
  );
}

/**
 * What a group of presets is for, as the picker's sections: twenty-odd
 * groups in a row were a list to read through, and what one comes with is
 * a job — a plain hole, a screw, a system's own slot, a thing to make room
 * for. Each group belongs to exactly one (a unit test holds that), in the
 * order it is listed in.
 *
 * @type {{ id: string, title: string, groups: string[] }[]}
 */
export const PRESET_CATEGORIES = [
  { id: "drill", title: "Drill & Cut", groups: ["Plain", "Generic shapes"] },
  {
    id: "tap",
    title: "Tap & Thread",
    groups: [
      "Socket head cap (ISO 4762)",
      "Countersunk (ISO 10642)",
      "Button head (ISO 7380)",
      "Heat-set insert",
      "Thread-forming (screw into plastic)",
      "Nut trap (ISO 4032)",
      "Wood screw (countersunk)",
    ],
  },
  {
    id: "systems",
    title: "Standards & Systems",
    groups: [
      "openConnect (openGrid)",
      "MultiConnect",
      "openGrid thread (screw connectors)",
      "Multiboard",
      "Skådis",
      "Pegboard (US)",
      "MOLLE",
      "MOD-GRID",
      "2020 extrusion",
      "KLIPPT",
      "DeckMate",
      "VESA (monitor mounts)",
      "Tripod thread (camera)",
    ],
  },
  {
    id: "things",
    title: "Things",
    groups: ["USB ports", "Memory cards", "Batteries", "Magnets & bearings", "MagSafe"],
  },
];

/**
 * The category a group is listed under; the last one for a group none
 * names, so a preset added without a category still shows.
 *
 * @param {string} group
 */
export function categoryOfGroup(group) {
  return PRESET_CATEGORIES.find((c) => c.groups.includes(group)) ?? PRESET_CATEGORIES.at(-1);
}

/**
 * presetGroups() under their categories, for the picker's sections.
 *
 * @returns {{ id: string, title: string, groups: ReturnType<typeof presetGroups> }[]}
 */
export function presetCategories() {
  const groups = presetGroups();
  return PRESET_CATEGORIES.map(({ id, title }) => ({
    id,
    title,
    groups: groups.filter((entry) => entry.category === title),
  }));
}

// Does `spec` still match what `presetId` prescribes? A hole keeps its
// preset id as the label it was placed with; once a field is edited the
// UI says "(edited)" rather than claiming it is still the preset.
//
// For a connector slot (or the thread), only the fields that tell its
// presets apart count (see presetKeys()): a MultiConnect slot with a
// longer channel, or any slot turned to point another way, is still the
// preset it was placed from — those are placement, not a different slot.
// A rectangle turned on its face is likewise still its preset, and so is
// any hole with a print option set (PRINT_KEYS).
export function specMatchesPreset(spec, presetId) {
  const preset = getPreset(presetId);
  if (!preset) return false;
  const keys = isConnectorKind(preset.spec.kind)
    ? ["kind", ...presetKeys(preset.spec.kind)]
    : Object.keys(preset.spec).filter((key) => !PRINT_KEYS.includes(key));
  return keys.every(
    (key) => Math.abs(Number(spec[key]) - Number(preset.spec[key])) < 1e-9 || spec[key] === preset.spec[key],
  );
}

// How a hole is turned and printed rather than what it is for: which
// way it points, a teardrop, a chamfer. Picking another preset keeps
// them, where the new kind has them too.
const PRINT_KEYS = ["spin", "teardrop", "chamfer"];

// The kinds whose presets only set what tells them apart (presetKeys()):
// screwHoles.js's isConnector(), by kind (that module imports this one),
// and the 2020 socket, whose two presets differ only in their keys.
function isConnectorKind(kind) {
  return ["openconnect", "multiconnect", "thread", "extrusion", "klippt"].includes(kind);
}

// The fields that tell the presets of one kind apart — the ones they
// don't all agree on (MultiConnect: on-ramp and detent; openConnect:
// the lock side; the thread: which one, its depth and clearance). Read off the preset list itself, so adding a preset
// that differs in something new makes that field one of these.
const keysByKind = new Map();
export function presetKeys(kind) {
  if (!keysByKind.has(kind)) {
    const specs = SCREW_PRESETS.filter((p) => p.spec.kind === kind).map((p) => p.spec);
    const keys = specs.length
      ? Object.keys(specs[0]).filter((key) => key !== "kind" && specs.some((s) => s[key] !== specs[0][key]))
      : [];
    keysByKind.set(kind, keys);
  }
  return keysByKind.get(kind);
}

// The spec a hole gets when `presetSpec` is picked for it. A screw preset
// is a whole fastener and replaces everything. A slot preset sets the
// fields that make it that preset (presetKeys()) and keeps the rest the
// hole already has where the two share a field — switching a MultiConnect
// slot from "on-ramp" to "open end" keeps its channel length, gap and
// direction; an openConnect slot becoming a MultiConnect one (or a
// thread) keeps the way it points. Any other preset is a whole thing
// — a fastener, a shape — but keeps the hole's print options
// (PRINT_KEYS) all the same.
export function presetSpecFor(currentSpec, presetSpec) {
  if (!currentSpec) return { ...presetSpec };
  if (!isConnectorKind(presetSpec.kind)) {
    const kept = PRINT_KEYS.filter((key) => key in presetSpec && key in currentSpec).map((key) => [
      key,
      currentSpec[key],
    ]);
    return { ...presetSpec, ...Object.fromEntries(kept) };
  }
  const own = new Set(["kind", ...presetKeys(presetSpec.kind)]);
  const kept = Object.fromEntries(
    Object.keys(presetSpec)
      .filter(
        (key) =>
          !own.has(key) &&
          key in currentSpec &&
          (currentSpec.kind === presetSpec.kind || PRINT_KEYS.includes(key)),
      )
      .map((key) => [key, currentSpec[key]]),
  );
  return { ...presetSpec, ...kept };
}
