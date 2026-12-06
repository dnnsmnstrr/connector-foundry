// Camera mounting: the tripod screw threads and the Arca-Swiss-style
// dovetail. Used by parts/camera/*.scad; the Holes tab's tripod nut traps
// (web/src/lib/screwPresets.js) use the nut numbers below.
//
// Tripod threads are UNC (ISO 1222): 1/4"-20 on cameras and small gear,
// 3/8"-16 on tripod heads and heavier gear. The thread itself is BOSL2's
// threaded_rod() (vendor/BOSL2, MIT), which follows the UTS profile; what
// is here is only the sizes. The nuts are ASME B18.2.2 hex nuts.
//
// The Arca-Swiss-style dovetail is no published standard, and makers
// differ by tenths of a millimetre. The numbers are Wimberley's figure of
// the geometry (tripodhead.com, "The Arca-Swiss Style Quick-Release
// Geometry"): 45° flanks, 38mm across at the plate's widest real edge,
// 41.9mm where the flanks would meet the clamp face if they ran on to a
// sharp corner. The plate is widest at the clamp; the flanks lean in
// above it and the clamp's jaws close over them. How far the flanks run
// up is not given; ARCA_FLANK_H is a few millimetres of jaw to grip, as
// common plates have.

include <constants.scad>

INCH = 25.4;

// [major diameter, pitch, hex nut across flats, nut thickness], mm.
TRIPOD_1_4 = [INCH / 4, INCH / 20, INCH * 7 / 16, INCH * 7 / 32];
TRIPOD_3_8 = [INCH * 3 / 8, INCH / 16, INCH * 9 / 16, INCH * 21 / 64];
function tripod_thread(size) =
    assert(size == "1/4" || size == "3/8", "size must be \"1/4\" or \"3/8\"")
    size == "1/4" ? TRIPOD_1_4 : TRIPOD_3_8;

ARCA_WIDTH       = 38;    // the plate's widest real edge, at the clamp face
ARCA_SHARP_WIDTH = 41.9;  // where the 45° flanks meet the clamp face
// The flanks start this far above the clamp face: where a 45° line from
// the sharp width reaches the real one.
ARCA_EDGE_H      = (ARCA_SHARP_WIDTH - ARCA_WIDTH) / 2;
ARCA_FLANK_H     = 4;     // how far the flanks run up, from ARCA_EDGE_H

// The dovetail's cross-section: x across, y up from the clamp face, for
// a plate `t` thick, each side brought in by `clearance`. Above the flanks
// the plate carries on at their top width.
function arca_profile(t, clearance = 0) =
    let (
        x0 = ARCA_WIDTH / 2 - clearance,
        top = ARCA_EDGE_H + min(ARCA_FLANK_H, t - ARCA_EDGE_H),
        x1 = x0 - (top - ARCA_EDGE_H)
    )
    [[-x0, 0], [x0, 0], [x0, ARCA_EDGE_H], [x1, top], [x1, t], [-x1, t], [-x1, top], [-x0, ARCA_EDGE_H]];

// The accessory shoe (cold shoe) on top of a camera, ISO 518: a channel
// 18.6mm wide (+0.2) and 2mm high (+0.15) under two lips 12.5mm apart
// (+0.4), 16mm long (+3, -2). The standard gives the shoe; a foot is
// whatever slides into it, and most are 18mm long. The lips' thickness
// and the shoe's outside are not standardised: COLD_SHOE_LIP is this
// repo's choice for a printed lip, and COLD_SHOE_NECK_H clears the lips
// of metal shoes (about 1.5mm) with room to spare.
COLD_SHOE_W      = 18.6;
COLD_SHOE_GAP    = 12.5;
COLD_SHOE_H      = 2;
COLD_SHOE_LIP    = 1.5;
COLD_SHOE_NECK_H = 2;

// The 5/8" stud on top of a light stand (the "baby pin"), and the waist
// a receiver's lock screw drops into so a loose fitting cannot lift off.
// Only the diameter is common to every maker; the waist's place and size
// are measured from none of them, a starting point (see the catalogue).
SPIGOT_D        = INCH * 5 / 8;
SPIGOT_WAIST_D  = 12.5;
SPIGOT_WAIST_Z  = [8, 18];   // from the pin's tip, chamfers included

// A ball joint's socket (parts/camera/ball_socket.scad) and the collar
// that closes it (ball_collar.scad) share a thread: 3mm pitch, its root
// the outside of the socket's fingers, BALL_SOCKET_WALL round the ball.
// 1.0825 x pitch is twice the depth of BOSL2's ISO thread form.
BALL_SOCKET_WALL  = 3;
BALL_THREAD_PITCH = 3;
BALL_TIP_H        = 2;      // the fingers' 45° tip, which the collar's cone rides
BALL_SOCKET_GRIP  = 0.35;   // the ball's centre sits this share of its radius inside the mouth
function ball_finger_d(diameter) = diameter + 2 * BALL_SOCKET_WALL;
function ball_thread_d(diameter) = ball_finger_d(diameter) + 1.0825 * BALL_THREAD_PITCH;

// The clamp screw the clamps here lock with: an M5 (ISO 273 medium
// clearance hole) turning in a captive DIN 934 hex nut, 8mm across flats
// and 4mm thick, the same screw a GoPro buckle uses.
CLAMP_SCREW_D = 5.5;
CLAMP_NUT_AF  = 8;
CLAMP_NUT_T   = 4;

// The cut for one clamp screw, to subtract: its hole along +x from the
// origin for `l`, and a pocket for the nut centred `nut_at` along it
// (half way if not given), open toward -z for `slot` so the nut drops in
// from that face. The nut's flats are on ±y, which keeps it from
// turning; its corners point along z, so the pocket's closed end is half
// the nut's corner width past the axis.
module camera_clamp_screw(l, slot, nut_at) {
    af = CLAMP_NUT_AF + 2 * FIT_CLEARANCE;
    t = CLAMP_NUT_T + 0.4;
    nx = is_undef(nut_at) ? l / 2 : nut_at;
    translate([-0.01, 0, 0]) rotate([0, 90, 0]) cylinder(d = CLAMP_SCREW_D, h = l + 0.02, $fn = 32);
    translate([nx - t / 2, -af / 2, -slot - 0.01]) cube([t, af, slot + 0.01 + af / 2 / cos(30)]);
}
