"""catalogue.yaml's `slots.pitch` has to match the real spacing between
mount_<i>_<j> anchors lib/slots.scad's grid_mount_anchors() generates —
the web editor enumerates slot positions from that number alone (plus a
rendered bounding box), never by parsing .scad or running OpenSCAD, so a
declared pitch that drifted from the geometry would silently misplace
every snap in the editor.

Indices run -(n-1)/2 .. (n-1)/2, so they're integers for an odd count
(Gridfinity's derived grid) but half-integers for an even one (openGrid:
count_params is the cell count directly, and the default 2x2 has no
center cell) — a test that assumed integer names would just be wrong for
half of the catalogue, so every anchor name here is derived from the
part's own (nx, ny), never hardcoded.

Reuses test_anchors.py's technique: anchoring a render to a named anchor
moves that anchor to the origin, so the offset between two such renders
is exactly the real-world distance between the two anchors. And BOSL2
hard-fails a render that anchors to an unknown name (attachments.scad:
`assert(found!=[], str("\nUnknown anchor: ",anchor))`), so the declared
grid's edge can be checked precisely: the outermost declared slot must
render, and one step further out must not.
"""

import math
import re

import foundry
import pytest
import trimesh
from conftest import render_variant

TOL_MM = 0.01


def _unknown_anchor(name: str) -> str:
    """The pytest.raises() match for BOSL2 refusing `name` specifically —
    any other render error (a syntax slip, a broken include) must not
    count as proof that the anchor is absent."""
    return rf"Unknown anchor: {re.escape(name)}(?![\w.])"


def _slotted_parts():
    return [p for p in foundry.load_catalogue()["parts"] if "slots" in p]


def _grid_counts(part, render_dir):
    """(nx, ny) the same way the web editor would compute it: exactly
    the named params for a feature-locked grid (e.g. openGrid's cells),
    or nearest-odd from the rendered footprint / pitch otherwise."""
    slots = part["slots"]
    if "count_params" in slots:
        nx_param, ny_param = slots["count_params"]
        defaults = part["defaults"]
        return defaults[nx_param], defaults[ny_param]

    # The same default render test_manifold/test_dimensions already
    # asked for — a cache hit, not a third render of the part.
    mesh = trimesh.load(render_variant(part, {}, render_dir, "default"))
    size_x, size_y, _ = mesh.extents
    pitch = slots["pitch"]
    nx = max(1, 2 * math.floor(size_x / pitch / 2) + 1)
    ny = max(1, 2 * math.floor(size_y / pitch / 2) + 1)
    return nx, ny


def _corner(part, anchor_name, render_dir):
    stl = render_variant(part, {"anchor": anchor_name}, render_dir, f"anchor-{anchor_name}")
    mesh = trimesh.load(stl)
    return mesh.bounds[0]  # rigid translation between renders -> any fixed point works


@pytest.mark.parametrize("part", _slotted_parts(), ids=lambda p: p["id"])
def test_declared_pitch_matches_the_geometry(part, render_dir):
    pitch = part["slots"]["pitch"]
    nx, ny = _grid_counts(part, render_dir)

    i0, j0 = -(nx - 1) / 2, -(ny - 1) / 2  # the grid's first index on each axis
    origin_name = f"mount_{i0:g}_{j0:g}"
    x_neighbor_name = f"mount_{i0 + 1:g}_{j0:g}"
    y_neighbor_name = f"mount_{i0:g}_{j0 + 1:g}"

    origin = _corner(part, origin_name, render_dir)
    if nx > 1:
        x_neighbor = _corner(part, x_neighbor_name, render_dir)
        assert abs(x_neighbor[0] - origin[0]) == pytest.approx(pitch, abs=TOL_MM), (
            f"{part['id']}: {origin_name} to {x_neighbor_name} is "
            f"{abs(x_neighbor[0] - origin[0]):.3f}mm apart on X, "
            f"catalogue.yaml declares slots.pitch={pitch}"
        )
    else:
        # A grid one slot across (an Underware top one unit wide) has no
        # X neighbour; as for Y below, BOSL2 must refuse the name.
        with pytest.raises(foundry.OpenSCADError, match=_unknown_anchor(x_neighbor_name)):
            render_variant(part, {"anchor": x_neighbor_name}, render_dir, f"anchor-{x_neighbor_name}")
    if ny > 1:
        y_neighbor = _corner(part, y_neighbor_name, render_dir)
        assert abs(y_neighbor[1] - origin[1]) == pytest.approx(pitch, abs=TOL_MM), (
            f"{part['id']}: {origin_name} to {y_neighbor_name} is "
            f"{abs(y_neighbor[1] - origin[1]):.3f}mm apart on Y, "
            f"catalogue.yaml declares slots.pitch={pitch}"
        )
    else:
        # A grid one slot wide (extrusion2020/rail: a 20mm profile at 20mm
        # pitch) has no Y neighbour. Prove the absence the same way the
        # edge test below does for X: BOSL2 refuses the name.
        with pytest.raises(foundry.OpenSCADError, match=_unknown_anchor(y_neighbor_name)):
            render_variant(part, {"anchor": y_neighbor_name}, render_dir, f"anchor-{y_neighbor_name}")


