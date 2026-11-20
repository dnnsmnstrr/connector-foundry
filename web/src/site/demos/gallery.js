// The parts gallery: its system filter, and its pages. The cards
// themselves are static HTML, written at build time from the catalogue
// (vite-plugin-site.mjs), so without this script every card shows.
//
// Every part at once was a wall of about sixty cards, on a phone (one to
// a row) a scroll of sixty, each loading its render as it came into view.
// The cards that match the filter now come a page at a time, with a pager
// under them, and a page is whole rows of the grid as it is laid out:
// ROWS_PER_PAGE rows of however many columns fit, or SMALL_PAGE cards
// where only one or two do (a phone, a narrow window). The size follows
// the window, and the page that holds the first card shown stays in view.
// Choosing a filter goes back to its first page.

import { reducedMotion } from "../common.js";

export const ROWS_PER_PAGE = 3;
export const SMALL_PAGE = 6;

/**
 * How many cards a page holds with `columns` cards to a row.
 * @param {number} columns
 */
export function pageSizeFor(columns) {
  const n = Number.isFinite(columns) && columns > 0 ? Math.floor(columns) : 1;
  return n <= 2 ? SMALL_PAGE : n * ROWS_PER_PAGE;
}

/**
 * Which slice of `count` matching cards a page shows, and how many pages
 * there are; `page` is clamped into range (zero-based).
 * @param {number} count
 * @param {number} page
 * @param {number} size
 */
export function pageSlice(count, page, size) {
  const pages = Math.max(1, Math.ceil(count / size));
  const current = Math.min(Math.max(0, page), pages - 1);
  return { pages, current, start: current * size, end: Math.min(count, (current + 1) * size) };
}

/**
 * @param {HTMLElement} filters the row of filter chips
 * @param {HTMLElement} gallery the list of part cards
 */
export function mountGallery(filters, gallery) {
  const chips = /** @type {HTMLButtonElement[]} */ ([...filters.querySelectorAll("[data-filter]")]);
  const cards = /** @type {HTMLElement[]} */ ([...gallery.querySelectorAll(".part-card")]);
  const status = document.createElement("p");
  status.className = "visually-hidden";
  status.setAttribute("role", "status");
  filters.after(status);

  const pager = document.createElement("nav");
  pager.className = "gallery-pager";
  pager.setAttribute("aria-label", "Pages of parts");
  pager.hidden = true;
  const previous = pagerButton("‹ Previous", "Previous page of parts");
  const next = pagerButton("Next ›", "Next page of parts");
  const position = document.createElement("span");
  position.className = "gallery-pager-position";
  pager.append(previous, position, next);
  gallery.after(pager);

  let filter = chips.find((chip) => chip.getAttribute("aria-pressed") === "true")?.dataset.filter ?? "all";
  // The first matching card on the page shown, as an index: what a new
  // page size keeps in view.
  let first = 0;
  let size = pageSizeFor(columns());

  // The grid's column count as laid out (auto-fill: it changes with the
  // width), from the resolved track list.
  function columns() {
    const tracks = getComputedStyle(gallery).gridTemplateColumns;
    return tracks && tracks !== "none" ? tracks.trim().split(/\s+/).length : 1;
  }

  /** @param {{ announce?: boolean, animate?: boolean }} [options] */
  function render({ announce = false, animate = false } = {}) {
    const matching = cards.filter((card) => filter === "all" || card.dataset.system === filter);
    const slice = pageSlice(matching.length, Math.floor(first / size), size);
    first = slice.start;
    const shown = new Set(matching.slice(slice.start, slice.end));
    let order = 0;
    for (const card of cards) {
      card.hidden = !shown.has(card);
      if (card.hidden || !animate) continue;
      // Replay the card's entrance, a little after the one before it.
      card.style.animation = "none";
      void card.offsetWidth;
      card.style.animation = "";
      card.style.animationDelay = `${Math.min(order, 12) * 30}ms`;
      order += 1;
    }
    pager.hidden = slice.pages < 2;
    position.textContent = `${slice.current + 1} of ${slice.pages}`;
    previous.disabled = slice.current === 0;
    next.disabled = slice.current === slice.pages - 1;
    if (!announce) return;
    const total = `${matching.length} part${matching.length === 1 ? "" : "s"}`;
    status.textContent =
      slice.pages > 1 ? `Showing ${slice.start + 1} to ${slice.end} of ${total}` : `Showing ${total}`;
  }

  for (const chip of chips) {
    chip.addEventListener("click", () => {
      filter = chip.dataset.filter ?? "all";
      first = 0;
      for (const other of chips) other.setAttribute("aria-pressed", String(other === chip));
      render({ announce: true, animate: true });
    });
  }

  // A new page starts at the top of the gallery, not wherever the pager
  // left the reader, and the focus stays on the pager's button.
  const turn = (/** @type {number} */ step) => {
    first = Math.max(0, first + step * size);
    render({ announce: true, animate: true });
    filters.scrollIntoView({ block: "start", behavior: reducedMotion().matches ? "auto" : "smooth" });
  };
  previous.addEventListener("click", () => turn(-1));
  next.addEventListener("click", () => turn(1));

  // A window resized, a phone turned: the grid may fit another column, and
  // a page should still be whole rows. Only a change of size re-renders,
  // so the observer's first call and same-size resizes cost nothing.
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => {
      const next = pageSizeFor(columns());
      if (next === size) return;
      size = next;
      render();
    }).observe(gallery);
  }
  render();
}

/**
 * @param {string} text
 * @param {string} label
 */
function pagerButton(text, label) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "gallery-pager-button";
  button.textContent = text;
  button.setAttribute("aria-label", label);
  return button;
}
