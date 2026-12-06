// Picatinny rail: a length of the slotted dovetail (MIL-STD-1913) that
// lights, scopes, grips and action-camera adapters clamp onto.
// Functional face is BOTTOM, the rail's slotted top, which is also the
// print orientation; "mount" is on TOP, the rail's underside, which goes
// on whatever carries it. "bot" is the slotted face.
//
// The profile is lib/picatinny.scad's, half of FIT_CLEARANCE narrower a
// side (the standard's tolerances are all on the minus side), run along
// y. `slots` recoil slots cross it at the standard's pitch, with a full
// land before the first and after the last, so the length is slots x
// 10.01 + 4.78mm. `height` is the whole rail, top to underside: 9.32 is
// the least the standard allows a clamp to need.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/picatinny.scad>

module picatinny_rail(slots = 5, height = 10, anchor = BOTTOM, spin = 0, orient = UP) {
    assert(slots >= 1 && slots == floor(slots), "slots must be a whole number, at least 1");
    assert(height >= PIC_MIN_H, str("height must be at least ", PIC_MIN_H));
    land = PIC_PITCH - PIC_SLOT_W;
    length = slots * PIC_PITCH + land;
    c = FIT_CLEARANCE / 2;
    size = [PIC_WIDTH - 2 * c, length, height];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            // The profile's y runs down from the rail's top, which is the
            // bottom here: turned up into z.
            rotate([90, 0, 0]) linear_extrude(length, center = true) polygon(picatinny_profile(height, c));
            for (i = [0 : slots - 1])
                translate([-PIC_WIDTH, -length / 2 + land + i * PIC_PITCH, -1])
                    cube([2 * PIC_WIDTH, PIC_SLOT_W, PIC_SLOT_DEPTH + 1]);
        }
        children();
    }
}
