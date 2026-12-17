import { useEffect, useMemo, useRef, useState } from "react";
import { BufferGeometry } from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import FieldHint from "./components/FieldHint.jsx";
import ImportFlow from "./components/bench/ImportFlow.jsx";
import JointSelect from "./components/bench/JointSelect.jsx";
import NameBenchModal from "./components/bench/NameBenchModal.jsx";
import NodeTree from "./components/bench/NodeTree.jsx";
import FoldSelect from "./components/bench/FoldSelect.jsx";
import PresetsPanel from "./components/bench/PresetsPanel.jsx";
import RulerIcon from "./components/RulerIcon.jsx";
import SpinButtons from "./components/SpinButtons.jsx";
import ParamsEditor from "./components/ParamsEditor.jsx";
import CommandPalette from "./components/CommandPalette.jsx";
import SidebarResizer from "./components/SidebarResizer.jsx";
import SidebarToggle from "./components/SidebarToggle.jsx";
import StlViewer from "./components/StlViewer.jsx";
import UndoRedoButtons from "./components/UndoRedoButtons.jsx";
import {
  FOLD_MODES,
  MAX_ATTACHED,
  ROOT_ID,
  addChild,
  benchName,
  bodyTags,
  canAttach,
  childrenOf,
  compileToScad,
  createAssembly,
  descendantIds,
  getNode,
  moveChild,
  normalizeSpin,
  occupiedSlotNames,
  removeChild,
  rotateChild,
  screwedApplies,
  setAssemblyName,
  setCropTo,
  setFold,
  updateChildAnchor,
  updateChildJoint,
  updateChildOverlap,
  updateChildShift,
  updateChildSpin,
  updateNodeParams,
} from "./lib/assembly.js";
import { useGlobalOverrides } from "./hooks/useGlobalOverrides.js";
import { useRender } from "./hooks/useRender.js";
import { useBenchHistory } from "./hooks/useBenchHistory.js";
import { useBenchPresets } from "./hooks/useBenchPresets.js";
import { useBenchSession } from "./hooks/useBenchSession.js";
import { useUndoShortcuts } from "./hooks/useUndoShortcuts.js";
import { useCommandDrop, useCommandHome, useCommands } from "./hooks/useCommands.js";
import { useWebMcpTab } from "./hooks/useWebMcp.js";
import { useFileDrop } from "./hooks/useFileDrop.js";
import { launchFileKind } from "./lib/launchFiles.js";
import { useHiddenLibrary } from "./hooks/useHiddenLibrary.js";
import { useSystemOrder } from "./hooks/useSystemOrder.js";
import { isFinishedEdit, partSections } from "./lib/catalogueUtils.js";
import { LAYERLING_COPY_TITLE, useLayerlingCopy } from "./hooks/useLayerlingCopy.js";
import { SLICER_OPEN_TITLE, useSlicerOpen } from "./hooks/useSlicerOpen.js";
import { SOLIDCRAFT_SEND_TITLE, useSolidCraftSend } from "./hooks/useSolidCraftSend.js";
import { CONFIG_EXTENSION, configToJson, parseBenchConfig, serializeBenchConfig } from "./lib/benchConfig.js";
import {
  centeredToWorld,
  parseMarkerId,
  rootSlots,
  sceneMarkers,
  slotFootprint,
  slotInDirection,
} from "./lib/benchLayout.js";
import { defaultBenchName, exportFilename } from "./lib/benchName.js";
import { listedPresets, presetAssembly } from "./lib/cataloguePresets.js";
import { SITE_URL, builtin, copyLink, partCommand, presetCommand } from "./lib/commandCatalog.js";
import { showCommandHud } from "./lib/commandHud.js";
import { isNativeApp } from "./lib/nativeApp.js";
import { modelFile, shareOrCopyLink, shareableAppLink } from "./lib/share.js";
import { reserveEasyPrintTab, uploadToEasyPrint } from "./lib/easyPrint.js";
import { chordText } from "./lib/shortcuts.js";
import { PIN_MARKER_ID, boxClearances, pinTarget, pinnedShift, snappedOnFace } from "./lib/benchMeasure.js";
import { boxTopCenter, nodeWorldBoxes, pickNodeAt } from "./lib/benchPick.js";
import { deletePreset, savePreset } from "./lib/benchPresets.js";
import {
  NO_EXTENTS,
  WORLD_FRAME,
  attachedFrame,
  attachedResizeAxes,
  ghostToWorld,
  guardNote,
  guardResize,
  handlesToWorld,
  mergeExtents,
  resizeGhost,
  rootBoxFor,
  sameParams,
  toFrame,
  toWorld,
  worldBoundsOf,
} from "./lib/benchResize.js";
import {
  getBenchSession,
  loadBenchConfig,
  redoBench,
  replaceBenchSession,
  setBenchAssembly,
  setBenchImportedParts,
  undoBench,
} from "./lib/benchSession.js";
import { downloadBlob } from "./lib/download.js";
import { ignoresShortcut, isBehindOpenDialog } from "./lib/isEditableTarget.js";
import { faceMeasurements, holeGuides, holeMarkers } from "./lib/holesOverlay.js";
import { meshExtents } from "./lib/meshExtents.js";
import { weldVertices } from "./lib/meshWeld.js";
import { outsideDimensions } from "./lib/outsideDimensions.js";
import { getCachedRender, renderPart } from "./lib/openscad-client.js";
import { friendlyRenderError } from "./lib/renderError.js";
import {
  axisLetter,
  boxEdges,
  dragResize,
  handlesForBox,
  mirrorHandleId,
  resizeAxes,
  resizeText,
  stepResize,
  typedResize,
  viewerHandles,
} from "./lib/resize.js";
import { fitGridCounts, mountOffset, reseatedAnchor, sideMountAnchor } from "./lib/slots.js";
import { analyzeFace } from "./lib/snapCandidates.js";
import { getGridSnap } from "./lib/uiPrefs.js";
import { getOverrides, resolveAttachedParams, resolveParams } from "./lib/userOverrides.js";
import {
  attachSpin,
  isSideSlot,
  nodeSlotFrame,
  nodeSpinAxis,
  nodeWorldFrame,
  nodeWorldMount,
  nudgedShift,
} from "./lib/benchOrientation.js";
import { FOLD_MODE_LABELS, activeFold, bodyTagOf, foldPlan, foldSpec } from "./lib/benchFold.js";
import { rotateAbout } from "./lib/rotateDial.js";
import { askConfirm } from "./lib/confirm.js";
import { slotLabel } from "./lib/labels.js";
import { stlBodiesTo3mf } from "./lib/threeMfWrite.js";
import { exportLicences } from "./lib/licences.js";
import { OPENSCAD_PROJECT_TITLE, buildScadProject, projectPart } from "./lib/scadProjectClient.js";
import ExportHeading from "./components/ExportHeading.jsx";
import ExportPanel from "./components/ExportPanel.jsx";

// Debounce between the last assembly edit and the re-render it triggers,
// so typing a parameter value doesn't compile once per keystroke.
const RENDER_DEBOUNCE_MS = 250;

// Whether every part of `assembly` has been measured (its standalone
// render's extents) with the parameters it has now. A fold places its
// cut from those sizes (nodeWorldFrame()), so it waits for them: one
// measured a step behind would put the cut in the wrong place.
function measuredNow(measured, assembly) {
  return [assembly.root, ...assembly.nodes].every((n) => sameParams(measured.params.get(n.id), n.params));
}

// A part without resize axes: one array for every render, so the
// memos that follow the axes don't rebuild on each of them.
/** @type {import("./lib/resize.js").ResizeAxis[]} */
const NO_AXES = [];

// The sidebar fields' explanations, shared by each field's hover title
// and its touch-screen hint so the two cannot drift apart.
const benchNameHint = "The name used for downloaded files. If empty, you're asked on the first download.";
const rootCropHint = "Cut away anything attached that sticks out past this part's outline";

// The arrow keys' directions: → is [1, 0], ↑ [0, 1]. They nudge the
// selected part across its slot (nudgeSelected()) or, with Move armed,
// step it to the next open slot that way, in root's own x/y frame
// (stepSelected()).
// How far one press nudges with the Grid off, as in Holes.
const NUDGE_OFF_MM = 0.5;
// A finger's reach for Measure's snap points, in screen pixels, as in
// Holes: the model-scaled reach is a few pixels on a zoomed-out bench.
const TOUCH_SNAP_PX = 22;
// Nothing to draw: Measure off, or nothing under it.
const NO_MEASURE = { guides: [], labels: [], markers: [] };

// Whether two of Measure's hover records are the same spot on the same
// face, so a pointer resting there sets no state.
function sameMeasureSpot(a, b) {
  if (!a || !b) return a === b;
  return (
    a.buffer === b.buffer &&
    a.face === b.face &&
    a.snapId === b.snapId &&
    a.point.every((v, i) => v === b.point[i])
  );
}
const ARROW_DIRECTIONS = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowUp: [0, 1],
  ArrowDown: [0, -1],
};

// compileToScad() for one tree and parts map, memoised on both (each is
// immutable: every edit makes a new tree, every import a new Map). The
// preview looks its result up in the render cache on every edit before
// any render starts, and the render itself, or an export, would otherwise
// compile the same tree again. A throw (a part missing from the
// catalogue, a pin joint without the pin) is kept as well and handed back
// where the render runs, so it still becomes that render's error rather
// than an exception in the middle of React's commit.
const compiledTrees = new WeakMap();
function compiledTree(assembly, partsById) {
  const hit = compiledTrees.get(assembly);
  if (hit?.partsById === partsById) return hit;
  const importedFiles = new Map();
  let entry;
  try {
    const scadSource = compileToScad(assembly, partsById, importedFiles);
    entry = { partsById, scadSource, importedFiles, error: null };
  } catch (error) {
    entry = { partsById, scadSource: null, importedFiles, error };
  }
  compiledTrees.set(assembly, entry);
  return entry;
}

// One body of an assembly as STL — `tag` picks it ("all", "root", or a
// joint child's own id; see assembly.js's bodyTags()). The generated
// source is the same for every tag; only the -D part= selector differs.
function renderBody(assembly, partsById, globalOverrides, tag, options) {
  const { scadSource, importedFiles, error } = compiledTree(assembly, partsById);
  if (error) return Promise.reject(error);
  return renderPart({ scadSource, part: tag, importedFiles, globalOverrides }, options);
}

// The whole assembly's render if the cache still has it (an undo back to
// a bench rendered before, the bench's name typed — the name isn't in the
// source), so it shows at once with no "rendering" state; null for a tree
// that doesn't compile, whose render then reports why.
function cachedPreview({ assembly, partsById, globalOverrides }) {
  const { scadSource, importedFiles, error } = compiledTree(assembly, partsById);
  if (error) return null;
  return getCachedRender({ scadSource, part: "all", importedFiles, globalOverrides });
}

// The Bench: a root part, parts attached to its slots (and theirs), one
// preview of the whole assembly. Any part, the root too, is selected by
// clicking it in the scene (where its place is known: benchPick.js) or
// its name in the sidebar ("Select root" for the root). A selected
// catalogue part whose entry has `resize` — the root, or a part attached
// anywhere in the tree — gets TinkerCAD's handles (lib/resize.js, as in
// the Library), on its own exact frame (lib/benchResize.js): a drag shows
// a ghost of the new size and commits one parameter change on release,
// which never takes a slot out from under a part attached to it
// (benchResize.js's guard). Imported meshes have none. Every change to
// the bench, Start over and a loaded config included, is a step in its
// undo history (lib/benchSession.js, which outlives this component).
//
// `cataloguePresets` are the catalogue's named setups
// (lib/cataloguePresets.js), which the start picker finds by name beside
// the parts: one starts the bench as its short link does.
/**
 * @param {{
 *   parts: any[],
 *   cataloguePresets: import("./lib/cataloguePresets.js").Preset[],
 *   sidebarCollapsed: boolean,
 *   onToggleSidebar: () => void,
 * }} props
 */
