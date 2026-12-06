// Ball collar: the ring that closes parts/camera/ball_socket.scad on its
// ball. It goes over the ball's neck first (its bore passes the ball),
// then screws up the socket's thread, and the cone inside its lip
// presses the fingers' tips in. Functional face is BOTTOM, the lip, the
// side the ball's neck comes out of, which is also the print
// orientation; "mount" is on TOP, the thread's mouth, the side the
// socket goes in.
//
// From the bed up: 1mm of lip round the bore, the 45° cone, then the
// thread, `thread_l` long, opened up for a print (BOSL2's $slop, which
// widens an internal thread four times over). Outside it is fluted to
// grip, `grip` thick round the thread.
include <../../vendor/BOSL2/std.scad>
include <../../vendor/BOSL2/threading.scad>
include <../../lib/slots.scad>
include <../../lib/camera.scad>

BALL_COLLAR_LIP = 1;

module ball_collar(diameter = 25.4, thread_l = 8, grip = 4, anchor = BOTTOM, spin = 0, orient = UP) {
    assert(diameter >= 10, "diameter must be at least 10");
    assert(thread_l >= BALL_THREAD_PITCH, str("thread_l must be at least one turn, ", BALL_THREAD_PITCH));
    assert(grip >= 2, "grip must be at least 2");
    finger_d = ball_finger_d(diameter);
    thread_d = ball_thread_d(diameter);
    // The ball has to pass, with room for a print's first layer.
    bore_d = diameter + 1;
    cone_h = (finger_d + 2 * FIT_CLEARANCE - bore_d) / 2;
    outer_d = thread_d + 2 * grip;
    h = BALL_COLLAR_LIP + cone_h + thread_l;
    size = [outer_d, outer_d, h];
    // One flute for about every 6mm round the rim, a multiple of 4 with
    // a ridge on each axis, so the bounding box is still the diameter.
    flutes = max(8, quantup(round(PI * outer_d / 6), 4));

    attachable(anchor, spin, orient, size = size, anchors = [mount_anchor(size.z / 2)]) {
        translate([0, 0, -size.z / 2]) difference() {
            cylinder(d = outer_d, h = h, $fn = 96);
            translate([0, 0, -0.01]) cylinder(d = bore_d, h = h, $fn = 96);
            translate([0, 0, BALL_COLLAR_LIP])
                cylinder(d1 = bore_d, d2 = finger_d + 2 * FIT_CLEARANCE, h = cone_h + 0.01, $fn = 96);
            translate([0, 0, BALL_COLLAR_LIP + cone_h])
                threaded_rod(d = thread_d, pitch = BALL_THREAD_PITCH, l = thread_l + 0.01, internal = true,
                             bevel = false, blunt_start = false, anchor = BOTTOM,
                             $slop = FIT_CLEARANCE / 2, $fn = 96);
            for (i = [0 : flutes - 1])
                rotate((i + 0.5) * 360 / flutes) translate([outer_d / 2 + 0.6, 0, -0.01])
                    cylinder(r = 1.4, h = h + 0.02, $fn = 16);
        }
        children();
    }
}
