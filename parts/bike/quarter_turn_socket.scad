// Quarter-turn socket: the mount a bike computer with a quarter-turn
// boss twists into, or parts/bike/quarter_turn_tab.scad. Functional face
// is BOTTOM, the opening; "mount" is on TOP, the socket's back, which
// goes on a bar clamp, an out-front arm or anything on the Bench. "bot"
// is the opening's face.
//
// From the opening in: the lips, with a gap either side (on ±x) for the
// tabs to enter, then the cavity they turn in, then `floor` of back.
// The numbers are lib/bike.scad's. A quarter turn either way brings the
// tabs under the lips on ±y, where they sit between two ridges `detent`
// high on the cavity's floor: the tabs ride over one with a click and
// stay until turned back. A bought mount has sprung fingers there; this
// is the version with no moving part, which holds by the lips' own
// give: a tab has 0.2mm of room under the lips, so a ridge of 0.3 is
// 0.1mm of squeeze. detent 0 leaves the ridges out.
//
// It renders opening down, the pose the slot convention asks for. Print
// it turned over, back on the bed (see the catalogue's print_note).
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/bike.scad>

module quarter_turn_socket(diameter = 34, floor = 2, detent = 0.3,
                           anchor = BOTTOM, spin = 0, orient = UP) {
    assert(diameter >= QT_CAVITY_D + 3, str("diameter must be at least ", QT_CAVITY_D + 3));
    assert(floor >= 1, "floor must be at least 1");
    assert(detent >= 0 && detent <= 1, "detent must be from 0 to 1");
    roof = QT_LIP_T + QT_CAVITY_H;   // the cavity's floor, seen from the opening
    size = [diameter, diameter, roof + floor];
    ring = (QT_CAVITY_D - QT_LIP_D) / 2;

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) {
            difference() {
                cylinder(d = diameter, h = size.z, $fn = 96);
                translate([0, 0, -1]) cylinder(d = QT_LIP_D, h = roof + 1, $fn = 96);
                translate([0, 0, QT_LIP_T]) cylinder(d = QT_CAVITY_D, h = QT_CAVITY_H, $fn = 96);
                // The tabs' gaps through the lips, out to the cavity's wall.
                intersection() {
                    translate([-diameter, -QT_GAP_W / 2, -1]) cube([2 * diameter, QT_GAP_W, QT_LIP_T + 1.01]);
                    translate([0, 0, -1]) cylinder(d = QT_CAVITY_D, h = QT_LIP_T + 2, $fn = 96);
                }
            }
            // The detent ridges: across the ring the tabs sweep, pointing
            // out of the cavity's floor, sunk 0.2 into it and the wall.
            if (detent > 0)
                for (side = [90, 270], a = [-1, 1] * QT_DETENT_ANGLE)
                    rotate(side + a) translate([QT_LIP_D / 2, 0, roof]) rotate([90, 0, 90])
                        linear_extrude(ring + 0.2)
                            polygon([[-QT_DETENT_W / 2, 0.2], [QT_DETENT_W / 2, 0.2], [0, -detent]]);
        }
        children();
    }
}
