// The Export section of a tab's sidebar: the Bench's, the Holes tab's and
// the Library's parameter column. One filled button per printable body,
// the way out most people take, then the other ways as two short lists:
// the EasyPrint action, other file formats, and apps that accept a model.
// The lists are quiet rows rather than a stack of outlined buttons: with
// the desktop app's slicer and SolidCraft actions there are up to nine
// ways out, and nine equal buttons read as nine equal choices.
//
import EasyPrintButton from "./EasyPrintButton.jsx";

// Each tab owns its actions (what a render is, what a name is) and passes
// them in; this only lays them out, so the three tabs can't drift apart.

/**
 * @typedef {{
 *   key: string,
 *   label: string,
 *   onClick: () => void,
 *   disabled?: boolean,
 *   title?: string,
 *   className?: string,
 * }} ExportAction `className` is a hook for the stylesheet (slicer-button),
 *   never the row's look.
 */

/** @param {{ heading: string, actions: ExportAction[] }} props */
function ExportList({ heading, actions }) {
  if (!actions.length) return null;
  return (
    <div className="export-group" role="group" aria-label={heading}>
      <p className="export-group-heading">{heading}</p>
      {actions.map(({ key, label, onClick, disabled, title, className }) => (
        <button
          type="button"
          key={key}
          className={className ? `export-row ${className}` : "export-row"}
          onClick={onClick}
          disabled={disabled}
          title={title}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// Props:
//   primary  the filled buttons: Download STL, or one per body of a bench
//            that prints as several. May be empty (the Library's is over
//            its 3D view).
//   formats  the other files: 3MF, the bench file, the OpenSCAD sources
//   easyPrint  prominent upload action immediately after Download STL
//   sendTo   other destinations: a slicer, SolidCraft, Layerling
/**
 * @param {{ primary?: ExportAction[], easyPrint?: { onClick: () => void, disabled?: boolean, title?: string }, formats: ExportAction[], sendTo: ExportAction[] }} props
 */
export default function ExportPanel({ primary = [], easyPrint, formats, sendTo }) {
  return (
    <div className="bench-export">
      {primary.map(({ key, label, onClick, disabled, title }) => (
        <button
          type="button"
          key={key}
          className="download-button bench-export-button"
          onClick={onClick}
          disabled={disabled}
          title={title}
        >
          {label}
        </button>
      ))}
      {easyPrint && <EasyPrintButton {...easyPrint} />}
      <ExportList heading="Other formats" actions={formats} />
      <ExportList heading="Send to" actions={sendTo} />
    </div>
  );
}
