"""The catalogue has to describe the modules that actually exist.

catalogue.yaml drives the CLI, the web app's parameter form, the golden
dimensions and the README. Nothing in OpenSCAD enforces that a parameter
named there is a parameter the module takes: an unknown named argument
is a warning, not an error, and the render proceeds with the default. So
a typo in this file does not fail anywhere — it quietly produces the
wrong part, and every test that only checks the part renders will pass.
"""

import math

import foundry
import pytest
import typer
from conftest import preset_settings, resize_applies, resize_bounds

# The face anchors web/src/lib/slots.js knows how to place — the only
# names catalogue.yaml's `anchors` field may use (see FACE_ANCHOR_LOCAL).
FACE_ANCHORS = {"bot", "xpos", "xneg", "ypos", "yneg"}

# Screw patterns web/src/lib/assembly.js has a generated flange for.
SCREW_PATTERNS = {"deckmate"}


def _parts():
    return foundry.load_catalogue()["parts"]


def test_declared_parameters_exist_on_the_module():
    problems = []
    for part in _parts():
        known = set(foundry.module_parameters(part))
        declared = {
            "defaults": part.get("defaults", {}).keys(),
            "options": part.get("options", {}).keys(),
            "minimums": part.get("minimums", {}).keys(),
            "maximums": part.get("maximums", {}).keys(),
            "attached_defaults": part.get("attached_defaults", {}).keys(),
        }
        for axis, entry in part.get("resize", {}).items():
            declared[f"resize.{axis}"] = [entry["param"], *entry.get("when", {})]
        for variant in part.get("variants", []):
            declared[f"variant {variant['name']}"] = variant["params"].keys()

        for where, keys in declared.items():
            for key in keys:
                if key not in known:
                    problems.append(
                        f"{part['id']} [{where}]: {key!r} is not a parameter of "
                        f"{part['module']}() — it accepts {sorted(known)}"
                    )
    assert not problems, "\n".join(problems)


def test_presets_set_parameters_their_parts_have():
    """A preset's `params` go to the part's module like a variant's, and
    fail the same quiet way: a misspelt name renders the plain part under
    the preset's name, and a value outside `options` or the limits is one
    the web app's own field refuses."""
    problems = []
    for _preset, part, params, where in preset_settings(foundry.load_catalogue()):
        known = set(foundry.module_parameters(part))
        options = part.get("options", {})
        for key, value in params.items():
            if key not in known:
                problems.append(f"{where}: {key!r} is not a parameter of {part['module']}()")
            if key in options and value not in options[key]:
                problems.append(f"{where}: {key}={value!r} is not in {options[key]}")
            low = part.get("minimums", {}).get(key)
            high = part.get("maximums", {}).get(key)
            if _is_mm(value) and ((_is_mm(low) and value < low) or (_is_mm(high) and value > high)):
                problems.append(f"{where}: {key}={value!r} is outside the part's limits")
    assert not problems, "\n".join(problems)


