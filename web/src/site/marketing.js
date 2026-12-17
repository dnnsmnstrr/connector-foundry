// The marketing kit's page (web/marketing/index.html). The list is in
// the page already (scripts/marketing/page.mjs writes it at build time);
// this shows the pictures and adds a Share button where the browser can
// hand a file to another app, which on a phone is the short way from here
// into a post.
import "./site.css";
import "./marketing.css";
import { watchHeader } from "./common.js";

watchHeader();

// The pictures' addresses are data-src in the page, so that the build
// leaves them alone. They still load one screen at a time: each <img> is
// loading="lazy".
for (const img of /** @type {NodeListOf<HTMLImageElement>} */ (document.querySelectorAll("img[data-src]"))) {
  img.src = /** @type {string} */ (img.dataset.src);
}

const status = document.getElementById("kit-status");

/** Whether this browser shares a file of a type: asked with an empty one. */
function sharesFiles(/** @type {string} */ type) {
  try {
    return Boolean(navigator.canShare?.({ files: [new File([""], "file", { type })] }));
  } catch {
    return false;
  }
}

/** @type {Map<string, boolean>} */
const shares = new Map();

for (const item of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(".kit-item"))) {
  const { file: address, name, type } = item.dataset;
  /** @type {HTMLButtonElement | null} */
  const button = item.querySelector(".kit-share");
  if (!address || !name || !type || !button) continue;
  if (!shares.has(type)) shares.set(type, sharesFiles(type));
  if (!shares.get(type)) continue;
  button.hidden = false;

  /** @type {File | null} */
  let fetched = null;
  /** The button says what happened; a screen reader hears it. */
  const say = (/** @type {string} */ label, /** @type {string} */ message) => {
    button.textContent = label;
    if (status) status.textContent = message;
  };

  button.addEventListener("click", async () => {
    try {
      if (!fetched) {
        button.disabled = true;
        const response = await fetch(address);
        if (!response.ok) throw new Error(`${response.status}`);
        fetched = new File([await response.blob()], name, { type });
      }
      await navigator.share({ files: [fetched] });
      say("Share", "");
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (error instanceof DOMException && error.name === "AbortError") {
        say("Share", "");
      } else if (fetched && error instanceof DOMException && error.name === "NotAllowedError") {
        // A browser shares only right after a tap, and fetching the file
        // took longer than it allows: the file is here now, so the next
        // tap shares it at once.
        say("Tap again", "The picture is ready. Tap the button again to share it.");
      } else {
        say("Couldn't share", "Couldn't share the picture. Download it instead.");
      }
    } finally {
      button.disabled = false;
    }
  });
}
