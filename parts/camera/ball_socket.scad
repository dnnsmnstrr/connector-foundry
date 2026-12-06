// Ball socket: the cup of a ball joint. The ball of
// parts/camera/ball.scad (or a bought one of the same diameter) snaps in
// past its middle between four fingers, and
// parts/camera/ball_collar.scad, screwed up the fingers' thread, closes
// them on it. Functional face is BOTTOM, the mouth; "mount" is on TOP,
// the closed head, where the part it carries goes. "bot" is the mouth.
//
// From the mouth up: the fingers' tips, chamfered at 45° for the
// collar's cone to ride; the thread (lib/camera.scad: 3mm pitch, its
// root BALL_SOCKET_WALL outside the ball); then the head, plain and as
// wide as the thread's crests, `top` thick over the ball. The slits end
// above the ball's middle, so the fingers bend where the wall is whole.
//
// The collar goes over the ball's neck before the ball goes in. Print
// the socket turned over, head on the bed (see the catalogue's
// print_note).
include <../../vendor/BOSL2/std.scad>
include <../../vendor/BOSL2/threading.scad>
include <../../lib/slots.scad>
include <../../lib/camera.scad>

BALL_SOCKET_SLITS  = 4;
BALL_SOCKET_SLIT_W = 1.5;

module ball_socket(diameter = 25.4, top = 3, anchor = BOTTOM, spin = 0, orient = UP) {
    assert(diameter >= 10, "diameter must be at least 10");
    assert(top >= 1, "top must be at least 1");
    r = diameter / 2;
    finger_d = ball_finger_d(diameter);
    thread_d = ball_thread_d(diameter);
    centre = BALL_SOCKET_GRIP * r;      // the ball's centre above the mouth
    thread_top = centre + 0.6 * r;      // the head starts here
    slit_top = centre + 0.5 * r;
    h = centre + r + top;
    size = [thread_d, thread_d, h];

    attachable(anchor, spin, orient, size = size,
               anchors = [mount_anchor(size.z / 2), named_anchor("bot", [0, 0, -size.z / 2], DOWN, 0)]) {
        translate([0, 0, -size.z / 2]) difference() {
            union() {
                cylinder(d1 = finger_d - 2 * BALL_TIP_H, d2 = finger_d, h = BALL_TIP_H + 0.01, $fn = 96);
                translate([0, 0, BALL_TIP_H])
                    threaded_rod(d = thread_d, pitch = BALL_THREAD_PITCH, l = thread_top - BALL_TIP_H + 0.01,
                                 bevel = false, blunt_start = false, anchor = BOTTOM, $fn = 96);
                translate([0, 0, thread_top]) cylinder(d = thread_d, h = h - thread_top, $fn = 96);
            }
            translate([0, 0, centre]) spheroid(r = r + FIT_CLEARANCE, style = "aligned", $fn = 96);
            for (i = [0 : BALL_SOCKET_SLITS - 1])
                rotate(i * 360 / BALL_SOCKET_SLITS + 45)
                    translate([0, -BALL_SOCKET_SLIT_W / 2, -1]) cube([thread_d, BALL_SOCKET_SLIT_W, slit_top + 1]);
        }
        children();
    }
}