export default function Bench({ parts, cataloguePresets, sidebarCollapsed, onToggleSidebar }) {
  const globalOverrides = useGlobalOverrides();
  const catalogueById = useMemo(() => new Map(parts.map((p) => [p.id, p])), [parts]);
  // The tree and the imported meshes live in lib/benchSession.js, not
  // here: this component unmounts whenever the Library tab is up, and the
  // bench has to survive that (and App.jsx mirrors it into the URL). The
  // setters take a value or an updater, so the edits below read as before.
  // `assembly` is null until a root is chosen; `notice` is App's message
  // when a bench in the URL couldn't be restored (shown like a config
  // error, below).
  const session = useBenchSession();
  const { assembly, importedParts, notice } = session;
  const setAssembly = setBenchAssembly;
  const setImportedParts = setBenchImportedParts;
  const partsById = useMemo(
    () => new Map([...catalogueById, ...importedParts]),
    [catalogueById, importedParts],
  );

  // Each node's own measured extents (node id, "root" or a child's ->
  // [x,y,z]) and the parameters they were measured with — benchResize.js's
  // NodeExtents. The parameters say whether a node's extents are still its
  // own: after a resize they are the old size until the new render lands.
  const [measured, setMeasured] = useState(NO_EXTENTS);
  const nodeExtents = measured.extents;
  // The nodes whose own standalone render failed in the last round of
  // measuring (sorted ids): they have no size, so a fold, placed from
  // every part's size, can't be worked out until they do.
  const [unmeasured, setUnmeasured] = useState(/** @type {string[]} */ ([]));
  // { parentId, slotName } awaiting a part choice; from Measure's pin also
  // `at`, the offset from the slot the part is to land at.
  const [pendingSlot, setPendingSlot] = useState(null);
  const [pendingJoint, setPendingJoint] = useState("fused");
  const [importMode, setImportMode] = useState(null); // null | "root" | "child"
  // A model file the user already gave the import flow — dropped on a part
  // picker, the empty tab or the palette — which it reads as it opens.
  const [importFile, setImportFile] = useState(null);
  // An export waiting for the bench to be named: the function to run with
  // the name, once NameBenchModal has one (see withName()). Null otherwise.
  const [pendingExport, setPendingExport] = useState(null);
  // The selected node — picked by clicking the part in the scene or its
  // name in the sidebar ("Select root" for the root). Either gets Crop and
  // its handles, when it has any; an attached part also its rotate, move
  // and delete controls. The root has nothing to spin against or move to,
  // and removing it would remove everything.
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  // "Move" is armed for the selected part: the next open marker clicked
  // re-seats it there instead of opening the attach picker. Only
  // meaningful while something is selected; every selection change
  // (selectNode()) disarms it.
  const [moveMode, setMoveMode] = useState(false);
  // The viewer's Measure toggle (bench.measure, E). On, with an attached
  // part selected, it shows how far that part's sides are from the sides
  // of the part it sits on; with none selected, the face under the
  // pointer gets its guides and the distances to its edges, as in Holes,
  // and a click drops a pin there: a slot marker at exactly that spot.
  // Not also held on Alt, as Holes has it: Alt turns the selected part
  // here.
  const [measureOn, setMeasureOn] = useState(false);
  // What the pointer is over: { buffer, face, point, snapId, linePoint },
  // good for the mesh it was read from.
  const [measureHover, setMeasureHover] = useState(null);
  // The pin: { assembly, parentId, slotName, at, point, face }. Good for
  // the bench it was dropped on: any change may have taken its slot.
  const [measurePin, setMeasurePin] = useState(null);
  // Why the last click dropped no pin.
  const [measureNote, setMeasureNote] = useState(null);
  // The viewer's "Folded" toggle is on (its toolbar, with a fold set): the
  // viewer shows the folded body as it exports instead of the bench.
  // Only while nothing else is going on — a selection, an armed move, a
  // part being attached or imported all need the bench itself, and take
  // the viewer back to it (`showingLayout`) without turning this off.
  const [layoutView, setLayoutView] = useState(false);
  // Bumped by "Retry preview", so the nodes' own extents are tried again
  // along with the assembly render (useRender's retry()).
  const [extentsRetry, setExtentsRetry] = useState(0);
  // Saved setups (lib/benchPresets.js) and whatever the last config
  // load/save had to complain about — shown in the presets panel, on the
  // start screen or in the sidebar, whichever is up, with the session's
  // own restore `notice` as the fallback.
  const presets = useBenchPresets();
  const [configError, setConfigError] = useState(null);
  const shownError = configError ?? notice;
  // The last handle commit: the node it resized and the parameters it set
  // (the very object, so any other change to them — a sidebar edit, an
  // undo — no longer matches), the tree it made and the printer settings
  // it rendered with (an edit to another part keeps this one's
  // parameters, a Settings change the whole tree, and neither render is
  // the commit's), the box it predicts (in the part's handle frame), and
  // the ghost (in world space) shown until the assembly's render for it
  // lands. `key` is its undo step's coalescing key (a run of arrow presses
  // shares one) and `from` the box its label counts from (see
  // onHandleStep()).
  const [pending, setPending] = useState(null);
  // Why the guard changed or refused the last arrow step or typed size on
  // a handle ("3 would move attached parts"), for the handles'
  // aria-valuetext and hover readout: { params (the part's parameters it
  // is about, as `pending`), axes, text }. It explains that one gesture, so
  // it goes when the handle loses focus, another gesture starts, the
  // selection changes or the parameters do. A drag sets none: its label
  // said so while it ran, and a mouse user's handle has no focus to lose,
  // so the note would hang on until the next edit.
  const [guardStep, setGuardStep] = useState(null);
  // The tree a handle drag or a typed size committed: it renders at once,
  // its root's own extents first, instead of waiting out the typing
  // debounce. Read by the effects that schedule those renders.
  const immediateTree = useRef(null);
  // The tree a sidebar tick or list choice made: its preview renders at
  // once, its extents after the debounce (nodeActions.setParams()).
  const immediatePreview = useRef(null);
  // The sidebar, for revealing a node's parameters (revealParams()).
  const sidebarRef = useRef(null);

  // Undo and redo (lib/benchSession.js). A step can take away the
  // selected part, so the selection (and an armed Move) goes with it.
  const history = useBenchHistory();
  function afterHistoryStep(took) {
    if (!took) return;
    setPending(null);
    setGuardStep(null);
    const restored = getBenchSession().assembly;
    if (selectedNodeId && !(restored && getNode(restored, selectedNodeId))) selectNode(null);
  }
  const undo = () => afterHistoryStep(undoBench());
  const redo = () => afterHistoryStep(redoBench());
  useUndoShortcuts({ onUndo: undo, onRedo: redo });

  // The Bench's own keys, one listener for the component's lifetime that
  // reads the latest handler through a ref (the handler closes over this
  // render's state and helpers). App.jsx's own keydown handler covers
  // Settings and mode-switching; this one is local because the state it
  // acts on is local too.
  //
  // Escape backs out of whichever is up — the import flow first (it's on
  // top when both are technically "open"), then the attach-a-part picker,
  // then the name-before-export ask, then move mode, then the selection.
  // The rest act on the selected part, and only with no modal up (the
  // Bench's own or anyone else's), no Cmd/Ctrl/Alt held and the key not
  // meant for a field (lib/isEditableTarget.js's ignoresShortcut()):
  // Delete/Backspace removes it (subtree and all, like the sidebar's ✕),
  // M arms/disarms move mode, an arrow key nudges it a grid step across
  // its slot (Shift: ten) or, with Move armed, steps it to the next open
  // slot that way — none of them for the root, which is never removed,
  // moved, nudged or stepped. Escape with someone else's dialog up (Settings) is left to
  // that dialog. A key something nearer its target already took (a
  // focused resize handle's arrows, the View menu's Esc) is theirs.
  // What D and R do is defined further down (the exports, the node
  // actions); the handler reaches them through refs set there.
  const downloadShortcutRef = useRef(/** @type {(() => void) | null} */ (null));
  const turnShortcutRef = useRef(/** @type {((id: string, delta: number) => void) | null} */ (null));
  const keyHandlerRef = useRef(null);
  keyHandlerRef.current = (e) => {
    if (e.defaultPrevented) return;
    if (e.key === "Escape") {
      if (importMode) endImport();
      else if (pendingSlot) setPendingSlot(null);
      else if (pendingExport) setPendingExport(null);
      // Someone else's dialog (Settings) is up: Escape is for closing that.
      else if (isBehindOpenDialog()) return;
      else if (moveMode) setMoveMode(false);
      else if (selectedNodeId) selectNode(null);
      else if (measureOn && measurePin) setMeasurePin(null);
      return;
    }
    if (importMode || pendingSlot || pendingExport || !assembly || ignoresShortcut(e)) return;
    // With or without a selection: B selects the base part (its handles
    // and parameters), D downloads the bench, E turns Measure on or off.
    // Held down, each acts once.
    const letter = e.key.length === 1 ? e.key.toLowerCase() : "";
    if (letter === "b" || letter === "d" || letter === "e") {
      // Taken here: D opens the name prompt on an unnamed bench, and the
      // key's own character would be typed into its field.
      e.preventDefault();
      if (e.repeat) return;
      if (letter === "b") selectNode(ROOT_ID);
      else if (letter === "e") toggleMeasure();
      else downloadShortcutRef.current?.();
      return;
    }
    if (!selectedNodeId || !getNode(assembly, selectedNodeId)) return;
    // removeChild(root) would take every node with it, and the root has
    // no slot to move or step to.
    if (selectedNodeId === ROOT_ID) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault(); // Backspace is "back" in some browsers
      removeSelected();
    } else if (e.key === "m" || e.key === "M") {
      setMoveMode((armed) => !armed);
    } else if (letter === "r") {
      // A quarter turn on its slot, as the turn buttons over the part
      // do: clockwise, or counter-clockwise with Shift.
      turnShortcutRef.current?.(selectedNodeId, e.shiftKey ? 90 : -90);
    } else if (e.key in ARROW_DIRECTIONS) {
      e.preventDefault(); // not a page scroll
      if (moveMode) stepSelected(ARROW_DIRECTIONS[e.key]);
      else nudgeSelected(ARROW_DIRECTIONS[e.key], e.shiftKey);
    }
  };
  useEffect(() => {
    const onKeyDown = (e) => keyHandlerRef.current?.(e);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const rootPart = assembly ? partsById.get(assembly.root.partId) : null;
  // Whether another part may be attached (assembly.js's MAX_ATTACHED).
  // When not, nothing that would attach one is offered: no markers
  // outside move mode, no "+ Attach" buttons in the tree, and the header
  // says why.
  const roomToAttach = assembly ? canAttach(assembly) : false;

  // Every node's own standalone bounding box (its part rendered alone,
  // with its own params, no attach() context) — needed to enumerate
  // that node's own slots. A node's position elsewhere in the tree
  // never changes its own size, so this is exactly the same computation
  // for root and for any descendant. Cached by (file, module, params)
  // in openscad-client, and the parse of the result is memoised per
  // buffer in meshExtents(), so re-deriving nodes nothing changed about
  // on every assembly edit is two lookups, not a compile and a parse.
  //
  // A parameter being typed is the exception: each keystroke gives the
  // edited node params nobody has rendered yet, and its standalone
  // render is a full compile — queued, in the worker's FIFO, ahead of
  // the assembly render the edit is really for. So when any node needs
  // a real render, wait out the same debounce the assembly render uses
  // (typing "20" then costs one render of 20, not one of 2 and one of
  // 20); when every node is already in the cache — a rotate, a joint or
  // offset change, a move, a crop — resolve at once, as before. A handle
  // commit (immediateTree) is a finished change, not typing: its renders
  // start at once too — the parts' own first, the unchanged ones straight
  // from the cache — so the handles move onto the resized part's measured
  // box before the assembly lands.
  //
  // Each entry keeps the parameters it was measured with, and a round that
  // measures every node as before keeps the old state object
  // (benchResize.js's mergeExtents()), so the markers, boxes and slot
  // lists built from it don't rebuild on an edit that resized nothing.
  useEffect(() => {
    if (!assembly) {
      setMeasured(NO_EXTENTS);
      setUnmeasured([]);
      return;
    }
    let cancelled = false;
    const controller = new AbortController();
    let timer = null;
    const allNodes = [
      { id: ROOT_ID, partId: assembly.root.partId, params: assembly.root.params },
      ...assembly.nodes,
    ];
    const requestFor = (part, node) => ({
      scadFile: part.file,
      module: part.module,
      params: node.params,
      globalOverrides,
    });
    const compute = async () => {
      // allSettled, not all: one node's own standalone render hitting
      // the known openscad-wasm resource limit (see renderError.js
      // — the same WASM build the main assembly render already works
      // around) shouldn't cost every OTHER node its markers too, and
      // shouldn't surface as an unhandled rejection either.
      const results = await Promise.allSettled(
        allNodes.map(async (n) => {
          const part = partsById.get(n.partId);
          if (part.kind === "imported") return [n.id, part.extents, n.params];
          const stl = await renderPart(requestFor(part, n), { signal: controller.signal });
          return [n.id, meshExtents(stl), n.params];
        }),
      );
      if (cancelled) return;
      const entries = [];
      const failed = [];
      results.forEach((result, i) => {
        if (result.status === "fulfilled") entries.push(result.value);
        else if (result.reason?.name !== "AbortError") {
          failed.push(allNodes[i].id);
          console.warn("Bench: couldn't get this node's own extents (its slots won't show):", result.reason);
        }
      });
      setMeasured((prev) => mergeExtents(prev, entries));
      failed.sort();
      setUnmeasured((prev) => (prev.join("\n") === failed.join("\n") ? prev : failed));
    };
    const allCached = allNodes.every((n) => {
      const part = partsById.get(n.partId);
      return part.kind === "imported" || getCachedRender(requestFor(part, n)) !== null;
    });
    // One millisecond behind the assembly render's own debounce (useRender,
    // below): timers of equal length fire in the order they were set, and
    // this effect is declared first, so with equal delays the edited node's
    // standalone render would enter the worker's queue ahead of the
    // assembly render the edit is for — the preview then waited for both,
    // on a phone a whole render late. Its markers and selection box can
    // follow one render later; the picture cannot.
    if (allCached || immediateTree.current === assembly) compute();
    else timer = setTimeout(compute, RENDER_DEBOUNCE_MS + 1);
    return () => {
      cancelled = true;
      controller.abort();
      if (timer !== null) clearTimeout(timer);
    };
  }, [assembly, partsById, globalOverrides, extentsRetry]);

  // Re-render the whole assembly (debounced) whenever it changes. No
  // assembly ("Start over") drops the old bench's mesh and outside
  // dimensions now, not when (or if) the next root's render replaces them.
  const renderKey = useMemo(
    () => (assembly ? { assembly, partsById, globalOverrides } : null),
    [assembly, partsById, globalOverrides],
  );
  const preview = useRender(
    renderKey,
    (key, signal) => renderBody(key.assembly, key.partsById, key.globalOverrides, "all", { signal }),
    {
      delay: (key) =>
        key.assembly === immediateTree.current || key.assembly === immediatePreview.current
          ? 0
          : RENDER_DEBOUNCE_MS,
      cached: cachedPreview,
      formatError: (err) =>
        err.name === "AbortError"
          ? "The render was cancelled. Retry the preview."
          : friendlyRenderError(err.message),
    },
  );
  const stlBuffer = preview.result;
  const { status, error: renderError, setError: setRenderError } = preview;

  // The folded view's render: the folded body, exactly as an export
  // makes it (renderAssembly()), following the bench as it changes. Its
  // key waits for the parts' sizes, which the fold is placed from.
  const fold = assembly ? activeFold(assembly, partsById) : null;
  const showingLayout =
    layoutView && Boolean(fold) && !selectedNodeId && !moveMode && !pendingSlot && !importMode;
  // Why a fold can't be placed right now, when the reason is one waiting
  // won't fix: a part whose own render failed (unmeasured) has no size.
  const foldBlocked =
    fold && unmeasured.length > 0 && !measuredNow(measured, assembly)
      ? `Can't work out where the fold goes: ${unmeasured
          .map((id) => partsById.get(getNode(assembly, id)?.partId)?.name ?? id)
          .join(", ")} didn't render on its own, so its size isn't known. Retry the preview.`
      : null;
  const layoutKey = useMemo(
    () =>
      showingLayout && measuredNow(measured, assembly)
        ? { assembly, partsById, globalOverrides, measured }
        : null,
    [showingLayout, assembly, partsById, globalOverrides, measured],
  );
  const layout = useRender(
    layoutKey,
    (key, signal) =>
      renderAssembly(bodyTagOf(key.assembly, activeFold(key.assembly, key.partsById).id), { signal }),
    {
      delay: RENDER_DEBOUNCE_MS,
      formatError: (err) =>
        err.name === "AbortError"
          ? "The render was cancelled. Retry the preview."
          : friendlyRenderError(err.message),
    },
  );
  // What the viewer shows: the bench, or its body folded for printing.
  // Until the folded body has rendered (the first time, and again after
  // an edit), the bench stays up without its markers, so the viewer and
  // its toolbar — the toggle back included — never drop out for a
  // placeholder.
  const layoutShown = showingLayout && Boolean(layout.result);
  const viewBuffer = layoutShown ? layout.result : stlBuffer;
  const viewError = showingLayout ? (foldBlocked ?? layout.error) : renderError;
  const viewStatus = showingLayout
    ? foldBlocked
      ? "error"
      : layoutKey
        ? layout.status
        : "rendering"
    : status;

  const rootExtents = nodeExtents.get(ROOT_ID) ?? null;
  const dimensions = useMemo(
    () => (viewBuffer ? outsideDimensions(meshExtents(viewBuffer)) : null),
    [viewBuffer],
  );

  const allSlots = useMemo(
    () => rootSlots(rootPart, assembly?.root.params, rootExtents),
    [rootPart, rootExtents, assembly?.root.params],
  );

  const occupied = useMemo(() => (assembly ? occupiedSlotNames(assembly, ROOT_ID) : new Set()), [assembly]);
  // Not the ones slots.js marks `unlisted` (the anchor on each single side
  // hole): `allSlots` has them so a part an older bench put there is
  // still placed, and nothing new goes on one.
  const openSlots = useMemo(
    () => allSlots.filter((s) => !occupied.has(s.name) && !s.unlisted),
    [allSlots, occupied],
  );

  // Every root slot's world position, occupied or not — a deeper node's
  // own exposed "bot" marker needs this even when the root slot it (or
  // an ancestor of it) attaches through is already taken.
  const rootSlotWorldPositions = useMemo(() => {
    const m = new Map();
    if (!rootExtents) return m;
    for (const s of allSlots) m.set(s.name, centeredToWorld(s.point, rootExtents));
    return m;
  }, [allSlots, rootExtents]);

  const markers = useMemo(
    () =>
      sceneMarkers({
        assembly,
        partsById,
        openRootSlots: openSlots,
        rootExtents,
        rootSlotWorldPositions,
        nodeExtents,
      }),
    [assembly, partsById, openSlots, rootExtents, rootSlotWorldPositions, nodeExtents],
  );

  // In move mode the markers are the places the selected part can go, so
  // the ones standing on the part itself or anything attached to it
  // (its own open "bot", a stacked child's) are left out — moveChild()
  // would refuse those anyway, but a marker that does nothing is worse
  // than no marker. Outside move mode a marker means "attach here", so
  // a full bench shows none at all.
  const shownMarkers = useMemo(() => {
    if (!assembly) return markers;
    if (!moveMode || !selectedNodeId) return roomToAttach ? markers : [];
    const subtree = descendantIds(assembly, selectedNodeId).add(selectedNodeId);
    return markers.filter((m) => !subtree.has(parseMarkerId(m.id).parentId));
  }, [markers, moveMode, selectedNodeId, assembly, roomToAttach]);

  // Where each node's body is, for click-to-select and the selection
  // outline — only the nodes whose place can be known without redoing
  // BOSL2's rotation (see benchPick.js); the rest select from the sidebar.
  const nodeBoxes = useMemo(
    () => nodeWorldBoxes({ assembly, partsById, rootSlotWorldPositions, nodeExtents }),
    [assembly, partsById, rootSlotWorldPositions, nodeExtents],
  );

  // --- Measure -----------------------------------------------------------------
  // `measuring`: on, and the bench itself on screen with no move armed
  // (its markers mean "go here" then). `pinning`: no attached part is
  // selected, so the pointer measures faces and a click drops the pin.
  const attachedSelected =
    !!assembly && !!selectedNodeId && selectedNodeId !== ROOT_ID && !!getNode(assembly, selectedNodeId);
  const measuring = measureOn && !!assembly && !showingLayout && !moveMode;
  const pinning = measuring && !attachedSelected;
  // The mesh on screen, welded: a face is found by walking shared
  // vertices (snapCandidates.js), and an STL has none. Its triangles keep
  // their order, so the viewer's hit index is this one's. Only while
  // pinning: a large bench takes a moment to weld.
  const measureMesh = useMemo(() => {
    if (!pinning || !viewBuffer) return null;
    const parsed = new STLLoader().parse(viewBuffer);
    const stripped = new BufferGeometry();
    stripped.setAttribute("position", parsed.getAttribute("position"));
    const topo = weldVertices(stripped, 1e-3);
    topo.computeBoundingBox();
    const { min, max } = topo.boundingBox;
    const largest = Math.max(max.x - min.x, max.y - min.y, max.z - min.z);
    // How near a snap point catches the pointer, and how big its dot is:
    // scaled to the bench, as Holes scales them to its model.
    return { topo, reach: Math.max(1.5, 0.04 * largest), dot: Math.max(0.6, 0.018 * largest) };
  }, [pinning, viewBuffer]);
  useEffect(() => () => measureMesh?.topo.dispose(), [measureMesh]);

  // Where a hit lands once it has snapped (benchMeasure.js), on which
  // face. No centre circle among the guides: a bolt circle is a hole's.
  function measureAt(hit) {
    const face = measureMesh && analyzeFace(measureMesh.topo, hit.faceIndex, { radius: 0 });
    if (!face) return null;
    const reach =
      hit.touch && hit.mmPerPx ? Math.max(measureMesh.reach, TOUCH_SNAP_PX * hit.mmPerPx) : measureMesh.reach;
    return { buffer: viewBuffer, face, ...snappedOnFace(face, hit, reach, getGridSnap()) };
  }

  function hoverMeasure(hit) {
    const next = hit ? measureAt(hit) : null;
    setMeasureHover((previous) => (sameMeasureSpot(previous, next) ? previous : next));
  }

  // A click on a face while pinning: the pin goes to the snapped spot,
  // hung on the nearest open slot of that face. A face with no open slot
  // can't take one, so there the click does what it does without
  // Measure, and selects the part.
  function pinMeasure(hit) {
    const spot = measureAt(hit);
    if (!spot) return;
    setMeasureHover(spot);
    const target = pinTarget({
      assembly,
      partsById,
      markers,
      boxes: nodeBoxes,
      point: spot.point,
      normal: spot.face.normal,
    });
    if (target && roomToAttach) {
      setMeasureNote(null);
      setMeasurePin({ assembly, ...target, point: spot.point, face: spot.face });
      return;
    }
    setMeasurePin(null);
    const id = pickNodeAt(nodeBoxes, hit.point);
    if (id && id !== selectedNodeId && !target) {
      setMeasureNote(null);
      selectNode(id);
      revealParams(id);
    } else {
      setMeasureNote(
        target
          ? `${MAX_ATTACHED} parts attached, the most a bench holds: remove one before pinning another.`
          : "No open slot on that face to pin a part to.",
      );
    }
  }

  function toggleMeasure() {
    setMeasureOn((on) => !on);
    setMeasureHover(null);
    setMeasurePin(null);
    setMeasureNote(null);
  }

  const measureSpot = pinning && measureHover?.buffer === viewBuffer ? measureHover : null;
  const pin = pinning && measurePin?.assembly === assembly ? measurePin : null;
  // What Measure draws: the selected part's distances to its parent's
  // sides, from the two boxes (so they move with an arrow key before the
  // render does); or the hovered face's guides, snap points and the
  // distances from the spot a click would take — the pin's, with the
  // pointer off the model.
  const measureOverlay = useMemo(() => {
    if (!measuring) return NO_MEASURE;
    if (attachedSelected) {
      const node = getNode(assembly, selectedNodeId);
      const box = nodeBoxes.get(selectedNodeId);
      const parentBox = nodeBoxes.get(node.parentId);
      const frame = nodeSlotFrame(assembly, partsById, selectedNodeId);
      if (!box || !parentBox || !frame) return NO_MEASURE;
      const normal = frame.map((row) => row[2]);
      return { ...boxClearances(box, parentBox, normal), markers: [] };
    }
    const face = measureSpot?.face ?? pin?.face ?? null;
    const dots = [];
    if (pin) dots.push({ id: PIN_MARKER_ID, x: pin.point[0], y: pin.point[1], z: pin.point[2] });
    if (!face) return { guides: [], labels: [], markers: dots };
    const own = faceMeasurements(face, measureSpot?.point ?? pin.point);
    const hover = measureSpot && {
      faceKey: face.key,
      snapId: measureSpot.snapId,
      linePoint: measureSpot.linePoint,
    };
    // Display only: a click goes to the face and snaps to the same point,
    // and a dot that took it would also stop the hover under it.
    const snaps = holeMarkers({
      doc: { holes: [] },
      selectedIds: [],
      hover,
      guideFace: face,
      snapOn: true,
      snapDot: measureMesh?.dot ?? 0.6,
    }).map((m) => ({ ...m, hitTest: false }));
    return {
      guides: [...holeGuides({ holes: [], selectedIds: [], guideFace: face, snapOn: true }), ...own.guides],
      labels: own.labels,
      markers: [...snaps, ...dots],
    };
  }, [
    measuring,
    attachedSelected,
    assembly,
    partsById,
    selectedNodeId,
    nodeBoxes,
    measureSpot,
    pin,
    measureMesh,
  ]);
  const sceneMarkersShown = useMemo(
    () => (measureOverlay.markers.length ? [...shownMarkers, ...measureOverlay.markers] : shownMarkers),
    [shownMarkers, measureOverlay],
  );

  // --- Resize handles on the selected part -------------------------------------
  // The root's stand on its box as placed (centred, unrotated); an
  // attached part's on its own exact frame (benchResize.js's
  // attachedFrame(), from benchOrientation.js's nodeWorldMount()), which
  // follows its slot, spin, shift, joint and mount offset — side slots
  // and stacks included. Everything below works in that frame, as the
  // root's handles always did; only what reaches the viewer (handles,
  // ghosts) and what comes back (a dragged point) crosses into world
  // space. A part whose place the model can't tell (one on an imported
  // part's own face, through an anchor other than "mount") and imported
  // meshes get none.
  const rootSelected = !!assembly && selectedNodeId === ROOT_ID;
  const handleNode = assembly && selectedNodeId ? getNode(assembly, selectedNodeId) : null;
  const handleNodeId = handleNode ? selectedNodeId : null;
  const handlePart = handleNode ? partsById.get(handleNode.partId) : null;
  const handleParams = handleNode?.params ?? null;
  const handleFullParams = useMemo(
    () => (handlePart ? { ...(handlePart.defaults ?? {}), ...handleParams } : null),
    [handlePart, handleParams],
  );
  // The frame the selected part's handles are built in: the world's for
  // the root, null for a part with no handles.
  const handleFrame = useMemo(() => {
    if (!handleNodeId || !handlePart || handlePart.kind === "imported") return null;
    if (handleNodeId === ROOT_ID) return WORLD_FRAME;
    const placed = nodeWorldMount(assembly, partsById, nodeExtents, handleNodeId);
    return placed ? attachedFrame(placed, mountOffset(handlePart, handleFullParams)) : null;
  }, [handleNodeId, handlePart, handleFullParams, assembly, partsById, nodeExtents]);
  // Whether the root has handles when selected, for "Select root"'s title.
  const rootParams = assembly?.root.params ?? null;
  const rootResizable = useMemo(
    () => !!rootPart && rootPart.kind !== "imported" && resizeAxes(rootPart, rootParams ?? {}).length > 0,
    [rootPart, rootParams],
  );
  const handleAxes = useMemo(() => {
    let axes = [];
    if (handleFrame === WORLD_FRAME) axes = resizeAxes(handlePart, handleFullParams);
    else if (handleFrame) axes = attachedResizeAxes(handlePart, handleFullParams);
    return axes.length ? axes : NO_AXES;
  }, [handleFrame, handlePart, handleFullParams]);
  // The slots the selected part's own children sit on, for the guard.
  const handleOccupied = useMemo(
    () => (handleNodeId ? occupiedSlotNames(assembly, handleNodeId) : new Set()),
    [assembly, handleNodeId],
  );
  const pendingNode = pending && assembly ? getNode(assembly, pending.nodeId) : null;
  const pendingCurrent = pending && pendingNode?.params === pending.params ? pending : null;
  // The box the handles stand on (in the part's frame), for the part's
  // current parameters only — a box from older ones would start a drag
  // from the wrong size and run the children guard against the wrong
  // slots. Measured (the part's own render, as the markers use) when that
  // was rendered for these parameters; else that render straight from the
  // cache when it exists but the measurement hasn't caught up (an undo
  // back to a size rendered before: read now, so a focused handle
  // survives the undo); else, while a handle commit renders, the box it
  // predicted. The frame's origin is the mating face, which a part's own
  // resize never moves, so a box predicted in it stays right. None on a
  // failed render: the error and its Undo take the handles' place. (The
  // render status is applied outside the memo, so the box — and the
  // handles, outline and fit box built on it — keep their identity as
  // renders start and land.)
  const frameBox = useMemo(() => {
    if (!handleFrame || !handleAxes.length) return null;
    const extents = measured.extents.get(handleNodeId);
    if (extents && sameParams(measured.params.get(handleNodeId), handleParams)) return rootBoxFor(extents);
    const cached = getCachedRender({
      scadFile: handlePart.file,
      module: handlePart.module,
      params: handleParams,
      globalOverrides,
    });
    if (cached) return rootBoxFor(meshExtents(cached));
    return pendingCurrent?.nodeId === handleNodeId ? pendingCurrent.box : null;
  }, [
    handleFrame,
    handleAxes,
    measured,
    handleNodeId,
    handleParams,
    handlePart,
    globalOverrides,
    pendingCurrent,
  ]);
  const handleBox = status === "error" ? null : frameBox;
  // A guard note about these parameters goes on the handles of the axes
  // it is about, so a screen reader hears why a step jumped or didn't
  // move ("… — 3 would move attached parts").
  const guardShown = guardStep && guardStep.params === handleParams ? guardStep : null;
  // The handles in the part's frame, which the gestures below work with...
  const frameHandles = useMemo(() => {
    if (!handleBox) return undefined;
    const handles = viewerHandles(handleBox, handleAxes, handleFullParams);
    if (!guardShown) return handles;
    return handles.map((h) =>
      h.axes.some((key) => guardShown.axes.includes(key))
        ? { ...h, valueText: `${h.valueText} — ${guardShown.text}` }
        : h,
    );
  }, [handleBox, handleAxes, handleFullParams, guardShown]);
  // ...and in the world, for the viewer.
  const shownHandles = useMemo(
    () => frameHandles && handlesToWorld(handleFrame, frameHandles),
    [frameHandles, handleFrame],
  );
  // The selection outline and fit box around the handles' box, so the two
  // never disagree (axis-aligned: exact at quarter-turn spins).
  const handleBounds = useMemo(
    () => (handleBox && handleFrame ? worldBoundsOf(handleFrame, handleBox) : null),
    [handleBox, handleFrame],
  );
  // The pending ghost stays while the assembly renders for the committed
  // size; a landed render, a cancel (idle), an error or any other change —
  // to the part's parameters, elsewhere in the tree (another part's
  // offset) or to the printer settings — ends it. A failed one offers its
  // Undo only under the same terms: after a later edit elsewhere the Undo
  // would take back that edit, not the size, and the error may be that
  // edit's.
  const pendingRendered =
    !!pendingCurrent &&
    pendingCurrent.tree === assembly &&
    pendingCurrent.globalOverrides === globalOverrides;
  const pendingShown = pendingRendered && status === "rendering" ? pendingCurrent : null;
  const handleFailed = pendingRendered && status === "error";
  // The viewer's Grid select, for a selected part with a free length to
  // drag. It follows the selection, not the handles: they drop out for a
  // moment after a sidebar edit (until the part's new size is measured)
  // or on a failed render, and the select would jump the toolbar, or close
  // under the pointer, with them.
  const gridShown = !!handleFrame && handleAxes.some((a) => !a.step);
  // An attached part with handles turns on its slot with an Alt-drag on
  // any of them (StlViewer's `rotation`): about its spin axis
  // (benchOrientation.js's nodeSpinAxis()), on a dial a little wider than
  // its footprint, from the spin it has. The root has no spin.
  const rotation = useMemo(() => {
    if (!handleBox || handleFrame === WORLD_FRAME || !handleFrame) return null;
    const pivot = nodeSpinAxis(assembly, partsById, nodeExtents, handleNodeId);
    if (!pivot) return null;
    const footprint = Math.hypot(handleBox.max[0] - handleBox.min[0], handleBox.max[1] - handleBox.min[1]);
    return { ...pivot, radius: Math.max(10, 0.6 * footprint), base: handleNode.spin ?? 0 };
  }, [handleBox, handleFrame, assembly, partsById, nodeExtents, handleNodeId, handleNode]);

  // What a drag started from, for its previews and its commit: the part,
  // its frame, box and full parameters at pointerdown and the slots its
  // children sit on, whatever renders land meanwhile.
  const dragStart = useRef(null);
  const findHandle = (id) => frameHandles?.find((h) => h.id === id) ?? null;
  const gestureFrom = (handle) => ({
    handle,
    nodeId: handleNodeId,
    part: handlePart,
    frame: handleFrame,
    box: handleBox,
    params: handleFullParams,
    axes: handleAxes,
    occupied: handleOccupied,
    rotation,
  });

  // A resize through the children guard, with the label that says what it
  // will commit and, when the guard stepped in, why. The label's change
  // counts from `from`: the gesture's start box, or where a run of arrow
  // presses started. Null for no change.
  function guarded(start, result, gridMm, from = start.box) {
    const out = guardResize({
      part: start.part,
      axes: start.axes,
      handle: start.handle,
      box: start.box,
      startParams: start.params,
      occupied: start.occupied,
      result,
      gridMm,
    });
    if (!out.result) return null;
    const note = guardNote(out.refused);
    const text = resizeText(start.handle, start.axes, from, out.result);
    return { result: out.result, note, text: note ? `${text} — ${note}` : text };
  }

  // One handle change, from a drag, a key or a typed size: an undo step
  // (a run of arrow presses on one handle is one), the changed values
  // merged into the part's current parameters, and the ghost of the new
  // size until its render lands. A change the guard kept at the start
  // value commits nothing; for a key or a typed size the handle's readout
  // says why (`noted`), a drag's label already did.
  function commitResize(start, change, { immediate, key = null, from = start.box, noted = true }) {
    if (!change) return;
    const current = getNode(assembly, start.nodeId);
    if (!current) return;
    const noteFor = (params) =>
      noted && change.note ? { params, axes: start.handle.axes, text: change.note } : null;
    if (!Object.keys(change.result.params).length) {
      setGuardStep(noteFor(current.params));
      return;
    }
    nodeActions.setParams(
      start.nodeId,
      { ...current.params, ...change.result.params },
      { key, label: `resize ${start.handle.axes.map(axisLetter).join(" and ")}` },
    );
    const next = getBenchSession().assembly;
    if (!next || next === assembly) return;
    const nextParams = getNode(next, start.nodeId).params;
    immediateTree.current = immediate ? next : null;
    setGuardStep(noteFor(nextParams));
    setPending({
      nodeId: start.nodeId,
      params: nextParams,
      tree: next,
      globalOverrides,
      box: change.result.box,
      key,
      from,
      // In world space: the ghost outlives the selection.
      ghost: ghostToWorld(start.frame, {
        ...resizeGhost(start.handle, start.axes, change.result.box),
        text: `${change.text} · rendering…`,
      }),
    });
  }

  const onHandleStart = (id) => {
    const handle = findHandle(id);
    dragStart.current = handle && handleBox ? gestureFrom(handle) : null;
    setGuardStep(null);
  };
  const dragChange = (id, worldPoint) => {
    const start = dragStart.current;
    if (!start || start.handle.id !== id) return null;
    const gridMm = getGridSnap();
    const result = dragResize({
      handle: start.handle,
      axes: start.axes,
      box: start.box,
      startParams: start.params,
      point: toFrame(start.frame, worldPoint),
      gridMm,
    });
    const change = guarded(start, result, gridMm);
    return change && { start, change };
  };
  const onHandlePreview = (id, point) => {
    const drag = dragChange(id, point);
    if (!drag) return null;
    const { start, change } = drag;
    // The dragged handle and its mirror ride on the ghost.
    /** @type {Record<string, number[]>} */
    const handlePoints = {};
    for (const h of handlesForBox(change.result.box, start.axes)) {
      if (h.id === id || h.id === mirrorHandleId(id)) handlePoints[h.id] = h.point;
    }
    return ghostToWorld(start.frame, {
      ...resizeGhost(start.handle, start.axes, change.result.box),
      text: change.text,
      handlePoints,
    });
  };
  const onHandleCommit = (id, point) => {
    const drag = dragChange(id, point);
    if (drag) commitResize(drag.start, drag.change, { immediate: true, noted: false });
  };
  const onHandleStep = (id, steps, modifiers) => {
    const handle = findHandle(id);
    if (!handle || !handleBox) return;
    const start = gestureFrom(handle);
    // Shift is ten steps of a length; ten Gridfinity units would be 420 mm.
    const free = handle.axes.every((key) => !handleAxes.find((a) => a.axis === key)?.step);
    const gridMm = getGridSnap();
    const result = stepResize({
      handle,
      axes: handleAxes,
      box: handleBox,
      startParams: handleFullParams,
      steps: steps * (modifiers.shiftKey && free ? 10 : 1),
      gridMm,
    });
    // Held or repeated presses wait for the usual debounce and make one
    // undo step, keyed like typing into the same parameter's field.
    const param = handleAxes.find((a) => a.axis === handle.axes[0])?.param;
    const key = `params:${handleNodeId}:${param}`;
    // ...and one render, so the pending label counts the run's change, not
    // the last press's: while the handles still stand on the box the run's
    // previous press predicted (nothing rendered since), from the box the
    // run started on ("+0.75 each side" after three presses, not "+0.25").
    const runFrom =
      pendingCurrent && pendingCurrent.key === key && frameBox === pendingCurrent.box
        ? pendingCurrent.from
        : handleBox;
    commitResize(start, guarded(start, result, gridMm, runFrom), {
      immediate: false,
      key,
      from: runFrom,
    });
  };
  const onHandleSet = (id, mm) => {
    const handle = findHandle(id);
    if (!handle || !handleBox) return;
    const start = gestureFrom(handle);
    const result = typedResize({
      handle,
      axes: handleAxes,
      box: handleBox,
      startParams: handleFullParams,
      mm,
    });
    commitResize(start, guarded(start, result, 0), { immediate: true });
  };

  // An Alt-drag's turn (StlViewer's `rotation`), from the gesture
  // onHandleStart snapshotted: the part's outline turned about its spin
  // axis, labelled with the spin it lands on and the change.
  function turnGhost(start, degrees, suffix = "") {
    const { center, axis, base } = start.rotation;
    const turned = (p) => rotateAbout(toWorld(start.frame, p), center, axis, degrees);
    const spin = normalizeSpin(base + degrees);
    const box = start.box;
    return {
      segments: boxEdges(box).map(([a, b]) => [turned(a), turned(b)]),
      text: `Turn ${spin}° (${degrees < 0 ? "−" : "+"}${Math.abs(degrees)}°)${suffix}`,
      textPoint: turned([box.max[0], 0, box.max[2]]),
    };
  }
  const onRotatePreview = (degrees) => {
    const start = dragStart.current;
    return start?.rotation ? turnGhost(start, degrees) : null;
  };
  // One undo step ("rotate part", as the turn buttons), and the turned
  // outline until the render lands. The part's parameters don't change,
  // so its measured box (in its frame, which turns with it) still holds
  // and the handles stand on the turned part at once.
  const onRotateCommit = (degrees) => {
    const start = dragStart.current;
    if (!start?.rotation || !getNode(assembly, start.nodeId)) return;
    nodeActions.rotate(start.nodeId, degrees);
    const next = getBenchSession().assembly;
    if (!next || next === assembly) return;
    immediateTree.current = next;
    setGuardStep(null);
    setPending({
      nodeId: start.nodeId,
      params: getNode(next, start.nodeId).params,
      tree: next,
      globalOverrides,
      box: start.box,
      key: null,
      from: start.box,
      ghost: turnGhost(start, degrees, " · rendering…"),
    });
  };

  // The current assembly's body `tag` as one STL (renderBody()), as
  // every export takes it: the body a fold is on (assembly.js's setFold())
  // laid out for printing, which takes its own render first —
  // benchFold.js's foldPlan() measures the unfolded body to find the edge
  // the hinge goes on — and every other body as shown. A fold waits for
  // the parts' sizes (measuredNow()).
  async function renderAssembly(tag, options) {
    if (!fold || bodyTagOf(assembly, fold.id) !== tag)
      return renderBody(assembly, partsById, globalOverrides, tag, options);
    const node = getNode(assembly, fold.id);
    const spec = foldSpec(partsById.get(node?.partId), node?.params);
    const frame =
      node && measuredNow(measured, assembly) && nodeWorldFrame(assembly, partsById, nodeExtents, fold.id);
    if (foldBlocked) throw new Error(foldBlocked);
    if (!spec || !frame)
      throw new Error(
        "Can't lay this body out folded yet: where the head sits isn't known until the preview has rendered every part. Try the export again in a moment.",
      );
    const stl = await renderBody(assembly, partsById, globalOverrides, tag, options);
    const layout = foldPlan({ stl, frame, spec, mode: fold.mode });
    if ("error" in layout) throw new Error(layout.error);
    const importedFiles = new Map();
    const scadSource = compileToScad(assembly, partsById, importedFiles, layout);
    return renderPart({ scadSource, part: tag, importedFiles, globalOverrides }, options);
  }

  function pickRoot(part) {
    // catalogue default -> saved user override -> (no instance value yet) —
    // same resolution as Library mode, so "gridfinity should always have
    // magnet holes on" applies here too. A no-op for an imported part
    // (no catalogue defaults, no saved override under a fresh uuid id).
    setAssembly(createAssembly(part.id, resolveParams(part, {})), { label: "choose base part" });
  }

  // A catalogue preset from the start picker: its part with its
  // parameters, and whatever it attaches, as its short link opens it.
  function pickPreset(preset) {
    const built = presetAssembly(preset, catalogueById);
    if (built) setAssembly(built, { label: "choose base part" });
  }

  // Attach `partId` to `slot` with `joint`: a catalogue part attaches via
  // its own "mount", or a side anchor when it goes side to side
  // (attachedStart()); an imported one via the anchor the user picked in
  // the import flow. One undo step. Returns the new node's id, or null
  // when the bench had no room (addChild() leaves it as it was).
  function attachTo(slot, joint, partId, params, childAnchor, spin = 0, shift = undefined) {
    let id = null;
    setAssembly(
      (a) => {
        const next = addChild(a, {
          parentId: slot.parentId,
          partId,
          params,
          slotName: slot.slotName,
          joint,
          childAnchor,
          spin,
          shift,
        });
        if (next !== a) id = next.nodes[next.nodes.length - 1].id;
        return next;
      },
      { label: "attach part" },
    );
    return id;
  }

  // Finish the pending "attach to this slot" (the attach picker's). From
  // Measure's pin the slot carries an offset (`at`): the part gets the
  // shift that lands it there, and is selected, since a part put on a pin
  // is one being placed exactly — its distances show and the arrow keys
  // nudge it.
  function attachPending(partId, params, childAnchor, spin = 0) {
    const shift = pendingSlot.at ? pinnedShift(pendingSlot.at, spin) : undefined;
    const id = attachTo(pendingSlot, pendingJoint, partId, params, childAnchor, spin, shift);
    if (pendingSlot.at && id) selectNode(id);
    setPendingSlot(null);
    setPendingJoint("fused");
  }

  // What a catalogue part starts with on `slot` — the picker's and an
  // agent's attach alike (webmcp.js's attach_part).
  function attachedStart(part, slot) {
    // ...plus the catalogue's `attached_defaults`: a part on something
    // else may be a different thing from the part on its own (an
    // openGrid connector here is just its head).
    const params = resolveAttachedParams(part, {});
    // Size a grid part to the surface it lands on (a 5x5 BitBeam plate on
    // a single Gridfinity base, 3x3 on an openGrid snap) — except for a
    // count the user's saved default for this part already pins.
    const available = slotFootprint(assembly, partsById, nodeExtents, slot.parentId, slot.slotName);
    const fitted = fitGridCounts(part, available);
    if (fitted) {
      const pinned = getOverrides(part.id);
      for (const [key, value] of Object.entries(fitted)) {
        if (!(key in pinned)) params[key] = value;
      }
    }
    // A part with side slots of its own (a BitBeam beam or plate) goes
    // onto a slot that faces sideways by one of them, not by its top:
    // the two then lie side by side, hole on hole. Its "Attached by"
    // list in the sidebar has the other sides.
    const parentPart = partsById.get(getNode(assembly, slot.parentId)?.partId);
    const sideAnchor = isSideSlot(parentPart, slot.slotName) ? sideMountAnchor(part) : null;
    const childAnchor = sideAnchor ?? "mount";
    // ...turned so it lies flat there; and a part with an `attached_up`
    // axis (the openConnect head's slide direction) so that axis points
    // up on a side face — instead of wherever BOSL2's attach() happens to
    // leave either (benchOrientation.js's attachSpin()).
    const spin = attachSpin(assembly, partsById, slot.parentId, slot.slotName, part, childAnchor);
    return { params, spin, childAnchor };
  }

  function attachChild(part) {
    const { params, spin, childAnchor } = attachedStart(part, pendingSlot);
    attachPending(part.id, params, childAnchor, spin);
  }

  function registerImport(importedPart) {
    setImportedParts((m) => new Map(m).set(importedPart.id, importedPart));
  }

  // The import flow, for a base part ("root") or a part on the pending
  // slot ("child"), opened on a file the user dropped, or on its own
  // chooser.
  /** @param {"root" | "child"} mode @param {File | null} [file] */
  function startImport(mode, file = null) {
    setImportFile(file);
    setImportMode(mode);
  }

  function endImport() {
    setImportMode(null);
    setImportFile(null);
  }

  function confirmRootImport(importedPart) {
    registerImport(importedPart);
    pickRoot(importedPart);
    // A bench replaced by one on a dropped model: nothing of the old one
    // stays selected.
    selectNode(null);
    endImport();
  }

  function confirmChildImport(importedPart, anchorName) {
    registerImport(importedPart);
    attachPending(importedPart.id, {}, anchorName);
    endImport();
  }

  // Every selection change goes through here so an armed "Move" never
  // outlives the part it was armed for, nor a guard note the gesture it
  // explained.
  function selectNode(id) {
    setSelectedNodeId(id);
    setMoveMode(false);
    setGuardStep(null);
  }

  // The viewer's "Folded" toggle ("Split" for a split fold). On, it drops
  // the selection, which
  // would otherwise keep the viewer on the bench (`showingLayout`).
  function toggleLayoutView() {
    if (showingLayout) setLayoutView(false);
    else {
      selectNode(null);
      setLayoutView(true);
    }
  }

  // Re-seat `id` on `target` ({ parentId, slotName }) — see assembly.js's
  // moveChild() for what it refuses (the assembly comes back as it was).
  // A "screwed" joint the new parent can't take (no screw pattern on
  // either side of the seam) falls back to fused, the same rule
  // jointsFor() applies when the joint is chosen. The part stays
  // selected, so its outline and controls follow it to the new slot. A
  // click on a marker ends the move; a step with the arrow keys keeps it
  // armed (`keepArmed`), for the next step.
  function moveNode(id, target, keepArmed = false) {
    setAssembly(
      (a) => {
        const moved = moveChild(a, id, target);
        if (moved === a) return a;
        const node = getNode(moved, id);
        const parentPart = partsById.get(getNode(moved, target.parentId).partId);
        if (node.joint === "screwed" && !screwedApplies(parentPart, partsById.get(node.partId))) {
          return updateChildJoint(moved, id, "fused");
        }
        return moved;
      },
      { label: "move part" },
    );
    if (!keepArmed) setMoveMode(false);
  }

  function removeSelected() {
    if (!selectedNodeId || selectedNodeId === ROOT_ID) return;
    nodeActions.remove(selectedNodeId);
    selectNode(null);
  }

  // Arrow keys with Move armed: the selected part steps to the next open
  // slot that way on its parent, and Move stays armed for the next step.
  // Root's slots only — those are the ones enumerated with positions (a
  // part stacked on another has exactly one slot to be on). Directions
  // are root's own x/y axes, not the screen's: with the default camera,
  // → is roughly rightwards and ↑ roughly away.
  function stepSelected(direction) {
    const node = getNode(assembly, selectedNodeId);
    if (!node || node.parentId !== ROOT_ID) return;
    const open = new Set(openSlots.map((s) => s.name));
    const target = slotInDirection(allSlots, node.slotName, open, direction);
    if (target) moveNode(selectedNodeId, { parentId: ROOT_ID, slotName: target }, true);
  }

  // Arrow keys otherwise: the selected part slides one grid step across
  // its slot (its Shift X / Y; 0.5 mm with the Grid off, Shift ten), in
  // the direction the key points in the scene whichever way the part is
  // turned (benchOrientation.js's nudgedShift()). A held or repeated key
  // is one undo step, as typing into the shift fields is, and one render
  // once it stops: the part's outline goes ahead of it.
  function nudgeSelected(direction, big) {
    const step = (getGridSnap() || NUDGE_OFF_MM) * (big ? 10 : 1);
    const shift = nudgedShift(assembly, partsById, selectedNodeId, direction, step);
    if (shift) nodeActions.setShift(selectedNodeId, shift);
  }

  // A marker click: the destination of an armed move, otherwise "attach
  // something here".
  function handleMarkerClick(id) {
    // Measure's pin: its slot, and how far off it the part goes.
    if (id === PIN_MARKER_ID) {
      if (pin && roomToAttach) setPendingSlot({ parentId: pin.parentId, slotName: pin.slotName, at: pin.at });
      return;
    }
    const target = parseMarkerId(id);
    if (moveMode && selectedNodeId) moveNode(selectedNodeId, target);
    else if (roomToAttach) setPendingSlot(target);
  }

  // Which undo step a parameter edit is: a field being typed into reports
  // every keystroke, so a run of edits to one parameter of one node
  // coalesces into one step (history.js, by key); an edit of several at
  // once (a reset) is a step of its own.
  function paramsStep(id, params) {
    const before = getNode(assembly, id)?.params ?? {};
    const changed = Object.keys({ ...before, ...params }).filter((key) => before[key] !== params[key]);
    const one = changed.length === 1 ? changed[0] : null;
    return { key: one && `params:${id}:${one}`, label: one ? `edit ${one}` : "edit parameters" };
  }

  // `id` attached by another of its own anchors. Onto another face of the
  // part it starts with the spin a part attached that way starts with
  // (flat beside its parent by a side hole, as attachedStart()); along
  // the same row of holes it only slides, and keeps the spin it has.
  function withAnchor(a, id, childAnchor) {
    const node = getNode(a, id);
    const part = node && partsById.get(node.partId);
    if (!part || id === ROOT_ID || node.childAnchor === childAnchor) return a;
    const face = (name) => String(name).split("_")[0];
    const spin =
      face(childAnchor) === face(node.childAnchor)
        ? undefined
        : attachSpin(a, partsById, node.parentId, node.slotName, part, childAnchor);
    return updateChildAnchor(a, id, childAnchor, spin);
  }

  // Everything NodeTree can do to a node, bundled once here instead of
  // threaded through every level of the recursion as five props. Each is
  // one undo step, named for the Undo button's tooltip; the fields that
  // report every keystroke (offset, shift, a typed rotation, parameters)
  // pass a key, so typing "120" is one step, not three.
  turnShortcutRef.current = (id, delta) =>
    setAssembly((a) => rotateChild(a, id, delta), { label: "turn part" });
  const nodeActions = {
    attachAt: (parentId, slotName) => setPendingSlot({ parentId, slotName }),
    // Never the root: removeChild(root) would take every node with it.
    remove: (id) => {
      if (id !== ROOT_ID) setAssembly((a) => removeChild(a, id), { label: "remove part" });
    },
    setJoint: (id, joint) => setAssembly((a) => updateChildJoint(a, id, joint), { label: "change joint" }),
    setOverlap: (id, overlap) =>
      setAssembly((a) => updateChildOverlap(a, id, overlap), {
        key: `overlap:${id}`,
        label: "change offset",
      }),
    setShift: (id, shift) =>
      setAssembly((a) => updateChildShift(a, id, shift), { key: `shift:${id}`, label: "shift part" }),
    setSpin: (id, spin) =>
      setAssembly((a) => updateChildSpin(a, id, spin), { key: `spin:${id}`, label: "turn part" }),
    rotate: (id, delta) => setAssembly((a) => rotateChild(a, id, delta), { label: "turn part" }),
    // Which of its own faces the part touches its slot with (the "Attached
    // by" list of a part with side slots).
    setAnchor: (id, childAnchor) =>
      setAssembly((a) => withAnchor(a, id, childAnchor), { label: "change the attached face" }),
    // `step` names the undo step when the caller knows better than a diff
    // (a handle's "resize W"); else it comes from what changed.
    // A tick or a choice from a list renders the preview at once, as in
    // the Library (isFinishedEdit()); a typed value waits out the
    // debounce. Only the preview (immediatePreview): the node's own
    // extents render keeps its debounce, so it queues behind the preview
    // rather than ahead of it (see the extents effect).
    setParams: (id, params, step = paramsStep(id, params)) => {
      const node = getNode(assembly, id);
      setAssembly((a) => {
        const next = updateNodeParams(a, id, params);
        // A part an older bench mated by one single side hole moves to
        // that side's slot when the edit takes the hole's name away: a
        // beam one hole longer names them all differently, and with its
        // side holes off it has none (slots.js's reseatedAnchor()).
        const edited = id === ROOT_ID ? null : getNode(next, id);
        const editedPart = edited && partsById.get(edited.partId);
        if (!editedPart || editedPart.kind === "imported") return next;
        const full = { ...(editedPart.defaults ?? {}), ...params };
        return withAnchor(next, id, reseatedAnchor(editedPart, full, edited.childAnchor));
      }, step);
      const next = getBenchSession().assembly;
      immediatePreview.current =
        node && next !== assembly && isFinishedEdit(partsById.get(node.partId), node.params, params)
          ? next
          : null;
    },
    // `on` false only clears the crop if it's this node's — unticking one
    // part never drops a crop that belongs to another.
    setCrop: (id, on) =>
      setAssembly((a) => (on ? setCropTo(a, id) : a.cropTo === id ? setCropTo(a, null) : a), {
        label: on ? "crop" : "stop cropping",
      }),
    // A null mode only clears the fold if it's this node's, as setCrop.
    setFold: (id, mode) =>
      setAssembly((a) => setFold(a, id, mode), {
        label: mode ? "fold for printing" : "stop folding",
      }),
    select: selectNode,
  };

  // Selecting a part in the scene shows its parameters, as TinkerCAD's
  // inspector does: its <details> in the sidebar opens and scrolls into
  // view. Done on the DOM, because the <details> stay uncontrolled — the
  // user (and the browser tests) open and close them by their summaries.
  // Only the sidebar scrolls: in the stacked phone layout it doesn't, and
  // scrolling the page would take the viewer away from the tap.
  function revealParams(id) {
    const sidebar = sidebarRef.current;
    if (!sidebar) return;
    const details = /** @type {HTMLDetailsElement | undefined} */ (
      [...sidebar.querySelectorAll("details[data-node-params]")].find(
        (el) => el.getAttribute("data-node-params") === id,
      )
    );
    if (!details) return;
    details.open = true;
    const box = sidebar.getBoundingClientRect();
    const at = details.getBoundingClientRect();
    if (at.top < box.top) sidebar.scrollTop += at.top - box.top;
    else if (at.bottom > box.bottom) sidebar.scrollTop += Math.min(at.bottom - box.bottom, at.top - box.top);
  }

  // A click on the rendered assembly: the smallest known box under the
  // clicked point is the part meant — the root when nothing on it is. A
  // spot no box claims (an imported part, a side-mounted one, empty
  // space) clears the selection: a wrong guess would be worse than none.
  function handleModelClick(point) {
    const id = point ? pickNodeAt(nodeBoxes, point) : null;
    selectNode(id);
    if (id) revealParams(id);
  }

  // --- Export ---
  // Every exported file is named after the bench (lib/benchName.js's
  // exportFilename()), so a downloads folder full of them says what each
  // one is. A bench that has no name yet is asked for one first — the
  // export is parked in `pendingExport` and NameBenchModal proposes a
  // name built from the parts; confirming names the bench (the sidebar
  // field shows it from then on) and runs the export. Cancelling exports
  // nothing.
  function withName(exportFn) {
    const name = benchName(assembly);
    if (name) exportFn(name);
    else setPendingExport(() => exportFn);
  }

  function confirmBenchName(name) {
    const run = pendingExport;
    setPendingExport(null);
    setAssembly((a) => setAssemblyName(a, name), { key: "name", label: "rename bench" });
    run?.(name);
  }

  // A body's name on its export button: the part it starts at rather than
  // the node id its file is named after ("n2_pin" is "Snap pin"). Two
  // bodies of the same part keep the id too, or their buttons would read
  // the same.
  function bodyName(tag, tags) {
    const nameOf = (t) => {
      if (t === ROOT_ID) return rootPart?.name ?? t;
      const id = t.replace(/_pin$/, "");
      const name = partsById.get(getNode(assembly, id)?.partId)?.name ?? id;
      return id === t ? name : `${name} pin`;
    };
    const name = nameOf(tag);
    return tags.some((t) => t !== tag && nameOf(t) === name) ? `${name} (${tag})` : name;
  }

  // `save` is where an export's file goes: downloadBlob() for the buttons
  // and the palette, a desktop agent's own for its export
  // (captureDownload()). It stays with the export through the name
  // prompt, so the file a named bench then makes is still that agent's.
  /** @param {string} tag @param {import("./lib/download.js").SaveFile} [save] */
  function downloadBody(tag, save = downloadBlob) {
    withName(async (name) => {
      try {
        const buf = await renderAssembly(tag);
        save(buf, exportFilename(name, tag, ".stl"), "model/stl");
      } catch (err) {
        setRenderError(friendlyRenderError(err.message));
      }
    });
  }

  // `signal` stops the renders still to come (a print the bench has moved on from).
  /** @param {{ signal?: AbortSignal }} [options] */
  function renderAllBodies({ signal } = {}) {
    const nodesById = new Map(assembly.nodes.map((n) => [n.id, n]));
    const labelOf = (tag) => {
      if (tag === ROOT_ID) return benchName(assembly) ?? rootPart.name;
      const node = nodesById.get(tag.replace(/_pin$/, ""));
      const name = partsById.get(node?.partId)?.name ?? tag;
      return tag.endsWith("_pin") ? `${name} pin` : name;
    };
    const tags = bodyTags(assembly);
    return Promise.all(
      tags.map(async (tag) => ({ name: labelOf(tag), stlBuffer: await renderAssembly(tag, { signal }) })),
    );
  }

  function download3mf() {
    withName(async (name) => {
      try {
        const bodies = await renderAllBodies();
        const bytes = stlBodiesTo3mf(
          bodies.map(({ name: body, stlBuffer }) => ({ name: body, stl: stlBuffer })),
        );
        downloadBlob(bytes, exportFilename(name, null, ".3mf"), "model/3mf");
      } catch (err) {
        setRenderError(friendlyRenderError(err.message));
      }
    });
  }

  // D: the STL of a bench that prints as one body; one 3MF with every
  // body of a bench that prints as several, rather than a guess at which.
  downloadShortcutRef.current = () => {
    const tags = bodyTags(assembly);
    if (tags.length === 1) downloadBody(tags[0]);
    else download3mf();
  };

  const slicer = useSlicerOpen((message) => setRenderError(friendlyRenderError(message)));
  function openInSlicer() {
    const name = benchName(assembly) ?? defaultBenchName(assembly, partsById);
    slicer.open(renderAllBodies(), exportFilename(name, null, ".3mf"));
  }

  const solidcraft = useSolidCraftSend((message) => setRenderError(friendlyRenderError(message)));
  function sendToSolidCraft() {
    const name = benchName(assembly) ?? defaultBenchName(assembly, partsById);
    solidcraft.send(renderAllBodies(), exportFilename(name, null, ".3mf"));
  }

  // Every body in one copy, each its own mesh in Layerling, placed as on
  // the bench. Needs no bench name: nothing lands in a downloads folder.
  const layerling = useLayerlingCopy((message) => setRenderError(friendlyRenderError(message)));
  function copyToLayerling() {
    layerling.copy(renderAllBodies());
  }

  // compileToScad() throws on a tree it can't express (a part missing
  // from the catalogue, say); shown where the STL exports show theirs,
  // rather than lost as an uncaught error in an event handler.
  /** @param {import("./lib/download.js").SaveFile} [save] */
  function downloadScad(save = downloadBlob) {
    withName((name) => {
      try {
        save(compileToScad(assembly, partsById), exportFilename(name, null, ".scad"), "text/plain");
      } catch (err) {
        setRenderError(friendlyRenderError(err.message));
      }
    });
  }

  // The bench as an OpenSCAD project (lib/scadProject.js): the same
  // source "Download .scad" writes, zipped with every file it includes,
  // the imported meshes and the Settings a render applies, so it opens
  // in OpenSCAD without a checkout of the repository.
  /** @param {import("./lib/download.js").SaveFile} [save] */
  function downloadProject(save = downloadBlob) {
    withName(async (name) => {
      try {
        const importedFiles = new Map();
        const mainSource = compileToScad(assembly, partsById, importedFiles);
        const used = new Set([rootPart, ...assembly.nodes.map((n) => partsById.get(n.partId))]);
        const { filename, bytes } = await buildScadProject({
          name,
          mainSource,
          importedFiles,
          overrides: globalOverrides,
          parts: [...used].filter(Boolean).map(projectPart),
          bodies: bodyTags(assembly),
        });
        save(bytes, filename, "application/zip");
      } catch (err) {
        setRenderError(friendlyRenderError(err.message));
      }
    });
  }

  // Reserve EasyPrint during the click, render every body and upload one
  // named 3MF so the user lands on the whole Bench ready to slice.
  // A print under way stops when what it renders changes, but not for a new
  // name: the name prompt (withName()) sets one just as the print starts,
  // and keying on the whole assembly cancelled that print without a word.
  // setAssemblyName() keeps these references, so a rename leaves them as
  // they were. An empty Bench has no assembly at all.
  const printAbort = useRef(/** @type {AbortController | null} */ (null));
  useEffect(
    () => () => printAbort.current?.abort(),
    [assembly?.root, assembly?.nodes, assembly?.cropTo, assembly?.fold],
  );
  function printWithEasyPrint() {
    const target = reserveEasyPrintTab();
    if (!target) {
      if (!document.documentElement.classList.contains("desktop") && !isNativeApp())
        showCommandHud("Allow popups to open EasyPrint");
      return;
    }
    withName((name) => {
      printAbort.current?.abort();
      const controller = (printAbort.current = new AbortController());
      renderAllBodies({ signal: controller.signal })
        .then((bodies) => {
          if (controller.signal.aborted) return;
          const bytes = stlBodiesTo3mf(
            bodies.map(({ name: body, stlBuffer }) => ({ name: body, stl: stlBuffer })),
          );
          uploadToEasyPrint(modelFile(bytes, exportFilename(name, null, ".3mf")), { target });
        })
        .catch((err) => {
          if (!controller.signal.aborted) setRenderError(friendlyRenderError(err.message));
        });
    });
  }

  // "Send this bench to another device": the address bar's link — the
  // whole bench but imported meshes (benchUrlState.js) — through the share
  // sheet where there is one (a URL, so every engine's takes it), else the
  // clipboard. The phone by the printer is where EasyPrint runs. From the
  // desktop app, a link to the website's app (shareableAppLink()).
  const benchLink = () =>
    shareableAppLink(window.location.href, {
      desktop: document.documentElement.classList.contains("desktop"),
      siteUrl: SITE_URL,
    });
  function shareBenchLink() {
    const desktop = document.documentElement.classList.contains("desktop");
    shareOrCopyLink(benchLink(), benchName(assembly) ?? rootPart?.name ?? "Bench", {
      desktop,
      copy: copyLink,
    }).then((outcome) => {
      if (outcome === "shared") showCommandHud("Shared");
    });
  }

  // --- Configs and presets (lib/benchConfig.js, lib/benchPresets.js) ---
  // One document serves both: "Download bench file" writes it to a file,
  // "Save" keeps it in the browser under a name, and loading either goes
  // through the same applyConfig().

  /** @param {import("./lib/download.js").SaveFile} [save] */
  function downloadConfig(save = downloadBlob) {
    withName((name) => {
      const doc = serializeBenchConfig(assembly, partsById, name);
      save(configToJson(doc), exportFilename(name, null, CONFIG_EXTENSION), "application/json");
    });
  }

  // Replaces the whole bench (root, tree, imported meshes) with a checked
  // document — after asking, when there is a bench to lose. Nothing
  // changes unless hydration succeeds, so a bad file leaves the current
  // bench exactly as it was; one that loads is an undo step (`label`
  // names it), so the bench it replaced can be had back.
  async function applyConfig(doc, what, label) {
    if (
      assembly &&
      !(await askConfirm(`Replace the current bench with ${what}?`, {
        detail: "Undo brings the bench back.",
        confirmLabel: "Replace",
      }))
    )
      return;
    try {
      loadBenchConfig(doc, catalogueById, label);
      selectNode(null);
      setPendingSlot(null);
      endImport();
      setConfigError(null);
    } catch (err) {
      setConfigError(`Couldn't load ${what}: ${err.message}`);
    }
  }

  async function importConfigFile(file) {
    let doc;
    try {
      doc = parseBenchConfig(await file.text());
    } catch (err) {
      setConfigError(`Couldn't load "${file.name}": ${err.message}`);
      return;
    }
    applyConfig(doc, `"${file.name}"`, "load config");
  }

  function loadPreset(preset) {
    applyConfig(preset.config, `the preset "${preset.name}"`, "load preset");
  }

  function saveCurrentAsPreset(name) {
    const problem = savePreset(name, serializeBenchConfig(assembly, partsById, name));
    setConfigError(problem);
    return !problem;
  }

  async function removePreset(name) {
    if (!(await askConfirm(`Delete the preset "${name}"?`, { confirmLabel: "Delete" }))) return;
    setConfigError(deletePreset(name));
  }

  // Drops the imported meshes too: nothing can reference them without the
  // tree. Undoable: the step keeps the tree and its meshes, and the start
  // screen offers Undo.
  function startOver() {
    replaceBenchSession({ assembly: null, importedParts: new Map() }, { label: "start over" });
    selectNode(null);
  }

  // The saved presets as palette rows: Enter loads one, its Actions page
  // also deletes it (after asking, as the ✕ beside it does).
  function presetCommands() {
    return presets.map((preset) => ({
      id: `bench.preset:${preset.name}`,
      title: preset.name,
      section: "Saved presets",
      keywords: ["preset"],
      actions: [
        { title: "Load", run: () => loadPreset(preset) },
        { title: "Delete", run: () => removePreset(preset.name) },
      ],
    }));
  }

  const configFile = {
    accept: `${CONFIG_EXTENSION},.json,application/json`,
    onFile: importConfigFile,
  };
  const historyCommands = (section) => [
    builtin("bench.undo", {
      when: history.canUndo,
      section,
      title: history.undoLabel ? `Undo ${history.undoLabel}` : "Undo",
      run: undo,
    }),
    builtin("bench.redo", {
      when: history.canRedo,
      section,
      title: history.redoLabel ? `Redo ${history.redoLabel}` : "Redo",
      run: redo,
    }),
  ];

  // The part pickers — the start one over an empty bench, the attach one
  // over the scene — are command palette pages (CommandPalette.jsx): the
  // parts under their systems as the Library lists them (Settings' order,
  // its hidden parts left out), with thumbnails.
  const hidden = useHiddenLibrary();
  const systemOrder = useSystemOrder();
  /**
   * @param {any[]} list
   * @param {string} idPrefix
   * @param {string} actionTitle
   * @param {(part: any) => void} pick
   */
  const partRows = (list, idPrefix, actionTitle, pick) =>
    [...partSections(list, hidden, systemOrder)].flatMap(([system, systemParts]) =>
      systemParts.map((part) =>
        partCommand(part, {
          id: `${idPrefix}:${part.id}`,
          section: system,
          actions: [{ title: actionTitle, run: () => pick(part) }],
        }),
      ),
    );

  // The start picker is open over an empty bench unless the user put it
  // away (Escape) — for this session snapshot only: a new one (Start over,
  // an undo back to empty, a link to no bench) brings it back, and so do
  // the empty state's button and Mod+K (useCommandHome()). It steps aside
  // for the import flow it opens, and comes back if that is cancelled.
  const [pickerDismissedFor, setPickerDismissedFor] = useState(null);
  const startPickerOpen = !assembly && !importMode && pickerDismissedFor !== session;
  const reopenStartPicker = () => setPickerDismissedFor(null);
  useCommandHome(!assembly && !importMode && !startPickerOpen ? reopenStartPicker : null);

  // A model file dropped on the empty tab (its picker put away) starts a
  // bench on it, as the picker's own drop does; one dropped on the global
  // palette starts a new bench on it over a running one — after asking,
  // and undoably, as Open in Bench replaces one.
  const emptyDrop = useFileDrop(
    !assembly && !importMode
      ? (file) => (launchFileKind(file.name) === "bench" ? importConfigFile(file) : startImport("root", file))
      : null,
  );
  useCommandDrop({
    label: assembly ? "Drop to start a new bench on this model" : "Drop to import it as the base part",
    onFile: async (file) => {
      // A bench file loads as Import bench file… does (one undo step).
      if (launchFileKind(file.name) === "bench") return importConfigFile(file);
      if (
        assembly &&
        !(await askConfirm(`Replace the current bench with a new one on "${file.name}"?`, {
          detail: "Undo brings the bench back.",
          confirmLabel: "Replace",
        }))
      )
        return;
      startImport("root", file);
    },
  });

  // The palette's Bench commands (hooks/useCommands.js): what the
  // sidebar's buttons, the scene's pills and the Bench's keys do, for the
  // bench as it is now. Before the start screen's early return, as every
  // hook; with no bench there is only the history, the import and the
  // presets — the part picker itself is the start screen.
  useCommands("bench", () => {
    const undoRedo = historyCommands();
    const loadPresets = builtin("bench.loadPreset", {
      when: presets.length > 0,
      page: () => ({
        id: "bench-presets",
        title: "Saved presets",
        searchLabel: "Search presets",
        items: presetCommands,
      }),
    });
    const importConfig = builtin("bench.importConfig", {
      actions: [{ title: "Choose a file", file: configFile }],
    });
    if (!assembly) return [...undoRedo, loadPresets, importConfig];

    const node = selectedNodeId ? getNode(assembly, selectedNodeId) : null;
    const part = node ? partsById.get(node.partId) : null;
    const attached = Boolean(node) && node.id !== ROOT_ID;
    const nodeName = (id) => partsById.get(getNode(assembly, id)?.partId)?.name ?? id;
    return [
      builtin("bench.attach", {
        when: roomToAttach && markers.length > 0,
        page: () => ({
          id: "bench-attach",
          title: "Attach a part to…",
          searchLabel: "Search slots",
          placeholder: "Search slots…",
          note: "Pick the slot, then the part to put on it.",
          items: () =>
            markers.map((marker) => {
              const target = parseMarkerId(marker.id);
              return {
                id: `bench.attachAt:${marker.id}`,
                title: slotLabel(target.slotName),
                keywords: [target.slotName],
                subtitle: target.parentId === ROOT_ID ? rootPart?.name : `on ${nodeName(target.parentId)}`,
                section: "Open slots",
                actions: [
                  {
                    title: "Choose a part",
                    run: () => nodeActions.attachAt(target.parentId, target.slotName),
                  },
                ],
              };
            }),
        }),
      }),
      builtin("bench.selectRoot", {
        when: selectedNodeId !== ROOT_ID,
        subtitle: rootPart?.name,
        run: () => selectNode(ROOT_ID),
      }),
      builtin("bench.deselect", { when: Boolean(node), subtitle: part?.name, run: () => selectNode(null) }),
      builtin("bench.move", {
        when: attached,
        subtitle: part?.name,
        title: moveMode ? "Stop moving the selected part" : undefined,
        run: () => setMoveMode((armed) => !armed),
      }),
      builtin("bench.remove", { when: attached, subtitle: part?.name, run: removeSelected }),
      builtin("bench.turnLeft", {
        when: attached,
        subtitle: part?.name,
        run: () => nodeActions.rotate(node.id, 90),
      }),
      builtin("bench.turnRight", {
        when: attached,
        subtitle: part?.name,
        run: () => nodeActions.rotate(node.id, -90),
      }),
      builtin("bench.measure", {
        checked: measureOn,
        subtitle: measureOn ? "On" : "Off",
        run: toggleMeasure,
      }),
      builtin("bench.crop", {
        when: Boolean(node),
        subtitle: part?.name,
        checked: Boolean(node) && assembly.cropTo === node.id,
        run: () => nodeActions.setCrop(node.id, assembly.cropTo !== node.id),
      }),
      ...FOLD_MODES.map((mode) => {
        const on = Boolean(node) && assembly.fold?.id === node.id && assembly.fold.mode === mode;
        return builtin(mode === "folded" ? "bench.fold" : "bench.foldSplit", {
          when: Boolean(node) && Boolean(foldSpec(part, node.params)),
          subtitle: part?.name,
          checked: on,
          run: () => nodeActions.setFold(node.id, on ? null : mode),
        });
      }),
      builtin("bench.printLayout", {
        when: Boolean(fold),
        checked: showingLayout,
        run: toggleLayoutView,
      }),
      builtin("bench.openInSlicer", {
        when: slicer.available,
        run: openInSlicer,
      }),
      ...bodyTags(assembly).map((tag) =>
        builtin("bench.downloadStl", {
          id: `bench.downloadStl:${tag}`,
          title: `Download STL: ${tag}`,
          subtitle: tag === ROOT_ID ? rootPart?.name : nodeName(tag.replace(/_pin$/, "")),
          run: (save) => downloadBody(tag, save),
        }),
      ),
      builtin("bench.download3mf", { run: download3mf }),
      builtin("bench.print", { run: printWithEasyPrint }),
      builtin("bench.shareLink", {
        actions: [
          { title: "Share", run: shareBenchLink },
          { title: "Copy link", run: () => copyLink(benchLink()) },
        ],
      }),
      builtin("bench.downloadScad", { run: downloadScad }),
      builtin("bench.downloadProject", { run: downloadProject }),
      builtin("bench.downloadConfig", { run: downloadConfig }),
      builtin("bench.layerling", { run: copyToLayerling }),
      builtin("bench.solidcraft", { when: solidcraft.available, run: sendToSolidCraft }),
      builtin("bench.retry", {
        when: Boolean(renderError) && status !== "rendering",
        run: () => {
          preview.retry();
          setExtentsRetry((n) => n + 1);
        },
      }),
      builtin("bench.startOver", { run: startOver }),
      ...undoRedo,
      loadPresets,
      importConfig,
    ];
  });

  // The browser's AI agent (lib/webmcp.js): how the preview went, where a
  // part can go, and the attach the picker makes — with the agent's own
  // parameters over what the part starts with, and its joint, which the
  // picker's list would have narrowed for "screwed".
  useWebMcpTab({
    tab: "bench",
    preview: () => ({ status, error: renderError }),
    openSlots: () =>
      roomToAttach
        ? markers.map((marker) => {
            const { parentId, slotName } = parseMarkerId(marker.id);
            return { parentId, slotName, on: partsById.get(getNode(assembly, parentId)?.partId)?.name ?? "" };
          })
        : [],
    attach: ({ parentId, slotName, part, params, joint }) => {
      const parentPart = partsById.get(getNode(assembly, parentId)?.partId);
      if (joint === "screwed" && !screwedApplies(parentPart, part)) {
        throw new Error(
          `A screwed joint needs a screw pattern on one side, and neither ${parentPart?.name} nor ${part.name} has one.`,
        );
      }
      const slot = { parentId, slotName };
      const start = attachedStart(part, slot);
      // The side anchor is the one for the parameters the part ends up
      // with: the agent's own length may name the holes differently.
      const merged = { ...start.params, ...params };
      const anchor = start.childAnchor === "mount" ? "mount" : (sideMountAnchor(part) ?? "mount");
      const id = attachTo(slot, joint, part.id, merged, anchor, start.spin);
      if (!id) throw new Error("The bench is full.");
      return id;
    },
  });

  if (!assembly) {
    /** @type {import("./lib/commands.js").CommandPage} */
    const startPage = {
      id: "bench-start",
      title: "Start a bench",
      searchLabel: "Search parts",
      placeholder: "Search parts, presets and commands…",
      note: 'Pick a base part to build on, like a Gridfinity base or an openGrid board. Type "import" to use your own model or bench file.',
      error: shownError,
      searchCommands: true,
      drop: () => ({
        label: "Drop to import it as the base part",
        onFile: (file) => startImport("root", file),
      }),
      items: () => [
        ...historyCommands("History"),
        ...presetCommands(),
        ...partRows(parts, "bench.base", "Use as base part", pickRoot),
        // Found by typing, ranked with the parts: "lite" is the openGrid
        // Lite board before it is any part with those letters in it.
        ...listedPresets(cataloguePresets, catalogueById, hidden).map((preset) =>
          presetCommand(preset, catalogueById, {
            actions: [{ title: "Start with it", run: () => pickPreset(preset) }],
          }),
        ),
        {
          id: "bench.importMesh",
          title: "Import STL / STEP / 3MF…",
          section: "Import",
          keywords: ["mesh", "file", "own model"],
          actions: [{ title: "Import", run: () => startImport("root") }],
        },
        builtin("bench.importConfig", {
          section: "Import",
          actions: [{ title: "Choose a file", file: configFile }],
        }),
      ],
    };
    // Behind the picker, and what Escape leaves: the way back to it, and
    // the way back from Start over (an undone first part too) where the
    // user is looking, not only behind Cmd/Ctrl+Z.
    return (
      <main className={emptyDrop.over ? "bench-empty is-drop-over" : "bench-empty"} {...emptyDrop.handlers}>
        {emptyDrop.over && (
          <div className="bench-empty-drop" aria-hidden="true">
            Drop to import it as the base part
          </div>
        )}
        <div className="bench-empty-card">
          <p className="bench-empty-lead">No base part yet.</p>
          <div className="bench-empty-actions">
            <button type="button" className="render-button" onClick={reopenStartPicker}>
              Choose a base part… <kbd className="shortcut-hint">{chordText(["Mod", "K"])}</kbd>
            </button>
            <button
              type="button"
              className="render-button secondary-button"
              onClick={() => startImport("root")}
            >
              Import STL / STEP / 3MF…
            </button>
          </div>
          <p className="muted">Or drop a model file here to start a bench on it.</p>
          {(history.canUndo || history.canRedo) && (
            <div className="bench-empty-history">
              <UndoRedoButtons
                canUndo={history.canUndo}
                canRedo={history.canRedo}
                onUndo={undo}
                onRedo={redo}
                undoLabel={history.undoLabel}
                redoLabel={history.redoLabel}
              />
              {history.undoLabel && <span className="muted">Undo {history.undoLabel}</span>}
            </div>
          )}
          {!startPickerOpen && shownError && (
            <p className="error-text bench-config-error" role="alert">
              {shownError}
            </p>
          )}
        </div>
        {startPickerOpen && (
          <CommandPalette
            page={startPage}
            undo={{ onUndo: undo, onRedo: redo }}
            onClose={(reason) => {
              // Its own items change the bench (and so unmount it), or open
              // the import; anything else puts it away for now.
              if (reason !== "run") setPickerDismissedFor(session);
            }}
          />
        )}
        {importMode === "root" && (
          <ImportFlow
            mode="root"
            initialFile={importFile}
            onCancel={endImport}
            onConfirm={confirmRootImport}
          />
        )}
      </main>
    );
  }

  const pendingParentPart = pendingSlot && partsById.get(getNode(assembly, pendingSlot.parentId).partId);
  // "screwed" needs a screw pattern on one side of the seam: if the
  // parent has none, only parts that do are offered for that joint.
  const screwedNeedsPatternedChild =
    pendingJoint === "screwed" && pendingParentPart && !screwedApplies(pendingParentPart, null);
  const attachableParts = screwedNeedsPatternedChild
    ? parts.filter((p) => screwedApplies(pendingParentPart, p))
    : parts;

  // Resolved fresh each render so removing the selected node (or its
  // ancestor) simply drops the controls — no separate cleanup to forget.
  const selectedNode = selectedNodeId ? getNode(assembly, selectedNodeId) : null;
  const selectedPart = selectedNode ? partsById.get(selectedNode.partId) : null;
  // A part with handles is outlined around them (on the predicted box
  // while a resize renders), so the two never disagree; the rest by their
  // pick box (benchPick.js).
  const selectedBox = selectedNode ? (handleBounds ?? nodeBoxes.get(selectedNode.id) ?? null) : null;
  // A part with handles has its controls out of their way: the root's in
  // the toolbar, an attached part's docked at the foot of the viewer
  // rather than floating over its top face, where its height handle is.
  const floatControls = !rootSelected && !shownHandles;
  // The part a fold is on, by name, for the folded view's toggle and note.
  const foldedPartName = fold
    ? (partsById.get(getNode(assembly, fold.id)?.partId)?.name ?? "The folded part")
    : null;
  const moving = moveMode && Boolean(selectedNode) && !rootSelected;
  const cropping = Boolean(selectedNode) && assembly.cropTo === selectedNode.id;
  // A part that is resized in the sidebar, not by handles, says so in its
  // scene controls: one without resize axes, or an attached part whose
  // place the frames can't tell. Not an imported part, which has no size
  // parameters at all.
  const resizeHint = selectedPart && selectedPart.kind !== "imported" && !handleAxes.length;
  // The selected part's own size, beside the whole bench's: its
  // standalone render's box, in its own frame (W along its X, H out of
  // its mount face), so it reads as the Library would show the part, not
  // as its turned outline on the bench. None until that render is in, or
  // when it failed (`unmeasured`), and none in the folded view, whose
  // line is the folded body's.
  const selectedDimensions =
    selectedNode && !layoutShown ? outsideDimensions(nodeExtents.get(selectedNode.id) ?? null) : null;

  // The selected part's scene controls: its name, Crop and Deselect, and
  // for an attached part its turn, move and remove buttons. The root has
  // nothing to turn against, no slot to move to, and isn't removable
  // (everything is on it).
  //
  // An attached part's float over it (the viewer's overlay, pinned above
  // its box). The root's sit in the viewer's toolbar instead, as
  // TinkerCAD's inspector does: its top face carries the attach markers
  // and its handles ring it, and a pill over its centre covered both — a
  // marker under it couldn't be clicked, and in Top view the far edge's
  // handle landed on it. Up there they are chrome, which StlViewer keeps
  // the handles clear of when they grow.
  const selectionControls = selectedNode && (
    <>
      <div className="bench-rotate-panel">
        <span className="bench-rotate-name">
          {selectedPart.name}
          <span className="muted">{rootSelected ? " · base" : ` · ${selectedNode.spin ?? 0}°`}</span>
        </span>
        {!rootSelected && (
          <>
            <SpinButtons
              name={selectedPart.name}
              onRotate={(delta) => nodeActions.rotate(selectedNode.id, delta)}
            />
            <button
              type="button"
              className="bench-rotate-pill bench-rotate-move"
              onClick={() => setMoveMode((armed) => !armed)}
              aria-pressed={moving}
              aria-label={
                moving ? `Stop moving ${selectedPart.name}` : `Move ${selectedPart.name} to another slot`
              }
              title="Move to another slot: then click an open marker, or use the arrow keys (M)"
            >
              {moving ? "Pick a slot…" : "Move"}
            </button>
          </>
        )}
        <button
          type="button"
          className="bench-rotate-pill bench-rotate-crop"
          onClick={() => nodeActions.setCrop(selectedNode.id, !cropping)}
          aria-pressed={cropping}
          aria-label={
            cropping
              ? `Stop cropping to ${selectedPart.name}`
              : `Crop everything else to ${selectedPart.name}'s outline`
          }
          title="Cut away anything else that sticks out past this part's outline"
        >
          Crop
        </button>
        {!rootSelected && (
          <button
            type="button"
            className="bench-rotate-delete"
            onClick={removeSelected}
            aria-label={`Remove ${selectedPart.name} and anything attached to it`}
            title="Remove, and anything attached to it (Delete)"
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
              <path
                fill="currentColor"
                d="M6 1.5h4a1 1 0 0 1 1 1V3h3v1.5h-1.1l-.7 9.1A1.5 1.5 0 0 1 10.7 15H5.3a1.5 1.5 0 0 1-1.5-1.4L3.1 4.5H2V3h3v-.5a1 1 0 0 1 1-1Zm.5 1.5h3v-.5h-3V3Zm-1.9 1.5.7 9h5.4l.7-9H4.6Zm1.7 1.5h1.2v6H6.3v-6Zm2.2 0h1.2v6H8.5v-6Z"
              />
            </svg>
          </button>
        )}
        <button
          type="button"
          className="bench-rotate-close"
          onClick={() => selectNode(null)}
          aria-label="Deselect"
          title="Deselect (Esc)"
        >
          ✕
        </button>
      </div>
      {resizeHint && <p className="bench-overlay-hint">Resize in the sidebar</p>}
    </>
  );

  return (
    <div className={sidebarCollapsed ? "bench sidebar-collapsed" : "bench"}>
      <aside ref={sidebarRef} className="sidebar bench-sidebar">
        <SidebarToggle collapsed={sidebarCollapsed} onToggle={onToggleSidebar} title="Bench parts" />
        {!sidebarCollapsed && (
          <>
            <div className="bench-root-heading">
              <h2>{rootPart.name}</h2>
              {/* Outside the "Base parameters" summary on purpose: a
                  button in a <summary> toggles its <details> too. */}
              <button
                type="button"
                className="bench-root-select"
                onClick={() => selectNode(rootSelected ? null : ROOT_ID)}
                aria-pressed={rootSelected}
                title={
                  rootSelected
                    ? "Deselect (Esc)"
                    : rootResizable
                      ? "Select the base part to crop to it or resize it with its handles"
                      : "Select the base part to crop to it"
                }
              >
                Select base part
              </button>
            </div>
            <p className="muted">Base part. Click a marker in the 3D view to attach a part to it.</p>
            <label className="field bench-name-field" title={benchNameHint}>
              <span className="field-label">
                Name
                <FieldHint text={benchNameHint} />
              </span>
              <input
                type="text"
                placeholder={defaultBenchName(assembly, partsById)}
                value={assembly.name ?? ""}
                onChange={(e) =>
                  setAssembly((a) => setAssemblyName(a, e.target.value), {
                    key: "name",
                    label: "rename bench",
                  })
                }
              />
            </label>
            <button type="button" className="render-button bench-reset" onClick={startOver}>
              Start over
            </button>

            <label className="field field-checkbox bench-crop-field" title={rootCropHint}>
              <input
                type="checkbox"
                checked={assembly.cropTo === ROOT_ID}
                onChange={(e) => nodeActions.setCrop(ROOT_ID, e.target.checked)}
              />
              <span className="field-label">
                Crop attached parts to this outline
                <FieldHint text={rootCropHint} />
              </span>
            </label>
            {foldSpec(rootPart, assembly.root.params) && (
              <FoldSelect
                name={rootPart.name}
                mode={assembly.fold?.id === ROOT_ID ? assembly.fold.mode : null}
                onChange={(mode) => nodeActions.setFold(ROOT_ID, mode)}
              />
            )}

            <details className="bench-node-params-details" data-node-params={ROOT_ID}>
              <summary>Base parameters</summary>
              <ParamsEditor
                className="bench-node-params"
                part={rootPart}
                params={assembly.root.params}
                onChange={(params) => nodeActions.setParams(ROOT_ID, params)}
                allowSavedDefaults={rootPart.kind !== "imported"}
              />
            </details>

            <h3>
              Attached ({assembly.nodes.length} of {MAX_ATTACHED})
            </h3>
            {assembly.nodes.length === 0 && <p className="muted">Nothing attached yet.</p>}
            <ul className="bench-child-list">
              {childrenOf(assembly, ROOT_ID).map((child) => (
                <NodeTree
                  key={child.id}
                  assembly={assembly}
                  partsById={partsById}
                  nodeExtents={nodeExtents}
                  nodeId={child.id}
                  actions={nodeActions}
                  selectedId={selectedNodeId}
                  canAttach={roomToAttach}
                />
              ))}
            </ul>

            <ExportHeading
              licences={exportLicences([rootPart, ...assembly.nodes.map((n) => partsById.get(n.partId))])}
            />
            <ExportPanel
              primary={bodyTags(assembly).map((tag, _, tags) => ({
                key: tag,
                label: tags.length === 1 ? "Download STL" : `Download STL: ${bodyName(tag, tags)}`,
                onClick: () => downloadBody(tag),
              }))}
              easyPrint={{
                onClick: printWithEasyPrint,
                title: "Upload every body together to Prusa EasyPrint as one 3MF",
              }}
              formats={[
                {
                  key: "3mf",
                  label: "Download 3MF",
                  onClick: download3mf,
                  title:
                    "Every body of this bench in one 3MF file, with its units and names, for your slicer",
                },
                {
                  key: "config",
                  label: "Download bench file",
                  onClick: () => downloadConfig(),
                  title: "This bench as a .bench.json file, imported models included, to open again later",
                },
                {
                  key: "scad",
                  label: "Download .scad",
                  onClick: () => downloadScad(),
                  title:
                    "The bench as one OpenSCAD file, for a checkout of the repository's assemblies folder",
                },
                {
                  key: "project",
                  label: "Download OpenSCAD project",
                  onClick: () => downloadProject(),
                  title: OPENSCAD_PROJECT_TITLE,
                },
              ]}
              sendTo={[
                ...(slicer.available
                  ? [
                      {
                        key: "slicer",
                        label: slicer.label,
                        onClick: openInSlicer,
                        disabled: slicer.opening,
                        title: SLICER_OPEN_TITLE,
                        className: "slicer-button",
                      },
                    ]
                  : []),
                ...(solidcraft.available
                  ? [
                      {
                        key: "solidcraft",
                        label: solidcraft.label,
                        onClick: sendToSolidCraft,
                        disabled: solidcraft.sending,
                        title: SOLIDCRAFT_SEND_TITLE,
                      },
                    ]
                  : []),
                {
                  key: "layerling",
                  label: layerling.label,
                  onClick: copyToLayerling,
                  disabled: layerling.copying,
                  title: LAYERLING_COPY_TITLE,
                },
              ]}
            />

            <h3>Presets</h3>
            <PresetsPanel
              key={assembly.root.partId}
              presets={presets}
              defaultName={benchName(assembly) ?? rootPart.name}
              onSave={saveCurrentAsPreset}
              onLoad={loadPreset}
              onDelete={removePreset}
              onImportFile={importConfigFile}
              error={shownError}
            />
          </>
        )}
      </aside>
      {!sidebarCollapsed && <SidebarResizer />}

      <main className="workspace">
        <header className="part-header">
          <div>
            <div className="part-header-title">
              <h2>Bench</h2>
            </div>
            {dimensions && (
              <p
                className="outside-dimensions"
                aria-label={
                  `${layoutShown ? FOLD_MODE_LABELS[fold.mode] : "Outside"} dimensions: width ${dimensions.width} millimetres, height ${dimensions.height} millimetres, depth ${dimensions.depth} millimetres` +
                  (selectedDimensions
                    ? `; ${selectedPart.name} on its own: width ${selectedDimensions.width} millimetres, height ${selectedDimensions.height} millimetres, depth ${selectedDimensions.depth} millimetres`
                    : "")
                }
              >
                {layoutShown ? FOLD_MODE_LABELS[fold.mode] : "Outside"}: W {dimensions.width} × H{" "}
                {dimensions.height} × D {dimensions.depth} mm
                {/* On the same line, not one of its own: a line that came
                    and went with the selection would move the viewer
                    under the pointer that made it. */}
                {selectedDimensions && (
                  <span className="selected-dimensions">
                    {" "}
                    · {selectedPart.name}: W {selectedDimensions.width} × H {selectedDimensions.height} × D{" "}
                    {selectedDimensions.depth} mm
                  </span>
                )}
              </p>
            )}
            <p className="print-note" aria-live="polite">
              {showingLayout ? (
                <>
                  The body with {foldedPartName}, as it exports:{" "}
                  {fold.mode === "split" ? "split in two" : "folded on its hinge"} and laid on its side.
                  Select a part or turn off {FOLD_MODE_LABELS[fold.mode]} to go back to the bench.
                </>
              ) : moving ? (
                <>
                  Moving {selectedPart.name}. Click a marker to put it there, or use the arrow keys. Esc
                  cancels.
                </>
              ) : measuring && attachedSelected ? (
                measureOverlay.labels.length ? (
                  <>
                    Measuring {selectedPart.name}: how far each side is from the same side of the part it sits
                    on. The arrow keys nudge it a grid step (Shift: ten).
                  </>
                ) : (
                  <>Nothing to measure: where {selectedPart.name} sits can&apos;t be worked out from here.</>
                )
              ) : pinning && measureNote ? (
                measureNote
              ) : pin ? (
                <>
                  Pinned. Click the pin to attach a part exactly there, or click another spot to move it. Esc
                  removes it.
                </>
              ) : pinning ? (
                <>
                  Measuring. Point at a flat face for its size and the distances to its edges; click to pin
                  that spot for a part (Shift: off the snap points and the grid). Select a part for its
                  distances to the part it sits on.
                </>
              ) : roomToAttach ? (
                <>
                  {openSlots.length} open slot{openSlots.length === 1 ? "" : "s"}. Click a marker to attach a
                  part, or click a part to turn, move or remove it.
                </>
              ) : (
                <>
                  {MAX_ATTACHED} parts attached, the most a bench holds. Remove one to attach another, or
                  click a part to turn or move it.
                </>
              )}
              {/* No " Rendering…" appended here: the extra word wrapped the
                  sentence onto another line and pushed the viewer down
                  while a render ran. The header's render indicator (a
                  status live region, App.jsx) already says it. */}
            </p>
          </div>
        </header>
        {/* A focused handle that loses focus drops the guard note its
            arrow step or typed size left (see guardStep): the handles are
            the viewer's sliders, and focusout bubbles. */}
        <div
          className="viewer-panel bench-viewer"
          onBlur={(e) => {
            if (e.target.getAttribute?.("role") === "slider") setGuardStep(null);
          }}
        >
          {viewBuffer ? (
            <StlViewer
              stlBuffer={viewBuffer}
              fitKey={layoutShown ? "folded-view" : assembly.root.partId}
              fitBox={showingLayout ? null : selectedBox}
              markers={showingLayout ? [] : sceneMarkersShown}
              guides={measureOverlay.guides}
              labels={measureOverlay.labels}
              onMarkerClick={handleMarkerClick}
              onModelClick={showingLayout ? undefined : handleModelClick}
              placingMode={pinning}
              onSurfaceHit={pinMeasure}
              onSurfaceHover={hoverMeasure}
              highlightBox={showingLayout ? null : selectedBox}
              overlayAnchor={selectedBox && floatControls ? boxTopCenter(selectedBox) : null}
              handles={showingLayout ? null : shownHandles}
              ghost={showingLayout ? null : (pendingShown?.ghost ?? null)}
              gridControl={!showingLayout && gridShown}
              onHandleStart={onHandleStart}
              onHandlePreview={onHandlePreview}
              onHandleCommit={onHandleCommit}
              onHandleEnd={() => {
                dragStart.current = null;
              }}
              onHandleStep={onHandleStep}
              rotation={showingLayout ? null : rotation}
              onRotatePreview={onRotatePreview}
              onRotateCommit={onRotateCommit}
              onHandleSet={onHandleSet}
              toolbar={
                <>
                  {rootSelected && <div className="bench-root-chip">{selectionControls}</div>}
                  {fold && (
                    <button
                      type="button"
                      className="viewer-tool bench-fold-view"
                      aria-pressed={showingLayout}
                      onClick={toggleLayoutView}
                      title={
                        showingLayout
                          ? "Back to the bench"
                          : `Show the body ${foldedPartName} is part of as it exports with Fold for printing: cut in front of the head and laid on its side`
                      }
                    >
                      {FOLD_MODE_LABELS[fold.mode]}
                    </button>
                  )}
                  <UndoRedoButtons
                    canUndo={history.canUndo}
                    canRedo={history.canRedo}
                    onUndo={undo}
                    onRedo={redo}
                    undoLabel={history.undoLabel}
                    redoLabel={history.redoLabel}
                  />
                  {!showingLayout && (
                    <button
                      type="button"
                      className="viewer-tool viewer-measure"
                      aria-pressed={measureOn}
                      aria-label="Measure distances"
                      title="Show the selected part's distances to the edges of the part it sits on, or a face's under the pointer: click to pin that spot for a part (E)"
                      onClick={toggleMeasure}
                    >
                      <RulerIcon />
                      <span className="viewer-tool-label">Measure</span>
                    </button>
                  )}
                </>
              }
            >
              {selectedNode && !rootSelected && <div className="bench-overlay">{selectionControls}</div>}
            </StlViewer>
          ) : (
            <div className="viewer-placeholder" role="status">
              {viewStatus === "rendering" ? "Rendering…" : "No preview yet."}
            </div>
          )}
          {viewError && (
            <p className="error-text bench-error" role="alert">
              {handleFailed && !showingLayout && "Couldn't render that size. "}
              {viewError}
              {/* The size a handle asked for didn't render (a floor the
                  module asserts, a WASM limit): the way back is here, by
                  the message, rather than a retry of the same size. */}
              {handleFailed && !showingLayout && (
                <button type="button" className="viewer-error-undo bench-error-undo" onClick={undo}>
                  Undo
                </button>
              )}
            </p>
          )}
          {viewError && viewStatus !== "rendering" && (
            <button
              type="button"
              className="render-button"
              onClick={() => {
                if (showingLayout) layout.retry();
                else preview.retry();
                setExtentsRetry((n) => n + 1);
              }}
            >
              Retry the preview
            </button>
          )}
        </div>
      </main>

      {pendingSlot && !importMode && (
        <CommandPalette
          className="command-palette-side"
          page={{
            id: "bench-attach",
            title: `Attach ${pendingSlot.at ? "at the pin" : `to ${slotLabel(pendingSlot.slotName)}`}${pendingSlot.parentId !== ROOT_ID ? ` on ${pendingParentPart.name}` : ""}`,
            searchLabel: "Search parts",
            placeholder: "Search parts…",
            accessory: (
              <label className="command-palette-joint">
                Joint
                <JointSelect value={pendingJoint} onChange={setPendingJoint} />
              </label>
            ),
            drop: () => ({
              label: "Drop to import it and attach it here",
              onFile: (file) => startImport("child", file),
            }),
            note: screwedNeedsPatternedChild
              ? `A screwed joint uses a part's own screw holes, so only parts that have them are listed. A flange with matching holes for heat-set inserts is added on the ${pendingParentPart.name} side.`
              : null,
            items: () => [
              ...partRows(attachableParts, "bench.attachPart", "Attach", attachChild),
              {
                id: "bench.attachImport",
                title: "Import STL / STEP / 3MF…",
                section: "Import",
                keywords: ["mesh", "file", "own model"],
                actions: [{ title: "Import", run: () => startImport("child") }],
              },
            ],
          }}
          onClose={(reason) => {
            // Its own items attach (clearing the slot) or open the import,
            // which needs the slot kept.
            if (reason === "dismiss") setPendingSlot(null);
          }}
        />
      )}

      {importMode === "root" && (
        <ImportFlow mode="root" initialFile={importFile} onCancel={endImport} onConfirm={confirmRootImport} />
      )}
      {pendingSlot && importMode === "child" && (
        <ImportFlow
          mode="child"
          initialFile={importFile}
          onCancel={endImport}
          onConfirm={confirmChildImport}
        />
      )}

      {pendingExport && (
        <NameBenchModal
          defaultName={defaultBenchName(assembly, partsById)}
          onConfirm={confirmBenchName}
          onCancel={() => setPendingExport(null)}
        />
      )}
    </div>
  );
}
