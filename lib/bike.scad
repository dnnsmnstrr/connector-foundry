// Bicycle mounting points: the sizes a frame and its fittings agree on.
// Used by parts/bike/*.scad.
//
// Handlebars are Ø31.8 at the stem on current bikes (25.4 and 26.0 on
// older ones, 35 on some mountain bikes) and Ø22.2 where the grips and
// levers go; round seatposts are mostly 27.2, 30.9 or 31.6. Bottle cage
// bosses are M5, 64mm apart. A saddle's rails are Ø7 round steel or
// titanium, 44mm apart where the seatpost clamps them (carbon rails are
// 7 x 9 ovals, which the round grooves here do not fit).
//
// The clamps lock with lib/camera.scad's clamp screw, an M5 in a captive
// nut: the same screw as a bottle cage's.
include <constants.scad>
include <camera.scad>

BOTTLE_BOSS_SPACING = 64;
SADDLE_RAIL_D       = 7;
SADDLE_RAIL_SPACING = 44;

// Each half of a two-piece clamp stops this far short of the middle of
// what it clamps, so the screws close the halves on it, not on each
// other.
BIKE_CLAMP_GAP = 1;
// A socket-head M5's head (ISO 4762: Ø8.5, 5 high), with room.
BIKE_SCREW_HEAD_D = 9.5;
BIKE_SCREW_HEAD_H = 5.2;
// A captive nut's middle, this far up its screw from the half's face.
BIKE_NUT_Z = 5;

// A clamp screw standing along z from the origin for `l`, its nut's
// pocket open toward -x for `slot` (see camera_clamp_screw()). With nut
// off, the plain hole.
module bike_clamp_screw(l, slot, nut = true) {
    if (nut) rotate([0, -90, 0]) camera_clamp_screw(l, slot, BIKE_NUT_Z);
    else translate([0, 0, -0.01]) cylinder(d = CLAMP_SCREW_D, h = l + 0.02, $fn = 32);
}

// The quarter-turn mount bike computers use: a round boss with two tabs
// on the device goes into a socket through two gaps in its rim, and a
// quarter turn takes the tabs under the rim's lips. No one publishes its
// dimensions. These are the socket's, measured from one community model
// that fits the real thing ("Garmin quarter turn mount" by Bent
// Derailleur, printables.com/model/1277460; only measured, none of its
// geometry is here): the cavity the tabs turn in, the opening between
// the lips, the lips' thickness, the cavity's height under them and the
// width of the gaps the tabs enter through. The tab part is the socket
// less QT_PLAY.
QT_CAVITY_D = 29;
QT_LIP_D    = 25.2;
QT_LIP_T    = 1.1;
QT_CAVITY_H = 2.3;
QT_GAP_W    = 11.4;
QT_PLAY     = 0.2;   // a side, between the tab part and the socket
// The tabs come to rest a quarter turn from the gaps, between two low
// ridges on the cavity's floor, this far either side of their middle,
// which leaves them a few degrees of play: 26° is a tab's own half-angle
// at the lips' edge.
QT_DETENT_ANGLE = 33;
QT_DETENT_W     = 2.4;
