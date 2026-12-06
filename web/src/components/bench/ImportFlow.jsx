import { altKeyName } from "../../lib/shortcuts.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import {
  addAnchor,
  anchorDisplayPoint,
  createImportedPart,
  findAnchorNear,
  nextAnchorName,
  removeAnchor,
} from "../../lib/importedPart.js";
import { validateAndRepairAsync } from "../../lib/meshValidateClient.js";
import { tessellateStep } from "../../lib/stepImport.js";
import {
  MESH_FILE_ACCEPT,
  bodyLabels,
  geometryFromBodies,
  isStepFilename,
  looksLikeStep,
} from "../../lib/stepMesh.js";
import { is3mfFilename, looksLikeZip, read3mf } from "../../lib/threeMfMesh.js";
import FileDropzone from "../FileDropzone.jsx";
import Modal from "../Modal.jsx";
import StlViewer from "../StlViewer.jsx";
import SnapBar from "../holes/SnapBar.jsx";
import {
  analyzeFace,
  DEFAULT_CENTER_RADIUS_MM,
  DEFAULT_CORNER_INSET_MM,
  gridPoint,
  nearestCandidate,
  nearestGuide,
  planePoint,
} from "../../lib/snapCandidates.js";
import { getGridSnap } from "../../lib/uiPrefs.js";
import { faceMeasurements } from "../../lib/holesOverlay.js";

// How close a newly-clicked slot center has to be to an already-placed
// one to count as "the same face, clicked again" rather than a genuine
// second slot. Small relative to typical printed-part scale (10s of
// mm), generous enough to absorb the tiny floating-point drift between
// two clusterFace() runs starting from different triangles in the same
// coplanar patch.
const DUPLICATE_SLOT_TOLERANCE_MM = 0.75;

// Sentinel for the body picker's "every body as one mesh" choice.
const ALL_BODIES = "all";

function formatMm(n) {
  return n >= 100 ? Math.round(n).toString() : (Math.round(n * 10) / 10).toString();
}

// Upload -> (STEP: tessellate; 3MF: unpack; pick a body if there are
// several) -> validate/repair -> place one or more slots by clicking the
// mesh -> hand back a finished ImportedPart. An STL is parsed as-is; a
// STEP file is tessellated in a worker first (src/lib/stepImport.js), a
// 3MF is unpacked and scaled to millimetres (src/lib/threeMfMesh.js),
// and from then on either is the same triangle soup an STL would be, so
// everything from validation onward — the slot placement, the part
// record, the bytes that go to OpenSCAD, what a config embeds — is one
// path.
//
// `mode` "root" and "child" only change copy: a root can carry any
// number of slots (they become its whole slot set, same as a catalogue
// part's grid); a child only needs the one it'll attach through, but
// placing more and picking one is allowed. `mode` "mesh" (the Holes
// tab) wants the validated mesh and nothing else: no slots are placed,
// and the flow ends right after the gate with onConfirm(part).
//
// `initialFile` is a file the user already gave — dropped on a part picker
// or an empty tab — read as soon as the flow opens, as if it had been
// chosen in it.
/**
 * @param {{
 *   mode: "root" | "child" | "mesh",
 *   onCancel: () => void,
 *   onConfirm: (part: any, anchor?: string | null) => void,
 *   initialFile?: File | null,
 * }} props
 */
