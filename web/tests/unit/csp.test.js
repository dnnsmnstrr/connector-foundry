import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { contentSecurityPolicy, inlineScripts, scriptHash, withCsp } from "../../scripts/vite-plugin-csp.mjs";

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (file) => fs.readFileSync(path.join(WEB, file), "utf8");
const page = (head, body = "") =>
  `<!doctype html><html><head><meta charset="UTF-8" />${head}</head><body>${body}</body></html>`;
const metaPolicy = (html) => /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1];
const directive = (policy, name) =>
  policy
    .split("; ")
    .find((d) => d.startsWith(`${name} `))
    ?.split(" ")
    .slice(1);

test("only inline scripts that run are hashed", () => {
  const html = page(
    `<script>one()</script><script src="/x.js"></script><script type="module">two()</script>` +
      `<script type="application/ld+json">{}</script><script type="importmap">{}</script>` +
      `<script type="text/javascript">three()</script>`,
  );
  assert.deepEqual(inlineScripts(html), ["one()", "two()", "three()"]);
});

test("a hash is the CSP form of the script's exact text", () => {
  const expected = createHash("sha256").update("  go();\n", "utf8").digest("base64");
  assert.equal(scriptHash("  go();\n"), `'sha256-${expected}'`);
});

test("the policy allows the site's own scripts and wasm, and nothing inline without a hash", () => {
  const policy = contentSecurityPolicy();
  assert.deepEqual(directive(policy, "script-src"), ["'self'", "'wasm-unsafe-eval'"]);
  assert.deepEqual(directive(policy, "default-src"), ["'self'"]);
  assert.deepEqual(directive(policy, "connect-src"), ["'self'"]);
  assert.deepEqual(directive(policy, "object-src"), ["'none'"]);
  assert.deepEqual(directive(policy, "base-uri"), ["'none'"]);
  assert.ok(!policy.includes("'unsafe-eval'"), "only wasm compilation, not eval()");
  assert.ok(!directive(policy, "script-src").includes("'unsafe-inline'"));
  // Ignored in a meta tag, and a browser warns about each one there.
  for (const header of ["frame-ancestors", "report-uri", "sandbox"]) assert.ok(!policy.includes(header));
});

test("each page's inline scripts join script-src once each", () => {
  const policy = contentSecurityPolicy(["a()", "b()", "a()"]);
  assert.deepEqual(directive(policy, "script-src"), [
    "'self'",
    "'wasm-unsafe-eval'",
    scriptHash("a()"),
    scriptHash("b()"),
  ]);
});

test("the tag goes straight after <meta charset>, before any script", () => {
  const out = withCsp(page(`<title>t</title><script>go()</script>`));
  assert.match(
    out,
    /<meta charset="UTF-8" \/>\n {4}<meta http-equiv="Content-Security-Policy" content="[^"]+" \/><title>/,
  );
  assert.ok(directive(metaPolicy(out), "script-src").includes(scriptHash("go()")));
});

test("what the policy would silently break fails the build instead", () => {
  assert.throws(
    () => withCsp(page("", `<button onclick="go()">x</button>`), "/x.html"),
    /inline event handler/,
  );
  assert.throws(() => withCsp(page("", `<a href="javascript:go()">x</a>`)), /javascript: URL/);
  assert.throws(() => withCsp("<html><head><script>x</script></head></html>"), /no <meta charset>/);
  assert.throws(
    () => withCsp(page(`<meta http-equiv="Content-Security-Policy" content="default-src *" />`)),
    /already has/,
  );
  // Prose that happens to read like an attribute is not one.
  assert.doesNotThrow(() => withCsp(page("", "<p>Turn it on=off with the switch.</p>")));
});

test("the site's own pages take a policy, and the landing page's redirect is hashed", () => {
  for (const file of [
    "index.html",
    "app/index.html",
    "intro/index.html",
    "marketing/index.html",
    "404.html",
  ]) {
    assert.doesNotThrow(() => withCsp(read(file), file), file);
  }
  const landing = read("index.html");
  const scripts = inlineScripts(landing);
  assert.equal(scripts.length, 1, "the old-link redirect is the landing page's one inline script");
  assert.ok(directive(metaPolicy(withCsp(landing)), "script-src").includes(scriptHash(scripts[0])));
  // The app page's only inline code is the boot splash's <style>: style-src's.
  assert.deepEqual(inlineScripts(read("app/index.html")), []);
});

test("the desktop app's header policy allows the same scripts, so the app passes both", () => {
  // desktop/main.cjs serves dist/ with its own policy; a page under two
  // policies must satisfy each. Its script-src and connect-src must not be
  // looser than this one's, or this one silently becomes the stricter.
  const desktop = read("desktop/main.cjs");
  const ours = contentSecurityPolicy();
  for (const name of ["script-src", "connect-src", "worker-src", "img-src"]) {
    assert.ok(desktop.includes(`"${[name, ...directive(ours, name)].join(" ")}"`), name);
  }
});
