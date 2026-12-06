// Bottle boss plate: a bar that bolts onto a frame's bottle cage bosses
// (two M5 threads 64mm apart), so anything fused onto it rides where a
// bottle cage would. Functional face is BOTTOM, the side against the
// frame, which is also the print orientation; "mount" is on TOP, between
// the screws. "bot" is the frame side.
//
// The two holes are slots, `adjust` long, so the plate slides along the
// frame as a cage does; each is counterbored from the top for a
// socket-head M5, which leaves the top flush for whatever sits over it.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/bike.scad>

module bottle_boss_plate(length = 84, width = 18, thickness = 8, adjust = 4,
                         anchor = BOTTOM, spin = 0, orient = UP) {
    assert(adjust >= 0, "adjust must not be negative");
    assert(length >= BOTTLE_BOSS_SPACING + adjust + BIKE_SCREW_HEAD_D + 4,
           str("length must be at least ", BOTTLE_BOSS_SPACING + adjust + BIKE_SCREW_HEAD_D + 4));
    assert(width >= BIKE_SCREW_HEAD_D + 4, str("width must be at least ", BIKE_SCREW_HEAD_D + 4));
    assert(thickness >= BIKE_SCREW_HEAD_H + 2, str("thickness must be at least ", BIKE_SCREW_HEAD_H + 2));
    size = [width, length, thickness];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            translate([-size.x / 2, -size.y / 2, 0]) cube(size);
            for (y = [-1, 1] * BOTTLE_BOSS_SPACING / 2)
                // The screw's slot right through, and its head's from the top.
                for (cut = [[CLAMP_SCREW_D, -1, thickness + 2],
                            [BIKE_SCREW_HEAD_D, thickness - BIKE_SCREW_HEAD_H, BIKE_SCREW_HEAD_H + 1]])
                    translate([0, y, cut[1]]) linear_extrude(cut[2])
                        hull() for (dy = [-1, 1] * adjust / 2) translate([0, dy]) circle(d = cut[0], $fn = 48);
        }
        children();
    }
}
