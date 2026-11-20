import { expect, test } from "@playwright/test";

// The website around the app: the landing page (index.html), the app's
// move to app/, and the guides rendered from docs/*.md. Nothing here is
// mocked — the landing page's catalogue figures are baked in at build time
// and its demos run the app's own lib/ code in the page.

test("the landing page explains the parts and leads into the app", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Connector Foundry/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    /Connect any mounting system to any other/,
  );
  await expect(
    page
      .getByRole("main")
      .getByRole("link", { name: /Open the app/ })
      .first(),
  ).toHaveAttribute("href", "/app/");
  // The gallery lists the catalogue's parts, as many as the "All" filter says.
  const total = Number(await page.locator('[data-filter="all"] .filter-chip-count').textContent());
  expect(total).toBeGreaterThan(30);
  await expect(page.locator(".part-card")).toHaveCount(total);
  await expect(page.locator(".part-card a").first()).toHaveAttribute("href", /^\/app\/#mode=bench&bench=/);
});

test("the terminal demo keeps one height as it types, so the Download section below stays put", async ({
  page,
}) => {
  await page.goto("/");
  const terminal = page.locator("[data-terminal]");
  await terminal.evaluate((element) => element.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(terminal.locator(".terminal-cursor")).toBeVisible();
  const typing = await terminal.evaluate((element) => element.offsetHeight);
  // A sliver left at the top of the window, around the threshold where the
  // demo starts and stops: when its height followed the text, starting over
  // shrank it out of view, showing it all brought it back, every frame.
  const heights = await terminal.evaluate(async (element) => {
    const box = element.closest("[data-demo]").getBoundingClientRect();
    window.scrollBy({ top: box.bottom - box.height * 0.1, behavior: "instant" });
    const seen = new Set();
    for (let frame = 0; frame < 40; frame++) {
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
      seen.add(element.offsetHeight);
    }
    return [...seen];
  });
  expect(heights).toEqual([typing]);
});

// The rest with the demos still (prefers-reduced-motion), as a visitor
// who asked for that sees them: the hero's software-rendered WebGL loop
// would otherwise slow every test it shares a machine with.
test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("a link from before the app moved to app/ still opens the app", async ({ page }) => {
    await page.goto("/#mode=holes");
    await expect(page).toHaveURL(/\/app\/#mode=holes$/);
    await expect(page.getByRole("button", { name: /^Holes/ })).toBeVisible();
  });

  test("the system filter narrows the parts gallery", async ({ page }) => {
    await page.goto("/");
    const chip = page.locator('[data-filter="gridfinity"]');
    const count = Number(await chip.locator(".filter-chip-count").textContent());
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".part-card:visible")).toHaveCount(count);
    await expect(page.locator('.part-card:visible:not([data-system="gridfinity"])')).toHaveCount(0);
    await expect(page.getByRole("status").filter({ hasText: `Showing ${count} parts` })).toBeAttached();
  });

  test("the Library demo resizes a bin with the app's own handle maths", async ({ page }) => {
    await page.goto("/");
    await page.locator('[data-demo="resize"]').scrollIntoViewIfNeeded();
    const width = page.getByRole("slider", { name: "Width" });
    await width.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator('output[data-param="gx"]')).toHaveText("3");
    // 42 mm a unit less the 0.5 mm clearance, once the pretend render is in.
    await expect(page.locator("[data-resize-dimensions]")).toHaveText(
      "Outside: W 125.5 × H 24.55 × D 41.5 mm",
    );
    await expect(width).toHaveAttribute("aria-valuenow", "3");
    const depth = page.getByRole("slider", { name: "Depth" });
    await depth.focus();
    await page.keyboard.press("ArrowUp");
    await expect(page.locator('output[data-param="gy"]')).toHaveText("2");
    await expect(page.locator("[data-resize-dimensions]")).toHaveText(
      "Outside: W 125.5 × H 24.55 × D 83.5 mm",
    );
  });

  test("Cmd/Ctrl+K far from the palette demo opens the palette over the page", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog", { name: "Command palette" });
    await expect(dialog).toBeVisible();
    const input = dialog.getByRole("combobox", { name: "Search the app's commands and parts" });
    await expect(input).toBeFocused();
    await input.fill("oib");
    await expect(dialog.getByRole("option").first()).toContainText("Open in Bench");
    await input.fill("gf bin");
    await expect(dialog.getByRole("option").first()).toContainText("Bin");
    await expect(dialog.locator(".palette-footer")).toContainText("opens it on the Bench");
    // Esc clears the search first, then closes, as in the app.
    await page.keyboard.press("Escape");
    await expect(input).toHaveValue("");
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("Cmd/Ctrl+K near the palette demo scrolls to it instead", async ({ page }) => {
    await page.goto("/");
    await page.locator(".palette-section .section-header").scrollIntoViewIfNeeded();
    await page.keyboard.press("ControlOrMeta+k");
    const input = page
      .locator('[data-demo="palette"]')
      .getByRole("combobox", { name: "Search the app's commands and parts" });
    await expect(input).toBeFocused();
    await expect(input).toBeInViewport();
    await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);
  });

  test("the guides are pages of their own, with their navigation", async ({ page }) => {
    await page.goto("/docs/");
    await expect(page.getByRole("heading", { level: 1, name: "Guides" })).toBeVisible();
    await page
      .getByRole("link", { name: /^Command line/ })
      .first()
      .click();
    await expect(page).toHaveURL(/\/docs\/cli\/$/);
    await expect(page).toHaveTitle("Command line · Connector Foundry");
    await expect(
      page.getByRole("navigation", { name: "Guides" }).getByRole("link", { name: "Command line" }),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.getByRole("navigation", { name: "On this page" }).getByRole("link", { name: "Install" }),
    ).toBeVisible();
    // The next guide is a page on the website too.
    await page.getByRole("link", { name: "Next Bench" }).click();
    await expect(page).toHaveURL(/\/docs\/bench\/$/);
  });
});

