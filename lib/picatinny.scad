// The Picatinny rail (MIL-STD-1913, and NATO's STANAG 4694, which keeps
// the same profile): the slotted dovetail that scopes, lights and grips
// clamp onto. Used by parts/picatinny/rail.scad.
//
// The cross-section, from the standard's own drawing (inches there): the
// top flat is 0.617 wide; 45° faces run down and out from it to the
// widest point, 0.835 across and 0.108 below the top, then 45° back in
// to the 0.748 neck. A clamp's jaws close under those lower faces. The
// standard asks for at least 0.367 of height. Across the top run the
// recoil slots a clamp's cross-bolt drops into: 0.206 wide, 0.118 deep,
// every 0.394.
include <constants.scad>

PIC_INCH       = 25.4;
PIC_TOP_W      = 0.617 * PIC_INCH;   // 15.67
PIC_WIDTH      = 0.835 * PIC_INCH;   // 21.21
PIC_NECK_W     = 0.748 * PIC_INCH;   // 19.00
PIC_APEX_Z     = 0.108 * PIC_INCH;   // 2.74, the widest point below the top
PIC_MIN_H      = 0.367 * PIC_INCH;   // 9.32
PIC_SLOT_W     = 0.206 * PIC_INCH;   // 5.23
PIC_SLOT_DEPTH = 0.118 * PIC_INCH;   // 3.00
PIC_PITCH      = 0.394 * PIC_INCH;   // 10.01

// The cross-section: x across, y down from the rail's top, for a rail
// `h` high, each side brought in by `clearance`. Below the lower faces
// it carries on at the neck's width.
function picatinny_profile(h, clearance = 0) =
    let (
        top = PIC_TOP_W / 2 - clearance,
        wide = PIC_WIDTH / 2 - clearance,
        neck = PIC_NECK_W / 2 - clearance,
        neck_y = PIC_APEX_Z + (PIC_WIDTH - PIC_NECK_W) / 2
    )
    [[-top, 0], [top, 0], [wide, PIC_APEX_Z], [neck, neck_y], [neck, h],
     [-neck, h], [-neck, neck_y], [-wide, PIC_APEX_Z]];
