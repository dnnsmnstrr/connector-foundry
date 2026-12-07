// The intro video's versions (web/site-only/video/, served at /video/ on
// the website only) and which of them the intro page shows. No DOM in
// here, so a unit test can hold the table to the files: it fails when a
// version is listed that is not committed, or a file changed and its row
// did not.

/**
 * @typedef {"landscape" | "vertical"} IntroLayout
 * @typedef {"short" | "long"} IntroLength
 * @typedef {object} IntroVideo
 * @property {IntroLength} length which cut of the story
 * @property {IntroLayout} layout the frame it was composed for
 * @property {string} file the video, from the site's base
 * @property {string} poster its first frame as a picture, from the site's base
 * @property {number} width pixels
 * @property {number} height pixels
 * @property {number} seconds its running time
 * @property {number} bytes the file's size, for the download button's label
 */

/** @type {IntroVideo[]} */
export const INTRO_VIDEOS = [
  {
    length: "short",
    layout: "landscape",
    file: "video/intro-short.mp4",
    poster: "video/intro-short.jpg",
    width: 1920,
    height: 1080,
    seconds: 22,
    bytes: 5714889,
  },
  {
    length: "short",
    layout: "vertical",
    file: "video/intro-vertical.mp4",
    poster: "video/intro-vertical.jpg",
    width: 1080,
    height: 1920,
    seconds: 22,
    bytes: 5573188,
  },
];

/** @type {Record<IntroLayout, string>} */
export const LAYOUT_LABELS = { landscape: "Landscape (16:9)", vertical: "Vertical (9:16)" };
/** @type {Record<IntroLength, string>} */
export const LENGTH_LABELS = { short: "Short", long: "Long" };

// A phone held upright: the vertical cut fills its screen, where the
// landscape one would be a strip a quarter of its height. A phone turned
// on its side, a tablet and a narrow desktop window get the landscape cut.
export const UPRIGHT_PHONE = "(max-width: 720px) and (orientation: portrait)";

/**
 * The layout a screen gets until the visitor picks one.
 * @param {boolean} uprightPhone whether UPRIGHT_PHONE matches
 * @returns {IntroLayout}
 */
export function layoutFor(uprightPhone) {
  return uprightPhone ? "vertical" : "landscape";
}

/**
 * The values one of the two choices has among the videos, in the table's
 * order: a choice with a single value needs no select field.
 * @template {"layout" | "length"} K
 * @param {K} key
 * @param {IntroVideo[]} [videos]
 * @returns {IntroVideo[K][]}
 */
export function choicesOf(key, videos = INTRO_VIDEOS) {
  return [...new Set(videos.map((video) => video[key]))];
}

/**
 * The video for a choice of length and layout. A combination that is not
 * there (a length that exists in one layout only) keeps the layout, since
 * that is what has to fit the screen, and takes the first length it has.
 * @param {{ length?: string, layout?: string }} choice
 * @param {IntroVideo[]} [videos]
 * @returns {IntroVideo}
 */
export function pickVideo(choice, videos = INTRO_VIDEOS) {
  return (
    videos.find((video) => video.layout === choice.layout && video.length === choice.length) ??
    videos.find((video) => video.layout === choice.layout) ??
    videos[0]
  );
}

/**
 * A file's size as the download button says it: "5.7 MB".
 * @param {number} bytes
 */
export function megabytes(bytes) {
  return `${(bytes / 1e6).toFixed(1)} MB`;
}

/**
 * The name a downloaded video is saved under: the file's own, with the
 * project's name in front so it says what it is in a downloads folder.
 * @param {IntroVideo} video
 */
export function downloadName(video) {
  return `connector-foundry-${video.file.slice(video.file.lastIndexOf("/") + 1)}`;
}
