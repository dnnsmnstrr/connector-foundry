// Rod clamp: a block that pinches onto a camera rig's rod, or onto a
// pair of them. Rigs use Ø15 rods 60mm apart (the "lightweight support"
// spacing); Ø19 is the studio size. Functional face is BOTTOM, the side
// the slits and the nuts' pockets open on; "mount" is on TOP, where the
// part the clamp carries goes. "bot" is the bottom face.
//
// Each rod runs along y through its bore, FIT_CLEARANCE wider a side. A
// slit runs from the bore down through the bottom, and an M5 screw
// crosses it under the rod, its head on the block's outer side and its
// nut in a pocket open at the bottom: tightening it closes the slit and
// the bore on the rod. With two rods the screws go in from the two
// outer sides.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/camera.scad>

ROD_CLAMP_SLIT    = 1.5;
ROD_CLAMP_SCREW_Z = 5.5;   // the screw's axis above the bottom: its hole, and 2.75mm under it
ROD_CLAMP_NUT_X   = 5.2;   // the nut's middle, this far past the slit
ROD_CLAMP_REACH   = 12;    // a blind screw hole ends this far past the slit

module rod_clamp(rod_d = 15, rods = 1, spacing = 60, length = 20, wall = 5,
                 anchor = BOTTOM, spin = 0, orient = UP) {
    assert(rods == 1 || rods == 2, "rods must be 1 or 2");
    assert(rod_d >= 6, "rod_d must be at least 6");
    assert(length >= 12, "length must be at least 12, for the nut's pocket");
    assert(wall >= 3, "wall must be at least 3");
    side = rod_d / 2 + wall;   // from a rod's axis to the block's outer side
    assert(side >= 10, "rod_d / 2 + wall must be at least 10, for the nut's pocket");
    assert(rods == 1 || spacing >= 2 * (ROD_CLAMP_REACH + 2), "spacing leaves no room between the screws");
    // The bore's floor is 2mm above the screw's hole.
    axis_z = ROD_CLAMP_SCREW_Z + CLAMP_SCREW_D / 2 + 2 + rod_d / 2;
    size = [(rods - 1) * spacing + 2 * side, length, axis_z + side];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            translate([-size.x / 2, -size.y / 2, 0]) cube(size);
            for (i = [0 : rods - 1])
                translate([(i - (rods - 1) / 2) * spacing, 0, 0]) scale([i == 1 ? -1 : 1, 1, 1]) {
                    translate([0, 0, axis_z]) rotate([90, 0, 0])
                        cylinder(d = rod_d + 2 * FIT_CLEARANCE, h = length + 2, center = true, $fn = 64);
                    translate([-ROD_CLAMP_SLIT / 2, -length / 2 - 1, -1])
                        cube([ROD_CLAMP_SLIT, length + 2, axis_z + 1]);
                    // One rod: the hole goes through. Two: it stops in the
                    // web between them.
                    translate([-side, 0, ROD_CLAMP_SCREW_Z])
                        camera_clamp_screw(rods == 1 ? 2 * side : side + ROD_CLAMP_REACH, ROD_CLAMP_SCREW_Z,
                                           side + ROD_CLAMP_NUT_X);
                }
        }
        children();
    }
}