def test_option_lists_agree_with_defaults_and_variants():
    """`options` drives the web app's dropdowns and the CLI's validation,
    so it has to stay in step with the values the catalogue itself uses.
    A list that has drifted from its default is worse than no list: it
    offers a menu that excludes what you actually get."""
    problems = []
    for part in _parts():
        options = part.get("options", {})
        defaults = part.get("defaults", {})
        for key, allowed in options.items():
            if key not in defaults:
                problems.append(f"{part['id']}: options list {key!r}, which has no default")
            elif defaults[key] not in allowed:
                problems.append(f"{part['id']}: default {key}={defaults[key]!r} is not in {allowed}")
        for variant in part.get("variants", []):
            for key, value in variant["params"].items():
                if key in options and value not in options[key]:
                    problems.append(
                        f"{part['id']} [{variant['name']}]: {key}={value!r} is not in {options[key]}"
                    )
        # `attached_up` is an [x, y] axis the Bench turns up on a side face.
        up = part.get("attached_up")
        if up is not None and not (
            isinstance(up, list) and len(up) == 2 and all(_is_mm(v) for v in up) and any(up)
        ):
            problems.append(f"{part['id']}: attached_up must be a non-zero [x, y], got {up!r}")
        # `fold` gives the Bench a cut and a direction for every value of
        # the parameter it names, and nothing else (web/src/lib/benchFold.js).
        fold = part.get("fold")
        if fold is not None:
            param = fold.get("param") if isinstance(fold, dict) else None
            values = options.get(param)
            if values is None or set(fold) != {"param", "cut_y", "toward"}:
                problems.append(
                    f"{part['id']}: fold needs param (a parameter with options), cut_y and toward"
                )
            else:
                for key, check in (("cut_y", _is_mm), ("toward", lambda v: v in (-1, 1))):
                    table = fold[key]
                    if not isinstance(table, dict) or set(table) != set(values):
                        problems.append(f"{part['id']}: fold {key} must have one entry per {param}: {values}")
                    elif not all(check(v) for v in table.values()):
                        problems.append(f"{part['id']}: fold {key} has a bad value: {table}")
        # `holes_guides` starts the Holes tab's guides: an inset and a
        # radius in mm, `round`, or a cell grid (web/src/lib/guideDefaults.js).
        guides = part.get("holes_guides")
        mm_keys = ("inset", "radius", "cell", "cell_hole")
        if guides is not None and not (
            isinstance(guides, dict)
            and guides
            and set(guides) <= {*mm_keys, "round", "cell_setting"}
            and all(_is_mm(guides[k]) and guides[k] >= 0 for k in mm_keys if k in guides)
            and guides.get("round", False) in (True, False)
            and isinstance(guides.get("cell_setting", ""), str)
            and ("cell" in guides) == ("cell_hole" in guides)
        ):
            problems.append(
                f"{part['id']}: holes_guides takes inset, radius, cell and cell_hole (mm), round (a bool) "
                f"and cell_setting (a setting's name), cell and cell_hole together; got {guides!r}"
            )
        # `attached_defaults` is the same kind of promise as `defaults`:
        # the Bench hands these values to the module unchecked.
        for key, value in part.get("attached_defaults", {}).items():
            if key not in defaults:
                problems.append(f"{part['id']}: attached_defaults {key!r} has no default")
            elif key in options and value not in options[key]:
                problems.append(f"{part['id']}: attached default {key}={value!r} is not in {options[key]}")
    assert not problems, "\n".join(problems)


def test_limits_hold_for_defaults_and_variants():
    """`minimums` and `maximums` stop the web field and the CLI at a
    floor and a ceiling; the catalogue's own values must sit between
    them, or its default would be a value the editor refuses."""
    problems = []
    for part in _parts():
        defaults = part.get("defaults", {})
        values = [("default", defaults), ("attached default", part.get("attached_defaults", {}))]
        values += [(f"variant {v['name']}", v["params"]) for v in part.get("variants", [])]
        for kind, limits, outside in (
            ("minimum", part.get("minimums", {}), lambda v, lim: v < lim),
            ("maximum", part.get("maximums", {}), lambda v, lim: v > lim),
        ):
            for key, limit in limits.items():
                if not _is_mm(limit):
                    problems.append(f"{part['id']}: {kind} {key}={limit!r} is not a number")
                    continue
                if not _is_mm(defaults.get(key)):
                    problems.append(f"{part['id']}: {kind} for {key!r}, which has no number default")
                for where, params in values:
                    if key in params and _is_mm(params[key]) and outside(params[key], limit):
                        problems.append(
                            f"{part['id']} [{where}]: {key}={params[key]} is outside its {kind} {limit}"
                        )
        for key, ceiling in part.get("maximums", {}).items():
            floor = part.get("minimums", {}).get(key)
            if _is_mm(floor) and _is_mm(ceiling) and floor > ceiling:
                problems.append(f"{part['id']}: {key}'s minimum {floor} is over its maximum {ceiling}")
    assert not problems, "\n".join(problems)


def _on_step(value: float, step: float) -> bool:
    # Steps are 1 or 0.5 and values small, so a ratio within float noise of
    # a whole number is the honest test (no `%` on floats).
    return abs(value / step - round(value / step)) < 1e-9


