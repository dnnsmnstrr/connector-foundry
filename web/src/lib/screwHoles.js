// The Holes tab's document and its OpenSCAD codegen: a base model (a
// catalogue part with parameters, or a mesh the user brought in) and a
// list of holes cut into it, each at a point on its surface along that
// surface's normal. No React in here — Holes.jsx wires state to these,
// the same split assembly.js/Bench.jsx have.
//
// A hole:
//   { id, point: [x,y,z], normal: [nx,ny,nz], spec, presetId }
// `point` is on the surface, in the base model's own coordinates (the
// frame the rendered STL is in — for a catalogue part that is where
// its module puts it, for a mesh the file's own frame); `normal` is
// the outward normal of the face it sits on, so the hole is cut along
// -normal. `spec.kind` says what kind of hole:
//
// "screw" — a screw hole:
//   diameter      shank hole diameter (mm)
//   depth         0 = through the whole model, else a blind hole this deep
//   head          "none" | "counterbore" | "countersink" | "hex"
//   headDiameter  the pocket's diameter (hex: across corners)
//   headDepth     how far the pocket goes below the surface (a
//                 countersink's extra sink on top of its cone)
//   sinkAngle     a countersink's included angle (82 or 90, usually)
//   teardrop      on a wall, the shank and counterbore cut as teardrops
//                 pointing up (see teardropUp())
//
// "openconnect" — an openConnect slot (lib/openconnect.scad's oc_slot()),
// the keyhole an openConnect snap's head slides into. The point is the
// centre of the openGrid cell the snap sits in; the geometry is upstream's.
//   lock            which side gets the lock nub: "left" | "right" | "both" | "none"
//   sideClearance   mm added around the head, per side
//   depthClearance  mm added under its pocket
//   spin            degrees the slot is turned on its face (see slotFrame())
//
// "multiconnect" — a MultiConnect slot (lib/multiconnect.scad's mc_slot()).
// The point is the round end the head rests in.
//   length     mm of channel from the round end to the entry
//   onRamp     a funnel at the entry end to push the head in through
//   rampEvery  with onRamp, a funnel every RAMP_SPACING_MM down the
//              channel too — for an item on a column of heads one
//              openGrid cell apart, pushed on all at once and slid down
//              one cell (lib/multiconnect.scad's mc_slot() ramp_spacing)
//   detent     the v2 detent that clicks a seated head in
//   clearance  mm added to every radius
//   spin       as above
//
// "thread" — a female thread (THREADS): openGrid's snap thread
// (lib/ogthread.scad's og_thread_hole()), Ø16 at 3 mm pitch, what the
// openGrid threaded snaps have, so the openConnect and MultiConnect
// screws (those parts' body "screw") screw into the model; or one of a
// Multiboard tile's two (lib/multiboard.scad's mb_thread_hole()), so
// Multiboard's bolts do. The point is the thread's axis.
//   profile    "opengrid", "mb-big" or "mb-small"
//   depth      how deep the thread runs; 0 = through
//   clearance  mm added to the thread's diameter (openGrid upstream's 0.5
//              makes its official 16.5; Multiboard's is the tile's own
//              hole at 0)
//   spin       which way the screwed-in head's +Y points — up, for an
//              openConnect head, the way it seats a slotted item — as for
//              a slot; the thread's start is turned to match
//
// "cylinder" — a plain round cutout:
//   diameter   mm
//   depth      0 = through, else a pocket this deep
//   chamfer    mm of 45° lead-in round the opening; 0 = none
//   teardrop   on a wall, cut as a teardrop pointing up
//
// "rectangle" — a rectangular cutout, its corners rounded (a corner
// radius of half the narrower side makes it a pill, a slot with round
// ends; anything more is cut as that):
//   width         mm across, along the face's sideways
//   height        mm along its direction (`spin`)
//   cornerRadius  mm; 0 = sharp corners
//   depth         0 = through, else a pocket this deep
//   chamfer       mm of 45° lead-in round the opening; 0 = none
//   spin          degrees it is turned on its face, as for a slot
//
// "pinhole" — a BitBeam / LEGO Technic pin hole (lib/pinhole.scad's
// bb_pinhole()): Ø4.8 with the groove a pin's tip lip clicks into, as a
// BitBeam beam's holes have.
//   depth      0 = through (entry groove only), else a blind hole this
//              deep with a groove near its bottom too — 8, one beam, is
//              what a pin half is made for
//   teardrop   on a wall, cut as a teardrop pointing up
//
// "klippt" — a KLIPPT clip's channel (lib/klippt.scad's klippt_channel(),
// cut from the designer's own clip, CC BY-SA 4.0): the part slides onto a
// KLIPPT base like a clip does. The point is where the seated base's
// centre goes.
//   pocket   a drop-in pocket at the entry, for a channel in the middle of
//            a face: the base goes in there and slides along to seat
//   runout     without the pocket, mm of lead-in past the entry (its
//              lips held clear of the base's neck), for a channel run out
//              of an edge
//   clearance  mm each side of the channel moves out: the clip's lips
//              grip the neck by bending, which a rigid part can't (0 is
//              the clip exactly; 0.3 seats the base free, with a small
//              bump at the entry to hold it; 0.45 slides freely)
//   spin       the way the base travels to seat, as a slot's
//
// "deckmate" — a DeckMate Innie's socket (lib/deckmate.scad's
// deckmate_socket(), cut from Mechanism's own Innie, CC BY-NC 4.0): the
// part takes a DeckMate Outie the way an Innie does. The point is the
// Innie's centre; the cut is 3.25 mm deep, plus `extraDepth`.
//   extraDepth  mm the floor goes down past the Innie's: seated, an
//               Outie's rail meets an Innie's plate with no room
//               between, which a print a hair thick won't seat into
//               (0 is the Innie exactly)
//   spin        the way the Outie slides to seat (pushed straight in
//               at the point, then 2 mm along), as a slot's
//
// "extrusion" — a socket the end of a 2020 aluminium extrusion pushes
// into, along the hole's axis (lib/exsocket.scad's ex_socket()): the
// 20 mm square, and optionally a key into each of its slots so the rail
// can't turn. The point is the rail's axis.
//   depth      how far the rail goes in; 0 = through
//   clearance  mm added per side (and taken off each key)
//   keys       the keys into the four slot mouths
//   bolt       an M5 clearance hole on from the floor through the rest of
//              the part, for a bolt into the rail's centre bore (a blind
//              socket only — a through one has no floor)
//   chamfer    mm of 45° lead-in round the mouth, keys included
//   teardrop   on a wall, the bolt hole cut as a teardrop pointing up
//   spin       which way the square is turned on its face, as for a slot
//
// "magsafe" — a pocket for a MagSafe insert (no library: two cylinders
// and a box). The point is the insert's centre.
//   insert         "puck": a charger puck's pocket, with a channel for its
//                  cable, which leaves the puck's rim at its back (the
//                  pocket's floor) | "ring": an annulus for a metal or
//                  magnet ring, the middle left standing
//   diameter       the pocket's outside diameter, mm
//   innerDiameter  a ring's: the standing middle's diameter (0 cuts the
//                  whole disc, for a steel disc)
//   depth          how deep the pocket goes (never through: the insert
//                  would have nothing to sit on)
//   cable          a puck's cable channel width, mm; 0 = none
//   cableLength    how far the channel runs on past the pocket's rim
//   spin           which way the cable channel runs (a puck's only)
//
// "slice" — no hole at all: everything on one side of a plane is cut
// off. The plane stands square on the face, through the point clicked,
// and what lies the way the arrow points goes — the whole model's depth
// of it, whatever is behind the face:
//   spin   which way the side that is cut off lies, as for a slot
//
// The slots and the thread are the openGrid connector cuts
// (isConnector()): all three come from this repo's libraries and have a
// direction on their face. A rectangle and a 2020 socket have a
// direction too (hasDirection()), but need no BOSL2.
//
// `presetId` is screwPresets.js's label for where the spec came from.
//
// The generated .scad is `difference() { <base>; <one cutter per hole> }`,
// each cutter a multmatrix() whose columns are an orthonormal frame with
// +Z along the hole's outward normal, so every cutter is written once,
// in a local frame where the surface is z=0 and material is below it. A
// screw hole's in-plane axes are arbitrary (planeBasis()); a slot's are
// not — its +Y is the direction the head travels to seat, "up" on the
// wall — so those come from slotFrame(), as a thread's do (its +Y is
// where a screwed-in head's points).
import { callArgs, scadLiteral } from "./scadLiteral.js";
import { safeStem } from "./benchName.js";
import { presetSpecFor } from "./screwPresets.js";

// How far a cutter reaches past the surface it enters through, so the
// cut's top face never coincides with the model's (Manifold handles
// coplanar faces, but a clean overshoot keeps the result unambiguous).
const OVERSHOOT_MM = 1;
// Facets on a round cutter. 64 keeps an M3 hole round to ~0.01 mm.
const ROUND_FN = 64;

export const HOLE_KINDS = [
  "screw",
  "openconnect",
  "multiconnect",
  "thread",
  "cylinder",
  "rectangle",
  "octagon",
  "extrusion",
  "pinhole",
  "klippt",
  "deckmate",
  "magsafe",
  "slice",
];
// How a slice is drawn on its face (slotOutline()), mm: the ring it is
// picked by, the solid and dashed lengths of its line either side of the
// point, and its arrow. Drawing only; the cut is the whole plane.
export const SLICE_MARK = Object.freeze({ ring: 2, line: 12, run: 8, arrow: 7 });
export const MAGSAFE_INSERTS = ["puck", "ring"];
export const LOCK_SIDES = ["left", "right", "both", "none"];

export const DEFAULT_SPEC = Object.freeze({
  kind: "screw",
  diameter: 3.4,
  depth: 0,
  head: "counterbore",
  headDiameter: 6.1,
  headDepth: 3,
  sinkAngle: 90,
  teardrop: false,
});

// The slots' footprints, for the viewer's outline and the "is there a
// hole here already" radius — restated from lib/openconnect.scad's
// upstream numbers (with its default 0.1 mm clearances) and
// lib/constants.scad's MC_*. Drawing only; the cut is OpenSCAD's.
export const OPENCONNECT_FOOTPRINT = Object.freeze({
  halfWidth: 8.6, // the pocket and channel, across
  top: 9.0, // the pocket's far (+Y) edge…
  chamfer: 4.1, // …with its corners cut this much
  bottom: -13.2, // the channel's entry end
  // The entry opening at the surface, where the head drops in: wider,
  // and off to the left (the head comes in on its taper).
  entry: { left: -13.0, right: 5.8, top: -0.8, bottom: -13.2 },
});
// The spacing of a MultiConnect slot's extra on-ramps (`rampEvery`): one
// openGrid cell, lib/constants.scad's OG_PITCH — the spacing of the heads
// on the board that the item hangs on.
export const RAMP_SPACING_MM = 28;

