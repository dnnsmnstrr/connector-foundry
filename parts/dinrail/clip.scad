// DIN rail clip: snaps onto a 35mm top-hat rail (EN 60715 TS 35: 35mm
// across its two flanges, each 1mm thick), so anything fused onto it
// sits on the rail beside the breakers and terminals. Functional face is
// BOTTOM, the side the rail goes in; "mount" is on TOP, the clip's
// front. "bot" is the rail side.
//
// The rail runs along x, and the clip is one profile run along it for
// `width`. On +y a fixed hook goes over the rail's upper flange. On -y a
// latch does the same with a shorter, ramped lip on an arm that bends:
// the arm is the clip's lower wall, cut free of the body by a slit that
// runs up into it, DIN_ARM_SKIN short of the front. Hook the top on,
// press the bottom home and the latch snaps under the lower flange.
//
// The arm is DIN_ARM_T thick and as long as the hook is deep plus the
// slit: 10.5mm at the default thickness, which bends it the latch's
// 1.2mm at about 2% strain (3 x deflection x thickness / (2 x length²)).
// A thinner body shortens the arm and strains it more: keep thickness
// at 9 or over in PLA. The latch is that long because the clip hangs
// from the fixed hook, which takes up all the room across the rail on
// the latch's side: 0.3mm of it never engages.
//
// It renders rail side down, the pose the slot convention asks for.
// Print it on its side, the profile on the bed (see the catalogue's
// print_note).
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/constants.scad>

DIN_RAIL_W    = 35;
DIN_FLANGE_T  = 1;
DIN_HOOK_LIP  = 2.5;   // how far the fixed hook reaches under the upper flange
DIN_HOOK_WALL = 2.5;
DIN_LIP_T     = 1.8;   // the lips' thickness behind the flange
DIN_LATCH     = 1.2;   // how far the latch reaches under the lower flange
DIN_ARM_T     = 1.2;
DIN_ARM_SKIN  = 1.5;   // the body left in front of the slit
DIN_SLIT      = 1;

module din_rail_clip(width = 20, thickness = 9, anchor = BOTTOM, spin = 0, orient = UP) {
    assert(width >= 5, "width must be at least 5");
    assert(thickness >= 5, "thickness must be at least 5, for the latch's arm");
    a = DIN_RAIL_W / 2 + FIT_CLEARANCE;                          // half the room between the walls
    seat = DIN_LIP_T + DIN_FLANGE_T + FIT_CLEARANCE;             // the rail's front face, above the bottom
    y0 = -a - DIN_ARM_T;
    y1 = a + DIN_HOOK_WALL;
    size = [width, y1 - y0, seat + thickness];
    slit_top = size.z - DIN_ARM_SKIN;

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        // The profile, y across the rail and z up from the bottom, run
        // along x; moved so the body, not the rail, is centred.
        translate([0, -(y0 + y1) / 2, -size.z / 2]) rotate([90, 0, 90]) linear_extrude(width, center = true) {
            difference() {
                translate([y0, 0]) square([y1 - y0, size.z]);
                // The rail's room, and the slit that frees the arm.
                translate([-a, -1]) square([2 * a, seat + 1]);
                translate([-a, 0]) square([DIN_SLIT, slit_top - DIN_SLIT / 2]);
                translate([-a + DIN_SLIT / 2, slit_top - DIN_SLIT / 2]) circle(d = DIN_SLIT, $fn = 24);
            }
            // The fixed hook's lip, and the latch's, ramped on the side
            // the rail arrives from.
            translate([a - DIN_HOOK_LIP, 0]) square([DIN_HOOK_LIP + 0.01, DIN_LIP_T]);
            polygon([[-a - 0.01, 0], [-a + 0.3, 0], [-a + DIN_LATCH, DIN_LATCH - 0.3],
                     [-a + DIN_LATCH, DIN_LIP_T], [-a - 0.01, DIN_LIP_T]]);
        }
        children();
    }
}
