// Cold shoe foot: the tongue that slides into a camera's accessory shoe
// (ISO 518), or into parts/camera/cold_shoe.scad. Functional face is
// BOTTOM, the foot's underside, which is also the print orientation;
// "mount" is on TOP, the plate a light, a microphone clip or anything on
// the Bench sits on. "bot" is the underside.
//
// The foot is the shoe's channel less FIT_CLEARANCE a side and in
// height, the neck the gap between the lips likewise. Above the neck it
// widens at 45° to the plate, so nothing overhangs. It runs along y, the
// way it slides. Nothing locks it: it holds by friction, as a foot
// without a clamping wheel does.
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/camera.scad>

module cold_shoe_foot(length = 18, plate_w = 20, plate_t = 3,
                      anchor = BOTTOM, spin = 0, orient = UP) {
    foot_w = COLD_SHOE_W - 2 * FIT_CLEARANCE;
    neck_w = COLD_SHOE_GAP - 2 * FIT_CLEARANCE;
    assert(length >= 8, "length must be at least 8");
    assert(plate_w >= neck_w, str("plate_w must be at least the neck's ", neck_w));
    assert(plate_t >= 1, "plate_t must be at least 1");
    z1 = COLD_SHOE_H - FIT_CLEARANCE;
    z2 = z1 + COLD_SHOE_NECK_H;
    z3 = z2 + (plate_w - neck_w) / 2;
    z4 = z3 + plate_t;
    half = [[foot_w / 2, 0], [foot_w / 2, z1], [neck_w / 2, z1], [neck_w / 2, z2],
            [plate_w / 2, z3], [plate_w / 2, z4]];
    size = [max(foot_w, plate_w), length, z4];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        // The profile in the xz plane, run along y.
        translate([0, 0, -size.z / 2]) rotate([90, 0, 0]) linear_extrude(length, center = true)
            polygon(concat(half, [for (p = reverse(half)) [-p.x, p.y]]));
        children();
    }
}
