// Quarter-turn tab: the round boss with two tabs a bike computer has on
// its back, to put on a light, a phone case or anything else that
// should twist into a bike computer's mount, or into
// parts/bike/quarter_turn_socket.scad. Functional face is BOTTOM, the
// tabs' end, which is also the print orientation; "mount" is on TOP,
// the plate the part it carries sits on. "bot" is the tabs' end.
//
// From the bottom up: the two tabs, along x, with the boss between
// them; the boss alone, the neck a mount's lips close round; then the
// plate. The numbers are the socket's (lib/bike.scad) less QT_PLAY a
// side. The tabs' lower edges are chamfered, to ride over a mount's
// detent.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/bike.scad>

// A multiple of 4, so the bounding box is the diameter exactly.
QT_TAB_FN = 96;
QT_TAB_CHAMFER = 0.5;

module quarter_turn_tab(plate_d = 30, plate_t = 3, anchor = BOTTOM, spin = 0, orient = UP) {
    boss_d = QT_LIP_D - 2 * QT_PLAY;
    span = QT_CAVITY_D - 2 * QT_PLAY;       // across both tabs
    tab_w = QT_GAP_W - 2 * QT_PLAY;
    tab_t = QT_CAVITY_H - QT_PLAY;
    // The neck stands the plate just clear of a mount's rim.
    boss_h = QT_CAVITY_H + QT_LIP_T - 0.1;
    assert(plate_d >= boss_d, str("plate_d must be at least the boss's ", boss_d));
    assert(plate_t >= 1, "plate_t must be at least 1");
    size = [max(span, plate_d), max(boss_d, plate_d), boss_h + plate_t];
    c = QT_TAB_CHAMFER;

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) {
            cylinder(d = boss_d, h = boss_h + 0.01, $fn = QT_TAB_FN);
            // The tabs: one bar across, chamfered below, cut to the circle
            // they sweep.
            intersection() {
                cylinder(d = span, h = tab_t, $fn = QT_TAB_FN);
                rotate([90, 0, 90]) linear_extrude(span + 2, center = true)
                    polygon([[-tab_w / 2 + c, 0], [tab_w / 2 - c, 0], [tab_w / 2, c], [tab_w / 2, tab_t],
                             [-tab_w / 2, tab_t], [-tab_w / 2, c]]);
            }
            translate([0, 0, boss_h]) cylinder(d = plate_d, h = plate_t, $fn = QT_TAB_FN);
        }
        children();
    }
}
