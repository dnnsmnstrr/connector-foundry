// Saddle rail clamp: one half of a two-piece clamp across a saddle's two
// rails (Ø7, 44mm apart), closed by one M5 screw between them, for a
// light, a bag or a camera mount behind the seatpost. Print it twice:
// once as it is, the half that carries a part, and once with cap on,
// the half the screw goes in through. Functional face is BOTTOM, the
// grooves that sit on the rails; "mount" is on TOP, where the part goes
// (on the cap, the face the screw's head sits on). "bot" is the
// grooves' face.
//
// The rails run along y. Each half has half of both rails' grooves in
// its bottom, FIT_CLEARANCE wider a side (rails are painted), stopping
// BIKE_CLAMP_GAP / 2 short of their middle. In this half the screw turns
// in a nut pushed into a pocket from the -y side, and its hole stops
// short of the top, so the mount face is whole; the cap's hole goes
// through.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/bike.scad>

module saddle_rail_clamp(length = 24, thickness = 12, margin = 5, cap = false,
                         anchor = BOTTOM, spin = 0, orient = UP) {
    assert(length >= 12, "length must be at least 12, for the nut's pocket");
    assert(margin >= 2, "margin must be at least 2");
    assert(thickness >= (cap ? SADDLE_RAIL_D / 2 + 2 : BIKE_NUT_Z + 7),
           str("thickness must be at least ", cap ? SADDLE_RAIL_D / 2 + 2 : BIKE_NUT_Z + 7));
    size = [SADDLE_RAIL_SPACING + SADDLE_RAIL_D + 2 * margin, length, thickness];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            translate([-size.x / 2, -size.y / 2, 0]) cube(size);
            for (x = [-1, 1] * SADDLE_RAIL_SPACING / 2)
                translate([x, 0, -BIKE_CLAMP_GAP / 2]) rotate([90, 0, 0])
                    cylinder(d = SADDLE_RAIL_D + 2 * FIT_CLEARANCE, h = length + 2, center = true, $fn = 48);
            // Turned a quarter, so the nut's pocket opens on -y.
            rotate(90) bike_clamp_screw(cap ? thickness : thickness - 2, length / 2, nut = !cap);
        }
        children();
    }
}
