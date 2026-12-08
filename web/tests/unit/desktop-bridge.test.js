import test from "node:test";
import assert from "node:assert/strict";

import {
  claudeCodeCommand,
  desktopBridge,
  hasDesktopSlicer,
  hasDesktopSlicerChoice,
  hasDesktopSolidCraft,
  isSlicerId,
  listDesktopSlicers,
  mcpJsonConfig,
  openInDesktopSlicer,
  sendToDesktopSolidCraft,
} from "../../src/lib/desktopBridge.js";

const status = {
  enabled: true,
  listening: true,
  url: "http://127.0.0.1:47811/mcp",
  token: "0123456789abcdef".repeat(4),
  error: null,
};

test("the Claude Code command adds the server user-wide, with the token as a header", () => {
  assert.equal(
    claudeCodeCommand(status),
    `claude mcp add --scope user --transport http connector-foundry http://127.0.0.1:47811/mcp --header "Authorization: Bearer ${status.token}"`,
  );
});

test("the JSON config is an mcpServers entry other agents take", () => {
  assert.deepEqual(JSON.parse(mcpJsonConfig(status)), {
    mcpServers: {
      "connector-foundry": {
        type: "http",
        url: "http://127.0.0.1:47811/mcp",
        headers: { Authorization: `Bearer ${status.token}` },
      },
    },
  });
});

test("outside the desktop app there is no bridge", async () => {
  assert.equal(desktopBridge(), null);
  assert.equal(hasDesktopSlicer(), false);
  await assert.rejects(() => openInDesktopSlicer(new Uint8Array([1]), "part.3mf"), /only available/);
  globalThis.foundryDesktop = "not an object";
  try {
    assert.equal(desktopBridge(), null);
    assert.equal(hasDesktopSlicer(), false);
  } finally {
    delete globalThis.foundryDesktop;
  }
});

test("openInDesktopSlicer hands bytes and filename to the preload's slicer bridge", async (t) => {
  const calls = [];
  globalThis.foundryDesktop = {
    slicer: {
      open: async (bytes, filename) => {
        calls.push({ bytes, filename });
        return filename === "fail.3mf"
          ? { ok: false, error: "No slicer installed." }
          : { ok: true, path: `/tmp/${filename}`, slicer: "OrcaSlicer" };
      },
    },
  };
  t.after(() => {
    delete globalThis.foundryDesktop;
  });

  assert.equal(hasDesktopSlicer(), true);
  const result = await openInDesktopSlicer(new Uint8Array([1, 2, 3]), "part.3mf");
  assert.deepEqual(result, { ok: true, path: "/tmp/part.3mf", slicer: "OrcaSlicer" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].filename, "part.3mf");
  await assert.rejects(() => openInDesktopSlicer(new Uint8Array([1]), "fail.3mf"), /No slicer installed/);
});

test("a chosen slicer goes to the bridge by its id, and only if it is one", async (t) => {
  const calls = [];
  globalThis.foundryDesktop = {
    slicer: {
      open: async (...args) => {
        calls.push(args.slice(1));
        return { ok: true };
      },
    },
  };
  t.after(() => {
    delete globalThis.foundryDesktop;
  });

  await openInDesktopSlicer(new Uint8Array([1]), "part.3mf", "prusaslicer");
  // None chosen, or a stored value that is no id: the call an older shell knows.
  await openInDesktopSlicer(new Uint8Array([1]), "part.3mf", null);
  await openInDesktopSlicer(new Uint8Array([1]), "part.3mf", "/Applications/Some.app");
  assert.deepEqual(calls, [["part.3mf", "prusaslicer"], ["part.3mf"], ["part.3mf"]]);

  for (const id of ["cura", "bambu-studio", "anycubic-slicer-next", "a1"])
    assert.equal(isSlicerId(id), true, id);
  for (const bad of [
    "",
    "-cura",
    "Cura",
    "a b",
    "cura.app",
    "../cura",
    "x".repeat(41),
    null,
    undefined,
    7,
    {},
  ]) {
    assert.equal(isSlicerId(bad), false, String(bad));
  }
});

test("listDesktopSlicers keeps the well-formed entries of the shell's answer", async (t) => {
  assert.equal(hasDesktopSlicerChoice(), false);
  assert.deepEqual(await listDesktopSlicers(), []);

  // An interface update on a shell from before the choice: it opens, but cannot list.
  globalThis.foundryDesktop = { slicer: { open: async () => ({ ok: true }) } };
  t.after(() => {
    delete globalThis.foundryDesktop;
  });
  assert.equal(hasDesktopSlicerChoice(), false);
  assert.deepEqual(await listDesktopSlicers(), []);

  let answer = [
    { id: "orcaslicer", name: "OrcaSlicer", target: "/Applications/OrcaSlicer.app" },
    { id: "prusaslicer", name: "  PrusaSlicer " },
    { id: "prusaslicer", name: "PrusaSlicer again" },
    { id: "Not An Id", name: "Nope" },
    { id: "cura", name: "" },
    { id: "superslicer", name: "x".repeat(61) },
    { id: "bambu-studio" },
    null,
    "cura",
  ];
  globalThis.foundryDesktop.slicer.list = async () => answer;
  assert.equal(hasDesktopSlicerChoice(), true);
  assert.deepEqual(await listDesktopSlicers(), [
    { id: "orcaslicer", name: "OrcaSlicer" },
    { id: "prusaslicer", name: "PrusaSlicer" },
  ]);

  for (const odd of [null, undefined, "cura", { id: "cura", name: "Cura" }, 3]) {
    answer = odd;
    assert.deepEqual(await listDesktopSlicers(), [], String(odd));
  }
  globalThis.foundryDesktop.slicer.list = async () => {
    throw new Error("no handler registered");
  };
  assert.deepEqual(await listDesktopSlicers(), []);
});

test("sendToDesktopSolidCraft hands bytes and filename to the preload's bridge, where there is one", async (t) => {
  assert.equal(hasDesktopSolidCraft(), false);
  await assert.rejects(() => sendToDesktopSolidCraft(new Uint8Array([1]), "part.3mf"), /only available/);

  const calls = [];
  globalThis.foundryDesktop = {
    // An interface update on a shell from before the hand-off has no `solidcraft`.
    slicer: { open: async () => ({ ok: true }) },
  };
  t.after(() => {
    delete globalThis.foundryDesktop;
  });
  assert.equal(hasDesktopSolidCraft(), false);

  globalThis.foundryDesktop.solidcraft = {
    send: async (bytes, filename) => {
      calls.push({ bytes, filename });
      return filename === "fail.3mf"
        ? { ok: false, error: "Couldn't reach SolidCraft." }
        : { ok: true, path: `/tmp/${filename}`, component: "part" };
    },
  };
  assert.equal(hasDesktopSolidCraft(), true);
  const result = await sendToDesktopSolidCraft(new Uint8Array([1, 2, 3]), "part.3mf");
  assert.deepEqual(result, { ok: true, path: "/tmp/part.3mf", component: "part" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].filename, "part.3mf");
  await assert.rejects(() => sendToDesktopSolidCraft(new Uint8Array([1]), "fail.3mf"), /reach SolidCraft/);
});
