"""Every catalogue entry, and each declared variant, must render to one
sound solid.

A note on what is NOT asserted here. trimesh's `is_watertight` is not
used: OpenSCAD's Manifold backend already guarantees a closed solid or
fails the render outright (which `foundry.run_openscad` raises on), and
its STL export writes zero-area triangle flaps at some seams plus
coincident duplicate vertices that trimesh will not stitch back
together. Those artifacts make watertight-by-mesh-inspection report
false on parts that are provably closed, which is a test that fails for
reasons no one can act on.

What is worth asserting is the thing OpenSCAD will happily let through:
geometry that renders fine but arrives as several disconnected lumps —
a part that falls apart on the build plate.

"Disconnected" has to mean disconnected *material*, though. A sealed
internal cavity is a second shell that touches nothing else, so it
splits out as its own component — with negative volume, because it is
wound inward. openGrid's heavy tile has four of them, one per cell,
where its two back-to-back halves leave a deliberate gap. Counting
those as separate bodies would fail a part that is perfectly sound.
"""

import foundry
import pytest
import trimesh
from conftest import preset_settings, render_variant

# Below this a "body" is an export artifact, not geometry.
MIN_BODY_AREA_MM2 = 1e-6
# And below this a "solid" is one too: a sliver no printer could lay down
# on its own (one 0.4 x 0.4 x 0.2 mm bead of filament is 0.032 mm³).
# OpenSCAD snapshot 2026.11.18 exports the ModGrid connector and bit
# holder with such shells beside the body, under 0.005 mm³ each, where
# 2026.11.11 exported none; the parts themselves had not changed.
MIN_SOLID_VOLUME_MM3 = 0.01


def cases():
    """Every catalogue case, and each part of a preset as the preset sets
    it where that is not one of them already (most presets name a
    variant): the web app offers a preset by name, so its combination of
    parameters has to build like any other. A preset's parts get no
    recorded dimensions (tests/golden/), which follow the variants."""
    catalogue = foundry.load_catalogue()
    listed = list(foundry.catalogue_cases(catalogue))
    seen = {(part["id"], repr(sorted(params.items()))) for part, params, _tag in listed}
    for preset, part, params, _where in preset_settings(catalogue):
        key = (part["id"], repr(sorted(params.items())))
        if key not in seen:
            seen.add(key)
            listed.append((part, params, f"preset-{preset['id']}"))
    return listed


def expected_solids(params: dict) -> int:
    """Two for a print layout that is two pieces on purpose
    (lib/fold.scad): a split one always, and a folded screw, whose
    thread's half meets the hinge face to face without overlapping it —
    exactly as openGrid-projects' own folded screw does, which
    references.yaml holds it to. Both halves sit on the bed, and a
    slicer joins touching faces on the first layer. One for anything
    else."""
    layout = params.get("layout")
    if layout == "split" or (layout == "folded" and params.get("body") == "screw"):
        return 2
    return 1


@pytest.mark.parametrize("part,params,tag", cases(), ids=lambda v: v if isinstance(v, str) else "")
def test_part_is_a_single_sound_solid(part, params, tag, render_dir):
    mesh = trimesh.load(render_variant(part, params, render_dir, tag))

    assert mesh.is_winding_consistent, f"{part['id']} [{tag}] has inconsistent winding"
    assert mesh.volume > 0, f"{part['id']} [{tag}] has non-positive volume"

    components = [b for b in mesh.split(only_watertight=False) if b.area > MIN_BODY_AREA_MM2]
    solids = [b for b in components if b.volume > MIN_SOLID_VOLUME_MM3]
    cavities = sum(1 for b in components if b.volume < 0)

    expected = expected_solids(params)
    assert len(solids) == expected, (
        f"{part['id']} [{tag}] rendered {len(solids)} disconnected solids "
        f"(volumes {sorted(round(b.volume, 2) for b in solids)}), expected {expected} — "
        f"this part would print as separate pieces"
        + (f" ({cavities} sealed internal cavities, which are fine)" if cavities else "")
    )