export default function ImportFlow({ mode, onCancel, onConfirm, initialFile = null }) {
  const [stage, setStage] = useState("pick"); // pick | reading | bodies | validating | rejected | placing | ready
  const [readingWhat, setReadingWhat] = useState("STEP");
  const [fileName, setFileName] = useState(null);
  const [bodies, setBodies] = useState(null);
  const [bodyChoice, setBodyChoice] = useState(ALL_BODIES);
  const [validation, setValidation] = useState(null);
  const [part, setPart] = useState(null);
  const [selectedAnchor, setSelectedAnchor] = useState(null);
  const [snapOn, setSnapOn] = useState(true);
  const [inset, setInset] = useState(DEFAULT_CORNER_INSET_MM);
  const [radius, setRadius] = useState(DEFAULT_CENTER_RADIUS_MM);
  const [guideFace, setGuideFace] = useState(null);
  const [hover, setHover] = useState(null);
  const [measureOn, setMeasureOn] = useState(false);
  const [altHeld, setAltHeld] = useState(false);
  const measuring = measureOn || altHeld;
  const [measurePoint, setMeasurePoint] = useState(null);
  const hoverPoint = useRef(null);

  useEffect(() => {
    const down = (event) => {
      if (event.key === "Alt" && !event.repeat) {
        setAltHeld(true);
        setMeasurePoint(hoverPoint.current);
      }
    };
    const up = (event) => {
      if (event.key === "Alt") setAltHeld(false);
    };
    const blur = () => setAltHeld(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
  const fileSeq = useRef(0);

  function reject(report) {
    setValidation({ ok: false, report });
    setStage("rejected");
  }

  // The gate every mesh passes through, whichever file it came from. It
  // runs in a worker (meshValidateClient.js), so the status below paints
  // and the page stays live on a large mesh; `current` tells a result
  // that another file or body was picked meanwhile, and it drops itself.
  async function validate(rawGeometry, name, current) {
    setStage("validating");
    let result;
    try {
      result = await validateAndRepairAsync(rawGeometry);
    } catch (err) {
      if (current()) reject([`Couldn't check this mesh: ${err.message}`]);
      return;
    }
    if (!current()) return;
    setValidation(result);
    if (!result.ok) {
      setStage("rejected");
      return;
    }
    // Two of the three callers start this without awaiting it, so a
    // throw here (the part's STL export running out of memory on a phone)
    // would otherwise be an unhandled rejection and leave the status on
    // "Checking…" for good.
    try {
      setPart(createImportedPart(name, result));
      setStage(mode === "mesh" ? "ready" : "placing");
    } catch (err) {
      reject([`Couldn't prepare this mesh: ${err.message}`]);
    }
  }

  // Chosen or dropped (components/FileDropzone.jsx). A second file picked
  // while the first is still being read (a STEP tessellating takes
  // seconds) replaces it: `fileSeq` lets the first one's late result see
  // that it is stale and drop itself instead of overwriting the second.
  async function handleFile(file) {
    const seq = ++fileSeq.current;
    const current = () => seq === fileSeq.current;
    setFileName(file.name);
    setBodies(null);
    setBodyChoice(ALL_BODIES);
    try {
      const buffer = await file.arrayBuffer();
      if (!current()) return;
      // Several bodies (an assembly, or a part modelled as separate
      // solids): the gate below refuses more than one disconnected
      // solid, so let the user pick before it gets the chance to.
      const acceptBodies = (read) => {
        if (read.length === 0) reject(["No mesh found in this file."]);
        else if (read.length === 1) validate(geometryFromBodies(read), file.name, current);
        else {
          setBodies(read);
          setStage("bodies");
        }
      };
      if (isStepFilename(file.name) || looksLikeStep(buffer)) {
        setReadingWhat("STEP");
        setStage("reading");
        const read = await tessellateStep(buffer);
        if (current()) acceptBodies(read);
      } else if (is3mfFilename(file.name) || looksLikeZip(buffer)) {
        setReadingWhat("3MF");
        setStage("reading");
        acceptBodies(read3mf(buffer));
      } else {
        setStage("validating");
        await validate(new STLLoader().parse(buffer), file.name, current);
      }
    } catch (err) {
      if (current()) reject([`Couldn't read this file: ${err.message}`]);
    }
  }

  // Read once, not again on StrictMode's second run of the effect (the
  // ref outlives it): a second read would only race the first.
  const readInitial = useRef(null);
  useEffect(() => {
    if (!initialFile || readInitial.current === initialFile) return;
    readInitial.current = initialFile;
    handleFile(initialFile);
    // handleFile() closes over nothing that changes while the flow is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  function acceptPickedBodies() {
    const chosen = bodyChoice === ALL_BODIES ? bodies : [bodies[Number(bodyChoice)]];
    const seq = ++fileSeq.current;
    try {
      validate(geometryFromBodies(chosen), fileName, () => seq === fileSeq.current);
    } catch (err) {
      reject([`Couldn't build a mesh from this body: ${err.message}`]);
    }
  }

  function placeSlot(point, normal, hit = null) {
    if (!part) return;
    let slotPoint = point;
    let slotNormal = normal;
    const face = hit ? analyzeFace(part.geometry, hit.faceIndex, { inset, radius }) : null;
    if (face) {
      const snapRadius = Math.max(1.5, 0.04 * Math.max(...part.extents));
      const reach = hit.touch && hit.mmPerPx ? Math.max(snapRadius, 22 * hit.mmPerPx) : snapRadius;
      const candidate = snapOn && !hit.shiftKey ? nearestCandidate(face, hit.point, reach) : null;
      const line =
        snapOn && !hit.shiftKey && !candidate ? nearestGuide(face, hit.point, reach, getGridSnap()) : null;
      const snapped =
        candidate?.point ??
        line?.point ??
        (snapOn && !hit.shiftKey ? gridPoint(face, hit.point, getGridSnap()) : planePoint(face, hit.point));
      slotPoint = snapped;
      slotNormal = face.normal;
    }
    // Same flat face clicked again: select its existing slot rather
    // than stacking a second marker on it (see findAnchorNear()).
    const existing = findAnchorNear(part, slotPoint, DUPLICATE_SLOT_TOLERANCE_MM);
    if (existing) {
      setSelectedAnchor(existing.name);
      return;
    }
    const name = nextAnchorName(part);
    setSelectedAnchor(name);
    setPart(addAnchor(part, name, slotPoint, slotNormal));
  }

  function hoverSurface(hit) {
    if (!hit || !part) {
      setHover(null);
      hoverPoint.current = null;
      return;
    }
    const face = analyzeFace(part.geometry, hit.faceIndex, { inset, radius });
    if (!face) {
      setHover(null);
      hoverPoint.current = null;
      return;
    }
    hoverPoint.current = hit.point;
    if (measuring)
      setMeasurePoint((previous) =>
        previous && previous.every((n, i) => n === hit.point[i]) ? previous : hit.point,
      );
    setGuideFace(face);
    const reach = Math.max(1.5, 0.04 * Math.max(...part.extents));
    const candidate = snapOn && !hit.shiftKey ? nearestCandidate(face, hit.point, reach) : null;
    const line =
      snapOn && !hit.shiftKey && !candidate ? nearestGuide(face, hit.point, reach, getGridSnap()) : null;
    const next = {
      faceKey: face.key,
      snapId: candidate?.id ?? null,
      linePoint: line?.point ?? null,
      face,
    };
    setHover((previous) => {
      const sameLine =
        previous?.linePoint === next.linePoint ||
        (previous?.linePoint &&
          next.linePoint &&
          previous.linePoint.every((n, i) => n === next.linePoint[i]));
      return previous?.faceKey === next.faceKey && previous.snapId === next.snapId && sameLine
        ? previous
        : next;
    });
  }

  function deleteSlot(name) {
    setPart((p) => removeAnchor(p, name));
    setSelectedAnchor((s) => (s === name ? null : s));
  }

  const markers = part
    ? part.anchors.map((a) => {
        const [x, y, z] = anchorDisplayPoint(part, a);
        return { id: a.name, x, y, z, radius: 1.5 };
      })
    : [];

  const slotGuides = [];
  if (snapOn && guideFace) {
    for (const guide of guideFace.guides) {
      if (guide.kind === "circle") {
        for (let i = 0; i + 1 < guide.points.length; i++)
          slotGuides.push({ a: guide.points[i], b: guide.points[i + 1], color: 0x54a8ff });
      } else slotGuides.push({ a: guide.a, b: guide.b, color: 0x54a8ff, dashed: guide.kind !== "center" });
    }
    for (const candidate of guideFace.candidates)
      markers.push({
        id: `snap:${candidate.id}`,
        x: candidate.point[0],
        y: candidate.point[1],
        z: candidate.point[2],
        radius: 0.6,
        color: hover?.snapId === candidate.id ? 0xffbf47 : 0x54a8ff,
        hitTest: false,
      });
    if (hover?.linePoint)
      markers.push({
        id: "snap:line",
        x: hover.linePoint[0],
        y: hover.linePoint[1],
        z: hover.linePoint[2],
        radius: 0.9,
        color: 0xffbf47,
        hitTest: false,
      });
  }

  const measurements = useMemo(
    () => (measuring && guideFace ? faceMeasurements(guideFace, measurePoint) : { guides: [], labels: [] }),
    [measuring, guideFace, measurePoint],
  );
  const guides = [...slotGuides, ...measurements.guides];

  const labels = bodies ? bodyLabels(bodies) : [];

  return (
    <Modal
      onClose={onCancel}
      className="bench-import-modal"
      title={
        mode === "mesh"
          ? "Import a model"
          : `Import a model ${mode === "root" ? "as the base part" : "to attach here"}`
      }
    >
      {stage === "pick" && (
        <>
          <p className="muted">
            STL, STEP (.step / .stp) or 3MF. An STL is used as it is; a STEP file is converted to a mesh and a
            3MF unpacked (and scaled to millimetres) here in your browser. Either way your file stays on this
            device: it's never uploaded anywhere.
          </p>
          <FileDropzone
            accept={MESH_FILE_ACCEPT}
            onFile={handleFile}
            label="Drop an STL, STEP or 3MF file here"
            hint="or click to choose one"
            className="bench-import-dropzone"
          />
        </>
      )}

      {stage === "reading" && (
        <p className="muted" role="status">
          Reading {readingWhat} geometry…
          {readingWhat === "STEP" && " The first STEP import also loads the converter (about 8 MB)."}
        </p>
      )}

      {stage === "bodies" && bodies && (
        <>
          <p className="muted">
            This file holds {bodies.length} bodies. A Bench part is one solid, so pick the body to import — or
            take them all as one mesh if they are the pieces of a single part.
          </p>
          <ul className="bench-slot-list bench-body-list">
            <li>
              <label>
                <input
                  type="radio"
                  name="body"
                  checked={bodyChoice === ALL_BODIES}
                  onChange={() => setBodyChoice(ALL_BODIES)}
                />
                All bodies as one mesh
              </label>
            </li>
            {bodies.map((b, i) => (
              <li key={i}>
                <label>
                  <input
                    type="radio"
                    name="body"
                    checked={bodyChoice === String(i)}
                    onChange={() => setBodyChoice(String(i))}
                  />
                  {labels[i]}
                </label>
                <span className="muted bench-body-size">
                  {b.extents.map(formatMm).join(" × ")} mm · {b.triangleCount} triangles
                </span>
              </li>
            ))}
          </ul>
          <div className="bench-import-actions">
            <button type="button" className="render-button" onClick={acceptPickedBodies}>
              Use {bodyChoice === ALL_BODIES ? "all bodies" : labels[Number(bodyChoice)]}
            </button>
          </div>
        </>
      )}

      {stage === "validating" && (
        <p className="muted" role="status">
          Checking the model is a closed solid…
        </p>
      )}

      {stage === "rejected" && (
        <>
          <p className="error-text" role="alert">
            This model can't be used as it is:
          </p>
          <ul className="bench-report">
            {validation.report.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          {bodies && bodies.length > 1 && (
            <button type="button" className="render-button" onClick={() => setStage("bodies")}>
              Pick a different body
            </button>
          )}
          <button type="button" className="render-button" onClick={() => setStage("pick")}>
            Try a different file
          </button>
        </>
      )}

      {stage === "ready" && part && (
        <>
          <ul className="bench-report bench-report-ok">
            {validation.report.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          <p className="muted">
            {part.name}: {part.extents.map(formatMm).join(" × ")} mm. Holes are drilled into this checked
            copy; your file itself is never changed.
          </p>
          <div className="bench-import-actions">
            <button type="button" className="render-button" onClick={() => onConfirm(part)}>
              Use this model
            </button>
          </div>
        </>
      )}

      {stage === "placing" && part && (
        <>
          <ul className="bench-report bench-report-ok">
            {validation.report.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
          <p className="muted">
            Hover a flat face to see its snap guides before placing slots. The first click can use any guided
            position; later clicks add slots on that face. Turn on Measure, or hold {altKeyName()}, to see
            distances from the pointer to the face edges and centre.
          </p>
          <div className="bench-import-viewer">
            <StlViewer
              geometry={part.geometry}
              markers={markers}
              guides={guides}
              labels={measurements.labels.map((label) => ({
                id: label.id,
                point: label.point,
                text: label.text,
              }))}
              placingMode
              onSurfaceHit={(hit) => {
                hoverSurface(hit);
                placeSlot(hit.point, hit.normal, hit);
              }}
              onSurfaceHover={hoverSurface}
              toolbar={
                <button
                  type="button"
                  className="viewer-tool viewer-measure"
                  aria-pressed={measureOn}
                  aria-label="Measure distances"
                  title={`Show distances from the pointer to the face's edges and centre (or hold ${altKeyName()})`}
                  onClick={() => {
                    if (!measureOn) setMeasurePoint(hoverPoint.current);
                    setMeasureOn((on) => !on);
                  }}
                >
                  <span className="viewer-tool-label">Measure</span>
                </button>
              }
            />
            <SnapBar
              snapOn={snapOn}
              onSnapChange={setSnapOn}
              inset={inset}
              onInsetChange={setInset}
              radius={radius}
              onRadiusChange={setRadius}
            />
          </div>
          {part.anchors.length > 0 && (
            <ul className="bench-slot-list">
              {part.anchors.map((a) => (
                <li key={a.name}>
                  <label>
                    <input
                      type="radio"
                      name="anchor"
                      checked={selectedAnchor === a.name}
                      onChange={() => setSelectedAnchor(a.name)}
                    />
                    {a.name}
                  </label>
                  <button
                    type="button"
                    className="bench-remove"
                    aria-label={`Remove slot ${a.name}`}
                    title="Remove this slot"
                    onClick={() => deleteSlot(a.name)}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="bench-import-actions">
            <button
              type="button"
              className="render-button"
              disabled={part.anchors.length === 0}
              onClick={() =>
                onConfirm(part, mode === "child" ? (selectedAnchor ?? part.anchors[0].name) : null)
              }
            >
              {mode === "root" ? "Use as base part" : "Attach here"}
            </button>
          </div>
        </>
      )}

      <button type="button" className="bench-modal-cancel" onClick={onCancel}>
        Cancel
      </button>
    </Modal>
  );
}
