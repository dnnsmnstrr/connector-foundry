// VESA plate: a square plate with the hole pattern on the back of a
// monitor or a television (VESA's Flat Display Mounting Interface, MIS-D:
// four M4 threads at the corners of a 75 or a 100mm square), so anything
// fused onto it bolts on where a monitor arm would, or carries a monitor
// itself. Functional face is BOTTOM, the side against the display, which
// is also the print orientation; "mount" is on TOP. "bot" is the display
// side.
//
// pattern picks the holes: "75", "100", or "both", eight holes for either
// display. The holes are an M4's clearance (ISO 273 medium, 4.5mm); the
// plate is `margin` wider than the pattern's outer holes all round.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/constants.scad>

VESA_PATTERNS = ["75", "100", "both"];
VESA_HOLE_D   = 4.5;

module vesa_plate(pattern = "100", thickness = 4, margin = 10, anchor = BOTTOM, spin = 0, orient = UP) {
    assert(in_list(pattern, VESA_PATTERNS), str("pattern must be one of ", VESA_PATTERNS));
    assert(thickness >= 2, "thickness must be at least 2");
    assert(margin >= VESA_HOLE_D / 2 + 2, str("margin must be at least ", VESA_HOLE_D / 2 + 2));
    squares = pattern == "75" ? [75] : pattern == "100" ? [100] : [75, 100];
    side = max(squares) + 2 * margin;
    size = [side, side, thickness];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            translate([-side / 2, -side / 2, 0]) cube(size);
            for (s = squares, x = [-1, 1] * s / 2, y = [-1, 1] * s / 2)
                translate([x, y, -1]) cylinder(d = VESA_HOLE_D, h = thickness + 2, $fn = 32);
        }
        children();
    }
}
