import { childrenOf, getNode, jointsFor, normalizeShift, occupiedSlotNames } from "../../lib/assembly.js";
import { slotsForNode, stackSlotFor } from "../../lib/benchLayout.js";
import { slotLabel } from "../../lib/labels.js";
import { sideAnchors } from "../../lib/slots.js";
import ParamsEditor from "../ParamsEditor.jsx";
import JointSelect from "./JointSelect.jsx";
import FoldSelect from "./FoldSelect.jsx";
import { foldSpec } from "../../lib/benchFold.js";
import DecimalInput from "../DecimalInput.jsx";
import RotationInput from "../RotationInput.jsx";
import FieldHint from "../FieldHint.jsx";

// The node fields' explanations: each is the field's `title` (hover) and
// its FieldHint (a tap, on a touch screen), so the two cannot drift apart.
const offsetHint = "Negative sinks it into whatever it's attached to; positive pulls it away, leaving a gap.";
const shiftHint =
  "Slide it sideways on its slot, in mm — across the mating face, along the slot's own x and y (they turn with the rotation). Lines a part up when its slot isn't quite centred on the feature that should sit over the parent's, e.g. an imported buckle whose chosen face is off its middle prong. With the part selected, the arrow keys nudge it a grid step the way they point in the scene (Shift: ten).";
const anchorHint =
  "Which of this part's own faces touches the slot. A part with side slots goes onto a side slot by one of them, so both lie flat with their holes in line. Its top stands it on that face instead; Shift X / Y or the arrow keys slide it along.";
const rotationHint =
  "Turn about the slot it sits on. Positive is counter-clockwise viewed from above the slot; the arrows step by 90°.";
const cropHint =
  "Everything else is trimmed to this part's vertical outline — edges that stick out past it are cut away. One part at a time; the scene's Crop button is the same switch.";

// One node in the "Attached" tree (always a non-root node — root gets
// its own params panel above this list in Bench's sidebar). Renders
// itself and recurses into whatever's attached to IT, to any depth. A
// catalogue part's own further slot (if it has one — see
// benchLayout.js's stackSlotFor()) is a real 3D marker in the scene and
// an "Attach on top" button here, both resolving to the same
// attachAt(nodeId, "bot"); an imported part's arbitrary user-placed
// anchors get one "attach here" button each, since there's no single
// predictable "up" for those. Neither is offered once the bench is full
// (`canAttach` false — assembly.js's MAX_ATTACHED), the same moment the
// scene stops showing markers.
//
// Clicking the part's name selects it — the same selection a click on
// the part in the scene makes (`selectedId`), so the row lights up when
// the part is picked either way, and the scene's floating ↺/↻ buttons
// and the outline follow; a click in the scene also opens this row's
// "Parameters" and scrolls to it. The "Rotation (°)" field is the exact-value
// twin of those buttons: type any angle, or step by 90 with the arrows.
// "Offset" moves the part along the mating axis, "Shift X / Y" across
// it (assembly.js's `overlap` and `shift`). A part with side slots of
// its own (slots.js's sideAnchors(): a BitBeam beam or plate) also has
// "Attached by": its top, or any of those sides not already holding a
// part of its own (assembly.js's `childAnchor`).
/**
 * @param {{
 *   assembly: any,
 *   partsById: Record<string, any>,
 *   nodeExtents: any,
 *   nodeId: string,
 *   actions: Record<string, (...args: any[]) => any>,
 *   selectedId: string | null,
 *   canAttach: boolean,
 * }} props
 */