export const MULTICONNECT_FOOTPRINT = Object.freeze({
  radius: 10.15, // the round end and the channel's half width
  onRamp: 11.7, // the funnel's radius at the surface
});

// A KLIPPT channel's footprint (lib/klippt.scad's numbers, in its frame:
// the seated base's centre at the origin, +Y the way it slides in), for
// the viewer's outline. Drawing only; the cut is the library's.
export const KLIPPT = Object.freeze({
  left: -10.68, // the channel's sides (the clip's, turned)
  right: 11.02,
  half: 7.5, // half the clip's 15mm length
  pocket: 20.6, // the drop-in pocket's square, and the far end's room
  gap: 18.6, // the run-out's lips apart
  minRunout: 3, // a base's tail (2.5mm past the clip) needs this much
  clearance: 0.3,
});

// A DeckMate socket's footprint (lib/deckmate.scad's, in its frame: the
// Innie's centre at the origin, +Y the way an Outie slides to seat), for
// the viewer's outline: the Innie's rounded square, and the notches cut
// on out past it at either side for the ends of the Outie's rail. `seat`
// is how far the Outie slides from where it goes in to where it seats.
// Drawing only; the cut is the library's.
export const DECKMATE = Object.freeze({
  half: 17.84,
  radius: 6.45,
  notchHalf: 7,
  notchOut: 18.84,
  depth: 3.25,
  seat: 2,
  extraDepth: 0.3,
});

// A MagSafe pocket's defaults: what a hole of kind "magsafe" with fields
// missing gets — the charger puck preset's (screwPresets.js has the
// sizes and where they come from) and a 56 x 46 ring's middle.
export const MAGSAFE = Object.freeze({
  diameter: 56.3,
  innerDiameter: 45.8,
  depth: 5.5,
  cable: 5,
  cableLength: 30,
});
// Facets on a MagSafe pocket's circles: at 56 mm across, ROUND_FN's 64
// leaves the flats 0.03 mm inside the circle, a tenth of the fit a
// pressed-in ring has; 128 brings it under 0.01.
const MAGSAFE_FN = 128;

// A BitBeam pin hole's numbers (lib/constants.scad's BITBEAM_HOLE_DIA and
// BITBEAM_UNIT, lib/pinhole.scad's groove), for the viewer and the icon.
export const PINHOLE = Object.freeze({ diameter: 4.8, grooveDiameter: 5, unit: 8 });

// A 2020 socket's numbers (lib/constants.scad's EX_PROFILE, EX_SLOT_OPEN,
// and EX_LIP_T + EX_CHANNEL_D, the keys' reach in from the face), for the
// viewer's outline. Drawing only; the cut is lib/exsocket.scad's.
// `boltDiameter` is ex_socket()'s M5 clearance hole (ISO 273 medium).
export const EXTRUSION = Object.freeze({
  profile: 20,
  slotOpen: 6.2,
  keyReach: 3.8,
  clearance: 0.15,
  boltDiameter: 5.5,
});

// Each thread's numbers, by a "thread" hole's `profile`: its diameter
// before clearance (the crest of a screw that goes in), its pitch and
// depth, the clearance a new hole gets, and how long a screw's thread is
// — which a hole has to be at least. openGrid's are lib/constants.scad's
// OG_THREAD_* and OG_SNAP_H_* (a full-size screw's, and a lite one's);
// Multiboard's lib/multiboard.scad's MB_BIG, MB_SMALL and MB_TILE_T,
// restated since the generated file only `use`s that library.
export const THREADS = Object.freeze({
  opengrid: Object.freeze({
    label: "openGrid thread",
    diameter: 16,
    pitch: 3,
    depth: 1,
    clearance: 0.5,
    fullLength: 6.8,
    liteLength: 3.4,
  }),
  "mb-big": Object.freeze({
    label: "Multiboard big thread",
    diameter: 22.5,
    pitch: 2.5,
    depth: 0.55,
    clearance: 0,
    fullLength: 6.4,
    liteLength: 6.4,
  }),
  "mb-small": Object.freeze({
    label: "Multiboard small thread",
    diameter: 7.025,
    pitch: 3,
    depth: 0.478,
    clearance: 0,
    fullLength: 6.4,
    liteLength: 6.4,
  }),
});
export const THREAD = THREADS.opengrid;

/**
 * A "thread" hole's numbers; openGrid's for a spec without a known profile.
 * @param {{ profile?: string } | null | undefined} spec
 */
export function threadOf(spec) {
  const profile = spec?.profile;
  return typeof profile === "string" && Object.hasOwn(THREADS, profile) ? THREADS[profile] : THREAD;
}

// What a Multiboard profile is called in lib/multiboard.scad.
const MB_THREAD_SIZE = Object.freeze({ "mb-big": "big", "mb-small": "small" });

let nextHoleId = 1;

// `source`: { kind: "catalogue", partId, params } or
//           { kind: "mesh", name, geometry, flip, stlBytes, extents } —
//           `stlBytes`/`extents` are the grounded (and, with `flip`,
//           turned-over) form of `geometry` (importedPart.js's
//           groundedMesh()); `geometry` is kept so the flip can be redone.
export function createHolesDoc(source, name = null) {
  return { source, holes: [], name, nextSpec: { ...DEFAULT_SPEC }, nextPresetId: "m3-cap" };
}

export function isSlot(spec) {
  return spec?.kind === "openconnect" || spec?.kind === "multiconnect";
}

// A slot or the openGrid thread: cut by this repo's own libraries, and
// pointing a way on its face (`spin`).
export function isConnector(spec) {
  return isSlot(spec) || spec?.kind === "thread";
}

// Anything turned on its face by `spin`: the connectors, a rectangle and
// a 2020 socket. What the quarter-turn buttons turn and a flip turns
// over with the part.
export function hasDirection(spec) {
  return (
    isConnector(spec) ||
    ["rectangle", "octagon", "extrusion", "klippt", "deckmate", "slice"].includes(spec?.kind) ||
    isMagSafePuck(spec)
  );
}

// A MagSafe pocket for a charger puck: the one with a cable channel, and
// so a direction (a ring's pocket is round all the way).
export function isMagSafePuck(spec) {
  return spec?.kind === "magsafe" && spec.insert === "puck";
}

// A rectangle's corner radius as cut: never more than half its narrower
// side, which is the pill.
export function effectiveCornerRadius(spec) {
  return Math.min(spec.cornerRadius, spec.width / 2, spec.height / 2);
}

// A 2020 socket's bolt hole is cut only below a floor: a through
// socket has none, and the bolt would have nothing to pull against.
export function hasBolt(spec) {
  return spec.kind === "extrusion" && spec.bolt && spec.depth > 0;
}

// Is the face a wall, as far as printing goes — its normal far enough
// from ±Z that a hole into it runs sideways and its top would sag? The
// same test slotFrame() makes for using world up as the face's up (the
// part is printed the way its model stands: +Z up). A teardrop is only
// cut there; on a face lying flat the hole is vertical and stays round.
export function teardropUp(normal) {
  return Math.hypot(normal[0], normal[1]) > 0.5 * Math.hypot(...normal);
}

export function isPill(spec) {
  return (
    spec.kind === "rectangle" &&
    spec.cornerRadius > 0 &&
    spec.cornerRadius >= Math.min(spec.width, spec.height) / 2 - 1e-9
  );
}

export function normalizeSpec(spec) {
  const n = (v, fallback, min = 0) => {
    const num = Number(v);
    return Number.isFinite(num) && num >= min ? num : fallback;
  };
  const kind = HOLE_KINDS.includes(spec?.kind) ? spec.kind : "screw";
  if (kind === "openconnect") {
    return {
      kind,
      lock: LOCK_SIDES.includes(spec?.lock) ? spec.lock : "left",
      sideClearance: n(spec?.sideClearance, 0.1),
      depthClearance: n(spec?.depthClearance, 0.1),
      spin: normalizeSpin(spec?.spin),
    };
  }
  if (kind === "thread") {
    // A saved hole from before Multiboard's threads has no profile: it is
    // openGrid's.
    const profile = Object.hasOwn(THREADS, spec?.profile) ? spec.profile : "opengrid";
    return {
      kind,
      profile,
      depth: n(spec?.depth, 8),
      clearance: n(spec?.clearance, THREADS[profile].clearance),
      spin: normalizeSpin(spec?.spin),
    };
  }
  if (kind === "cylinder") {
    return {
      kind,
      diameter: Math.max(0.1, n(spec?.diameter, 10)),
      depth: n(spec?.depth, 0),
      chamfer: n(spec?.chamfer, 0),
      teardrop: spec?.teardrop === true,
    };
  }
  if (kind === "klippt") {
    return {
      kind,
      pocket: spec?.pocket !== false,
      runout: Math.max(KLIPPT.minRunout, n(spec?.runout, 20)),
      clearance: Math.min(1, n(spec?.clearance, KLIPPT.clearance)),
      spin: normalizeSpin(spec?.spin),
    };
  }
  if (kind === "deckmate")
    return {
      kind,
      extraDepth: Math.min(2, n(spec?.extraDepth, DECKMATE.extraDepth)),
      spin: normalizeSpin(spec?.spin),
    };
  if (kind === "magsafe") {
    // Every field whichever the insert, so switching a hole from puck to
    // ring and back keeps the other's numbers.
    return {
      kind,
      insert: MAGSAFE_INSERTS.includes(spec?.insert) ? spec.insert : "puck",
      diameter: Math.max(0.1, n(spec?.diameter, MAGSAFE.diameter)),
      innerDiameter: n(spec?.innerDiameter, MAGSAFE.innerDiameter),
      depth: Math.max(0.1, n(spec?.depth, MAGSAFE.depth)),
      cable: n(spec?.cable, MAGSAFE.cable),
      cableLength: n(spec?.cableLength, MAGSAFE.cableLength),
      spin: normalizeSpin(spec?.spin),
    };
  }
  if (kind === "pinhole") {
    return {
      kind,
      depth: n(spec?.depth, PINHOLE.unit),
      teardrop: spec?.teardrop === true,
    };
  }
  if (kind === "extrusion") {
    return {
      kind,
      depth: n(spec?.depth, 15),
      clearance: n(spec?.clearance, EXTRUSION.clearance),
      keys: spec?.keys !== false,
      bolt: spec?.bolt === true,
      chamfer: n(spec?.chamfer, 0),
      teardrop: spec?.teardrop === true,
      spin: normalizeSpin(spec?.spin),
    };
  }
  if (kind === "rectangle") {
    return {
      kind,
      width: Math.max(0.1, n(spec?.width, 20)),
      height: Math.max(0.1, n(spec?.height, 10)),
      cornerRadius: n(spec?.cornerRadius, 0),
      depth: n(spec?.depth, 0),
      chamfer: n(spec?.chamfer, 0),
      spin: normalizeSpin(spec?.spin),
    };
  }
  if (kind === "slice") return { kind, spin: normalizeSpin(spec?.spin) };
  if (kind === "octagon") {
    return {
      kind,
      acrossFlats: Math.max(0.1, n(spec?.acrossFlats, 14.5)),
      clearance: n(spec?.clearance, 0.25),
      depth: n(spec?.depth, 25),
      spin: normalizeSpin(spec?.spin),
    };
  }
  if (kind === "multiconnect") {
    return {
      kind,
      length: Math.max(1, n(spec?.length, 28)),
      onRamp: spec?.onRamp !== false,
      rampEvery: spec?.rampEvery === true,
      detent: spec?.detent !== false,
      clearance: n(spec?.clearance, 0),
      spin: normalizeSpin(spec?.spin),
    };
  }
  const head = ["none", "counterbore", "countersink", "hex"].includes(spec?.head) ? spec.head : "none";
  return {
    kind,
    diameter: Math.max(0.1, n(spec?.diameter, DEFAULT_SPEC.diameter)),
    depth: n(spec?.depth, 0),
    head,
    headDiameter: n(spec?.headDiameter, 0),
    headDepth: n(spec?.headDepth, 0),
    sinkAngle: Math.min(179, Math.max(10, n(spec?.sinkAngle, 90))),
    teardrop: spec?.teardrop === true,
  };
}

