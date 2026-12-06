// Ball stud: the ball of a ball joint on a neck, under a round base.
// Functional face is BOTTOM, the ball; "mount" is on TOP, the base's
// face, where the part it carries goes. "bot" is the ball's pole. It
// goes into parts/camera/ball_socket.scad at the same diameter, or into
// a bought socket arm: 25.4 (1") and 38.1 (1.5") are the sizes
// double-socket arms use, 17 and 20 the ones phone and sat-nav holders
// do.
//
// It renders ball down, the pose the slot convention asks for. Print it
// turned over, base on the bed (see the catalogue's print_note).
//
// neck_h is the neck you see, from where it leaves the ball to the base:
// what lets a socket tilt. A thinner neck tilts further and breaks
// sooner.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/camera.scad>

// A multiple of 4, so the ball and the base have a vertex on each axis
// and the bounding box is their diameter exactly.
BALL_FN = 96;

module ball_stud(diameter = 25.4, neck_d = 12, neck_h = 8, base_d = 30, base_t = 3,
                 anchor = BOTTOM, spin = 0, orient = UP) {
    assert(diameter >= 10, "diameter must be at least 10");
    assert(neck_d >= 4 && neck_d <= 0.8 * diameter, "neck_d must be from 4 to 0.8 x diameter");
    assert(neck_h >= 0, "neck_h must not be negative");
    assert(base_d >= neck_d, "base_d must be at least neck_d");
    assert(base_t >= 1, "base_t must be at least 1");
    r = diameter / 2;
    // The neck leaves the ball this far above its centre.
    dip = sqrt(r * r - neck_d * neck_d / 4);
    neck_top = r + dip + neck_h;
    size = [max(diameter, base_d), max(diameter, base_d), neck_top + base_t];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) {
            translate([0, 0, r]) spheroid(r = r, style = "aligned", $fn = BALL_FN);
            translate([0, 0, r]) cylinder(d = neck_d, h = neck_top - r + 0.01, $fn = BALL_FN);
            translate([0, 0, neck_top]) cylinder(d = base_d, h = base_t, $fn = BALL_FN);
        }
        children();
    }
}