def test_resize_handles_cover_the_catalogue_values():
    """A resize handle snaps its parameter to its step and keeps it within
    its bounds. A value the catalogue sets off the step would jump to the
    nearest one at the first touch, resizing a part the user only meant
    to nudge. A value outside the bounds can't jump (resize.js widens a
    gesture's bounds to include where it started), but the handle can then
    only take it back toward the range, never further, so a `max` under
    a default is a typo. Crossed bounds leave the handle nowhere to go."""
    problems = []
    for part in _parts():
        values = [("default", {})] + [(f"variant {v['name']}", v["params"]) for v in part.get("variants", [])]
        if "attached_defaults" in part:
            values.append(("attached default", part["attached_defaults"]))
        for axis, entry in part.get("resize", {}).items():
            label = f"{part['id']}: resize.{axis} ({entry['param']})"
            low, high = resize_bounds(part, entry)
            if not low < high:
                problems.append(f"{label}: the handle's range [{low}, {high}] is empty (crossed bounds)")
            step = entry.get("step")
            if step is not None:
                for name, bound in (("lower bound", low), ("upper bound", high)):
                    if math.isfinite(bound) and not _on_step(bound, step):
                        problems.append(f"{label}: {name} {bound} is not a multiple of step {step}")
            for where, params in values:
                # An entry that does not apply to these values has no handle on them.
                if not resize_applies(part, entry, params):
                    continue
                value = {**part.get("defaults", {}), **params}.get(entry["param"])
                if not _is_mm(value):
                    continue
                if not low <= value <= high:
                    problems.append(
                        f"{label} [{where}]: {value} is outside the handle's range [{low}, {high}]"
                    )
                if step is not None and not _on_step(value, step):
                    problems.append(f"{label} [{where}]: {value} is not a multiple of step {step}")
    assert not problems, "\n".join(problems)


def test_check_minimums_rejects_a_value_under_the_floor():
    triple = next(p for p in _parts() if p["id"] == "gopro/triple")
    foundry.check_minimums(triple, {"outer_w": 3})
    with pytest.raises(typer.BadParameter, match=r"outer_w=2\.5 is under its minimum of 3"):
        foundry.check_minimums(triple, {"outer_w": 2.5})


def test_check_minimums_rejects_a_value_over_the_ceiling():
    double = next(p for p in _parts() if p["id"] == "gopro/double")
    foundry.check_minimums(double, {"leg_dia": 20})
    with pytest.raises(typer.BadParameter, match=r"leg_dia=20\.5 is over its maximum of 20"):
        foundry.check_minimums(double, {"leg_dia": 20.5})


def test_slot_count_params_are_real_defaults():
    """`slots.count_params`, when present, names the two parameters whose
    values the web editor reads as the slot grid's (nx, ny) — a typo'd
    or stale name here would make the editor enumerate the wrong grid
    (or crash) without any render ever failing. tests/test_slots.py
    checks the pitch/count against the geometry; this just checks the
    two names actually resolve to something."""
    problems = []
    for part in _parts():
        count_params = part.get("slots", {}).get("count_params")
        if not count_params:
            continue
        if len(count_params) != 2:
            problems.append(
                f"{part['id']}: slots.count_params must name exactly 2 params, got {count_params!r}"
            )
            continue
        for key in count_params:
            if key not in part.get("defaults", {}):
                problems.append(f"{part['id']}: slots.count_params names {key!r}, which has no default")
    assert not problems, "\n".join(problems)


def test_slot_center_is_a_flag_on_a_counted_grid():
    """`slots.center` adds a middle slot to an even feature-locked grid;
    a free grid's count is always odd, so it already has one there, and
    the flag would do nothing (or, misread as a count, worse)."""
    problems = []
    for part in _parts():
        slots = part.get("slots", {})
        if "center" not in slots:
            continue
        if not isinstance(slots["center"], bool):
            problems.append(f"{part['id']}: slots.center must be true or false, got {slots['center']!r}")
        if not slots.get("count_params"):
            problems.append(f"{part['id']}: slots.center needs slots.count_params")
    assert not problems, "\n".join(problems)


def test_side_slot_params_are_real_parameters():
    """`side_slots.faces[].enabled_param`/`count_param` point at the
    part's own module parameters the same way count_params does; the web
    editor reads them to decide which hole a side's slot is on and which
    single holes have an anchor right now. And a face listed there is not
    in `anchors` as well: both make a slot called after the face, one on
    the middle hole and one at the face's exact center."""
    problems = []
    for part in _parts():
        for face in part.get("side_slots", {}).get("faces", []):
            if face.get("name") in part.get("anchors", []):
                problems.append(f"{part['id']}: {face['name']!r} is in both side_slots and anchors")
            known = set(foundry.module_parameters(part))
            for field in ("enabled_param", "count_param"):
                name = face.get(field)
                if name is None:
                    problems.append(f"{part['id']}: side_slots face {face.get('name')!r} has no {field}")
                elif name not in known:
                    problems.append(
                        f"{part['id']}: side_slots face {face.get('name')!r} {field}={name!r} "
                        f"is not a parameter of {part['module']}()"
                    )
    assert not problems, "\n".join(problems)