// Degrees, kept in [0, 360) — a slot turned a full circle is the slot.
// Rounded after the wrap, a hair under 360 (359.99999) rounds up to 360
// itself, so a result of 360 (or -0) is folded back to 0; the same rule
// as assembly.js's normalizeSpin().
function normalizeSpin(v) {
  const num = Number(v);
  if (!Number.isFinite(num)) return 0;
  const wrapped = Math.round((((num % 360) + 360) % 360) * 1e4) / 1e4;
  return wrapped === 360 || wrapped === 0 ? 0 : wrapped;
}

// A hole's normal, made unit length — or an error for one with no
// direction. unit() passes a zero vector through as zero, which makes the
// hole's frame a zero matrix (the cutter collapses to a point and the
// hole is silently not cut), and a NaN component makes planeBasis() and
// slotFrame() fail later, far from the cause. Normals come from raycast
// hits on real triangles, so this only fires on a bug upstream; failing
// here names it.
const MIN_NORMAL_LENGTH = 1e-9;

function holeNormal(normal) {
  const v = Array.isArray(normal) && normal.length === 3 ? normal.map(Number) : null;
  const length = v ? Math.hypot(v[0], v[1], v[2]) : NaN;
  if (!Number.isFinite(length) || length < MIN_NORMAL_LENGTH) {
    throw new Error(`A hole needs a surface normal with a direction, got ${JSON.stringify(normal)}`);
  }
  return unit(v);
}

/**
 * @param {any} doc
 * @param {{ point: number[], normal: number[], spec?: object, presetId?: string | null }} hole
 *   `spec` and `presetId` default to the document's next-hole ones
 */
export function addHole(doc, { point, normal, spec, presetId }) {
  // The counter is module state; a document can outlive it (a dev-server
  // hot reload of this module resets it under an open document), and two
  // holes with one id are deleted together. So never reuse an id the
  // document already has.
  let id;
  do id = `h${nextHoleId++}`;
  while (doc.holes.some((h) => h.id === id));
  const hole = {
    id,
    point: point.map(Number),
    normal: holeNormal(normal),
    spec: normalizeSpec(spec ?? doc.nextSpec),
    presetId: presetId ?? doc.nextPresetId ?? null,
  };
  return { doc: { ...doc, holes: [...doc.holes, hole] }, hole };
}

export function removeHole(doc, id) {
  return { ...doc, holes: doc.holes.filter((h) => h.id !== id) };
}

// Several at once — the Holes tab's multi-selection (Shift-click).
export function removeHoles(doc, ids) {
  const gone = new Set(ids);
  return { ...doc, holes: doc.holes.filter((h) => !gone.has(h.id)) };
}

// What `holes` have in common, for editing them together: `kind` when
// they are all one kind (else null — a screw hole and a slot share no
// fields), `spec` with every field they agree on, `mixed` the fields
// they don't (left out of `spec`), and `presetId` when they were all
// placed from the same preset.
export function sharedSpec(holes) {
  if (!holes.length) return { kind: null, spec: {}, mixed: new Set(), presetId: null };
  const kinds = new Set(holes.map((h) => h.spec.kind));
  const presets = new Set(holes.map((h) => h.presetId));
  const presetId = presets.size === 1 ? holes[0].presetId : null;
  if (kinds.size !== 1) return { kind: null, spec: {}, mixed: new Set(), presetId };
  const spec = {};
  const mixed = new Set();
  for (const key of Object.keys(holes[0].spec)) {
    const first = holes[0].spec[key];
    if (holes.every((h) => h.spec[key] === first)) spec[key] = first;
    else mixed.add(key);
  }
  return { kind: holes[0].spec.kind, spec, mixed, presetId };
}

// Set the fields in `patch` on every hole in `ids`, leaving each
// hole's other fields as they are. Only meaningful when the holes are
// all one kind (sharedSpec()); a field another kind doesn't have is
// dropped by normalizeSpec().
export function patchHoles(doc, ids, patch) {
  const targets = new Set(ids);
  return {
    ...doc,
    holes: doc.holes.map((h) =>
      targets.has(h.id) ? { ...h, spec: normalizeSpec({ ...h.spec, ...patch }) } : h,
    ),
  };
}

// Turn every slot (or thread, or rectangle) in `ids` by `delta` degrees
// from its own direction, so ones pointing different ways keep their
// difference. Round holes have no direction and are left alone.
export function rotateHoles(doc, ids, delta) {
  const targets = new Set(ids);
  return {
    ...doc,
    holes: doc.holes.map((h) =>
      targets.has(h.id) && hasDirection(h.spec)
        ? { ...h, spec: normalizeSpec({ ...h.spec, spin: h.spec.spin + delta }) }
        : h,
    ),
  };
}

// Give every hole in `ids` a preset's spec (picked with several
// selected): each keeps its place, and — through screwPresets.js's
// presetSpecFor() — what it shares with the preset that isn't what
// makes the preset itself (a slot's channel length, gaps, direction).
export function setHolesSpec(doc, ids, presetSpec, presetId) {
  const targets = new Set(ids);
  return {
    ...doc,
    holes: doc.holes.map((h) =>
      targets.has(h.id) ? { ...h, spec: normalizeSpec(presetSpecFor(h.spec, presetSpec)), presetId } : h,
    ),
  };
}

export function getHole(doc, id) {
  return doc.holes.find((h) => h.id === id) ?? null;
}

export function updateHole(doc, id, patch) {
  // Checked before the map, so a bad normal throws whether or not `id`
  // is on the document.
  const normal = patch.normal ? holeNormal(patch.normal) : null;
  return {
    ...doc,
    holes: doc.holes.map((h) => {
      if (h.id !== id) return h;
      const next = { ...h, ...patch };
      if (patch.spec) next.spec = normalizeSpec(patch.spec);
      if (patch.point) next.point = patch.point.map(Number);
      if (normal) next.normal = normal;
      return next;
    }),
  };
}

// The spec every hole placed from now on gets (the sidebar's "New holes"
// editor), remembered on the document so it survives a tab switch.
export function setNextSpec(doc, spec, presetId) {
  return { ...doc, nextSpec: normalizeSpec(spec), nextPresetId: presetId ?? doc.nextPresetId ?? null };
}

// The holes after the mesh they sit on is turned over (groundedMesh()'s
// `flip`): a half turn about X, then the mesh re-grounded, which for a
// mesh of height `height` standing on z = 0 is p -> (x, -y, height - z)
// and n -> (nx, -ny, -nz). Every hole stays on the same spot of the
// same face, so the holes a user placed before deciding the part was
// upside down are not lost. A slot also keeps pointing the same way
// along its part: the face's default "up" is a world direction, and
// the half turn sends the part's own up the other way, so the slot's
// spin takes a half turn with it. Its own inverse.
export function flipHoles(doc, height) {
  return {
    ...doc,
    holes: doc.holes.map((h) => ({
      ...h,
      point: [h.point[0], -h.point[1], height - h.point[2]],
      normal: [h.normal[0], -h.normal[1], -h.normal[2]],
      spec: hasDirection(h.spec) ? { ...h.spec, spin: normalizeSpin(h.spec.spin + 180) } : h.spec,
    })),
  };
}