export default function NodeTree({
  assembly,
  partsById,
  nodeExtents,
  nodeId,
  actions,
  selectedId,
  canAttach,
}) {
  const node = getNode(assembly, nodeId);
  const part = partsById.get(node.partId);
  const parentPart = partsById.get(getNode(assembly, node.parentId).partId);
  const kids = childrenOf(assembly, nodeId);
  const isImported = part.kind === "imported";
  const openSlots = isImported ? slotsForNode(assembly, partsById, nodeExtents, nodeId) : [];
  const stackSlot = isImported ? null : stackSlotFor(assembly, partsById, nodeId);
  const selected = selectedId === nodeId;
  const shift = normalizeShift(node.shift);
  // The faces it could be attached by instead: none for a part without
  // side slots, which has only its "mount". The anchor it has now is
  // always in the list, also one single side hole's from a bench made
  // while each hole was a slot, which sideAnchors() no longer names.
  const taken = occupiedSlotNames(assembly, nodeId);
  const sideNames = isImported ? [] : sideAnchors(part);
  const sides = sideNames.filter((name) => name === node.childAnchor || !taken.has(name));
  if (sideNames.length > 0 && node.childAnchor !== "mount" && !sides.includes(node.childAnchor)) {
    sides.push(node.childAnchor);
  }

  return (
    <li className={selected ? "bench-tree-node is-selected" : "bench-tree-node"}>
      <div className="bench-child-row">
        <button
          type="button"
          className="bench-node-name"
          onClick={() => actions.select(selected ? null : nodeId)}
          aria-pressed={selected}
          title={selected ? "Deselect" : "Select (shows the turn controls in the 3D view)"}
        >
          {part.name}
        </button>
        <button
          type="button"
          className="bench-remove"
          onClick={() => actions.remove(nodeId)}
          aria-label={`Remove ${part.name} and anything attached to it`}
          title="Remove (and anything attached to it)"
        >
          ✕
        </button>
      </div>
      <div className="bench-child-meta">
        <span className="muted" title={`Slot: ${node.slotName}`}>
          {slotLabel(node.slotName)}
        </span>
        <JointSelect
          aria-label={`Joint for ${part.name}`}
          value={node.joint}
          options={jointsFor(parentPart, part)}
          onChange={(joint) => actions.setJoint(nodeId, joint)}
        />
      </div>
      {sides.length > 0 && (
        <label className="field bench-offset-field bench-anchor-field" title={anchorHint}>
          Attached by
          <FieldHint text={anchorHint} />
          <select
            value={node.childAnchor}
            aria-label={`Face ${part.name} is attached by`}
            onChange={(e) => actions.setAnchor(nodeId, e.target.value)}
          >
            <option value="mount">Its top</option>
            {sides.map((name) => (
              <option key={name} value={name}>
                {slotLabel(name)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field bench-offset-field" title={offsetHint}>
        Offset (mm)
        <FieldHint text={offsetHint} />
        <DecimalInput value={node.overlap ?? 0} onChange={(value) => actions.setOverlap(nodeId, value)} />
      </label>
      <label className="field bench-offset-field bench-shift-field" title={shiftHint}>
        Shift X / Y (mm)
        <FieldHint text={shiftHint} />
        <span className="bench-shift-inputs">
          {[0, 1].map((axis) => (
            <DecimalInput
              key={axis}
              aria-label={`Shift ${axis === 0 ? "X" : "Y"} (mm)`}
              value={shift[axis]}
              onChange={(value) => {
                const next = [...shift];
                next[axis] = value;
                actions.setShift(nodeId, next);
              }}
            />
          ))}
        </span>
      </label>
      <label className="field bench-offset-field bench-rotation-field" title={rotationHint}>
        Rotation (°)
        <FieldHint text={rotationHint} />
        <RotationInput
          value={node.spin ?? 0}
          onChange={(degrees) => actions.setSpin(nodeId, degrees)}
          onRotate={(delta) => actions.rotate(nodeId, delta)}
          name={part.name}
        />
      </label>
      <label className="field field-checkbox bench-crop-field" title={cropHint}>
        <input
          type="checkbox"
          checked={assembly.cropTo === nodeId}
          onChange={(e) => actions.setCrop(nodeId, e.target.checked)}
        />
        <span className="field-label">
          Crop others to this outline
          <FieldHint text={cropHint} />
        </span>
      </label>
      {foldSpec(part, node.params) && (
        <FoldSelect
          name={part.name}
          mode={assembly.fold?.id === nodeId ? assembly.fold.mode : null}
          onChange={(mode) => actions.setFold(nodeId, mode)}
        />
      )}
      {/* data-node-params: how a selection in the scene finds this
          node's parameters to open them (Bench.jsx's revealParams()). */}
      <details className="bench-node-params-details" data-node-params={nodeId}>
        <summary>Parameters</summary>
        <ParamsEditor
          className="bench-node-params"
          part={part}
          params={node.params}
          onChange={(params) => actions.setParams(nodeId, params)}
          allowSavedDefaults={!isImported}
        />
      </details>
      {canAttach && stackSlot && (
        <div className="bench-node-slots">
          <button
            type="button"
            className="bench-attach-here"
            title="Same as clicking this part's marker in the 3D view"
            onClick={() => actions.attachAt(nodeId, stackSlot)}
          >
            + Attach on top
          </button>
        </div>
      )}
      {canAttach && openSlots.length > 0 && (
        <div className="bench-node-slots">
          {openSlots.map((slot) => (
            <button
              type="button"
              key={slot.name}
              className="bench-attach-here"
              onClick={() => actions.attachAt(nodeId, slot.name)}
            >
              + Attach: {slotLabel(slot.name)}
            </button>
          ))}
        </div>
      )}
      {kids.length > 0 && (
        <ul className="bench-child-list bench-child-list-nested">
          {kids.map((kid) => (
            <NodeTree
              key={kid.id}
              assembly={assembly}
              partsById={partsById}
              nodeExtents={nodeExtents}
              nodeId={kid.id}
              actions={actions}
              selectedId={selectedId}
              canAttach={canAttach}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
