// The Measure toggle's ruler, in the Holes tab's and the Bench's viewer
// toolbars.
export default function RulerIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect
        x="1.5"
        y="5.5"
        width="13"
        height="5"
        rx="1"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
      />
      <path
        d="M4.5 5.5v2.5M7.5 5.5v2M10.5 5.5v2.5"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}