// --- repeat ------------------------------------------------------------
// Copies of one hole in a row, a grid or round a circle, on the face it
// sits on. The pattern's axes are the face's own (slotFrame() at spin 0):
// "across" its sideways, "up" its up — straight up a wall, the part's Y
// on a face lying flat — whichever way the hole itself is turned; every
// copy has the hole's spec, preset and normal. A face is flat as far as
// this goes: whether a copy actually lands on the model is the caller's
// to say (repeatHole()'s `accept`), since only the mesh knows.
//
//   pattern       "row" | "grid" | "circle"
//   count         row: holes in it, the selected one first
//   spacing       row: mm between them (negative runs the other way)
//   along         row: "across" | "up"
//   columns, rows grid: holes across and up, the selected one in its
//                 first corner
//   spacingAcross, spacingUp   grid: mm between them
//   stagger       grid: every other row shifted half a spacing across, as
//                 a Skådis board has its slots (40 across, 20 up)
//   circleCount   circle: holes on it
//   radius        circle: mm, round the selected hole's spot; the first
//                 hole straight up from it
//   keepCenter    circle: keep the selected hole in the middle (else it
//                 moves onto the circle as its first hole)
//   skadisFill    circle: instead of a ring, every point of a Skådis
//                 board's pattern (SKADIS_SPACING) within the radius,
//                 centred on the selected hole, which stays put
//   centered      row, grid: lay the pattern out round the selected hole's
//                 spot instead of from it. The hole stays where a point of
//                 the pattern falls on its spot (the middle of an odd row,
//                 of an odd × odd grid); otherwise it moves to the
//                 pattern's first point, as a circle's does onto its ring
//   standard      grid: the STANDARD_SPACINGS id its spacing was set to,
//                 or null — only which name the form shows (matchSpacing())
export const REPEAT_DEFAULTS = Object.freeze({
  pattern: "row",
  count: 4,
  spacing: 20,
  along: "across",
  columns: 3,
  rows: 2,
  spacingAcross: 20,
  spacingUp: 20,
  stagger: false,
  circleCount: 6,
  radius: 15,
  keepCenter: false,
  centered: false,
  skadisFill: false,
  standard: /** @type {string | null} */ (null),
});
// A Skådis board's slot pattern: 40 mm along a row, rows 20 mm apart,
// every other row shifted 20 mm — a checkerboard on a 20 mm grid. What
// the Repeat form's "Skådis spacing" sets a grid to, and what a circle's
// skadisFill lays out.
export const SKADIS_SPACING = Object.freeze({ across: 40, up: 20 });

// A system's hole spacing: what the Repeat form's "Standard spacing" sets
// a grid to, and the next holes Measure shows round the selected one
// (snapCandidates.js's pitchCandidates()) — one list, so the two always
// agree. Holes presets that belong to a system name it (screwPresets.js's
// presetSpacingId()).
// - Gridfinity: a bin's magnet and screw holes sit 8 mm in from each side
//   of its 42 mm cell, so a cell's four are 26 mm apart both ways. Repeat
//   lays out a cell's 2 x 2; the next cell's holes are 42 − 26 = 16 mm on.
// - openGrid: a cell, and a snap, every 28 mm (RAMP_SPACING_MM).
// - Skådis: SKADIS_SPACING, every other row shifted half a step.
// - Multiboard: a big hole every 25 mm both ways (lib/multiboard.scad's
//   MB_PITCH), the small ones on the same grid between them.
// - US pegboard: a hole every inch both ways.
// - MOD-GRID: a hole every 8 mm both ways (lib/modgrid.scad's
//   MODGRID_PITCH), which an accessory's 2x1 pin spans.
// - BitBeam: a pin hole every 8 mm, a beam's unit (PINHOLE.unit).
// - MOLLE: rigid panels put an opening every 2" both ways (PALS row pitch
//   up, a 12.7 mm bar across: lib/molle.scad's RIGID_PITCH_*); laser-cut
//   panels a slit every 1.5" across and 1" up.
// - VESA (monitor mounts): the four screws of each common pattern, square
//   but for 200 × 100, whose wider side runs across.
// `short` is the name where room is tight (the viewer's toolbar).
// MOD-GRID and BitBeam share their numbers, so a grid's options carry the
// one picked (`standard`) for matchSpacing() to tell them apart.
export const STANDARD_SPACINGS = Object.freeze([
  {
    id: "gridfinity",
    label: "Gridfinity Holes",
    short: "Gridfinity Holes",
    across: 26,
    up: 26,
    stagger: false,
  },
  {
    id: "opengrid",
    label: "openGrid",
    short: "openGrid",
    across: RAMP_SPACING_MM,
    up: RAMP_SPACING_MM,
    stagger: false,
  },
  {
    id: "skadis",
    label: "Skådis",
    short: "Skådis",
    across: SKADIS_SPACING.across,
    up: SKADIS_SPACING.up,
    stagger: true,
  },
  { id: "multiboard", label: "Multiboard", short: "Multiboard", across: 25, up: 25, stagger: false },
  { id: "pegboard", label: "US pegboard", short: "Pegboard", across: 25.4, up: 25.4, stagger: false },
  { id: "modgrid", label: "MOD-GRID", short: "MOD-GRID", across: 8, up: 8, stagger: false },
  {
    id: "bitbeam",
    label: "BitBeam",
    short: "BitBeam",
    across: PINHOLE.unit,
    up: PINHOLE.unit,
    stagger: false,
  },
  {
    id: "molle-rigid",
    label: "MOLLE rigid panel",
    short: "MOLLE rigid",
    across: 50.8,
    up: 50.8,
    stagger: false,
  },
  {
    id: "molle-slit",
    label: "MOLLE slit panel",
    short: "MOLLE slit",
    across: 38.1,
    up: 25.4,
    stagger: false,
  },
  { id: "vesa-75", label: "VESA monitor mount", short: "VESA 75", across: 75, up: 75, stagger: false },
  { id: "vesa-100", label: "VESA monitor mount", short: "VESA 100", across: 100, up: 100, stagger: false },
  {
    id: "vesa-200x100",
    label: "VESA monitor mount",
    short: "VESA 200×100",
    across: 200,
    up: 100,
    stagger: false,
  },
  { id: "vesa-200", label: "VESA monitor mount", short: "VESA 200", across: 200, up: 200, stagger: false },
]);

/**
 * Standard hole spacings after applying the optional global system pitches.
 * Gridfinity's four magnet holes stay 8mm from each cell edge; MOD-GRID
 * holes use the configured hole-to-hole pitch directly.
 * @param {Record<string, any>} [overrides]
 */
export function standardSpacings(overrides = {}) {
  const gridfinityPitch = overrides.GRIDFINITY_PITCH;
  const modgridPitch = overrides.MODGRID_PITCH;
  if (
    (gridfinityPitch === undefined || gridfinityPitch === 42) &&
    (modgridPitch === undefined || modgridPitch === 8)
  )
    return STANDARD_SPACINGS;
  return STANDARD_SPACINGS.map((spacing) => {
    if (spacing.id === "gridfinity" && Number.isFinite(gridfinityPitch)) {
      const magnetPitch = gridfinityPitch - 16;
      return { ...spacing, across: magnetPitch, up: magnetPitch };
    }
    if (spacing.id === "modgrid" && Number.isFinite(modgridPitch)) {
      return { ...spacing, across: modgridPitch, up: modgridPitch };
    }
    return spacing;
  });
}

/**
 * @param {string | null | undefined} id
 * @param {Record<string, any>} [overrides]
 */
export function getSpacing(id, overrides = {}) {
  return standardSpacings(overrides).find((s) => s.id === id) ?? null;
}

// A spacing as the menus list it: its name and its steps.
/** @param {{ label: string, across: number, up: number, stagger: boolean }} spacing */
export function spacingLabel({ label, across, up, stagger }) {
  const steps = across === up ? `${across} mm` : `${across} × ${up} mm`;
  return `${label} (${steps}${stagger ? ", staggered" : ""})`;
}

// Which of STANDARD_SPACINGS a grid's options are, or null (custom): the
// one they were set to (`standard`) while the numbers still match it,
// else the first whose numbers they are.
/**
 * @param {{ spacingAcross?: number, spacingUp?: number, stagger?: boolean, standard?: string | null }} options
 * @param {readonly { id: string, across: number, up: number, stagger: boolean }[]} [spacings]
 */
export function matchSpacing({ spacingAcross, spacingUp, stagger, standard }, spacings = STANDARD_SPACINGS) {
  const fits = (/** @type {{ across: number, up: number, stagger: boolean }} */ s) =>
    s.across === spacingAcross && s.up === spacingUp && s.stagger === Boolean(stagger);
  const picked = spacings.find((s) => s.id === standard);
  if (picked && fits(picked)) return picked;
  return spacings.find(fits) ?? null;
}
// Copies beyond this are a slip of the keyboard, not a pattern: each is
// a cutter in the render.
export const REPEAT_MAX_HOLES = 100;
// Enough checkerboard rings for a Skådis fill to reach REPEAT_MAX_HOLES:
// the points with i + j even within ρ cells number about πρ²/2, which at
// 10 rings is ~157 — comfortably more than the slice keeps, so the
// nearest ones all lie strictly inside and no tie at the edge is cut.
const SKADIS_FILL_MAX_RINGS = 10;

// Where a pattern puts holes: `copies`, the new spots, and `move`, where
// the selected hole itself goes (null: it stays). Points in the model's
// coordinates, on the hole's face plane.
export function repeatPoints(hole, options) {
  const o = { ...REPEAT_DEFAULTS, ...options };
  const int = (v, min) => Math.max(min, Math.min(REPEAT_MAX_HOLES, Math.round(Number(v) || 0)));
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const { ex, ey } = slotFrame(hole.point, hole.normal, 0);
  /** @param {number[]} offset [across, up] on the face plane */
  const at = ([a, b]) => hole.point.map((p, i) => p + ex[i] * a + ey[i] * b);
  let offsets = [];
  let move = null;
  if (o.pattern === "grid" || o.pattern === "row") {
    // Every point of the pattern, the selected hole's own first, and the
    // middle of its extent (where a centred one goes).
    const points = [];
    let middle = [0, 0];
    if (o.pattern === "grid") {
      const cols = int(o.columns, 1);
      const rows = int(o.rows, 1);
      const across = num(o.spacingAcross);
      const staggered = o.stagger && rows > 1;
      const shift = (j) => (staggered && j % 2 ? across / 2 : 0);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) points.push([i * across + shift(j), j * num(o.spacingUp)]);
      middle = [
        ((cols - 1) * across + (staggered ? across / 2 : 0)) / 2,
        ((rows - 1) * num(o.spacingUp)) / 2,
      ];
    } else {
      const n = int(o.count, 1);
      const step = num(o.spacing);
      for (let i = 0; i < n; i++) points.push(o.along === "up" ? [0, i * step] : [i * step, 0]);
      middle = o.along === "up" ? [0, ((n - 1) * step) / 2] : [((n - 1) * step) / 2, 0];
    }
    const placed = o.centered ? points.map(([a, b]) => [a - middle[0], b - middle[1]]) : points;
    // The selected hole is the point on its own spot, or, with none
    // there, moves to the first.
    const own = placed.findIndex(([a, b]) => Math.hypot(a, b) < 1e-9);
    if (own < 0) move = at(placed[0]);
    offsets = placed.filter((_, k) => k !== (own < 0 ? 0 : own));
  } else if (o.pattern === "circle" && o.skadisFill) {
    // The checkerboard's points within the radius, nearest first, then
    // round from straight up (as a ring starts), the hole itself on one.
    // Only the nearest REPEAT_MAX_HOLES survive the slice below, so the
    // scan stops at SKADIS_FILL_MAX_RINGS cells out: every point that
    // close is scanned, and there are more of them than the slice keeps,
    // so the nearest ones are exactly those an unbounded scan would pick.
    // Without the bound the scan was (2r/cell)² points and a sort, run on
    // every keystroke — a radius of 100000 hung the tab.
    const r = Math.max(0, num(o.radius));
    const cell = SKADIS_SPACING.up;
    const n = Math.min(Math.floor(r / cell), SKADIS_FILL_MAX_RINGS);
    const angle = (/** @type {number[]} */ [a, b]) => (Math.atan2(a, b) + 2 * Math.PI) % (2 * Math.PI);
    for (let j = -n; j <= n; j++)
      for (let i = -n; i <= n; i++)
        if ((i + j) % 2 === 0 && (i || j) && Math.hypot(i, j) * cell <= r + 1e-9)
          offsets.push([i * cell, j * cell]);
    offsets.sort((p, q) => Math.hypot(...p) - Math.hypot(...q) || angle(p) - angle(q));
  } else if (o.pattern === "circle") {
    const n = int(o.circleCount, 2);
    const r = Math.max(0, num(o.radius));
    const ring = Array.from({ length: n }, (_, k) => {
      const t = Math.PI / 2 + (2 * Math.PI * k) / n;
      return [r * Math.cos(t), r * Math.sin(t)];
    });
    if (o.keepCenter) offsets = ring;
    else {
      move = at(ring[0]);
      offsets = ring.slice(1);
    }
  }
  return { copies: offsets.slice(0, REPEAT_MAX_HOLES - 1).map(at), move };
}