@pytest.mark.parametrize("part", _slotted_parts(), ids=lambda p: p["id"])
def test_grid_edge_matches_the_declared_count(part, render_dir):
    nx, ny = _grid_counts(part, render_dir)

    last_i, j0 = (nx - 1) / 2, -(ny - 1) / 2
    edge_name = f"mount_{last_i:g}_{j0:g}"
    beyond_name = f"mount_{last_i + 1:g}_{j0:g}"

    render_variant(part, {"anchor": edge_name}, render_dir, f"anchor-{edge_name}")  # must exist

    with pytest.raises(foundry.OpenSCADError, match=_unknown_anchor(beyond_name)):
        render_variant(part, {"anchor": beyond_name}, render_dir, f"anchor-{beyond_name}")


def _center_slotted_parts():
    return [p for p in _slotted_parts() if p["slots"].get("center")]


# (nx, ny) and whether `slots.center` puts a "mount_0_0" there: from 2 x 2
# up, when the grid is even on an axis (an odd one has its own); never on
# a row, whose middle is the seam between two cells.
CENTER_CASES = [((2, 2), True), ((2, 3), True), ((3, 3), True), ((2, 1), False)]


@pytest.mark.parametrize("part", _center_slotted_parts(), ids=lambda p: p["id"])
@pytest.mark.parametrize(("counts", "present"), CENTER_CASES, ids=lambda c: f"{c}")
def test_center_slot_sits_where_mount_is(part, counts, present, render_dir):
    """The web editor (slots.js) offers "mount_0_0" on these grids by
    the rule above; the part has to declare it, at its middle — the
    same point as "mount" — and BOSL2 has to refuse it where the rule
    says there is none."""
    nx_param, ny_param = part["slots"]["count_params"]
    params = {nx_param: counts[0], ny_param: counts[1]}
    tag = f"{counts[0]}x{counts[1]}"
    if not present:
        with pytest.raises(foundry.OpenSCADError, match=_unknown_anchor("mount_0_0")):
            render_variant(part, {**params, "anchor": "mount_0_0"}, render_dir, f"anchor-mount_0_0-{tag}")
        return
    center = trimesh.load(
        render_variant(part, {**params, "anchor": "mount_0_0"}, render_dir, f"anchor-mount_0_0-{tag}")
    ).bounds[0]
    mount = trimesh.load(
        render_variant(part, {**params, "anchor": "mount"}, render_dir, f"anchor-mount-{tag}")
    ).bounds[0]
    assert center == pytest.approx(mount, abs=TOL_MM), f"{part['id']} {tag}: mount_0_0 is not at the middle"


def _side_slotted_parts():
    return [p for p in foundry.load_catalogue()["parts"] if "side_slots" in p]


# face -> (the axis its normal is on, which bound of the mesh that face is,
# the axis the row runs along)
SIDE_FACES = {"xpos": (0, 1, 1), "xneg": (0, 0, 1), "ypos": (1, 1, 0), "yneg": (1, 0, 0)}


