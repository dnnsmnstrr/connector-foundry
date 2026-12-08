import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import serviceWorkerPlugin, {
  APP_VERSION_TOKEN,
  BUILD_ID_TOKEN,
  appVersion,
  buildId,
  publicVersions,
  withAppVersion,
  withBuildId,
} from "../../scripts/vite-plugin-sw.mjs";

const SOURCE = fs.readFileSync(new URL("../../src/sw.js", import.meta.url), "utf8");

test("the build id is the commit on CI and a timestamp elsewhere", () => {
  assert.equal(buildId({ GITHUB_SHA: "0123456789abcdef0123456789abcdef01234567" }), "0123456789ab");
  assert.equal(
    buildId({}, () => 35),
    "z",
  );
  assert.equal(
    buildId({ GITHUB_SHA: "" }, () => 36),
    "10",
  );
});

test("a build versions the .scad bundle by its content; the dev server versions nothing", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "foundry-public-"));
  try {
    fs.writeFileSync(path.join(dir, "scad-bundle.json"), '{"files":{}}');
    fs.writeFileSync(path.join(dir, "catalogue.json"), '{"parts":[]}');
    const versions = publicVersions(dir);
    // Only the bundle, by a hash of its bytes: the same bytes, the same URL.
    assert.deepEqual(Object.keys(versions), ["scad-bundle.json"]);
    assert.match(versions["scad-bundle.json"], /^[0-9a-f]{10}$/);
    assert.deepEqual(publicVersions(dir), versions);
    fs.writeFileSync(path.join(dir, "scad-bundle.json"), '{"files":{"a.scad":""}}');
    assert.notEqual(publicVersions(dir)["scad-bundle.json"], versions["scad-bundle.json"]);

    const plugin = serviceWorkerPlugin({ id: "abc123", version: "1.2.3", publicDir: dir });
    assert.equal(plugin.apply, undefined);
    const built = JSON.parse(plugin.config({}, { command: "build" }).define.__PUBLIC_VERSIONS__);
    assert.deepEqual(Object.keys(built), ["scad-bundle.json"]);
    assert.deepEqual(plugin.config({}, { command: "serve" }), {
      define: { __PUBLIC_VERSIONS__: "{}", __BUILD_ID__: '"dev"', __APP_VERSION__: '"1.2.3"' },
    });
    // The page knows its build, to tell a worker of another build from its
    // own, and its version, to tell a release from one more deploy.
    assert.equal(plugin.config({}, { command: "build" }).define.__BUILD_ID__, '"abc123"');
    assert.equal(plugin.config({}, { command: "build" }).define.__APP_VERSION__, '"1.2.3"');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  // No bundle yet (sync-scad never ran): a plain URL rather than a failed build.
  assert.deepEqual(publicVersions(path.join(os.tmpdir(), "foundry-public-missing")), {});
});

test("the app's version is package.json's", () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  assert.equal(appVersion(), pkg.version);
  assert.match(appVersion(), /^\d+\.\d+\.\d+/);
});

test("generateBundle emits sw.js at the base with the id and the version in place of their tokens", () => {
  const plugin = serviceWorkerPlugin({ id: "abc123", version: "1.2.3" });
  const emitted = [];
  plugin.generateBundle.call({ emitFile: (file) => emitted.push(file) });
  assert.equal(emitted.length, 1);
  const [file] = emitted;
  assert.equal(file.type, "asset");
  assert.equal(file.fileName, "sw.js");
  assert.ok(file.source.includes('const BUILD_ID = "abc123";'));
  assert.ok(!file.source.includes(BUILD_ID_TOKEN));
  assert.ok(file.source.includes('const APP_VERSION = "1.2.3";'));
  assert.ok(!file.source.includes(APP_VERSION_TOKEN));
  // Everything else is the source as written: no bundler touched it.
  assert.equal(
    file.source.length,
    SOURCE.length - BUILD_ID_TOKEN.length + "abc123".length - APP_VERSION_TOKEN.length + "1.2.3".length,
  );
});

test("the source carries each token once, as a string, where the worker reads it", () => {
  assert.equal(SOURCE.split(`"${BUILD_ID_TOKEN}"`).length, 2);
  assert.ok(SOURCE.includes(`const BUILD_ID = "${BUILD_ID_TOKEN}";`));
  assert.doesNotThrow(() => withBuildId(SOURCE, "x"));
  assert.equal(SOURCE.split(`"${APP_VERSION_TOKEN}"`).length, 2);
  assert.ok(SOURCE.includes(`const APP_VERSION = "${APP_VERSION_TOKEN}";`));
  assert.doesNotThrow(() => withAppVersion(SOURCE, "1.2.3"));
});

test("a renamed or duplicated token fails the build rather than shipping a shared cache name", () => {
  assert.throws(() => withBuildId("const BUILD_ID = 'none';", "abc"), /__BUILD_ID__/);
  assert.throws(() => withBuildId('"__BUILD_ID__" "__BUILD_ID__"', "abc"), /__BUILD_ID__/);
  // Or a worker that calls its version the placeholder.
  assert.throws(() => withAppVersion("const APP_VERSION = 'none';", "1.2.3"), /__APP_VERSION__/);
  assert.throws(() => withAppVersion('"__APP_VERSION__" "__APP_VERSION__"', "1.2.3"), /__APP_VERSION__/);
});
