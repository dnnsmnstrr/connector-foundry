import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useGridSnap } from "../hooks/useGridSnap.js";
import { useHiddenLibrary } from "../hooks/useHiddenLibrary.js";
import { useSlicerChoice } from "../hooks/useSlicerChoice.js";
import { groupBySystem, resolveSystemOrder } from "../lib/catalogueUtils.js";
import { GUIDES_URL, REPO_URL } from "../lib/commandCatalog.js";
import { desktopBridge } from "../lib/desktopBridge.js";
import { isNativeApp } from "../lib/nativeApp.js";
import { SETTINGS_EXTENSION, downloadSettings, importSettingsFile } from "../lib/settingsBackup.js";
import {
  GRID_SNAP_DEFAULT,
  GRID_SNAP_OPTIONS,
  getBenchFollowsLibrary,
  getOpenAppDirectly,
  hasFrontPage,
  setOpenAppDirectly,
  getSystemOrder,
  getTheme,
  setTheme,
  subscribeTheme,
  setBenchFollowsLibrary,
  setGridSnap,
  setHiddenLibrary,
  setPartHidden,
  setSystemHidden,
  setSystemOrder,
} from "../lib/uiPrefs.js";
import {
  clearGlobalOverrides,
  getGlobalOverrides,
  SYSTEM_PITCH_LIMITS,
  setSystemPitch as setSystemPitchOverride,
  setCircleDetail,
  updateGlobalOverrides,
} from "../lib/userOverrides.js";
import DecimalInput from "./DecimalInput.jsx";
import GitHubMark from "./GitHubMark.jsx";
import InfoTip from "./InfoTip.jsx";
import AgentSettings from "./AgentSettings.jsx";
import Modal from "./Modal.jsx";
import UpdateSettings from "./UpdateSettings.jsx";

// App-wide settings, opened from the nav in either mode. Two kinds live
// here: printer-level render overrides — FIT_CLEARANCE and friends, the
// "same override layer" as per-part defaults but not scoped to a part
// (see lib/userOverrides.js) — and UI preferences (lib/uiPrefs.js),
// including the order of the system headings in every part list and
// which systems and parts are listed at all, and in the desktop app the
// slicer Open in slicer starts (hooks/useSlicerChoice.js). With them, a backup of
// all of it plus the bench presets and saved part defaults
// (lib/settingsBackup.js).
//
// The dialog is a preferences window: its sections listed down the left
// (along the top on a phone), one shown at a time, so a section is a
// handful of rows rather than a screen in one long column. A section
// holds titled groups, each a card of rows; a setting with one short
// value is a row with its control at the right (.settings-row). Only the
// open section is in the page, so a test or an agent picks its tab first.
//
// `onShowShortcuts` is the header's Keyboard shortcuts button: App closes
// Settings and opens the sheet in its place, never one dialog over the
// other. Beside it, Guides opens the website's guides in a new tab — in
// the desktop app, the system browser, which desktop/main.cjs hands every
// new window to. The desktop app has GitHub there too: its header, which
// is the window's title bar, leaves the link out (App.jsx). `onInstall`,
// given while the app can be installed from this browser (lib/webApp.js),
// is "Install the app" at the top of General: App closes Settings and
// shows the browser's dialog or the platform's steps. `initialSection` is
// the section the dialog opens on, for a command that means one of them.

// The sections in the list's order. AI agents (AgentSettings.jsx) is in a
// browser and the desktop app, each with its own way in for an agent, and
// left out of the store apps, which have none. Updates is the desktop
// app's (UpdateSettings.jsx).
const SECTIONS = [
  { id: "general", label: "General" },
  { id: "printer", label: "Printer" },
  { id: "parts", label: "Part list" },
  { id: "agents", label: "AI agents" },
  { id: "updates", label: "Updates" },
];

/**
 * @param {{
 *   parts: any[],
 *   globalDefaults: Record<string, any> | null,
 *   onClose: () => void,
 *   onShowShortcuts: () => void,
 *   onInstall?: () => void,
 *   initialSection?: string,
 * }} props
 */
