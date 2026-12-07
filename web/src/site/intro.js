// The intro video's page (web/intro/index.html): the player, the two
// select fields that choose which version it shows, and the direct link
// and download for that version. A phone held upright gets the vertical
// cut, anything else the landscape one, and the page follows the screen
// (a phone turned on its side) until the visitor picks a layout by hand.
import "./site.css";
import "./intro.css";
import { watchHeader } from "./common.js";
import {
  LAYOUT_LABELS,
  LENGTH_LABELS,
  UPRIGHT_PHONE,
  choicesOf,
  downloadName,
  layoutFor,
  megabytes,
  pickVideo,
} from "./introVideos.js";

watchHeader();

/** @template {HTMLElement} T @param {string} id @returns {T} */
const byId = (id) => /** @type {T} */ (document.getElementById(id));

const main = byId("main");
/** @type {HTMLVideoElement} */
const player = byId("intro-video");
/** @type {HTMLSelectElement} */
const lengthSelect = byId("intro-length");
/** @type {HTMLSelectElement} */
const layoutSelect = byId("intro-layout");
/** @type {HTMLInputElement} */
const link = byId("intro-link");
/** @type {HTMLButtonElement} */
const copy = byId("intro-copy");
/** @type {HTMLAnchorElement} */
const download = byId("intro-download");
const facts = byId("intro-facts");
const status = byId("intro-status");

/**
 * A select field's options, and the field itself only where there is
 * something to choose.
 * @param {HTMLSelectElement} select
 * @param {string[]} values
 * @param {Record<string, string>} labels
 */
function fill(select, values, labels) {
  select.replaceChildren(...values.map((value) => new Option(labels[value], value)));
  /** @type {HTMLElement} */ (select.closest(".intro-field")).hidden = values.length < 2;
}

fill(lengthSelect, choicesOf("length"), LENGTH_LABELS);
fill(layoutSelect, choicesOf("layout"), LAYOUT_LABELS);

/** A file's address as someone else can open it: absolute, on this site. */
const address = (/** @type {string} */ file) =>
  new URL(import.meta.env.BASE_URL + file, window.location.href).href;

/** @type {import("./introVideos.js").IntroVideo | null} */
let shown = null;

/**
 * Puts a version in the player and behind the link and the download. The
 * layouts of one length tell the same story on the same clock, so a
 * switch between them (a phone turned mid-video) carries on where the
 * other was; another length starts from its beginning.
 * @param {import("./introVideos.js").IntroVideo} video
 */
function show(video) {
  if (video === shown) return;
  const resume =
    shown && shown.length === video.length && player.currentTime > 0
      ? { time: player.currentTime, playing: !player.paused && !player.ended }
      : null;
  shown = video;
  const url = address(video.file);

  main.dataset.layout = video.layout;
  player.width = video.width;
  player.height = video.height;
  player.poster = address(video.poster);
  player.src = url;
  if (resume) {
    player.addEventListener(
      "loadedmetadata",
      () => {
        // A second switch before this one loaded: its own listener seeks.
        if (shown !== video) return;
        player.currentTime = Math.min(resume.time, player.duration || resume.time);
        // A browser may refuse to start a video nobody just clicked.
        if (resume.playing) player.play().catch(() => {});
      },
      { once: true },
    );
  }

  lengthSelect.value = video.length;
  layoutSelect.value = video.layout;
  link.value = url;
  download.href = url;
  download.download = downloadName(video);
  download.textContent = `Download · ${megabytes(video.bytes)}`;
  facts.textContent = `MP4 · ${video.width}×${video.height} · ${video.seconds} s`;
}

const uprightPhone = window.matchMedia(UPRIGHT_PHONE);
// Whether the layout is the visitor's own choice: the screen stops
// deciding it then, or turning the phone would undo what they picked.
let layoutByHand = false;

show(pickVideo({ length: lengthSelect.value, layout: layoutFor(uprightPhone.matches) }));
byId("intro-controls").hidden = false;

uprightPhone.addEventListener("change", () => {
  if (layoutByHand) return;
  show(pickVideo({ length: lengthSelect.value, layout: layoutFor(uprightPhone.matches) }));
});
layoutSelect.addEventListener("change", () => {
  layoutByHand = true;
  show(pickVideo({ length: lengthSelect.value, layout: layoutSelect.value }));
});
lengthSelect.addEventListener("change", () => {
  show(pickVideo({ length: lengthSelect.value, layout: layoutSelect.value }));
});

// The link is there to be taken: a click on it selects all of it.
link.addEventListener("focus", () => link.select());

let copyReset = 0;
/** The button says what happened for a moment, and a screen reader hears it. */
function report(/** @type {string} */ label, /** @type {string} */ message) {
  copy.textContent = label;
  status.textContent = message;
  window.clearTimeout(copyReset);
  copyReset = window.setTimeout(() => {
    copy.textContent = "Copy link";
    status.textContent = "";
  }, 1800);
}

copy.addEventListener("click", async () => {
  try {
    // No clipboard on a page that is not served securely, and a browser
    // may refuse it: the link is left selected, a key press from copied.
    if (!navigator.clipboard) throw new Error("no clipboard");
    await navigator.clipboard.writeText(link.value);
    report("Copied", "Link copied.");
  } catch {
    link.focus();
    link.select();
    report("Couldn't copy", "Couldn't copy the link. It is selected: copy it with the keyboard.");
  }
});
