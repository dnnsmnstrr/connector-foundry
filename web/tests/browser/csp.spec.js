import { expect, test } from "@playwright/test";

// The Content-Security-Policy every built page carries as a <meta> tag
// (scripts/vite-plugin-csp.mjs). A policy fails quietly: a blocked script
// or frame is a console line, not an exception, so each test here records
// the page's violation events and the console's "Refused to" lines and
// expects none. The other specs run under the policy too (print.spec.js's
// EasyPrint upload is the form-action it allows), but only these look.

/** Starts recording violations; returns what was seen so far. */
async function watchViolations(page) {
  const console = [];
  page.on("console", (message) => {
    if (/Content Security Policy/i.test(message.text())) console.push(message.text());
  });
  await page.addInitScript(() => {
    window.__cspViolations = [];
    document.addEventListener("securitypolicyviolation", (event) =>
      window.__cspViolations.push(`${event.effectiveDirective} ${event.blockedURI}`),
    );
  });
  return async () => [...console, ...(await page.evaluate(() => window.__cspViolations ?? []))];
}

// Read from the HTML as served, not the live DOM: the landing page's 3D hero
// can keep a loaded machine's renderer too busy to answer a locator in time.
const policyOf = async (response) =>
  /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(await response.text())?.[1];

for (const [name, path] of [
  ["the landing page", "/"],
  ["the intro page", "/intro/"],
  ["the marketing kit's page", "/marketing/"],
  ["the guides' index", "/docs/"],
  ["a guide", "/docs/bench/"],
  ["the parts' index", "/parts/"],
  ["a part's page", "/parts/gridfinity-base/"],
  ["a preset's page", "/parts/magsafe-gopro/"],
  // GitHub Pages serves it for any address without a page; the preview
  // server does not, so it is asked for by name.
  ["the 404 page", "/404.html"],
]) {
  test(`${name} carries the policy and breaks none of it`, async ({ page }) => {
    const violations = await watchViolations(page);
    const response = await page.goto(path);
    await page.waitForLoadState("networkidle");
    expect(await policyOf(response)).toMatch(/^default-src 'self'; script-src 'self'/);
    expect(await violations()).toEqual([]);
  });
}

// The tests above would pass under no policy at all if the watcher saw
// nothing: this one makes the page break the policy and expects to hear.
test("markup injected into a page cannot run script or send data elsewhere", async ({ page }) => {
  const violations = await watchViolations(page);
  await page.goto("/docs/");
  const ran = await page.evaluate(async () => {
    window.__ran = false;
    const script = document.createElement("script");
    script.textContent = "window.__ran = true";
    document.head.append(script);
    const div = document.createElement("div");
    div.innerHTML = `<img src="x" onerror="window.__ran = true"><img src="https://example.com/beacon.gif">`;
    document.body.append(div);
    await new Promise((resolve) => {
      setTimeout(resolve, 300);
    });
    return window.__ran;
  });
  expect(ran).toBe(false);
  const seen = (await violations()).join("\n");
  expect(seen).toMatch(/script-src-elem inline/);
  expect(seen).toMatch(/script-src-attr inline/);
  expect(seen).toMatch(/img-src https:\/\/example\.com\/beacon\.gif/);
});

test("the landing page's inline redirect runs: an old link still reaches the app", async ({ page }) => {
  const violations = await watchViolations(page);
  await page.goto("/#mode=holes");
  await expect(page).toHaveURL(/\/app\/#mode=holes$/);
  expect(await violations()).toEqual([]);
});

test("a guide's video swaps in YouTube's no-cookie player", async ({ page }) => {
  // YouTube itself, answered locally: the policy is what is checked.
  await page.route("https://www.youtube-nocookie.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>player</p>" }),
  );
  const violations = await watchViolations(page);
  await page.goto("/docs/systems/");
  await page.locator(".video-link[data-video]").first().click();
  const player = page.locator("iframe.video-player");
  await expect(player).toHaveAttribute("src", /^https:\/\/www\.youtube-nocookie\.com\/embed\//);
  await expect(page.frameLocator("iframe.video-player").locator("p")).toHaveText("player");
  expect(await violations()).toEqual([]);
});

// print.spec.js drives the real "Print with EasyPrint" button; this holds
// the policy to the one form destination it allows, and no other.
test("a form can post to EasyPrint's importer and nowhere else", async ({ page }) => {
  const posted = [];
  await page.context().route("https://slicer.printables.com/import", (route) => {
    posted.push(route.request().method());
    return route.fulfill({ contentType: "text/html", body: "<p>EasyPrint</p>" });
  });
  await page.context().route("https://example.com/**", (route) => {
    posted.push("example.com");
    return route.fulfill({ contentType: "text/html", body: "<p>elsewhere</p>" });
  });
  const violations = await watchViolations(page);
  await page.goto("/app/");
  const submit = (action) =>
    page.evaluate((url) => {
      const form = document.createElement("form");
      form.method = "post";
      form.enctype = "multipart/form-data";
      form.action = url;
      form.target = "_blank";
      document.body.append(form);
      form.submit();
      form.remove();
    }, action);

  const popup = page.waitForEvent("popup");
  await submit("https://slicer.printables.com/import");
  await (await popup).waitForLoadState();
  expect(posted).toEqual(["POST"]);
  expect(await violations()).toEqual([]);

  await submit("https://example.com/collect");
  await expect.poll(violations).toContain("form-action https://example.com/collect");
  expect(posted).toEqual(["POST"]);
});

test("the app renders with the real OpenSCAD under the policy", async ({ page }) => {
  test.setTimeout(120_000);
  const violations = await watchViolations(page);
  const response = await page.goto("/app/");
  expect(await policyOf(response)).toContain("'wasm-unsafe-eval'");
  // Enabled once the Library's preview has rendered: the worker, its wasm
  // and the mesh coming back to the page all happened.
  await expect(page.getByRole("button", { name: "Download STL", exact: true })).toBeEnabled({
    timeout: 90_000,
  });
  await expect(page.locator("canvas").first()).toBeVisible();
  expect(await violations()).toEqual([]);
});