// Apply a pattern to hole `id`. `accept(point, normal)` says whether a
// spot is on the model (the caller raycasts its mesh); a copy it turns
// down, or one on top of a hole already there, is left out — counted in
// `skipped`. A selected hole that would move somewhere unacceptable
// stays put. Returns the document, the ids of the whole pattern (the
// selected hole first) and how many copies were skipped.
/** @param {(point: number[], normal: number[]) => boolean} [accept] */
export function repeatHole(doc, id, options, accept = () => true) {
  const hole = getHole(doc, id);
  if (!hole) return { doc, ids: [], skipped: 0 };
  const { copies, move } = repeatPoints(hole, options);
  let next = doc;
  if (move && accept(move, hole.normal)) next = updateHole(next, id, { point: move });
  const ids = [id];
  let skipped = 0;
  for (const point of copies) {
    const taken = next.holes.some((h) => distance(h.point, point) < 0.5);
    if (taken || !accept(point, hole.normal)) {
      skipped++;
      continue;
    }
    const added = addHole(next, { point, normal: hole.normal, spec: hole.spec, presetId: hole.presetId });
    next = added.doc;
    ids.push(added.hole.id);
  }
  return { doc: next, ids, skipped };
}

export function setDocName(doc, name) {
  return { ...doc, name };
}

// How far from its point a hole reaches, in the plane: what the
// "already a hole here" test and the marker ring (plus its margin) use.
export function holeFootprintRadius(spec) {
  if (spec.kind === "openconnect") return OPENCONNECT_FOOTPRINT.halfWidth;
  if (spec.kind === "multiconnect") return MULTICONNECT_FOOTPRINT.radius + spec.clearance;
  if (spec.kind === "thread") return (threadOf(spec).diameter + spec.clearance) / 2;
  if (spec.kind === "cylinder") return spec.diameter / 2;
  if (spec.kind === "octagon") return (spec.acrossFlats + spec.clearance) / (2 * Math.cos(Math.PI / 8));
  // A rectangle and a 2020 socket draw their own outline (slotOutline());
  // their ring — and the "a click here picks this hole" area — is the
  // circle inside it, so a hole can still be drilled close beside a big
  // cavity rather than anywhere within its half-diagonal.
  if (spec.kind === "rectangle") return Math.min(spec.width, spec.height) / 2;
  if (spec.kind === "pinhole") return PINHOLE.grooveDiameter / 2;
  // A cut has no footprint: a ring to pick it by, and its line and arrow
  // (slotOutline()) say the rest.
  if (spec.kind === "slice") return SLICE_MARK.ring;
  // The seated base's neck: the outline shows the rest.
  if (spec.kind === "klippt") return 9;
  if (spec.kind === "deckmate") return DECKMATE.half;
  // The pocket: a puck's cable channel shows in its outline.
  if (spec.kind === "magsafe") return spec.diameter / 2;
  if (spec.kind === "extrusion") return EXTRUSION.profile / 2 + spec.clearance;
  return Math.max(spec.diameter, spec.headDiameter) / 2;
}

// A face this far below a hole's opening, turned its way, is a floor in it.
const FLOOR_BELOW_MM = 0.01;

/**
 * Whether a click that resolved to `point`, on a face with outward
 * `normal`, is on this hole — the Holes tab then selects it rather than
 * drilling another there: within its footprint radius of its point (1 mm
 * at least). Except on the floor of a plain cutout's pocket — a face
 * turned the hole's way, below its opening — which is a surface to drill
 * into (a screw hole at the bottom of a nut recess): the footprint covers
 * most of a pocket's floor, so it could never take a hole. A screw's own
 * counterbore floor still picks the screw.
 * @param {{ point: number[], normal: number[], spec: any }} hole
 * @param {number[]} point
 * @param {number[]} [normal]
 */
export function holeAtSpot(hole, point, normal) {
  if (distance(hole.point, point) >= Math.max(1, holeFootprintRadius(hole.spec))) return false;
  if (!normal || !["rectangle", "cylinder", "magsafe"].includes(hole.spec.kind)) return true;
  const n = unit(hole.normal);
  const below = -dot([point[0] - hole.point[0], point[1] - hole.point[1], point[2] - hole.point[2]], n);
  return !(dot(unit(normal), n) > 0.999 && below > FLOOR_BELOW_MM);
}

// --- codegen -----------------------------------------------------------

// `throughLength`: how deep a "through" hole reaches — anything past the
// model's far side (the caller passes the base's bounding-box diagonal).
// `extents`, when given (the base's bounding box), lets a through thread
// stop at the box's width along its axis instead: a thread's cost grows
// with its length, and the diagonal can be many times the material.
// `importedFiles`, when given, receives the mesh bytes a mesh source
// needs mounted beside the generated file (same contract as
// assembly.js's compileToScad()).
/**
 * @param {object} doc
 * @param {Record<string, object>} partsById
 * @param {{ throughLength?: number, extents?: number[] | null, importedFiles?: Map<string, Uint8Array> }} [options]
 */
export function holesToScad(doc, partsById, { throughLength, extents, importedFiles } = {}) {
  const { source, holes } = doc;
  // An empty or not-yet-measured mesh has no finite bounding box (three.js
  // reports min = +Infinity, max = -Infinity), so the caller's diagonal
  // comes out Infinity or NaN, which has no OpenSCAD literal. Fall back
  // to the default reach and drop extents that can't bound a thread.
  const through = Number.isFinite(throughLength) ? Math.max(1, throughLength) : 1000;
  const bounds = extents?.every((e) => Number.isFinite(e) && e >= 0) ? extents : null;
  const lines = [
    "// Generated by Connector Foundry — Holes tab.",
    `// ${holes.length} hole${holes.length === 1 ? "" : "s"} on ${sourceLabel(source, partsById)}.`,
  ];

  let base;
  if (source.kind === "catalogue") {
    const part = partsById.get(source.partId);
    if (!part) throw new Error(`Unknown catalogue part ${source.partId}`);
    lines.push(`include <../${part.file}>`);
    base = `${part.module}(${callArgs(source.params)});`;
  } else {
    const path = meshPath(source);
    if (importedFiles) importedFiles.set(path, source.stlBytes);
    base = `import(${JSON.stringify(path)});`;
  }
  // The connector slots come from this repo's own libraries, which the
  // generated file reaches the same way it reaches the part. Both are
  // BOSL2 underneath — oc_slot() openly, mc_slot() because BOSL2
  // replaces OpenSCAD's own cylinder() with its attachable one in any
  // file that includes it — and BOSL2 only works when std.scad is
  // *included* by the top-level file: its tag machinery reads special
  // variables ($tags_shown, …) that std.scad sets at file scope, and a
  // `use` does not carry those into the call. A catalogue part's own
  // include usually brings it in; a mesh source has nothing, and a slot
  // failed there with "Assertion is_list($tags_shown)". So include it
  // whenever a slot is on the model — or a thread, which is BOSL2's
  // thread_helix().
  if (holes.some((h) => isConnector(h.spec))) lines.push("include <../vendor/BOSL2/std.scad>");
  if (holes.some((h) => h.spec.kind === "openconnect")) lines.push("use <../lib/openconnect.scad>");
  if (holes.some((h) => h.spec.kind === "multiconnect")) lines.push("use <../lib/multiconnect.scad>");
  const threads = holes.filter((h) => h.spec.kind === "thread");
  if (threads.some((h) => threadOf(h.spec) === THREAD)) lines.push("use <../lib/ogthread.scad>");
  if (threads.some((h) => threadOf(h.spec) !== THREAD)) lines.push("use <../lib/multiboard.scad>");
  if (holes.some((h) => h.spec.kind === "extrusion")) lines.push("use <../lib/exsocket.scad>");
  if (holes.some((h) => h.spec.kind === "pinhole")) lines.push("use <../lib/pinhole.scad>");
  if (holes.some((h) => h.spec.kind === "klippt")) lines.push("use <../lib/klippt.scad>");
  if (holes.some((h) => h.spec.kind === "deckmate")) lines.push("use <../lib/deckmate.scad>");

  lines.push("", `$fn = ${ROUND_FN};`, "");
  if (holes.length === 0) {
    lines.push(base, "");
    return lines.join("\n");
  }
  lines.push("difference() {", `    ${base}`);
  holes.forEach((hole, i) => {
    lines.push("", `    // hole ${i + 1}: ${holeLabel(hole)} at [${hole.point.map(fmt).join(", ")}]`);
    lines.push(...cutterLines(hole, through, bounds).map((l) => `    ${l}`));
  });
  lines.push("}", "");
  return lines.join("\n");
}

// Where a mesh source's bytes are mounted beside the generated file.
export function meshPath(source) {
  return `imports/${sourceStem(source)}.stl`;
}

export function sourceLabel(source, partsById) {
  if (source.kind === "catalogue") return partsById?.get(source.partId)?.name ?? source.partId;
  return source.name;
}

