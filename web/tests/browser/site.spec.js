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
  // Each card leads to the part's own page (scripts/build-parts.mjs), at
  // the part's short link (lib/cataloguePresets.js).
  await expect(page.locator(".part-card a").first()).toHaveAttribute("href", "/parts/gridfinity-base/");
});

// The parts' pages (parts/**, scripts/build-parts.mjs): what a shared link
// and a search engine read, since the app's own links are only a hash.
// The app behind the button is the real one, as everywhere in this file.
test("a part has a page of its own, which opens the part in the app", async ({ page }) => {
  await page.goto("/");
  await page.locator('.part-card[data-part="gridfinity/base"] a').click();
  await expect(page).toHaveURL(/\/parts\/gridfinity-base\/$/);
  await expect(page).toHaveTitle("Gridfinity Bin base · Connector Foundry");
  await expect(page.getByRole("heading", { level: 1, name: "Bin base" })).toBeVisible();
  await expect(page.getByText("Feet down, no supports.")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Width (cells)" })).toBeVisible();
  // Its picture is there, and loaded.
  const render = page.getByRole("img", { name: "A render of the Gridfinity Bin base" });
  await expect(render).toBeVisible();
  await expect.poll(() => render.evaluate((image) => image.naturalWidth)).toBeGreaterThan(0);
  // What a link preview and a search engine read: this page's own.
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://connectorfoundry.org/parts/gridfinity-base/",
  );
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute(
    "content",
    "Gridfinity Bin base · Connector Foundry",
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    "https://connectorfoundry.org/parts/gridfinity-base/card.png",
  );

  await page.getByRole("link", { name: "Open it in the app" }).click();
  await expect(page).toHaveURL(/\/app\/#gridfinity-base$/);
  await expect(page.locator(".mode-tab.active")).toContainText("Bench");
  await expect(page.locator(".bench-sidebar")).toContainText("Bin base");
});

test("a preset has a page of its own, which opens the setup in the app", async ({ page }) => {
  await page.goto("/parts/opengrid-lite-snap/");
  await expect(page.getByRole("heading", { level: 1, name: "openGrid Lite snap" })).toBeVisible();
  // What it is made of, and what it sets.
  await expect(page.locator(".part-summary .eyebrow")).toHaveText("Setup · openGrid · Snap");
  await expect(page.getByRole("row", { name: "openGrid Snap Variant Lite" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Made of" }).getByRole("link")).toHaveAttribute(
    "href",
    "/parts/opengrid-snap/",
  );

  await page.getByRole("link", { name: "Open it in the app" }).click();
  await expect(page).toHaveURL(/\/app\/#opengrid-lite-snap$/);
  await expect(page.locator(".bench-sidebar")).toContainText("Snap");
  await page.getByText("Base parameters", { exact: true }).click();
  await expect(page.locator(".bench-sidebar").getByRole("combobox").first()).toHaveValue("lite");
});

test("the parts' index lists every page, and the sitemap names them", async ({ page, request }) => {
  await page.goto("/parts/");
  await expect(page.getByRole("heading", { level: 1, name: "Parts" })).toBeVisible();
  const cards = page.locator(".part-card a");
  const total = await cards.count();
  expect(total).toBeGreaterThan(40);
  await expect(page.getByRole("region", { name: "Setups" }).locator(".part-card")).not.toHaveCount(0);
  // Every card's page is in the sitemap, with the index itself.
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("<loc>https://connectorfoundry.org/parts/</loc>");
  for (const href of await cards.evaluateAll((links) => links.map((link) => link.getAttribute("href")))) {
    expect(sitemap).toContain(`<loc>https://connectorfoundry.org${href}</loc>`);
  }
  expect((await (await request.get("/robots.txt")).text()).trim()).toMatch(/Sitemap: \S+\/sitemap\.xml$/);
  // A system's heading is where a part's breadcrumb leads.
  await page.goto("/parts/skadis-peg/");
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Skådis" }).click();
  await expect(page).toHaveURL(/\/parts\/#skådis$|\/parts\/#sk%C3%A5dis$/);
  await expect(page.getByRole("region", { name: "Skådis" })).toBeInViewport();
});

// Settings > "Open the app directly" (src/lib/uiPrefs.js, read by the front
// page's inline script): a returning visitor lands in the app, and the
// front page stays reachable.
test("Open the app directly sends a returning visitor from the front page to the app", async ({ page }) => {
  // Off, as it is for everyone at first: the front page stays.
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Turned on in the app's Settings.
  await page.goto("/app/");
  await page.getByRole("button", { name: /Settings/ }).click();
  const setting = page.getByRole("checkbox", { name: /Open the app directly/ });
  await expect(setting).not.toBeChecked();
  await setting.check();
  await page.keyboard.press("Escape");

  // Opened again from outside (typed, a bookmark): straight to the app.
  await page.goto("/");
  await expect(page).toHaveURL(/\/app\/$/);
  await expect(page.locator(".part-button").first()).toBeVisible();

  // The palette's toggle turns it off again.
  await page.keyboard.press("ControlOrMeta+k");
  await page.getByRole("combobox").fill("open the app directly");
  await expect(page.getByRole("option", { name: /Open the app directly/ })).toContainText("On");
  await page.keyboard.press("Enter");
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("with Open the app directly on, the front page still shows when it is asked for", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("connector-foundry.openAppDirectly", "1"));
  // By name, by one of its sections, or from a guide on this site.
  await page.goto("/?home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/#download");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto("/", { referer: new URL("/docs/", page.url()).href });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/");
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

// The hero's tour has a pause button (landing.js): pressed, the headline
// and the pictures stay on their pair until it is pressed again. Without
// WebGL, where the tour is a timer a faked clock can run; the 3D view's
// tour is its software-rendered frame loop, too slow to wait on here.
test("the hero's pause button holds the tour until it is pressed again", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  // An installed clock still runs with the real one until it is paused.
  // The jump to the pause is past the page's idle moment, when the tour
  // starts; how far the tour has got by then depends on how long the page
  // took to load (a second and a half more on CI was one pair more), so
  // nothing below counts from the first pair.
  await page.clock.install({ time: new Date("2026-01-01T00:00:00") });
  await page.goto("/");
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00"));
  const pairs = page.locator("[data-hero-pager] button[aria-pressed]");
  const current = page.locator('[data-hero-pager] button[aria-pressed="true"]');
  const labels = await pairs.allTextContents();
  expect(labels.length).toBeGreaterThan(3);
  const after = (/** @type {number} */ index) => labels[(index + 1) % labels.length];
  const pause = page.getByRole("button", { name: "Pause the animation" });
  const play = page.getByRole("button", { name: "Play the animation" });

  // Running: any 4.5 s has one change of pair in it.
  const first = labels.indexOf(await current.textContent());
  await page.clock.runFor(4500);
  await expect(current).toHaveText(after(first));

  await pause.click();
  await expect(play).toBeVisible();
  await expect(pause).toHaveCount(0);
  await page.clock.runFor(20_000);
  await expect(current).toHaveText(after(first));
  // A pair picked by hand is shown, and stays.
  await pairs.nth(3).click();
  await page.clock.runFor(20_000);
  await expect(current).toHaveText(labels[3]);

  // Going again, the pair gets its whole 4.5 s from the press.
  await play.click();
  await expect(pause).toBeVisible();
  await page.clock.runFor(4400);
  await expect(current).toHaveText(labels[3]);
  await page.clock.runFor(100);
  await expect(current).toHaveText(after(3));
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

  test("the hero has no pause button where nothing moves by itself", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("[data-hero-pager] button[aria-pressed]").first()).toBeVisible();
    await expect(page.locator(".hero-pause")).toBeHidden();
  });

  test("the hero's edit link follows the pair and opens it on the Bench", async ({ page }) => {
    await page.goto("/");
    const pairs = page.locator("[data-hero-pager] button[aria-pressed]");
    const edit = page.locator(".hero-edit");
    await expect(edit).toBeVisible();
    const first = await edit.getAttribute("href");
    await pairs.nth(1).click();
    await expect(edit).not.toHaveAttribute("href", first ?? "");
    await expect(edit).toHaveAttribute("aria-label", /^Open openGrid with GoPro on the Bench$/);
    await edit.click();
    // The pair's catalogue preset, by its short link.
    await expect(page).toHaveURL(/\/app\/#opengrid-gopro$/);
    // Named after the preset, so it opened the pair rather than an empty Bench.
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toHaveValue(
      "openGrid snap with a GoPro buckle",
    );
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

// The intro video's page (intro/index.html). The videos are files only
// the website serves (site-only/), which the preview server hands out as
// the deployed site does. Playwright's Chromium has no H.264 decoder, so
// these read what the page asks the player to show, not the picture.
test("the intro page shows the landscape video, hands out its link and downloads the chosen version", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/intro/");
  await expect(page).toHaveTitle("Intro video · Connector Foundry");
  const video = page.locator("#intro-video");
  await expect(video).toHaveAttribute("src", /\/video\/intro-short\.mp4$/);
  await expect(page.locator("#main")).toHaveAttribute("data-layout", "landscape");
  await expect(page.getByLabel("Layout")).toHaveValue("landscape");
  // One length so far: no field to choose it with.
  await expect(page.getByLabel("Length")).toBeHidden();

  // The file and its poster are there, and the file in ranges (Safari
  // plays a video from no server that sends it whole).
  const part = await page.request.get("/video/intro-short.mp4", { headers: { Range: "bytes=0-99" } });
  expect(part.status()).toBe(206);
  expect(part.headers()["content-type"]).toBe("video/mp4");
  expect(part.headers()["content-range"]).toMatch(/^bytes 0-99\/\d+$/);
  expect((await page.request.get(await video.getAttribute("poster"))).status()).toBe(200);

  await expect(page.getByLabel("Direct link")).toHaveValue("http://127.0.0.1:4175/video/intro-short.mp4");
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "http://127.0.0.1:4175/video/intro-short.mp4",
  );

  await page.getByLabel("Layout").selectOption("vertical");
  await expect(video).toHaveAttribute("src", /\/video\/intro-vertical\.mp4$/);
  await expect(page.getByLabel("Direct link")).toHaveValue(/\/video\/intro-vertical\.mp4$/);
  const download = page.waitForEvent("download");
  // In the page, not the header's link to the front page's downloads.
  await page
    .getByRole("main")
    .getByRole("link", { name: /^Download/ })
    .click();
  expect((await download).suggestedFilename()).toBe("connector-foundry-intro-vertical.mp4");
});

test("on an upright phone the intro page shows the vertical video, whole, and follows the phone when it is turned", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/intro/");
  const video = page.locator("#intro-video");
  await expect(video).toHaveAttribute("src", /\/video\/intro-vertical\.mp4$/);
  await expect(page.getByLabel("Layout")).toHaveValue("vertical");
  // The frame has the video's proportions before the file has loaded, and
  // fits on the screen under the header.
  const frame = await page.locator(".intro-stage").boundingBox();
  expect(frame.height / frame.width).toBeCloseTo(16 / 9, 1);
  expect(frame.y + frame.height).toBeLessThanOrEqual(844);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.setViewportSize({ width: 844, height: 390 });
  await expect(video).toHaveAttribute("src", /\/video\/intro-short\.mp4$/);
  await expect(page.getByLabel("Layout")).toHaveValue("landscape");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(video).toHaveAttribute("src", /\/video\/intro-vertical\.mp4$/);

  // A layout picked by hand stays, however the phone is held.
  await page.getByLabel("Layout").selectOption("landscape");
  await page.setViewportSize({ width: 844, height: 390 });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(video).toHaveAttribute("src", /\/video\/intro-short\.mp4$/);
});

// The marketing kit's page (marketing/index.html): its pictures are files
// only the website serves (site-only/marketing/), like the intro videos.
test("the marketing page shows the kit's pictures and downloads one under a name that says what it is", async ({
  page,
}) => {
  await page.goto("/marketing/");
  await expect(page).toHaveTitle("Marketing kit · Connector Foundry");
  await expect(page.locator("meta[name=robots]")).toHaveAttribute("content", "noindex");
  await expect(page.locator(".kit-section")).toHaveCount(6);

  const first = page.locator("#square .kit-item").first();
  const picture = first.locator("img");
  await expect(picture).toHaveAttribute("src", "/marketing/social/square/any-to-any.png");
  // The file itself, whole: what a long press on a phone saves.
  await expect.poll(() => picture.evaluate((img) => img.naturalWidth)).toBe(1080);
  const file = await page.request.get("/marketing/social/square/any-to-any.png");
  expect(file.headers()["content-type"]).toBe("image/png");

  const download = page.waitForEvent("download");
  await first.getByRole("link", { name: "Download" }).click();
  expect((await download).suggestedFilename()).toBe("connector-foundry-square-any-to-any.png");

  // A size's chip jumps to its section, clear of the header and the chips.
  await page.getByRole("link", { name: /^Stories/ }).click();
  await expect(page.locator("#stories h2")).toBeInViewport();
});

test("on a phone the marketing page fits the screen, two stories to a row", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/marketing/");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const square = await page.locator("#square .kit-item").first().boundingBox();
  expect(square.width).toBeGreaterThan(320);
  const stories = page.locator("#stories .kit-item");
  const [a, b] = [await stories.nth(0).boundingBox(), await stories.nth(1).boundingBox()];
  expect(b.y).toBe(a.y);
  expect(b.x).toBeGreaterThan(a.x + a.width);
  // Chromium on a desktop shares no files: the button is there only where
  // the browser can hand a picture to another app.
  await expect(page.locator(".kit-share").first()).toBeHidden();
});

test("where the browser shares files, the marketing page's Share hands over the picture itself", async ({
  page,
}) => {
  // A phone's share sheet, stood in for: Chromium here has none.
  await page.addInitScript(() => {
    navigator.canShare = (data) => Boolean(data?.files?.length);
    navigator.share = async (data) => {
      const [file] = data.files;
      window.sharedFile = { name: file.name, type: file.type, size: file.size };
    };
  });
  await page.goto("/marketing/");
  const first = page.locator("#stories .kit-item").first();
  await first.getByRole("button", { name: "Share" }).click();
  const size = Number(
    (await page.request.head("/marketing/stories/any-to-any.png")).headers()["content-length"],
  );
  await expect
    .poll(() => page.evaluate(() => window.sharedFile))
    .toEqual({ name: "connector-foundry-stories-any-to-any.png", type: "image/png", size });
  await expect(first.getByRole("button", { name: "Share" })).toBeEnabled();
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
