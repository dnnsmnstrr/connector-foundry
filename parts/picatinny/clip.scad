// Picatinny clip: snaps onto a Picatinny rail (parts/picatinny/rail.scad,
// or a real one) from above, with no screw. Functional face is BOTTOM,
// the opening the rail goes in; "mount" is on TOP, where the part it
// carries goes. "bot" is the opening's face.
//
// The clip is one profile run along the rail (y) for `length`. A middle
// block sits on the rail's top and its two upper 45° faces. Either side
// of it an arm hangs down past the rail's widest point and ends in a lip
// that closes PIC_CLIP_CATCH under the rail's lower 45° face. Pressed on,
// the rail's upper faces wedge the arms apart until the lips pass the
// widest point; pulled hard enough, the lower faces do the same, which
// is how it comes off.
//
// Each arm is cut free of the block by a slit that runs up into it,
// PIC_CLIP_SKIN short of the top, so the arm is as long as the rail's
// head is deep plus most of `thickness`: 10.4mm at the default, which
// bends it the catch's 0.8mm at about 1.8% strain (3 x deflection x
// thickness / (2 x length²)). A thinner body shortens the arms and
// strains them more.
//
// With rib on, a ridge across the block drops into one of the rail's
// recoil slots, so the clip cannot slide along it. Its sides are 45°, so
// it prints without support when the clip stands on an end (see the
// catalogue's print_note).
include <../../vendor/BOSL2/std.scad>
include <../../lib/slots.scad>
include <../../lib/picatinny.scad>

PIC_CLIP_CATCH = 0.8;   // how far each lip reaches under the rail's widest point
PIC_CLIP_LIP_H = 0.8;   // the lip's flat face below its 45° ramp
PIC_CLIP_ARM_T = 1.6;
PIC_CLIP_SLIT  = 1;
PIC_CLIP_SKIN  = 1.5;   // the body left above a slit
PIC_CLIP_RIB_H = 1.8;   // the ridge: this high, and FIT_CLEARANCE a side narrower than a slot

module picatinny_clip(length = 20, thickness = 8.5, rib = true, anchor = BOTTOM, spin = 0, orient = UP) {
    assert(length >= 8, "length must be at least 8");
    assert(thickness >= 5, "thickness must be at least 5, for the arms' length");
    c = FIT_CLEARANCE;
    wide = PIC_WIDTH / 2 + c;                     // the arms' inner faces
    top = PIC_TOP_W / 2 + c;                      // half the seat
    wide_z = PIC_CLIP_LIP_H + PIC_CLIP_CATCH;     // the rail's widest point, above the bottom
    seat_z = wide_z + PIC_APEX_Z + c;             // the rail's top
    block = wide - PIC_CLIP_SLIT;                 // the middle block's sides
    h = seat_z + thickness;
    slit_top = h - PIC_CLIP_SKIN;
    size = [2 * (wide + PIC_CLIP_ARM_T), length, h];
    // One half of the outline, from the middle of the seat round to the
    // top: seat, upper 45° face as far as the slit, up the slit, down
    // the arm's inner face, the lip, and the arm's outside.
    half = [[0, seat_z], [top, seat_z], [block, seat_z - (block - top)], [block, slit_top],
            [wide, slit_top], [wide, wide_z], [wide - PIC_CLIP_CATCH, PIC_CLIP_LIP_H],
            [wide - PIC_CLIP_CATCH, 0], [wide + PIC_CLIP_ARM_T, 0], [wide + PIC_CLIP_ARM_T, h], [0, h]];
    rib_w = PIC_SLOT_W - 2 * c;

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) {
            // The profile in the xz plane, run along y.
            rotate([90, 0, 0]) linear_extrude(length, center = true)
                polygon(concat(half, [for (p = reverse(half)) [-p.x, p.y]]));
            // The ridge, across the seat only: its outline in yz, run
            // along x, sunk a little into the block.
            if (rib)
                rotate([90, 0, 90]) linear_extrude(2 * top, center = true)
                    polygon([[-rib_w / 2, seat_z + 0.01], [rib_w / 2, seat_z + 0.01],
                             [rib_w / 2 - PIC_CLIP_RIB_H, seat_z - PIC_CLIP_RIB_H],
                             [-rib_w / 2 + PIC_CLIP_RIB_H, seat_z - PIC_CLIP_RIB_H]]);
        }
        children();
    }
}