// The source's name as a file stem: the part's name, or the mesh's
// file name with its own extension dropped (so a STEP import's exports
// are "bracket_holes.stl", not "bracket.step_holes.stl"). What the
// exports are called when the document has no name of its own.
export function sourceStem(source, partsById) {
  const label = sourceLabel(source, partsById) || "mesh";
  return safeStem(label.replace(/\.(stl|step|stp|3mf)$/i, "")) || "mesh";
}

// "M3 socket cap" / "Ø3.4 counterbore Ø6.1×3" / "openConnect slot, lock
// left, 90°" — a short description for the hole list and the generated
// comments.
export function holeLabel(hole, presetName = null) {
  if (presetName) return presetName;
  const s = hole.spec;
  if (s.kind === "openconnect") {
    const lock = s.lock === "none" ? "no lock" : `lock ${s.lock}`;
    return `openConnect slot, ${lock}${s.spin ? `, ${fmt(s.spin)}°` : ""}`;
  }
  if (s.kind === "multiconnect") {
    const bits = [`MultiConnect slot ${fmt(s.length)} long`];
    if (!s.onRamp) bits.push("open-ended");
    else if (s.rampEvery) bits.push(`on-ramps every ${RAMP_SPACING_MM}`);
    if (!s.detent) bits.push("no detent");
    if (s.spin) bits.push(`${fmt(s.spin)}°`);
    return bits.join(", ");
  }
  if (s.kind === "thread") {
    return `${threadOf(s).label} ${s.depth > 0 ? `${fmt(s.depth)} deep` : "through"}${s.spin ? `, ${fmt(s.spin)}°` : ""}`;
  }
  if (s.kind === "slice") return `Slice${s.spin ? `, ${fmt(s.spin)}°` : ""}`;
  const depth = s.depth > 0 ? `${fmt(s.depth)} deep` : "through";
  if (s.kind === "cylinder") return `Round Ø${fmt(s.diameter)} ${depth}`;
  if (s.kind === "octagon") return `Octagonal socket ${fmt(s.acrossFlats)} mm across flats, ${depth}`;
  if (s.kind === "pinhole") return `BitBeam pin hole ${depth}`;
  if (s.kind === "klippt")
    return `KLIPPT channel, ${s.pocket ? "drop-in pocket" : `${fmt(s.runout)} mm run-out`}${s.spin ? `, ${fmt(s.spin)}°` : ""}`;
  if (s.kind === "deckmate") return `DeckMate socket${s.spin ? `, ${fmt(s.spin)}°` : ""}`;
  if (s.kind === "magsafe") return magSafeLabel(s);
  if (s.kind === "extrusion")
    return `2020 socket ${depth}${s.keys ? ", keyed" : ""}${hasBolt(s) ? ", M5 bolt" : ""}${s.spin ? `, ${fmt(s.spin)}°` : ""}`;
  if (s.kind === "rectangle") {
    const bits = [`${isPill(s) ? "Pill" : "Rectangle"} ${fmt(s.width)}×${fmt(s.height)}`];
    if (s.cornerRadius > 0 && !isPill(s)) bits.push(`r${fmt(s.cornerRadius)}`);
    bits.push(depth);
    if (s.spin) bits.push(`${fmt(s.spin)}°`);
    return bits.join(", ");
  }
  const parts = [`Ø${fmt(s.diameter)}`];
  if (s.depth > 0) parts.push(`×${fmt(s.depth)} deep`);
  else parts.push("through");
  if (s.head === "counterbore") parts.push(`counterbore Ø${fmt(s.headDiameter)}×${fmt(s.headDepth)}`);
  if (s.head === "countersink") parts.push(`countersink Ø${fmt(s.headDiameter)} ${fmt(s.sinkAngle)}°`);
  if (s.head === "hex") parts.push(`hex pocket ${fmt(s.headDiameter)}×${fmt(s.headDepth)}`);
  return parts.join(" ");
}

// "MagSafe puck Ø56.3 × 5.5, 5 mm cable channel" / "MagSafe ring
// Ø56.2/45.8 × 1.2".
function magSafeLabel(s) {
  if (s.insert === "ring") {
    const size =
      s.innerDiameter > 0 ? `Ø${fmt(s.diameter)}/${fmt(s.innerDiameter)}` : `disc Ø${fmt(s.diameter)}`;
    return `MagSafe ring ${size} × ${fmt(s.depth)}`;
  }
  const bits = [`MagSafe puck Ø${fmt(s.diameter)} × ${fmt(s.depth)}`];
  bits.push(magSafeChannel(s) ? `${fmt(s.cable)} mm cable channel` : "no cable channel");
  if (s.spin) bits.push(`${fmt(s.spin)}°`);
  return bits.join(", ");
}

// Whether a MagSafe puck's pocket gets its cable channel: it needs a
// width and some length past the rim.
function magSafeChannel(s) {
  return s.cable > 0 && s.cableLength > 0;
}

// "12.0, -3.5, 4.0" — a hole's position for the sidebar (which puts it in
// brackets), to a tenth of a millimetre, with -0 shown as 0 (a snapped
// coordinate can come out as a negative zero).
/** @param {number[]} point */
export function formatPoint(point) {
  return point.map((n) => (Math.round(n * 10) / 10 || 0).toFixed(1)).join(", ");
}

// The one-line summary under a hole's name in the list: how deep a
// screw hole goes, which way a slot points (a thread, a rectangle: both).
export function holeMeta(hole) {
  const s = hole.spec;
  if (s.kind === "thread" || s.kind === "rectangle" || s.kind === "octagon" || s.kind === "extrusion")
    return `${s.depth > 0 ? `${fmt(s.depth)} mm deep` : "through"}, turned ${fmt(s.spin)}°`;
  if (isSlot(s) || s.kind === "klippt" || s.kind === "deckmate") return `turned ${fmt(s.spin)}°`;
  if (s.kind === "slice") return `cuts off the side at ${fmt(s.spin)}°`;
  if (isMagSafePuck(s)) return `${fmt(s.depth)} mm deep, turned ${fmt(s.spin)}°`;
  return s.depth > 0 ? `${fmt(s.depth)} mm deep` : "through";
}

