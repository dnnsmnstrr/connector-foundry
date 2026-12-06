// Spigot receiver: the socket that goes over a light stand's 5/8" stud
// (the "baby pin"), or over parts/camera/spigot.scad, locked by one
// screw. Functional face is BOTTOM, the bore's mouth; "mount" is on TOP,
// the closed end, where the part it carries goes. "bot" is the mouth.
// Prints as it stands, mouth on the bed.
//
// The bore is the pin's 5/8" and 0.4mm more (bought pins run up to
// 16mm), FIT_CLEARANCE wider a side again, `depth` deep. An M5 screw
// through the +x wall, turning in a nut pushed into the pocket from the
// +y side, lands in the pin's waist when the pin is in to the bore's
// end.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/camera.scad>

module spigot_receiver(depth = 32, wall = 8, top = 4, anchor = BOTTOM, spin = 0, orient = UP) {
    waist_z = (SPIGOT_WAIST_Z[0] + SPIGOT_WAIST_Z[1]) / 2;   // from the pin's tip
    assert(depth >= waist_z + 6, str("depth must be at least ", waist_z + 6));
    assert(wall >= 8, "wall must be at least 8, for the nut's pocket");
    assert(top >= 1, "top must be at least 1");
    bore_d = SPIGOT_D + 0.4 + 2 * FIT_CLEARANCE;
    w = bore_d + 2 * wall;
    size = [w, w, depth + top];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            translate([-w / 2, -w / 2, 0]) cube(size);
            translate([0, 0, -0.01]) cylinder(d = bore_d, h = depth + 0.01, $fn = 96);
            // A 1mm lead-in at the mouth.
            translate([0, 0, -0.01]) cylinder(d1 = bore_d + 2, d2 = bore_d, h = 1, $fn = 96);
            // The screw, from 1mm inside the bore out through the wall; its
            // nut pocket turned to open on the +y side.
            translate([bore_d / 2 - 1, 0, depth - waist_z]) rotate([90, 0, 0])
                camera_clamp_screw(wall + 1, w / 2, 1 + wall / 2);
        }
        children();
    }
}
