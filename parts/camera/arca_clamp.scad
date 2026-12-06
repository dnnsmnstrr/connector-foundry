// Arca-style clamp: the receiver an Arca-Swiss-style plate
// (parts/camera/arca_plate.scad, or a bought one) slides into, locked by
// one screw. Functional face is BOTTOM, the channel's opening, the side
// the camera is on; "mount" is on TOP, the clamp's back, which goes on
// whatever carries it. "bot" is the opening's face.
//
// The channel is the plate's dovetail (lib/camera.scad), FIT_CLEARANCE
// wider a side, run along y and open at both ends: the plate goes in
// from an end. An M5 screw through the +x wall, turning in a nut dropped
// into the pocket beside the channel, pushes the plate's edge across;
// the far jaw's 45° flank then draws the plate down onto the channel's
// floor. Real clamps close a whole jaw instead: this is the version with
// no moving part.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/camera.scad>

module arca_clamp(length = 40, wall = 10, floor = 6, anchor = BOTTOM, spin = 0, orient = UP) {
    assert(length >= 15, "length must be at least 15");
    assert(wall >= 8, "wall must be at least 8, for the nut's pocket");
    assert(floor >= 5, "floor must be at least 5, over the nut's pocket");
    x0 = ARCA_WIDTH / 2 + FIT_CLEARANCE;   // the channel at its floor, where the plate is widest
    x1 = x0 - ARCA_FLANK_H;                // and at the opening, under the jaws
    depth = ARCA_FLANK_H + ARCA_EDGE_H;
    size = [2 * (x0 + wall), length, depth + floor];
    // The screw meets the middle of the plate's square edge.
    screw_z = ARCA_FLANK_H + ARCA_EDGE_H / 2;

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            translate([-size.x / 2, -size.y / 2, 0]) cube(size);
            rotate([90, 0, 0]) linear_extrude(length + 2, center = true)
                polygon([[-x1, -1], [x1, -1], [x1, 0], [x0, ARCA_FLANK_H], [x0, depth],
                         [-x0, depth], [-x0, ARCA_FLANK_H], [-x1, 0]]);
            translate([x0, 0, screw_z]) camera_clamp_screw(wall, screw_z);
        }
        children();
    }
}
