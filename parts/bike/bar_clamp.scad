// Bar clamp: one half of a two-piece clamp for a handlebar, a seatpost
// or any round tube, closed by two M5 screws. Print it twice: once as it
// is, the half that carries a part, and once with cap on, the half the
// screws go in through. Functional face is BOTTOM, the saddle that sits
// on the bar; "mount" is on TOP, where the part goes (on the cap, the
// face the screws' heads sit on). "bot" is the saddle's face.
//
// The bar runs along y. Each half is a block with half the bar's bore in
// its bottom, stopping BIKE_CLAMP_GAP / 2 short of the bar's middle, and
// an ear either side for a screw. In this half each screw turns in a nut
// pushed into a pocket from the ear's outer side, and its hole stops
// short of the top, so the mount face is whole; the cap's holes go
// through.
//
// The bore is the bar's diameter, no clearance: a clamp has to close on
// it. Wrap the bar in a strip of inner tube if it must not mark.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/bike.scad>

// From the bore to a screw's axis, and from there to the ear's outside.
BAR_CLAMP_SCREW_IN  = CLAMP_SCREW_D / 2 + 2.5;
BAR_CLAMP_SCREW_OUT = CLAMP_SCREW_D / 2 + 3.5;

module bar_clamp(bar_d = 31.8, width = 20, wall = 6, cap = false,
                 anchor = BOTTOM, spin = 0, orient = UP) {
    assert(bar_d >= 10, "bar_d must be at least 10");
    assert(width >= 12, "width must be at least 12, for the nuts' pockets");
    assert(wall >= 4, "wall must be at least 4");
    r = bar_d / 2;
    screw_x = r + BAR_CLAMP_SCREW_IN;
    h = r - BIKE_CLAMP_GAP / 2 + wall;
    assert(cap || h >= BIKE_NUT_Z + 7, "bar_d / 2 + wall must be at least 12.5, over the nuts' pockets");
    size = [2 * (screw_x + BAR_CLAMP_SCREW_OUT), width, h];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            translate([-size.x / 2, -size.y / 2, 0]) cube(size);
            translate([0, 0, -BIKE_CLAMP_GAP / 2]) rotate([90, 0, 0])
                cylinder(d = bar_d, h = width + 2, center = true, $fn = 96);
            for (s = [-1, 1]) scale([s, 1, 1]) translate([-screw_x, 0, 0])
                bike_clamp_screw(cap ? h : h - 2, BAR_CLAMP_SCREW_OUT, nut = !cap);
        }
        children();
    }
}
