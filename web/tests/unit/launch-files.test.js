import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  MODEL_EXTENSIONS,
  SHARE_CACHE,
  SHARE_ENTRY,
  SHARE_PARAM,
  launchFileKind,
  sharedFileName,
  takeSharedFile,
  watchLaunchFiles,
} from "../../src/lib/launchFiles.js";
import { CONFIG_EXTENSION } from "../../src/lib/benchConfig.js";

const ENTRY = `https://example.test/app/${SHARE_ENTRY}`;

// A CacheStorage with one cache, holding what the worker stored.
function storage(entries = {}) {
  const map = new Map(Object.entries(entries));
  const opened = [];
  return {
    map,
    opened,
    async open(name) {
      opened.push(name);
      return {
        match: async (url) => map.get(url)?.clone(),
        delete: async (url) => map.delete(url),
      };
    },
  };
}

test("a file's kind comes from its name: a model, a bench file, or neither", () => {
  for (const name of ["bracket.stl", "BRACKET.STL", "a.b.step", "part.stp", "plate.3mf"]) {
    assert.equal(launchFileKind(name), "model", name);
  }
  assert.equal(launchFileKind(`shelf${CONFIG_EXTENSION}`), "bench");
  assert.equal(launchFileKind("Shelf.BENCH.JSON"), "bench");
  for (const name of ["notes.json", "model.obj", "stl", "", "bracket.stl.txt", null, undefined, 3, {}]) {
    assert.equal(launchFileKind(name), null, String(name));
  }
});

test("the manifest offers the app for the model types the import reads, and no others", () => {
  const manifest = JSON.parse(
    fs.readFileSync(new URL("../../public/app/manifest.webmanifest", import.meta.url), "utf8"),
  );
  const handled = manifest.file_handlers.flatMap((handler) => Object.values(handler.accept).flat());
  assert.deepEqual(handled.sort(), [...MODEL_EXTENSIONS].sort());
  for (const extension of handled) assert.equal(launchFileKind(`x${extension}`), "model");
  // The action is the app's page, inside its scope.
  for (const handler of manifest.file_handlers) assert.equal(handler.action, "./");

  // The share target posts where the worker listens, under the field it reads.
  const target = manifest.share_target;
  assert.equal(target.action, "./share");
  assert.equal(target.method, "POST");
  assert.equal(target.enctype, "multipart/form-data");
  assert.deepEqual(
    target.params.files.map((entry) => entry.name),
    ["model"],
  );
  const worker = fs.readFileSync(new URL("../../src/sw.js", import.meta.url), "utf8");
  assert.ok(worker.includes(`const SHARE_CACHE = ${JSON.stringify(SHARE_CACHE)};`));
  assert.ok(worker.includes("app/share`"));
  assert.ok(worker.includes('form.getAll("model")'));
  assert.ok(worker.includes(`\${app}${SHARE_ENTRY}\``));
  assert.ok(worker.includes(`?${SHARE_PARAM}=1`));
});

test("a file the app is opened with reaches the callback, the first of several", async () => {
  const seen = [];
  let consumer = null;
  const win = { launchQueue: { setConsumer: (fn) => (consumer = fn) } };
  watchLaunchFiles((file) => seen.push(file.name), win);
  assert.equal(typeof consumer, "function");
  const handle = (name) => ({ getFile: async () => new File(["x"], name) });
  await consumer({ files: [handle("a.stl"), handle("b.stl")] });
  await consumer({ files: [] });
  await consumer({});
  await consumer({ files: [{ kind: "directory" }] });
  await consumer({
    files: [
      {
        getFile: async () => {
          throw new Error("gone");
        },
      },
    ],
  });
  assert.deepEqual(seen, ["a.stl"]);
});

test("a browser without a launch queue is left alone", () => {
  watchLaunchFiles(() => assert.fail("called"), {});
  watchLaunchFiles(() => assert.fail("called"), { launchQueue: {} });
  watchLaunchFiles(() => assert.fail("called"), null);
});

test("a shared file is taken out of the cache once, with its name", async () => {
  const caches = storage({
    [ENTRY]: new Response(new Uint8Array([9, 8, 7]), {
      headers: { "content-type": "model/stl", "x-file-name": encodeURIComponent("Bürstenhalter.stl") },
    }),
  });
  const file = await takeSharedFile({ search: `?${SHARE_PARAM}=1`, caches, entryUrl: ENTRY });
  assert.equal(file.name, "Bürstenhalter.stl");
  assert.equal(file.type, "model/stl");
  assert.deepEqual([...new Uint8Array(await file.arrayBuffer())], [9, 8, 7]);
  assert.deepEqual(caches.opened, [SHARE_CACHE]);
  assert.equal(caches.map.size, 0, "a reload finds nothing");
  assert.equal(await takeSharedFile({ search: `?${SHARE_PARAM}=1`, caches, entryUrl: ENTRY }), null);
});

test("without the query, the cache is not touched; without a cache, nothing is taken", async () => {
  const caches = storage({ [ENTRY]: new Response("x") });
  assert.equal(await takeSharedFile({ search: "", caches, entryUrl: ENTRY }), null);
  assert.equal(await takeSharedFile({ search: "?other=1", caches, entryUrl: ENTRY }), null);
  assert.deepEqual(caches.opened, []);
  assert.equal(caches.map.size, 1);
  assert.equal(
    await takeSharedFile({ search: `?${SHARE_PARAM}=1`, caches: undefined, entryUrl: ENTRY }),
    null,
  );
  const broken = {
    open: async () => {
      throw new Error("storage is off");
    },
  };
  assert.equal(await takeSharedFile({ search: `?${SHARE_PARAM}=1`, caches: broken, entryUrl: ENTRY }), null);
});

test("a stored name that is missing or does not decode gives a file the app refuses", () => {
  assert.equal(sharedFileName(null), "shared file");
  assert.equal(sharedFileName(""), "shared file");
  assert.equal(sharedFileName("%E0%A4%A"), "shared file");
  assert.equal(sharedFileName("a%20b.stl"), "a b.stl");
  assert.equal(sharedFileName("x".repeat(500)).length, 200);
  assert.equal(launchFileKind(sharedFileName(null)), null);
});