// The cutter for one hole in its own frame (+Z = outward normal, the
// surface at z = 0), wrapped in the multmatrix that puts it on the model.
export function cutterLines(hole, throughLength, extents = null) {
  const s = hole.spec;
  const body = [];
  let m;
  if (s.kind === "openconnect") {
    body.push(
      `oc_slot(lock = ${JSON.stringify(s.lock)}, side_clearance = ${fmt(s.sideClearance)}, depth_clearance = ${fmt(s.depthClearance)}, overshoot = ${fmt(OVERSHOOT_MM)});`,
    );
    m = slotFrameMatrix(hole);
  } else if (s.kind === "multiconnect") {
    // An on-ramp every openGrid cell is lib/multiconnect.scad's
    // ramp_spacing (OG_PITCH there; restated here, since the generated
    // file only `use`s that library and can't see its constants).
    const ramps = s.onRamp && s.rampEvery ? `, ramp_spacing = ${RAMP_SPACING_MM}` : "";
    body.push(
      `mc_slot(length = ${fmt(s.length)}, on_ramp = ${s.onRamp}, detent = ${s.detent}, clearance = ${fmt(s.clearance)}, overshoot = ${fmt(OVERSHOOT_MM)}${ramps});`,
    );
    m = slotFrameMatrix(hole);
  } else if (s.kind === "thread") {
    // In the slot's frame, so the thread starts where a screwed-in
    // head ends up pointing the slot's +Y.
    const through = extents
      ? Math.min(throughLength, widthAlong(hole.normal, extents) + OVERSHOOT_MM)
      : throughLength;
    const depth = fmt(s.depth > 0 ? s.depth : through);
    const size = MB_THREAD_SIZE[/** @type {keyof typeof MB_THREAD_SIZE} */ (s.profile)];
    body.push(
      size
        ? `mb_thread_hole(size = ${scadLiteral(size)}, depth = ${depth}, clearance = ${fmt(s.clearance)}, overshoot = ${fmt(OVERSHOOT_MM)});`
        : `og_thread_hole(depth = ${depth}, clearance = ${fmt(s.clearance)}, overshoot = ${fmt(OVERSHOOT_MM)});`,
    );
    m = slotFrameMatrix(hole);
  } else if (s.kind === "extrusion") {
    const depth = s.depth > 0 ? s.depth : throughLength;
    // The bolt hole runs on from the floor past the far side, as a
    // through hole does.
    // A teardrop points world up, which in the socket's own frame (turned
    // by its spin) is the spin turned back.
    const bolt = hasBolt(s)
      ? `, bolt = ${fmt(throughLength)}${s.teardrop && teardropUp(hole.normal) ? `, teardrop = ${fmt(-s.spin)}` : ""}`
      : "";
    const chamfer = s.chamfer > 0 ? `, chamfer = ${fmt(s.chamfer)}` : "";
    body.push(
      `ex_socket(depth = ${fmt(depth)}, clearance = ${fmt(s.clearance)}, keys = ${s.keys}${bolt}${chamfer}, overshoot = ${fmt(OVERSHOOT_MM)});`,
    );
    m = slotFrameMatrix(hole);
  } else if (s.kind === "slice") {
    // A block from the plane (y = 0 in the slot's frame) out past the
    // model the way the arrow points, and past it across, above and
    // below: `throughLength` is further than the model reaches from any
    // point on it, so twice that each way is everything on that side.
    const reach = 2 * throughLength;
    body.push(
      `translate([${fmt(-reach)}, 0, ${fmt(-reach)}]) cube([${fmt(2 * reach)}, ${fmt(reach)}, ${fmt(2 * reach)}]);`,
    );
    m = slotFrameMatrix(hole);
  } else if (s.kind === "klippt") {
    body.push(
      `klippt_channel(pocket = ${s.pocket}, runout = ${s.pocket ? 0 : fmt(s.runout)}, clearance = ${fmt(s.clearance)}, overshoot = ${fmt(OVERSHOOT_MM)});`,
    );
    m = slotFrameMatrix(hole);
  } else if (s.kind === "deckmate") {
    body.push(`deckmate_socket(extra_depth = ${fmt(s.extraDepth)}, overshoot = ${fmt(OVERSHOOT_MM)});`);
    m = slotFrameMatrix(hole);
  } else if (s.kind === "magsafe") {
    const fn = `$fn = ${MAGSAFE_FN}`;
    const pocket = `cylinder(d = ${fmt(s.diameter)}, h = ${fmt(s.depth + OVERSHOOT_MM)}, ${fn});`;
    if (s.insert === "ring" && s.innerDiameter > 0) {
      // The middle is cut from below the floor to above the overshoot,
      // so it stands whole, up to the surface.
      body.push(
        `translate([0, 0, ${fmt(-s.depth)}]) difference() {`,
        `    ${pocket}`,
        `    translate([0, 0, -1]) cylinder(d = ${fmt(s.innerDiameter)}, h = ${fmt(s.depth + OVERSHOOT_MM + 2)}, ${fn});`,
        "}",
      );
    } else body.push(`translate([0, 0, ${fmt(-s.depth)}]) ${pocket}`);
    // The cable channel along the frame's +Y, from the centre to its
    // length past the rim, as deep as the pocket: the cable leaves the
    // puck at its back, on the pocket's floor, and is laid in from above.
    if (isMagSafePuck(s) && magSafeChannel(s))
      body.push(
        `translate([${fmt(-s.cable / 2)}, 0, ${fmt(-s.depth)}]) cube([${fmt(s.cable)}, ${fmt(s.diameter / 2 + s.cableLength)}, ${fmt(s.depth + OVERSHOOT_MM)}]);`,
      );
    m = isMagSafePuck(s) ? slotFrameMatrix(hole) : frameMatrix(hole.point, hole.normal);
  } else if (s.kind === "pinhole") {
    // Blind: a groove at the bottom as well as the entry, as a beam's
    // far face has. A teardrop points along the upright frame's +Y.
    const teardrop = s.teardrop && teardropUp(hole.normal);
    const blind = s.depth > 0;
    body.push(
      `bb_pinhole(depth = ${fmt(blind ? s.depth : throughLength)}, far_groove = ${blind}${teardrop ? ", teardrop = 0" : ""}, overshoot = ${fmt(OVERSHOOT_MM)});`,
    );
    m = teardrop ? uprightFrameMatrix(hole) : frameMatrix(hole.point, hole.normal);
  } else if (s.kind === "cylinder") {
    const depth = s.depth > 0 ? s.depth : throughLength;
    const teardrop = s.teardrop && teardropUp(hole.normal);
    if (teardrop || s.chamfer > 0)
      body.push(
        ...prism(teardrop ? teardrop2d(s.diameter) : `circle(d = ${fmt(s.diameter)});`, depth, s.chamfer),
      );
    else
      body.push(
        `translate([0, 0, ${fmt(-depth)}]) cylinder(d = ${fmt(s.diameter)}, h = ${fmt(depth + OVERSHOOT_MM)});`,
      );
    // A teardrop's point is the frame's +Y: the face's up (slotFrame()).
    m = teardrop ? uprightFrameMatrix(hole) : frameMatrix(hole.point, hole.normal);
  } else if (s.kind === "octagon") {
    const depth = s.depth > 0 ? s.depth : throughLength;
    const d = (s.acrossFlats + s.clearance) / Math.cos(Math.PI / 8);
    body.push(...prism(`rotate(-22.5) circle(d = ${fmt(d)}, $fn = 8);`, depth, 0));
    m = slotFrameMatrix(hole);
  } else if (s.kind === "rectangle") {
    // Extruded from its outline: sharp corners a square, rounded ones the
    // hull of a circle in each corner — which a pill's radius (half the
    // narrower side) collapses to two, with no zero-width square for
    // offset() to choke on.
    const depth = s.depth > 0 ? s.depth : throughLength;
    const r = effectiveCornerRadius(s);
    const outline =
      r > 0
        ? `hull() for (x = [${fmt(-(s.width / 2 - r))}, ${fmt(s.width / 2 - r)}], y = [${fmt(-(s.height / 2 - r))}, ${fmt(s.height / 2 - r)}]) translate([x, y]) circle(r = ${fmt(r)});`
        : `square([${fmt(s.width)}, ${fmt(s.height)}], center = true);`;
    body.push(...prism(outline, depth, s.chamfer));
    m = slotFrameMatrix(hole);
  } else {
    const depth = s.depth > 0 ? s.depth : throughLength;
    // On a wall, the shank and a counterbore as teardrops pointing up,
    // and a hex pocket turned to stand on a corner — a point at its top
    // too, rather than a flat to bridge. (A countersink's cone already
    // leans in at its angle.)
    const teardrop = s.teardrop && teardropUp(hole.normal);
    if (teardrop) body.push(...prism(teardrop2d(s.diameter), depth, 0));
    else
      body.push(
        `translate([0, 0, ${fmt(-depth)}]) cylinder(d = ${fmt(s.diameter)}, h = ${fmt(depth + OVERSHOOT_MM)});`,
      );
    if (s.head === "counterbore" && s.headDiameter > 0 && s.headDepth > 0) {
      if (teardrop) body.push(...prism(teardrop2d(s.headDiameter), s.headDepth, 0));
      else
        body.push(
          `translate([0, 0, ${fmt(-s.headDepth)}]) cylinder(d = ${fmt(s.headDiameter)}, h = ${fmt(s.headDepth + OVERSHOOT_MM)});`,
        );
    } else if (s.head === "hex" && s.headDiameter > 0 && s.headDepth > 0) {
      body.push(
        `translate([0, 0, ${fmt(-s.headDepth)}]) ${teardrop ? "rotate([0, 0, 90]) " : ""}cylinder(d = ${fmt(s.headDiameter)}, h = ${fmt(s.headDepth + OVERSHOOT_MM)}, $fn = 6);`,
      );
    } else if (s.head === "countersink" && s.headDiameter > s.diameter) {
      const cone = countersinkConeHeight(s);
      body.push(
        `translate([0, 0, ${fmt(-s.headDepth - cone)}]) cylinder(d1 = ${fmt(s.diameter)}, d2 = ${fmt(s.headDiameter)}, h = ${fmt(cone)});`,
      );
      body.push(
        `translate([0, 0, ${fmt(-s.headDepth)}]) cylinder(d = ${fmt(s.headDiameter)}, h = ${fmt(s.headDepth + OVERSHOOT_MM)});`,
      );
    }
    m = teardrop ? uprightFrameMatrix(hole) : frameMatrix(hole.point, hole.normal);
  }
  return [`multmatrix(${m}) {`, ...body.map((l) => `    ${l}`), "}"];
}

// A 2D outline (an OpenSCAD statement) cut `depth` down from the
// surface and OVERSHOOT_MM above it — and with `chamfer`, a 45° lead-in:
// the hull of the outline at z = -chamfer and the outline grown by
// chamfer at the surface. The outlines here are all convex, so the hull
// is the bevel.
function prism(outline, depth, chamfer) {
  const lines = [
    `translate([0, 0, ${fmt(-depth)}]) linear_extrude(height = ${fmt(depth + OVERSHOOT_MM)}) ${outline}`,
  ];
  if (chamfer > 0) {
    const c = Math.min(chamfer, depth);
    lines.push(
      `hull() { translate([0, 0, ${fmt(-c)}]) linear_extrude(height = 0.01) ${outline} linear_extrude(height = ${fmt(OVERSHOOT_MM)}) offset(r = ${fmt(c)}) ${outline} }`,
    );
  }
  return lines;
}

// A circle of diameter d with a 45° point on +Y (lib/exsocket.scad's
// ex_teardrop(), restated: a generated file only `use`s that library
// when a socket is on the model).
function teardrop2d(d) {
  const r = d / 2;
  const a = fmt(r * Math.SQRT2);
  const b = fmt(r / Math.SQRT2);
  return `hull() { circle(d = ${fmt(d)}); polygon([[0, ${a}], [-${b}, ${b}], [${b}, ${b}]]); }`;
}

// How wide a box of `extents` is along unit direction `n` — the most any
// line in that direction can run inside it (each axis bounds the run to
// extents[i] / |n[i]|, and this sum is at least the smallest of those).
function widthAlong(n, extents) {
  return Math.abs(n[0]) * extents[0] + Math.abs(n[1]) * extents[1] + Math.abs(n[2]) * extents[2];
}

// Height of a countersink's cone: from the shank diameter out to the
// head diameter at the included angle.
export function countersinkConeHeight(spec) {
  const halfAngle = (spec.sinkAngle / 2) * (Math.PI / 180);
  return (spec.headDiameter - spec.diameter) / 2 / Math.tan(halfAngle);
}

// An orthonormal frame with +Z along `normal`, as an OpenSCAD 4x4
// matrix literal (columns u, v, n, point).
export function frameMatrix(point, normal) {
  const { u, v, n } = planeBasis(normal);
  return matrixLiteral(u, v, n, point);
}

function slotFrameMatrix(hole) {
  const { ex, ey, n } = slotFrame(hole.point, hole.normal, hole.spec.spin);
  return matrixLiteral(ex, ey, n, hole.point);
}

// The frame of a hole with no direction of its own whose +Y has to be
// the face's up anyway: a teardrop's.
function uprightFrameMatrix(hole) {
  const { ex, ey, n } = slotFrame(hole.point, hole.normal, 0);
  return matrixLiteral(ex, ey, n, hole.point);
}

function matrixLiteral(x, y, z, point) {
  const row = (i) => `[${fmt(x[i])}, ${fmt(y[i])}, ${fmt(z[i])}, ${fmt(point[i])}]`;
  return `[${row(0)}, ${row(1)}, ${row(2)}, [0, 0, 0, 1]]`;
}

// u, v, n for a plane with outward normal `normal` — the same choice of
// in-plane axes faceCluster.js makes, so a face's 2D frame is the same
// wherever it is computed.
export function planeBasis(normal) {
  const n = unit(normal);
  const arbitrary = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = unit(cross(arbitrary, n));
  const v = unit(cross(n, u));
  return { u, v, n };
}