// A phone shows the parts gallery a page at a time (demos/gallery.js);
// a wider screen shows every card, as it always did.
test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("the parts gallery comes six to a page, and a filter starts on its first page", async ({ page }) => {
    await page.goto("/");
    const total = Number(await page.locator('[data-filter="all"] .filter-chip-count').textContent());
    const pages = Math.ceil(total / 6);
    const pager = page.getByRole("navigation", { name: "Pages of parts" });
    const cards = page.locator(".part-card:visible");
    await expect(cards).toHaveCount(6);
    await expect(pager).toContainText(`1 of ${pages}`);
    const previous = pager.getByRole("button", { name: "Previous page of parts" });
    const next = pager.getByRole("button", { name: "Next page of parts" });
    await expect(previous).toBeDisabled();
    const first = await cards.first().getAttribute("data-part");

    await next.tap();
    await expect(pager).toContainText(`2 of ${pages}`);
    await expect(cards).toHaveCount(Math.min(6, total - 6));
    expect(await cards.first().getAttribute("data-part")).not.toBe(first);
    await expect(
      page.getByRole("status").filter({ hasText: `Showing 7 to 12 of ${total} parts` }),
    ).toBeAttached();
    // The new page starts at the top of the gallery.
    await expect(page.locator("[data-gallery-filters]")).toBeInViewport();

    // A filter goes back to its own first page.
    const chip = page.locator('[data-filter="gridfinity"]');
    const count = Number(await chip.locator(".filter-chip-count").textContent());
    await chip.tap();
    await expect(cards).toHaveCount(Math.min(6, count));
    await expect(page.locator('.part-card:visible:not([data-system="gridfinity"])')).toHaveCount(0);
    if (count > 6) await expect(pager).toContainText(`1 of ${Math.ceil(count / 6)}`);
    else await expect(pager).toBeHidden();

    // The last page of "All" has the remainder, and Next stops there.
    await page.locator('[data-filter="all"]').tap();
    for (let i = 1; i < pages; i++) await next.tap();
    await expect(pager).toContainText(`${pages} of ${pages}`);
    await expect(next).toBeDisabled();
    await expect(cards).toHaveCount(total - (pages - 1) * 6);
  });
});

// A wide screen pages too, three full rows of its columns to a page; a
// window made narrower re-sizes the page and keeps the first card in view.
test("a wide screen pages the gallery in whole rows, and a resize keeps them whole", async ({ page }) => {
  await page.goto("/");
  const total = Number(await page.locator('[data-filter="all"] .filter-chip-count').textContent());
  const gallery = page.locator("[data-gallery]");
  const columns = () =>
    gallery.evaluate((el) => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length);
  const cards = page.locator(".part-card:visible");
  const pager = page.getByRole("navigation", { name: "Pages of parts" });
  const wide = await columns();
  expect(wide).toBeGreaterThan(2);
  await expect(cards).toHaveCount(wide * 3);
  await expect(pager).toContainText(`1 of ${Math.ceil(total / (wide * 3))}`);

  // Page 2's first card stays on the page shown when the grid narrows.
  await pager.getByRole("button", { name: "Next page of parts" }).click();
  const firstOnTwo = await cards.first().getAttribute("data-part");
  await page.setViewportSize({ width: 820, height: 900 });
  await expect.poll(columns).toBeLessThan(wide);
  const narrow = await columns();
  const size = narrow <= 2 ? 6 : narrow * 3;
  await expect(page.locator(`.part-card[data-part="${firstOnTwo}"]`)).toBeVisible();
  // A full page, unless it is the last one.
  const shown = await cards.count();
  expect(shown === size || shown === total % size).toBe(true);
});
