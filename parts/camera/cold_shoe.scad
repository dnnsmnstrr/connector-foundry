// Cold shoe: the accessory shoe a camera has on top (ISO 518), to put
// one on a cage, a handle or a bracket. A flash, a microphone, a light
// or parts/camera/cold_shoe_foot.scad slides into it. Functional face is
// BOTTOM, the side the lips are on; "mount" is on TOP, the shoe's back,
// which goes against whatever carries it. "bot" is the lips' face.
//
// The channel is the standard's, FIT_CLEARANCE wider a side and higher,
// and runs along y. With stop on, the far end (+y) is closed, as on a
// camera, so a foot goes in from the front and stops; off, it is open at
// both ends.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/camera.scad>

module cold_shoe(length = 18, wall = 2, floor = 2, stop = true,
                 anchor = BOTTOM, spin = 0, orient = UP) {
    assert(length >= 8, "length must be at least 8");
    assert(wall >= 1, "wall must be at least 1");
    assert(floor >= 1, "floor must be at least 1");
    slot_w = COLD_SHOE_W + 2 * FIT_CLEARANCE;
    gap = COLD_SHOE_GAP + 2 * FIT_CLEARANCE;
    slot_h = COLD_SHOE_H + FIT_CLEARANCE;
    size = [slot_w + 2 * wall, length + (stop ? wall : 0), COLD_SHOE_LIP + slot_h + floor];
    // The channel's length: out through the front, and through the back
    // too unless the stop closes it.
    run = length + 1 + (stop ? 0 : 1);

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            translate([-size.x / 2, -size.y / 2, 0]) cube(size);
            translate([0, -size.y / 2 - 1, 0]) {
                translate([-gap / 2, 0, -1]) cube([gap, run, COLD_SHOE_LIP + 1.01]);
                translate([-slot_w / 2, 0, COLD_SHOE_LIP]) cube([slot_w, run, slot_h]);
            }
        }
        children();
    }
}
