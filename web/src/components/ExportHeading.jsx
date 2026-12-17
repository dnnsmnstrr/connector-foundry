// The "Export" heading over a sidebar's export actions (the Library's, the
// Bench's and the Holes tab's), with the licence of what is about to be
// downloaded on a row of its own under it: each licence a link to its
// section of the licences guide. It is here, by the buttons, because this
// is the moment it matters (someone about to sell a print of a
// non-commercial part), and nothing else in the app says it. A row of its
// own rather than the far end of the heading's: beside the small-caps
// heading it read as a second heading, and a bench's several licences
// need the width.
//
//   licences   what the download is made of (lib/licences.js's
//              exportLicences()); none for a model that is all the
//              user's own, and then the heading stands alone

/**
 * @param {{ licences: import("../lib/licences.js").Licence[] }} props
 */
export default function ExportHeading({ licences }) {
  return (
    <>
      <h3 className="export-heading">Export</h3>
      {licences.length > 0 && (
        <p className="export-licence">
          {licences.length === 1 ? "Licence: " : "Licences: "}
          {licences.map((licence, i) => (
            <span key={licence.id}>
              {i > 0 && ", "}
              <a
                href={licence.url}
                target="_blank"
                rel="noreferrer"
                title={`What ${licence.label} lets you do with a print or the file`}
              >
                {licence.label}
              </a>
            </span>
          ))}
        </p>
      )}
    </>
  );
}