export default function SettingsModal({
  parts,
  globalDefaults,
  onClose,
  onShowShortcuts,
  onInstall,
  initialSection,
}) {
  const [saved, setSaved] = useState(() => getGlobalOverrides());
  const [benchFollows, setBenchFollows] = useState(getBenchFollowsLibrary);
  const [openDirectly, setOpenDirectly] = useState(getOpenAppDirectly);
  // Read live, not copied into state: the viewer's Grid select sets the
  // same value, and the two must never disagree.
  const gridSnap = useGridSnap();
  const theme = useSyncExternalStore(subscribeTheme, getTheme);
  // string[] | null; null is catalogue order. The list shown (and moved)
  // is always the resolved full permutation, so a system the saved order
  // predates still has a row.
  const [savedOrder, setSavedOrder] = useState(getSystemOrder);
  const systemOrder = useMemo(() => resolveSystemOrder(parts, savedOrder), [parts, savedOrder]);
  // Curation: every pickable part under its system, with a box per
  // system and per part. Read live from the store so the checkboxes and
  // the part lists behind the dialog can't disagree.
  const hidden = useHiddenLibrary();
  const hiddenSystems = useMemo(() => new Set(hidden.systems), [hidden]);
  const hiddenPartIds = useMemo(() => new Set(hidden.parts), [hidden]);
  const pickable = useMemo(() => parts.filter((p) => !p.hidden), [parts]);
  const partsBySystem = useMemo(() => groupBySystem(pickable), [pickable]);
  // The desktop app's: which slicer Open in slicer starts. Read live, as
  // the palette's Default slicer page sets the same value.
  const slicerChoice = useSlicerChoice();
  const hiddenCount = pickable.filter((p) => hiddenSystems.has(p.system) || hiddenPartIds.has(p.id)).length;
  const catalogueDefault = globalDefaults?.FIT_CLEARANCE;
  const current = saved.FIT_CLEARANCE ?? catalogueDefault;
  const differs = catalogueDefault !== undefined && current !== catalogueDefault;

  function apply(value) {
    setSaved(updateGlobalOverrides({ FIT_CLEARANCE: value }));
  }

  function reset() {
    clearGlobalOverrides(["FIT_CLEARANCE"]);
    setSaved(getGlobalOverrides());
  }

  // Circle detail (lib/constants.scad's CIRCLE_DETAIL): "normal" is the
  // catalogue default, so picking it clears the override rather than
  // saving the default as one (userOverrides.js's setCircleDetail()).
  const detailDefault = globalDefaults?.CIRCLE_DETAIL ?? "normal";
  const detail = saved.CIRCLE_DETAIL ?? detailDefault;

  const gridfinityPitchDefault = globalDefaults?.GRIDFINITY_PITCH ?? 42;
  const modgridPitchDefault = globalDefaults?.MODGRID_PITCH ?? 8;

  /** @param {"GRIDFINITY_PITCH" | "MODGRID_PITCH"} key @param {number} value @param {number} defaultValue */
  function applySystemPitch(key, value, defaultValue) {
    setSaved(setSystemPitchOverride(key, value, defaultValue));
  }

  /**
   * @param {"GRIDFINITY_PITCH" | "MODGRID_PITCH"} key
   * @param {string} label
   * @param {number} defaultValue
   * @param {number} min
   * @param {number} max
   * @param {string} description
   */
  function systemPitchField(key, label, defaultValue, min, max, description) {
    const value = saved[key] ?? defaultValue;
    const differs = value !== defaultValue;
    return (
      <label className="field settings-row has-info-tip" key={key}>
        <span className="field-label">
          {differs && (
            <span
              className="field-differs"
              role="img"
              aria-label={`Differs from the default ${defaultValue} mm`}
              title={`Catalogue default: ${defaultValue} mm`}
            />
          )}
          {label} (mm)
          <InfoTip label={`About ${label.toLowerCase()}`} text={description} />
          {differs && (
            <button
              type="button"
              className="field-reset"
              aria-label={`Reset ${label.toLowerCase()} to the default`}
              title="Reset to the default"
              onClick={() => {
                clearGlobalOverrides([key]);
                setSaved(getGlobalOverrides());
              }}
            >
              ↺
            </button>
          )}
        </span>
        <DecimalInput
          aria-label={`${label} (mm)`}
          min={min}
          max={max}
          step="0.1"
          value={value}
          onChange={(next) => applySystemPitch(key, next, defaultValue)}
        />
      </label>
    );
  }
  function applyDetail(value) {
    setCircleDetail(value, detailDefault);
    setSaved(getGlobalOverrides());
  }

  function toggleOpenDirectly(on) {
    setOpenAppDirectly(on);
    setOpenDirectly(on);
  }

  function toggleBenchFollows(on) {
    setBenchFollowsLibrary(on);
    setBenchFollows(on);
  }

  // Swap the heading at `index` with its neighbour; `dir` is -1 (up) or
  // +1 (down). Saves the whole resolved list, so the stored order is
  // always complete for the catalogue it was made against.
  function moveSystem(index, dir) {
    const target = index + dir;
    if (target < 0 || target >= systemOrder.length) return;
    const next = [...systemOrder];
    [next[index], next[target]] = [next[target], next[index]];
    setSystemOrder(next);
    setSavedOrder(next);
  }

  function resetSystemOrder() {
    setSystemOrder(null);
    setSavedOrder(null);
  }

  // --- Backup (lib/settingsBackup.js) ---
  const importInputRef = useRef(null);
  const [backupError, setBackupError] = useState(null);
  // main.jsx's class for the desktop shell.
  const desktop = document.documentElement.classList.contains("desktop");

  // --- Sections ---
  // Updates is listed by what the desktop app's bridge has, not by its
  // status, which arrives a moment after the dialog opens: the list must
  // not grow under the pointer.
  const bridge = desktopBridge();
  const sections = SECTIONS.filter(
    (s) => (s.id !== "agents" || !isNativeApp()) && (s.id !== "updates" || bridge?.updates),
  );
  // The palette's "AI agents…" opens on its section; a name that is no
  // section here opens on General.
  const [section, setSection] = useState(() =>
    sections.some((s) => s.id === initialSection) ? /** @type {string} */ (initialSection) : "general",
  );
  const navRef = useRef(null);

  // The ARIA tabs pattern, as components/DrawerTabs.jsx has it: one tab in
  // the Tab order, the arrows (either pair: the list is a column on a wide
  // window, a row on a phone), Home and End move between them and show the
  // one they land on.
  function onNavKeyDown(e) {
    const at = sections.findIndex((s) => s.id === section);
    let next = null;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") next = (at + 1) % sections.length;
    else if (e.key === "ArrowUp" || e.key === "ArrowLeft")
      next = (at - 1 + sections.length) % sections.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = sections.length - 1;
    if (next === null) return;
    // The keys are the tabs': not a scroll, nor anything a window
    // listener does with an arrow.
    e.preventDefault();
    e.stopPropagation();
    setSection(sections[next].id);
    navRef.current?.querySelectorAll("button")[next]?.focus();
  }

  function exportAll() {
    setBackupError(downloadSettings());
  }

  // Applying means a reload (settingsBackup.js's importSettingsFile()).
  async function importAll(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBackupError(null);
    setBackupError(await importSettingsFile(file));
  }

  return (
    <Modal
      onClose={onClose}
      title="Settings"
      className="settings-modal"
      actions={
        <>
          <button
            type="button"
            className="bench-modal-header-button"
            onClick={onShowShortcuts}
            aria-haspopup="dialog"
            title="Every key, what the handles do, and the mouse, trackpad and touch controls"
          >
            Keyboard shortcuts <kbd className="shortcut-hint">?</kbd>
          </button>
          <a
            className="bench-modal-header-button"
            href={GUIDES_URL}
            target="_blank"
            rel="noopener noreferrer"
            title="Getting started, the Bench, Holes and the rest, on the website"
          >
            Guides <span aria-hidden="true">↗</span>
          </a>
          {desktop && (
            <a
              className="bench-modal-header-button"
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              title="Source code, releases and issues on GitHub"
            >
              <GitHubMark />
              GitHub <span aria-hidden="true">↗</span>
            </a>
          )}
        </>
      }
    >
      <div className="settings-body">
        <div
          ref={navRef}
          className="settings-nav"
          role="tablist"
          aria-label="Settings sections"
          onKeyDown={onNavKeyDown}
        >
          {sections.map((s) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              id={`settings-tab-${s.id}`}
              className="settings-nav-item"
              aria-selected={s.id === section}
              aria-controls="settings-pane"
              tabIndex={s.id === section ? 0 : -1}
              onClick={() => setSection(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>
        {/* Keyed by section: a new one starts at its top, not where the
            last one was scrolled to. */}
        <div
          key={section}
          className="settings-pane"
          role="tabpanel"
          id="settings-pane"
          aria-labelledby={`settings-tab-${section}`}
        >
          {section === "general" && (
            <>
              {onInstall && (
                <>
                  <h4 className="settings-section">App</h4>
                  <div className="settings-group">
                    <div className="settings-install-row">
                      <p className="muted settings-install-note">
                        Open it from its own icon, use it offline, and get updates automatically.
                      </p>
                      <button type="button" className="download-button settings-install" onClick={onInstall}>
                        Install the app
                      </button>
                    </div>
                  </div>
                </>
              )}
              <h4 className="settings-section">Appearance</h4>
              <div className="settings-group">
                <label className="field settings-row">
                  <span className="field-label">Theme</span>
                  <select aria-label="Appearance" value={theme} onChange={(e) => setTheme(e.target.value)}>
                    <option value="dark">Dark</option>
                    <option value="light">Light</option>
                  </select>
                </label>
              </div>
              <h4 className="settings-section">Editing</h4>
              <div className="settings-group">
                <label className="field settings-row has-info-tip">
                  <span className="field-label">
                    {gridSnap !== GRID_SNAP_DEFAULT && (
                      <span
                        className="field-differs"
                        role="img"
                        aria-label={`Differs from the default ${GRID_SNAP_DEFAULT} mm`}
                        title={`Default: ${GRID_SNAP_DEFAULT} mm`}
                      />
                    )}
                    Grid
                    <InfoTip
                      label="About the grid"
                      text="How far a size moves when you drag a handle or press an arrow key, and the grid new holes snap to. Hold Shift to place a hole freely. The Grid menu in the 3D view sets the same value."
                    />
                  </span>
                  <select
                    aria-label="Grid"
                    value={String(gridSnap)}
                    onChange={(e) => setGridSnap(Number(e.target.value))}
                  >
                    {GRID_SNAP_OPTIONS.map((mm) => (
                      <option key={mm} value={String(mm)}>
                        {mm === 0 ? "Off" : `${mm} mm`}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field field-checkbox has-info-tip">
                  <input
                    type="checkbox"
                    checked={benchFollows}
                    onChange={(e) => toggleBenchFollows(e.target.checked)}
                  />
                  <span className="field-label">
                    Start an empty Bench with the Library's part
                    <InfoTip
                      label="About starting the Bench"
                      text="Switching to an empty Bench uses the part open in the Library, with its parameters, as the base. A bench you've already started is never replaced."
                    />
                  </span>
                </label>
                {hasFrontPage() && (
                  <label className="field field-checkbox has-info-tip">
                    <input
                      type="checkbox"
                      checked={openDirectly}
                      onChange={(e) => toggleOpenDirectly(e.target.checked)}
                    />
                    <span className="field-label">
                      Open the app directly
                      <InfoTip
                        label="About opening the app directly"
                        text="Opening the website goes straight to the app instead of its front page, in this browser. The front page is still there: follow a link to it from a guide, or add ?home to its address."
                      />
                    </span>
                  </label>
                )}
              </div>

              <h4 className="settings-section has-info-tip">
                Backup
                <InfoTip
                  label="About settings backups"
                  text="Saves all your settings, your bench presets and your part defaults to one file, to move to another computer or browser. Importing a file replaces your current settings."
                />
              </h4>
              <div className="settings-group">
                <div className="settings-backup">
                  <button type="button" className="bench-modal-cancel" onClick={exportAll}>
                    Export settings…
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept={`${SETTINGS_EXTENSION},.json,application/json`}
                    onChange={importAll}
                    hidden
                    aria-hidden="true"
                    tabIndex={-1}
                  />
                  <button
                    type="button"
                    className="bench-modal-cancel"
                    onClick={() => importInputRef.current?.click()}
                  >
                    Import settings…
                  </button>
                </div>
                {backupError && (
                  <p className="error-text settings-backup-error" role="alert">
                    {backupError}
                  </p>
                )}
              </div>
            </>
          )}

          {section === "printer" && (
            <>
              <h4 className="settings-section">Printer</h4>
              <div className="settings-group">
                <label className="field settings-row has-info-tip">
                  <span className="field-label">
                    {differs && (
                      <span
                        className="field-differs"
                        role="img"
                        aria-label={`Differs from the default ${catalogueDefault}`}
                        title={`Catalogue default: ${catalogueDefault}`}
                      />
                    )}
                    Fit clearance (mm)
                    <InfoTip
                      label="About fit clearance"
                      text="Extra gap where parts fit into each other. Raise it if your prints come out too tight. Parts based on another project's design (Gridfinity, GoPro, openGrid) keep their own fit."
                    />
                    {differs && (
                      <button
                        type="button"
                        className="field-reset"
                        aria-label="Reset to the default"
                        title="Reset to the default"
                        onClick={reset}
                      >
                        ↺
                      </button>
                    )}
                  </span>
                  <DecimalInput
                    aria-label="Fit clearance (mm)"
                    step="0.05"
                    value={current ?? ""}
                    onChange={apply}
                  />
                </label>
                <label className="field settings-row has-info-tip">
                  <span className="field-label">
                    {detail !== detailDefault && (
                      <span
                        className="field-differs"
                        role="img"
                        aria-label={`Differs from the default ${detailDefault}`}
                        title={`Catalogue default: ${detailDefault}`}
                      />
                    )}
                    Circle detail
                    <InfoTip
                      label="About circle detail"
                      text="How smooth curves and holes are. Draft renders faster; Fine is rounder but slower. Parts that need an exact shape to fit, and drilled holes, keep their own detail."
                    />
                  </span>
                  <select
                    aria-label="Circle detail"
                    value={detail}
                    onChange={(e) => applyDetail(e.target.value)}
                  >
                    <option value="draft">Draft</option>
                    <option value="normal">Normal</option>
                    <option value="fine">Fine</option>
                  </select>
                </label>
                {slicerChoice.available && (
                  <label className="field settings-row has-info-tip">
                    <span className="field-label">
                      Default slicer
                      <InfoTip
                        label="About the default slicer"
                        text="The program Open in slicer hands a model to. System default is the one your computer opens 3MF files with. Only slicers found on this computer are listed."
                      />
                    </span>
                    {/* The stored id stays when its slicer is not installed
                        (hooks/useSlicerChoice.js); the row then shows what an
                        open does, the system's own. */}
                    <select
                      aria-label="Default slicer"
                      value={slicerChoice.chosen?.id ?? ""}
                      disabled={!slicerChoice.slicers}
                      onChange={(e) => slicerChoice.choose(e.target.value || null)}
                    >
                      <option value="">System default</option>
                      {(slicerChoice.slicers ?? []).map((slicer) => (
                        <option key={slicer.id} value={slicer.id}>
                          {slicer.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              {/* A select with one choice looks broken without a word on why. */}
              {slicerChoice.available && slicerChoice.slicers?.length === 0 && (
                <p className="muted settings-help">
                  No slicer was found in the usual places on this computer, so Open in slicer uses the program
                  that opens 3MF files.
                </p>
              )}

              <h4 className="settings-section">Grid sizes</h4>
              <div className="settings-group">
                {systemPitchField(
                  "GRIDFINITY_PITCH",
                  "Gridfinity cell size",
                  gridfinityPitchDefault,
                  SYSTEM_PITCH_LIMITS.GRIDFINITY_PITCH.min,
                  SYSTEM_PITCH_LIMITS.GRIDFINITY_PITCH.max,
                  "Distance from one Gridfinity cell's centre to the next. Used by Gridfinity parts and by Gridfinity spacing in Holes.",
                )}
                {systemPitchField(
                  "MODGRID_PITCH",
                  "MOD-GRID hole spacing",
                  modgridPitchDefault,
                  SYSTEM_PITCH_LIMITS.MODGRID_PITCH.min,
                  SYSTEM_PITCH_LIMITS.MODGRID_PITCH.max,
                  "Distance from one MOD-GRID hole's centre to the next. Used by MOD-GRID parts and by MOD-GRID spacing in Holes.",
                )}
              </div>
              <p className="muted settings-help">
                The spacing of each system's grid. Holes and other features keep their size.
              </p>
            </>
          )}

          {section === "parts" && (
            <>
              <h4 className="settings-section has-info-tip">
                Part list
                <InfoTip
                  label="About the part list"
                  text="Which parts the Library and the pickers show, and in what order. Hidden parts still work in saved benches and shared links."
                />
              </h4>
              <ol
                className="settings-group settings-order-list"
                aria-label="Systems: shown or hidden, and their order"
              >
                {systemOrder.map((system, index) => {
                  const systemHidden = hiddenSystems.has(system);
                  const systemParts = partsBySystem.get(system) ?? [];
                  const hiddenHere = systemHidden
                    ? systemParts.length
                    : systemParts.filter((p) => hiddenPartIds.has(p.id)).length;
                  return (
                    <li
                      key={system}
                      className={systemHidden ? "settings-order-row is-hidden" : "settings-order-row"}
                    >
                      <div className="settings-system">
                        <label className="settings-system-toggle">
                          <input
                            type="checkbox"
                            checked={!systemHidden}
                            onChange={(e) => setSystemHidden(system, !e.target.checked)}
                            aria-label={`Show ${system} in the part lists`}
                          />
                          <span>{system}</span>
                        </label>
                        {systemParts.length > 0 && (
                          <details className="settings-parts">
                            <summary>
                              {systemParts.length} part{systemParts.length === 1 ? "" : "s"}
                              {hiddenHere > 0 && <span className="muted">, {hiddenHere} hidden</span>}
                            </summary>
                            <ul className="settings-part-list">
                              {systemParts.map((part) => (
                                <li key={part.id}>
                                  <label>
                                    <input
                                      type="checkbox"
                                      checked={!systemHidden && !hiddenPartIds.has(part.id)}
                                      disabled={systemHidden}
                                      onChange={(e) => setPartHidden(part.id, !e.target.checked)}
                                      aria-label={`Show ${part.name} in the part lists`}
                                    />
                                    <span>{part.name}</span>
                                  </label>
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </div>
                      <span className="settings-order-actions">
                        <button
                          type="button"
                          aria-label={`Move ${system} up`}
                          title="Move up"
                          disabled={index === 0}
                          onClick={() => moveSystem(index, -1)}
                        >
                          ▲
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${system} down`}
                          title="Move down"
                          disabled={index === systemOrder.length - 1}
                          onClick={() => moveSystem(index, 1)}
                        >
                          ▼
                        </button>
                      </span>
                    </li>
                  );
                })}
              </ol>
              <p className="muted settings-help">
                Untick to hide. Use the arrows to reorder.
                {savedOrder && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="field-reset settings-order-reset"
                      onClick={resetSystemOrder}
                    >
                      ↺ Reset order
                    </button>
                  </>
                )}
                {hiddenCount > 0 && (
                  <>
                    {" "}
                    <button
                      type="button"
                      className="field-reset settings-order-reset"
                      onClick={() => setHiddenLibrary({})}
                    >
                      ↺ Show all {hiddenCount} hidden part{hiddenCount === 1 ? "" : "s"}
                    </button>
                  </>
                )}
              </p>
            </>
          )}

          {section === "agents" && <AgentSettings />}

          {section === "updates" && <UpdateSettings />}
        </div>
      </div>
    </Modal>
  );
}
