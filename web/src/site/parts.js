// The parts' pages (parts/**, written by scripts/build-parts.mjs): a page
// for every part and preset, and their index. They are plain HTML — the
// button that opens a part in the app is a link — so the script only
// brings the styles and the header's border on scroll.
import "./site.css";
import "./docs.css";
import "./part-card.css";
import "./parts.css";
import { watchHeader } from "./common.js";

watchHeader();
