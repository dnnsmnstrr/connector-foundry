// Slot convention shared by every part in the catalogue.
//
// - The functional face of a part is its BOTTOM. That is also the print
//   orientation: a part rendered alone lands correctly on the plate.
// - The default mount slot is a named_anchor("mount", ...) on TOP.
// - Parts with more faces declare extra named anchors: "bot", "xpos",
//   "xneg", "ypos", "yneg" (see parts/basics/plate.scad, post.scad).
// - A part with enough surface area to place something off-center
//   additionally declares a *slot grid*: named anchors "mount_<i>_<j>"
//   at a fixed pitch, i/j signed integers centered on the part, so
//   "mount_0_0" always exists and sits at the exact position "mount"
//   does (see grid_mount_anchors() below). The count is never
//   hand-declared — it falls out of the part's own footprint divided by
//   the pitch, so it grows with parameters like gx/gy for free and can't
//   drift out of sync with the geometry. catalogue.yaml's `slots.pitch`
//   restates the same pitch for the web editor, which enumerates slots
//   from a rendered part's own bounding box rather than parsing .scad —
//   tests/test_slots.py renders and probes every declared grid to keep
//   the two in agreement.
// - Attaching through a slot consumes it: once a child is attached via
//   a slot name, that anchor is spent for the resulting compound part.
//   This module system does not enforce that automatically (BOSL2
//   anchors are just points) — it is a modelling convention, kept by
//   the assembly (hand-written or editor-generated) not reusing a name
//   twice, and by the editor tracking occupancy itself.
include <../vendor/BOSL2/std.scad>

// Standard top-mount anchor, at height `h` above the part's local origin
// (which is itself centered per attachable() convention). `xy` moves it
// off the face center for a part whose mating feature isn't centered in
// its own bounding box (the GoPro triple buckle's middle prong, a DeckMate
// screw pattern) — catalogue.yaml's `mount_offset` restates the same
// offset for the web editor, and tests/test_anchors.py holds the two
// together.
function mount_anchor(h, xy = [0, 0]) = named_anchor("mount", [xy.x, xy.y, h], UP, 0);

// The "mount_0_0" a feature-locked grid of `count` ([nx, ny]) lacks when
// it is even on an axis — its indices are then half-integers either side
// of 0 — as a list of one anchor, for a part that wants a slot in its
// middle too (the SOLDR base: a part centred on a 2 x 2 module). Only
// from 2 x 2 up: a row of two has its middle on the seam between them.
// [] when the grid already has a middle slot or is too small.
// catalogue.yaml's `slots.center` declares it for the web editor
// (web/src/lib/slots.js), and tests/test_slots.py holds the two together.
function center_slot_anchor(count, h) =
    count.x >= 2 && count.y >= 2 && (count.x % 2 == 0 || count.y % 2 == 0)
        ? [named_anchor("mount_0_0", [0, 0, h], UP, 0)]
        : [];

// Nearest odd slot count that fits `extent` at `pitch`, so a centered
// grid always has a true center index (0) at every gx/gy — never even,
// never zero.
function slot_count(extent, pitch) = max(1, 2 * floor(extent / pitch / 2) + 1);

// A centered grid of TOP-facing named anchors "mount_<i>_<j>" at `pitch`
// (a scalar for a square pitch, or [px, py]), at height `h`. i, j run
// symmetrically about 0 — callers still add mount_anchor(h) separately
// to keep the literal "mount" name resolvable.
//
// `count` (a scalar or [nx, ny]) is optional: pass it when the slots
// must land on a specific real feature — e.g. openGrid's cells, one
// slot per cell, so count must be exactly [cells_x, cells_y] regardless
// of pitch. Omit it to derive the count from `size`/`pitch` instead
// (nearest-odd, via slot_count()) for a part like Gridfinity's base,
// where the grid is a free subdivision for off-center placement rather
// than tied to a specific feature — that path always lands on an
// integer index (0 at true center); an explicit even count does not
// (index 0.5, -0.5, ... — still a stable, parseable name, just not an
// integer, because an even grid genuinely has no center cell).
function grid_mount_anchors(size, pitch, h, count) =
    let(
        px = is_list(pitch) ? pitch.x : pitch,
        py = is_list(pitch) ? pitch.y : pitch,
        nx = is_undef(count) ? slot_count(size.x, px) : (is_list(count) ? count.x : count),
        ny = is_undef(count) ? slot_count(size.y, py) : (is_list(count) ? count.y : count)
    )
    [
        for (i = [-(nx - 1) / 2 : (nx - 1) / 2])
            for (j = [-(ny - 1) / 2 : (ny - 1) / 2])
                named_anchor(str("mount_", i, "_", j), [i * px, j * py, h], UP, 0)
    ];

// A row of `count` named anchors along one edge of a `size`-sized box,
// for a part whose side faces carry their own holes (see
// parts/bitbeam/plate.scad) — the side-face counterpart to
// grid_mount_anchors()'s top grid. `face` is one of "xpos"/"xneg"/
// "ypos"/"yneg"; the row runs along the OTHER horizontal axis, centered
// at `pitch` spacing, named "<face>_<i>". Anchor direction is that
// face's own outward normal, matching the single box-face anchors
// (parts/basics/plate.scad's "xpos" etc.) so both kinds of anchor on
// the same face agree about which way is out.
function side_row_anchors(face, size, pitch, count) =
    [
        for (i = [-(count - 1) / 2 : (count - 1) / 2])
            named_anchor(str(face, "_", i),
                side_face_point(face, size, i * pitch), side_face_dir(face), 0)
    ];

// A side face's outward normal, and the point `along` mm from its middle
// along its row (the OTHER horizontal axis), at mid-height.
function side_face_dir(face) =
    face == "xpos" ? RIGHT : face == "xneg" ? LEFT
    : face == "ypos" ? BACK  : FRONT;
function side_face_point(face, size, along) =
    (face == "xpos" || face == "xneg")
        ? [(face == "xpos" ? 1 : -1) * size.x / 2, along, 0]
        : [along, (face == "ypos" ? 1 : -1) * size.y / 2, 0];

// The one slot a side face offers the Bench: an anchor named after the
// face itself ("xpos"), on the middle hole of that face's row of `count`
// — so two parts mated side to side through theirs sit hole on hole,
// whatever their lengths. An even row has no middle hole; the slot then
// takes the one just below the middle (index -0.5), the same choice on
// every part, so two even parts still end flush. Not the face's exact
// center, which is what basics/plate's "xpos" is: on an even row that
// lies between two holes. catalogue.yaml's `side_slots` restates this
// for the web editor (slots.js's sideSlotIndex()).
function side_slot_index(count) = count % 2 == 0 ? -0.5 : 0;
function side_slot_anchor(face, size, pitch, count) =
    named_anchor(face,
        side_face_point(face, size, side_slot_index(count) * pitch), side_face_dir(face), 0);