@pytest.mark.parametrize("part", _side_slotted_parts(), ids=lambda p: p["id"])
def test_side_rows_sit_where_the_catalogue_says(part, render_dir):
    """`side_slots` restates lib/slots.scad's side_row_anchors() for the
    web editor (slots.js's sideRowLocal()): "<face>_<i>" on that face of
    the part's box, at mid-height, i * pitch along the edge from its
    middle, `count_param` of them. Anchored to one, the part has that
    point on the origin; and the row ends where the count says, and is
    not there at all with `enabled_param` off. These are the anchors on
    each single hole, which the web editor places but no longer offers;
    the slot each side does offer is the next test's."""
    side = part["side_slots"]
    pitch = side["pitch"]
    defaults = part["defaults"]
    for face in side["faces"]:
        normal_axis, bound, row_axis = SIDE_FACES[face["name"]]
        count = defaults[face["count_param"]]
        assert defaults[face["enabled_param"]], f"{part['id']}: {face['name']} is off at the defaults"
        first, last = -(count - 1) / 2, (count - 1) / 2
        for i in {first, last}:
            name = f"{face['name']}_{i:g}"
            bounds = trimesh.load(render_variant(part, {"anchor": name}, render_dir, f"anchor-{name}")).bounds
            center = (bounds[0] + bounds[1]) / 2
            assert bounds[bound][normal_axis] == pytest.approx(0, abs=TOL_MM), (
                f"{part['id']} anchored {name}: that face is not on the anchor"
            )
            assert center[row_axis] == pytest.approx(-i * pitch, abs=TOL_MM), (
                f"{part['id']} anchored {name}: the anchor is {-center[row_axis]:.3f}mm along the edge, "
                f"catalogue.yaml's side_slots.pitch={pitch} says {i * pitch:g}"
            )
            assert center[2] == pytest.approx(0, abs=TOL_MM), (
                f"{part['id']} anchored {name}: not at mid-height"
            )
        beyond = f"{face['name']}_{last + 1:g}"
        with pytest.raises(foundry.OpenSCADError, match=_unknown_anchor(beyond)):
            render_variant(part, {"anchor": beyond}, render_dir, f"anchor-{beyond}")
        off = f"{face['name']}_{first:g}"
        with pytest.raises(foundry.OpenSCADError, match=_unknown_anchor(off)):
            render_variant(
                part, {face["enabled_param"]: False, "anchor": off}, render_dir, f"anchor-{off}-off"
            )


@pytest.mark.parametrize("part", _side_slotted_parts(), ids=lambda p: p["id"])
def test_each_side_has_its_slot_on_the_middle_hole(part, render_dir):
    """The one slot a `side_slots` face offers (lib/slots.scad's
    side_slot_anchor(), slots.js's sideSlotIndex()): an anchor named after
    the face, on that face of the part's box at mid-height, on the middle
    hole of its row — of an even row, which has none, the one just below
    the middle, half a pitch from the face's center. It is the same
    point as that hole's own anchor, and there with `enabled_param` off."""
    side = part["side_slots"]
    pitch = side["pitch"]
    defaults = part["defaults"]
    for face in side["faces"]:
        name = face["name"]
        normal_axis, bound, row_axis = SIDE_FACES[name]
        odd = defaults[face["count_param"]] | 1
        for count, index in ((odd, 0), (odd + 1, -0.5)):
            sized = {face["count_param"]: count}
            tag = f"anchor-{name}-{count}"
            bounds = trimesh.load(render_variant(part, {**sized, "anchor": name}, render_dir, tag)).bounds
            center = (bounds[0] + bounds[1]) / 2
            assert bounds[bound][normal_axis] == pytest.approx(0, abs=TOL_MM), (
                f"{part['id']} anchored {name}: that face is not on the anchor"
            )
            assert center[row_axis] == pytest.approx(-index * pitch, abs=TOL_MM), (
                f"{part['id']} anchored {name} with {count} holes: the anchor is "
                f"{-center[row_axis]:.3f}mm along the edge, not {index * pitch:g}"
            )
            assert center[2] == pytest.approx(0, abs=TOL_MM), (
                f"{part['id']} anchored {name}: not at mid-height"
            )
            hole = f"{name}_{index:g}"
            same = trimesh.load(
                render_variant(part, {**sized, "anchor": hole}, render_dir, f"anchor-{hole}-{count}")
            ).bounds
            assert bounds == pytest.approx(same, abs=TOL_MM), f"{part['id']}: {name} is not on {hole}"
        off = trimesh.load(
            render_variant(
                part, {face["enabled_param"]: False, "anchor": name}, render_dir, f"anchor-{name}-off"
            )
        ).bounds
        assert off[bound][normal_axis] == pytest.approx(0, abs=TOL_MM), (
            f"{part['id']} anchored {name} with {face['enabled_param']} off: that face is not on the anchor"
        )
