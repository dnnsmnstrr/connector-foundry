// Spigot: the 5/8" stud a light stand has on top (the "baby pin"), under
// a round base. Functional face is BOTTOM, the pin's tip; "mount" is on
// TOP, the base's face, where the part it carries goes: fused onto a
// bracket, the bracket takes whatever clamps onto a light stand.
// "bot" is the tip.
//
// The pin is 5/8" across with a chamfered tip. waist turns the usual
// narrow middle on, which a receiver's lock screw drops into so the
// fitting cannot lift off; its place and size are lib/camera.scad's, a
// starting point. Its ends are 45° cones, so it prints without support.
//
// It renders pin down, the pose the slot convention asks for. Print it
// turned over, base on the bed (see the catalogue's print_note).
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/camera.scad>

// A multiple of 4, so the bounding box is the diameter exactly.
SPIGOT_FN = 96;

module spigot(length = 32, waist = true, base_d = 30, base_t = 4,
              anchor = BOTTOM, spin = 0, orient = UP) {
    assert(length >= (waist ? SPIGOT_WAIST_Z[1] + 4 : 10),
           str("length must be at least ", waist ? SPIGOT_WAIST_Z[1] + 4 : 10));
    assert(base_d >= SPIGOT_D, str("base_d must be at least the pin's ", SPIGOT_D));
    assert(base_t >= 1, "base_t must be at least 1");
    r = SPIGOT_D / 2;
    wr = SPIGOT_WAIST_D / 2;
    tip = 1;
    waist_pts = waist
        ? [[r, SPIGOT_WAIST_Z[0]], [wr, SPIGOT_WAIST_Z[0] + r - wr],
           [wr, SPIGOT_WAIST_Z[1] - r + wr], [r, SPIGOT_WAIST_Z[1]]]
        : [];
    size = [max(SPIGOT_D, base_d), max(SPIGOT_D, base_d), length + base_t];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) rotate_extrude($fn = SPIGOT_FN)
            polygon(concat([[0, 0], [r - tip, 0], [r, tip]], waist_pts,
                           [[r, length], [base_d / 2, length], [base_d / 2, length + base_t],
                            [0, length + base_t]]));
        children();
    }
}