// A slot's frame on its face: ez is the outward normal, ey — the slot's
// own +Y, the way the head travels to seat, "up" on the wall — is the
// face's "up" turned by `spin` degrees (counter-clockwise, seen from
// outside the face), and ex completes a right-handed frame. The face's
// up is world up wherever that means something: +Z projected onto the
// face, so a slot on any wall-like face — a box's side, whichever way
// it faces — points straight up, the way it hangs. A face too close to
// level for that (its normal within 30° of ±Z: a plate lying on the
// bed) uses +Y instead, so the slot runs along the plate's Y, which is
// up once the plate is on the wall; failing both, +X.
export function slotFrame(point, normal, spin = 0) {
  const n = unit(normal);
  let up = null;
  for (const candidate of [
    [0, 0, 1],
    [0, 1, 0],
    [1, 0, 0],
  ]) {
    const along = dot(candidate, n);
    const inPlane = [candidate[0] - along * n[0], candidate[1] - along * n[1], candidate[2] - along * n[2]];
    if (Math.hypot(...inPlane) > 0.5) {
      up = unit(inPlane);
      break;
    }
  }
  const ex0 = unit(cross(up, n));
  const a = ((Number(spin) || 0) * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const ex = ex0.map((_, i) => c * ex0[i] + s * up[i]);
  const ey = ex0.map((_, i) => -s * ex0[i] + c * up[i]);
  return { ex, ey, n };
}

// A slot's outline on its face, as line segments in the model's
// coordinates, for the viewer: the channel and pocket (or round end),
// the entry (dashed), and an arrow the way the head travels to seat. A
// thread's is its bore, with the arrow the way a screwed-in head's +Y
// points. A rectangle's, and a 2020 socket's, is just its outline — the
// shape already shows which way it is turned.
export function slotOutline(hole) {
  const s = hole.spec;
  if (!hasDirection(s)) return [];
  const { ex, ey } = slotFrame(hole.point, hole.normal, s.spin);
  const to3 = ([x, y]) => [
    hole.point[0] + ex[0] * x + ey[0] * y,
    hole.point[1] + ex[1] * x + ey[1] * y,
    hole.point[2] + ex[2] * x + ey[2] * y,
  ];
  const segments = [];
  const loop = (points, dashed = false) => {
    for (let i = 0; i < points.length; i++) {
      segments.push({ a: to3(points[i]), b: to3(points[(i + 1) % points.length]), dashed });
    }
  };
  const polyline = (points, dashed = false) => {
    for (let i = 0; i + 1 < points.length; i++)
      segments.push({ a: to3(points[i]), b: to3(points[i + 1]), dashed });
  };
  const arc = (cx, cy, r, from, to, steps = 24) => {
    const out = [];
    for (let i = 0; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      out.push([cx + r * Math.cos(t), cy + r * Math.sin(t)]);
    }
    return out;
  };
  if (s.kind === "rectangle") {
    const r = effectiveCornerRadius(s);
    const a = s.width / 2 - r;
    const b = s.height / 2 - r;
    if (r > 0) {
      loop([
        ...arc(a, b, r, 0, Math.PI / 2, 8),
        ...arc(-a, b, r, Math.PI / 2, Math.PI, 8),
        ...arc(-a, -b, r, Math.PI, (3 * Math.PI) / 2, 8),
        ...arc(a, -b, r, (3 * Math.PI) / 2, 2 * Math.PI, 8),
      ]);
    } else
      loop([
        [-a, -b],
        [a, -b],
        [a, b],
        [-a, b],
      ]);
    return segments;
  }
  if (s.kind === "slice") {
    // The line the plane makes on the face (it runs on to the face's
    // edges; this much of it marks where), dashed on to either side, and
    // an arrow into the side that goes.
    const k = SLICE_MARK;
    polyline([
      [-k.line, 0],
      [k.line, 0],
    ]);
    for (const side of [-1, 1])
      polyline(
        [
          [side * k.line, 0],
          [side * (k.line + k.run), 0],
        ],
        true,
      );
    polyline([
      [0, 0],
      [0, k.arrow],
    ]);
    polyline([
      [-1.8, k.arrow - 1.8],
      [0, k.arrow],
      [1.8, k.arrow - 1.8],
    ]);
    return segments;
  }
  if (s.kind === "octagon") {
    const r = s.acrossFlats / 2 / Math.cos(Math.PI / 8);
    loop(
      Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4 - Math.PI / 8;
        return [r * Math.cos(a), r * Math.sin(a)];
      }),
    );
    return segments;
  }
  if (s.kind === "klippt") {
    // The channel, the room past its far end, and the pocket or the
    // run-out (dashed: where the base comes from), then the arrow.
    const k = KLIPPT;
    const p = k.pocket / 2;
    // The clearance moves each side out.
    const left = k.left - s.clearance;
    const right = k.right + s.clearance;
    loop([
      [left, -k.half],
      [right, -k.half],
      [right, k.half],
      [p, k.half],
      [p, p],
      [-p, p],
      [-p, k.half],
      [left, k.half],
    ]);
    if (s.pocket)
      loop(
        [
          [-p, -k.half - k.pocket],
          [p, -k.half - k.pocket],
          [p, -k.half],
          [-p, -k.half],
        ],
        true,
      );
    else
      loop(
        [
          [-k.gap / 2, -k.half - s.runout],
          [k.gap / 2, -k.half - s.runout],
          [k.gap / 2, -k.half],
          [-k.gap / 2, -k.half],
        ],
        true,
      );
    polyline([
      [0, -3],
      [0, 5],
    ]);
    polyline([
      [-1.8, 3.2],
      [0, 5],
      [1.8, 3.2],
    ]);
    return segments;
  }
  if (s.kind === "deckmate") {
    // The Innie's rounded square, with a notch out of either side for
    // the ends of the Outie's rail, then the arrow the way it seats.
    const d = DECKMATE;
    const a = d.half - d.radius;
    const points = [];
    for (const [cx, cy, from] of [
      [a, a, 0],
      [-a, a, 0.5],
      [-a, -a, 1],
      [a, -a, 1.5],
    ])
      points.push(...arc(cx, cy, d.radius, from * Math.PI, (from + 0.5) * Math.PI, 8));
    // Into the +X side's straight run, before the first corner: the
    // notch, then the -X one in its place halfway round.
    const notch = (sx) =>
      sx > 0
        ? [
            [d.half, -d.notchHalf],
            [d.notchOut, -d.notchHalf],
            [d.notchOut, d.notchHalf],
            [d.half, d.notchHalf],
          ]
        : [
            [-d.half, d.notchHalf],
            [-d.notchOut, d.notchHalf],
            [-d.notchOut, -d.notchHalf],
            [-d.half, -d.notchHalf],
          ];
    const half = points.length / 2;
    loop([...notch(1), ...points.slice(0, half), ...notch(-1), ...points.slice(half)]);
    polyline([
      [0, -3],
      [0, 5],
    ]);
    polyline([
      [-1.8, 3.2],
      [0, 5],
      [1.8, 3.2],
    ]);
    return segments;
  }
  if (s.kind === "magsafe") {
    // The pocket's rim, broken where the cable channel leaves it, the
    // channel out to its end, and the arrow the way it runs.
    const r = s.diameter / 2;
    if (!magSafeChannel(s)) loop(arc(0, 0, r, 0, 2 * Math.PI, 64).slice(0, -1));
    else {
      const w = Math.min(s.cable / 2, r);
      const gap = Math.asin(w / r);
      const end = r + s.cableLength;
      // The arc runs from the channel's left side at the rim, round, to
      // its right side; the loop closes back down the left.
      loop([...arc(0, 0, r, Math.PI / 2 + gap, (5 * Math.PI) / 2 - gap, 64), [w, end], [-w, end]]);
    }
    polyline([
      [0, -3],
      [0, 5],
    ]);
    polyline([
      [-1.8, 3.2],
      [0, 5],
      [1.8, 3.2],
    ]);
    return segments;
  }
  if (s.kind === "extrusion") {
    // The square, notched by each key: round the four sides, a notch
    // in the middle of each.
    const h = EXTRUSION.profile / 2 + s.clearance;
    const k = s.keys ? EXTRUSION.slotOpen / 2 - s.clearance : 0;
    const inner = EXTRUSION.profile / 2 - EXTRUSION.keyReach;
    const side = [];
    for (let q = 0; q < 4; q++) {
      const turn = ([x, y]) =>
        [
          [x, y],
          [-y, x],
          [-x, -y],
          [y, -x],
        ][q];
      const points = s.keys
        ? [
            [h, -h],
            [h, -k],
            [inner, -k],
            [inner, k],
            [h, k],
          ]
        : [[h, -h]];
      side.push(...points.map(turn));
    }
    loop(side);
    if (hasBolt(s)) loop(arc(0, 0, EXTRUSION.boltDiameter / 2, 0, 2 * Math.PI, 24).slice(0, -1), true);
    return segments;
  }
  if (s.kind === "thread") {
    loop(arc(0, 0, (threadOf(s).diameter + s.clearance) / 2, 0, 2 * Math.PI, 48).slice(0, -1));
  } else if (s.kind === "openconnect") {
    const f = OPENCONNECT_FOOTPRINT;
    loop([
      [-f.halfWidth, f.bottom],
      [f.halfWidth, f.bottom],
      [f.halfWidth, f.top - f.chamfer],
      [f.halfWidth - f.chamfer, f.top],
      [-(f.halfWidth - f.chamfer), f.top],
      [-f.halfWidth, f.top - f.chamfer],
    ]);
    const e = f.entry;
    loop(
      [
        [e.left, e.bottom],
        [e.right, e.bottom],
        [e.right, e.top],
        [e.left, e.top],
      ],
      true,
    );
  } else {
    const f = MULTICONNECT_FOOTPRINT;
    const r = f.radius + s.clearance;
    // Round end over the top, straight down both sides, round the entry.
    polyline([[r, -s.length], [r, 0], ...arc(0, 0, r, 0, Math.PI), [-r, 0], [-r, -s.length]]);
    if (s.onRamp) {
      // Every RAMP_SPACING_MM down the channel too, as mc_slot() cuts them.
      const ys = s.rampEvery
        ? Array.from(
            { length: Math.ceil(s.length / RAMP_SPACING_MM - 1e-6) - 1 },
            (_, i) => (i + 1) * RAMP_SPACING_MM,
          )
        : [];
      for (const y of [...ys, s.length]) loop(arc(0, -y, f.onRamp + s.clearance, 0, 2 * Math.PI, 36), true);
    } else
      polyline([
        [-r, -s.length],
        [r, -s.length],
      ]);
  }
  // The arrow: from the slot's origin toward +Y.
  polyline([
    [0, -3],
    [0, 5],
  ]);
  polyline([
    [-1.8, 3.2],
    [0, 5],
    [1.8, 3.2],
  ]);
  return segments;
}

export function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

export function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function unit(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

// Numbers in the generated source: four decimals, trailing zeros
// dropped, -0 normalised — scadLiteral() for anything else.
export function fmt(n) {
  const rounded = Math.round(Number(n) * 1e4) / 1e4;
  return scadLiteral(rounded === 0 ? 0 : rounded);
}