def _is_mm(v) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _mount_offset_problems(part: dict) -> list[str]:
    """The shapes catalogue.yaml's schema comment allows for
    `mount_offset`: a fixed [x, y], or a map of x/y to a number or a
    `{param, scale, unless}` naming real parameters of the module (a
    typo there would make slots.js place the marker from an undefined
    value — the same class of bug test_declared_parameters_exist_on_the_module
    catches for defaults)."""
    offset = part.get("mount_offset")
    if offset is None:
        return []
    if isinstance(offset, list):
        if len(offset) == 2 and all(_is_mm(v) for v in offset):
            return []
        return [f"{part['id']}: mount_offset must be [x, y] in mm, got {offset!r}"]
    if not isinstance(offset, dict) or not offset or set(offset) - {"x", "y"}:
        return [f"{part['id']}: mount_offset must be [x, y] or a map of x/y, got {offset!r}"]
    known = set(foundry.module_parameters(part))
    defaults = part.get("defaults", {})
    problems = []
    for axis, expr in offset.items():
        if _is_mm(expr):
            continue
        if (
            not isinstance(expr, dict)
            or "param" not in expr
            or set(expr) - {"param", "offset", "scale", "unless"}
        ):
            problems.append(
                f"{part['id']}: mount_offset.{axis} must be a number or {{param, offset, scale, unless}}, got {expr!r}"
            )
            continue
        for field in ("param", "unless"):
            name = expr.get(field)
            if name is None:
                continue
            if name not in known:
                problems.append(
                    f"{part['id']}: mount_offset.{axis} {field}={name!r} is not a parameter of {part['module']}()"
                )
            elif name not in defaults:
                problems.append(
                    f"{part['id']}: mount_offset.{axis} {field}={name!r} has no catalogue default to evaluate from"
                )
        for field in ("offset", "scale"):
            if field in expr and not _is_mm(expr[field]):
                problems.append(
                    f"{part['id']}: mount_offset.{axis} {field} must be a number, got {expr[field]!r}"
                )
    return problems


def test_screw_pattern_and_mount_offset_are_well_formed():
    """`screw_pattern` names a flange the web editor can generate;
    `mount_offset` has one of the two shapes the schema allows (the
    "mount"/"bot" anchors' position relative to the bounding-box center,
    fixed or evaluated from the part's parameters). tests/test_anchors.py
    checks the offset against the rendered geometry; this only checks
    the shape."""
    problems = []
    for part in _parts():
        pattern = part.get("screw_pattern")
        if pattern is not None and pattern not in SCREW_PATTERNS:
            problems.append(f"{part['id']}: screw_pattern {pattern!r} is not one of {sorted(SCREW_PATTERNS)}")
        problems.extend(_mount_offset_problems(part))
    assert not problems, "\n".join(problems)


def test_mount_offset_evaluates_as_documented():
    """The GoPro triple buckle's offset is the worked example of the parameter
    form: half of what the far leg has over a standard 3mm one, gone when
    the buckle is symmetric.
    Pins cli/foundry.py's mount_offset() to the schema comment's meaning."""
    triple = next(p for p in _parts() if p["id"] == "gopro/triple")
    assert foundry.mount_offset(triple) == (0.0, 1.5)
    assert foundry.mount_offset(triple, {"outer_w": 3}) == (0.0, 0.0)
    assert foundry.mount_offset(triple, {"outer_w": 7}) == (0.0, 2.0)
    assert foundry.mount_offset(triple, {"symmetric": True}) == (0.0, 0.0)
    fixed = next(p for p in _parts() if isinstance(p.get("mount_offset"), list))
    assert foundry.mount_offset(fixed, {"anything": 1}) == tuple(float(v) for v in fixed["mount_offset"])
    assert foundry.mount_offset({"id": "x"}) == (0.0, 0.0)


def test_declared_anchors_are_placeable():
    """catalogue.yaml's `anchors` lists face names the web editor turns
    into positions by formula (the center of that face of the bounding
    box). A name outside that set has no formula, so the editor could
    not place it — better caught here than as a marker that never shows."""
    problems = [
        f"{part['id']}: anchors names {name!r}, not one of {sorted(FACE_ANCHORS)}"
        for part in _parts()
        for name in part.get("anchors", [])
        if name not in FACE_ANCHORS
    ]
    assert not problems, "\n".join(problems)
