import test from "node:test";
import assert from "node:assert/strict";
import { BoxGeometry } from "three";

import { hydrateBenchConfig } from "../../src/lib/benchConfig.js";
import { createCommandRegistry } from "../../src/lib/commands.js";
import { downloadBlob } from "../../src/lib/download.js";
import { drillHoles, drillSpec } from "../../src/lib/holesDrill.js";
import { surfaceCaster } from "../../src/lib/holesRender.js";
import { createHolesDoc } from "../../src/lib/screwHoles.js";
import { getPreset } from "../../src/lib/screwPresets.js";
import {
  createAgentActivity,
  createAppTools,
  createTabBridge,
  createToolsHold,
  getModelContexts,
  hasBrowserWebMcp,
  registerTools,
  toolError,
  toolResult,
} from "../../src/lib/webmcp.js";
import { catalogue, sampleAssembly, samplePartsById } from "./bench-fixtures.js";

// A registry like the app's: a command per kind the tools treat
// differently — a plain one, a link with two actions, one that opens a
// page, a disabled one, a search-only part, and one whose only action is
// a file the user picks.
function sampleRegistry(log = []) {
  const registry = createCommandRegistry();
  registry.register("test", () => [
    {
      id: "app.settings",
      title: "Open Settings",
      section: "Settings",
      actions: [{ title: "Open", run: () => log.push("settings") }],
    },
    {
      id: "app.github",
      title: "Open the GitHub repository",
      section: "Help",
      actions: [
        { title: "Open", run: () => log.push("open link") },
        { title: "Copy link", run: () => log.push("copy link") },
      ],
    },
    {
      id: "app.grid",
      title: "Grid step…",
      section: "Settings",
      subtitle: "5 mm",
      page: () => ({
        id: "grid",
        title: "Grid step",
        note: "What handle drags snap to.",
        items: () => [
          {
            id: "app.grid:1",
            title: "1 mm",
            section: "Grid step",
            actions: [{ title: "Use", run: () => log.push(1) }],
          },
          {
            id: "app.grid:5",
            title: "5 mm",
            section: "Grid step",
            checked: true,
            actions: [{ title: "Use", run: () => log.push(5) }],
          },
          null,
        ],
      }),
    },
    {
      id: "bench.retry",
      title: "Retry the preview",
      section: "Bench",
      disabled: "Rendering the bench…",
      actions: [{ title: "Run", run: () => log.push("retry") }],
    },
    {
      id: "part:basics/plate",
      title: "Flat plate",
      section: "Parts",
      badge: "exact",
      searchOnly: true,
      thumbnail: "thumbnails/basics_plate.png",
      actions: [{ title: "Show in the Library", run: () => log.push("plate") }],
    },
    {
      id: "app.importSettings",
      title: "Import settings…",
      section: "Settings",
      actions: [{ title: "Choose a file", file: { accept: ".json", onFile: () => {} } }],
    },
  ]);
  return registry;
}

const parts = [
  {
    id: "gridfinity/bin",
    name: "Bin",
    system: "Gridfinity",
    confidence: "exact",
    print_note: "Feet down.",
    defaults: { gx: 1, gy: 1, style: "plain" },
    options: { style: ["plain", "scoop"] },
    minimums: { gx: 1 },
    maximums: { gx: 8 },
    variants: [{ name: "lip", params: { lip: true } }],
  },
  { id: "opengrid/board", name: "Board", system: "openGrid", confidence: "exact", defaults: { cells_x: 2 } },
  { id: "bitbeam/pin", name: "Pin", system: "Bitbeam", confidence: "parametric", hidden: true, defaults: {} },
];

function sampleDeps(overrides = {}) {
  const calls = [];
  const imported = samplePartsById().get("imported:900");
  const deps = {
    registry: sampleRegistry(calls),
    parts,
    catalogueById: new Map([...catalogue, ...parts.map((p) => [p.id, p])]),
    tab: "library",
    librarySelection: () => ({ part: parts[0], params: { gx: 2, gy: 1, style: "plain" } }),
    benchSession: () => ({ assembly: null, importedParts: new Map() }),
    holesSession: () => ({ doc: null }),
    renders: () => 0,
    openPart: (part, params, target) => {
      calls.push({ open: part.id, params, target });
      return true;
    },
    loadBench: (doc) => calls.push({ load: doc }),
    mounted: () => null,
    ...overrides,
  };
  return { deps, calls, imported };
}

function tools(deps) {
  return Object.fromEntries(createAppTools(() => deps).map((t) => [t.name, t]));
}

// --- Finding the API and registering ----------------------------------------

test("the draft's window.toolManager before Chrome's document.modelContext, which keeps the agent's side", () => {
  const manager = { registerTool() {} };
  const chrome = { registerTool() {}, getTools() {} };
  const preview = { registerTool() {} };
  assert.deepEqual(
    getModelContexts({ modelContext: chrome }, { modelContext: preview }, null, { toolManager: manager }),
    [{ context: manager, mcp: false, nested: true }],
  );
  // The draft's document.modelContext has getTools() and executeTool(), and nothing to register with.
  assert.deepEqual(
    getModelContexts({ modelContext: { getTools() {} } }, {}, null, { toolManager: manager }),
    [{ context: manager, mcp: false, nested: true }],
  );
  assert.deepEqual(getModelContexts({ modelContext: chrome }, {}, null, { toolManager: {} }), [
    { context: chrome, mcp: false },
  ]);
  assert.equal(hasBrowserWebMcp({}, {}, { toolManager: manager }), true);
  assert.equal(hasBrowserWebMcp({ modelContext: chrome }, {}, {}), true);
  assert.equal(hasBrowserWebMcp({}, { modelContext: preview }, {}), true);
  assert.equal(hasBrowserWebMcp({}, {}, {}), false);
  assert.equal(hasBrowserWebMcp(undefined, undefined, undefined), false);
});

test("Chrome's document.modelContext before the preview's navigator.modelContext, and the desktop's too", () => {
  const draft = { registerTool() {} };
  const preview = { registerTool() {} };
  const desktop = { modelContext: { registerTool() {} } };
  assert.deepEqual(getModelContexts({ modelContext: draft }, { modelContext: preview }, null), [
    { context: draft, mcp: false },
  ]);
  assert.deepEqual(getModelContexts({}, { modelContext: preview }, null), [{ context: preview, mcp: true }]);
  assert.deepEqual(getModelContexts({ modelContext: draft }, {}, desktop), [
    { context: draft, mcp: false },
    { context: desktop.modelContext, mcp: true, desktop: true },
  ]);
  assert.deepEqual(getModelContexts({}, {}, desktop), [
    { context: desktop.modelContext, mcp: true, desktop: true },
  ]);
  assert.deepEqual(getModelContexts({}, {}, null), []);
  assert.deepEqual(getModelContexts(undefined, undefined, undefined), []);
  // Something there that isn't the API is no API.
  assert.deepEqual(
    getModelContexts({ modelContext: {} }, { modelContext: { registerTool: "no" } }, { modelContext: 1 }),
    [],
  );
});

test("the desktop bridge gets no signal, which it couldn't carry", () => {
  const calls = [];
  const context = {
    registerTool(...args) {
      calls.push(args.length);
      return { unregister() {} };
    },
  };
  const { deps } = sampleDeps();
  registerTools(
    { context, mcp: true },
    createAppTools(() => deps),
    new AbortController().signal,
  );
  assert.deepEqual(new Set(calls), new Set([1]));
});

test("the draft gets each tool with the signal, and plain results", async () => {
  const registered = [];
  const context = {
    registerTool(tool, options) {
      registered.push({ tool, options });
      return Promise.resolve();
    },
  };
  const controller = new AbortController();
  const { deps } = sampleDeps();
  registerTools(
    { context, mcp: false },
    createAppTools(() => deps),
    controller.signal,
  );
  assert.deepEqual(
    registered.map((r) => r.tool.name),
    [
      "list_commands",
      "run_command",
      "search_parts",
      "open_part",
      "attach_part",
      "add_holes",
      "get_app_state",
      "load_bench",
    ],
  );
  for (const { tool, options } of registered) {
    assert.equal(options.signal, controller.signal);
    assert.match(tool.name, /^[A-Za-z0-9_.-]{1,128}$/);
    assert.ok(tool.description.length > 40, tool.name);
    assert.equal(tool.inputSchema.type, "object");
    // What a result looks like, a failed call's included.
    assert.equal(tool.outputSchema.type, "object", tool.name);
    assert.equal(tool.outputSchema.properties.error.type, "string", tool.name);
    assert.equal(tool.naturalLanguageProperties, undefined);
    // MCP's hints are for MCP: a browser's dictionary has no such members.
    assert.deepEqual(
      Object.keys(tool.annotations).filter(
        (key) => !/^(readOnly|untrustedContent|consequential)Hint$/.test(key),
      ),
      [],
      tool.name,
    );
  }
  const list = registered.find((r) => r.tool.name === "search_parts").tool;
  const result = await list.execute({ query: "board" });
  assert.deepEqual(
    result.parts.map((p) => p.id),
    ["opengrid/board"],
  );
  // A failure is a result the model can read, not a rejection.
  const run = registered.find((r) => r.tool.name === "run_command").tool;
  assert.deepEqual(await run.execute({}), { error: '"id" is required.' });
  assert.deepEqual(await run.execute("app.settings"), { error: "The input has to be an object." });
});

test("the draft's toolManager gets each tool's description, schemas and annotations under naturalLanguageProperties", async () => {
  const registered = [];
  const context = {
    registerTool(tool, options) {
      registered.push({ tool, options });
      return Promise.resolve();
    },
  };
  const controller = new AbortController();
  const { deps } = sampleDeps();
  const calls = [];
  const kept = await registerTools(
    { context, mcp: false, nested: true },
    createAppTools(() => deps),
    controller.signal,
    { onCall: (name, ok) => calls.push([name, ok]) },
  );
  assert.equal(kept.length, 8);
  for (const { tool, options } of registered) {
    assert.equal(options.signal, controller.signal);
    // The dictionary's members, and no others: the rest is one level down.
    assert.deepEqual(Object.keys(tool).sort(), ["execute", "name", "naturalLanguageProperties"]);
    const described = tool.naturalLanguageProperties;
    assert.equal(typeof described.title, "string", tool.name);
    assert.ok(described.description.length > 40, tool.name);
    assert.equal(described.inputSchema.type, "object", tool.name);
    // Required by the draft's dictionary: registerTool() rejects a tool without one.
    assert.equal(described.outputSchema.type, "object", tool.name);
    assert.equal(typeof described.annotations, "object", tool.name);
    // What the browser serializes: plain JSON, nothing it would throw on.
    assert.deepEqual(JSON.parse(JSON.stringify(described)), described, tool.name);
  }
  const state = registered.find((r) => r.tool.name === "get_app_state").tool;
  assert.deepEqual(state.naturalLanguageProperties.annotations, {
    readOnlyHint: true,
    untrustedContentHint: true,
  });
  // The draft's execute gets the input and { signal }, and answers with a plain value.
  const search = registered.find((r) => r.tool.name === "search_parts").tool;
  const result = await search.execute({ query: "board" }, { signal: new AbortController().signal });
  assert.deepEqual(
    result.parts.map((p) => p.id),
    ["opengrid/board"],
  );
  const run = registered.find((r) => r.tool.name === "run_command").tool;
  assert.deepEqual(await run.execute({}, { signal: new AbortController().signal }), {
    error: '"id" is required.',
  });
  assert.deepEqual(calls, [
    ["search_parts", true],
    ["run_command", false],
  ]);
});

test("every result an agent gets fits its tool's output schema's members", async () => {
  // Not a validator: the schemas name what a result may have, and a result
  // with a member its schema leaves out is a schema someone forgot to update.
  const { deps } = sampleDeps({
    benchSession: () => ({ assembly: sampleAssembly(), importedParts: samplePartsById() }),
  });
  const all = tools(deps);
  const results = {
    list_commands: await all.list_commands.execute({}, {}),
    run_command: await all.run_command.execute({ id: "app.settings" }, {}),
    search_parts: await all.search_parts.execute({}, {}),
    open_part: await all.open_part.execute({ partId: "basics/plate" }, {}),
    get_app_state: await all.get_app_state.execute({}, {}),
    load_bench: await all.load_bench.execute({ config: (await all.get_app_state.execute({}, {})).bench }, {}),
  };
  for (const [name, result] of Object.entries(results)) {
    const known = Object.keys(all[name].outputSchema.properties);
    assert.deepEqual(
      Object.keys(result).filter((key) => !known.includes(key)),
      [],
      name,
    );
  }
});

test("the page tells the browser its tools are coming, and lets it go once", async () => {
  let waited = null;
  const win = { toolManager: { waitForToolsUntil: (promise) => (waited = promise) } };
  const hold = createToolsHold();
  // Nothing to let go of yet, and nothing to tell a browser without it.
  hold.release();
  createToolsHold().start({}, {});
  createToolsHold().start({ toolManager: { waitForToolsUntil: "no" } }, {});
  hold.start(win, {});
  let settled = false;
  waited.then(() => (settled = true));
  await Promise.resolve();
  assert.equal(settled, false);
  hold.release();
  hold.release();
  await waited;
  assert.equal(settled, true);
  // Chrome 159 keeps it on document.modelContext; the draft's toolManager wins where both are.
  const asked = [];
  createToolsHold().start({}, { modelContext: { waitForToolsUntil: () => asked.push("document") } });
  createToolsHold().start(
    { toolManager: { waitForToolsUntil: () => asked.push("manager") } },
    { modelContext: { waitForToolsUntil: () => asked.push("document") } },
  );
  assert.deepEqual(asked, ["document", "manager"]);
  // A frame that may not use tools throws; the page carries on.
  createToolsHold().start(
    {
      toolManager: {
        waitForToolsUntil() {
          throw new DOMException("no", "NotAllowedError");
        },
      },
    },
    {},
  );
});

test("what Settings shows of agents: the tools each taker kept and the calls made", () => {
  const activity = createAgentActivity();
  let heard = 0;
  const off = activity.subscribe(() => (heard += 1));
  assert.deepEqual(activity.get(), { browserTools: [], desktopTools: [], calls: 0, last: null });
  activity.registered(false, ["get_app_state"]);
  activity.registered(true, ["get_app_state", "run_command"]);
  const before = activity.get();
  activity.called("run_command", false);
  const after = activity.get();
  // A new object each change, as useSyncExternalStore needs; the same one between changes.
  assert.notEqual(after, before);
  assert.equal(activity.get(), after);
  assert.deepEqual(after.browserTools, ["get_app_state"]);
  assert.deepEqual(after.desktopTools, ["get_app_state", "run_command"]);
  assert.equal(after.calls, 1);
  assert.equal(after.last.name, "run_command");
  assert.equal(after.last.ok, false);
  assert.equal(heard, 3);
  off();
  activity.called("get_app_state", true);
  assert.equal(heard, 3);
});

test("the preview gets MCP-shaped results and is told to unregister", async () => {
  const registered = new Map();
  const unregistered = [];
  const context = {
    registerTool(tool) {
      registered.set(tool.name, tool);
    },
    unregisterTool(name) {
      unregistered.push(name);
    },
  };
  const controller = new AbortController();
  const { deps } = sampleDeps();
  registerTools(
    { context, mcp: true },
    createAppTools(() => deps),
    controller.signal,
  );
  const ok = await registered.get("run_command").execute({ id: "app.settings" });
  assert.deepEqual(ok, {
    content: [{ type: "text", text: '{"ran":"Open Settings","action":"Open"}' }],
    structuredContent: { ran: "Open Settings", action: "Open" },
  });
  const failed = await registered.get("run_command").execute({ id: "nope" });
  assert.equal(failed.isError, true);
  assert.match(failed.content[0].text, /There is no command "nope"/);
  controller.abort();
  assert.equal(unregistered.length, 8);
});

test("the desktop app's agents save a Download command's file, with no dialog, and hear where", async () => {
  // An export that renders first: the file comes after run() returns.
  const registry = createCommandRegistry();
  registry.register("test", () => [
    {
      id: "library.downloadStl",
      title: "Download STL",
      section: "Library",
      // Its file goes to the save function it is given, as the tabs' exports' do.
      actions: [
        { title: "Download", run: (save = downloadBlob) => setTimeout(() => save("solid x", "bin.stl"), 5) },
      ],
    },
  ]);
  const { deps } = sampleDeps({ registry });
  const register = (desktop) => {
    const registered = new Map();
    const context = { registerTool: (tool) => (registered.set(tool.name, tool), { unregister() {} }) };
    registerTools(
      { context, mcp: true, desktop },
      createAppTools(() => deps),
      new AbortController().signal,
    );
    return registered.get("run_command");
  };

  const run = register(true);
  assert.equal(run.inputSchema.properties.saveTo.type, "string");
  assert.deepEqual(run.inputSchema.required, ["id"]);
  assert.equal(run.outputSchema.properties.saved.type, "string");
  const saved = [];
  const saveFile = async (bytes, filename) => {
    saved.push({ text: new TextDecoder().decode(bytes), filename });
    return `/exports/${filename}`;
  };
  const result = await run.execute({ id: "library.downloadStl" }, { saveFile });
  assert.deepEqual(JSON.parse(result.content[0].text), {
    ran: "Download STL",
    action: "Download",
    saved: "/exports/bin.stl",
  });
  assert.deepEqual(saved, [{ text: "solid x", filename: "bin.stl" }]);

  // Where it couldn't be saved, the agent reads why.
  const failed = await run.execute(
    { id: "library.downloadStl" },
    {
      saveFile: async () => {
        throw new Error("The file couldn't be saved: EACCES");
      },
    },
  );
  assert.equal(failed.isError, true);
  assert.match(failed.content[0].text, /EACCES/);

  // A browser's agent has no saveTo, and its call hands over nothing to save with.
  assert.equal(register(false).inputSchema.properties.saveTo, undefined);
});

test("a handle with unregister() is used instead of unregisterTool", () => {
  let unregistered = 0;
  const context = {
    registerTool: () => ({ unregister: () => (unregistered += 1) }),
    unregisterTool: () => assert.fail("not this one"),
  };
  const controller = new AbortController();
  const { deps } = sampleDeps();
  registerTools(
    { context, mcp: true },
    createAppTools(() => deps),
    controller.signal,
  );
  controller.abort();
  assert.equal(unregistered, 8);
});

test("the desktop app's agents get MCP's hints for the tools that change something", () => {
  const { deps } = sampleDeps();
  const registered = new Map();
  const context = { registerTool: (tool) => (registered.set(tool.name, tool), { unregister() {} }) };
  registerTools(
    { context, mcp: true, desktop: true },
    createAppTools(() => deps),
    new AbortController().signal,
  );
  const hints = (name) => registered.get(name).annotations;
  assert.deepEqual(hints("get_app_state"), { readOnlyHint: true, untrustedContentHint: true });
  // Adds only; a second call adds a second part.
  assert.deepEqual(hints("attach_part"), { destructiveHint: false });
  assert.deepEqual(hints("add_holes"), { destructiveHint: false, idempotentHint: true });
  assert.deepEqual(hints("load_bench"), { destructiveHint: true, idempotentHint: true });
  // Whatever the palette can: MCP's defaults (may destroy) stand.
  assert.deepEqual(hints("run_command"), {});
});

test("a tool the browser refuses is skipped; the rest are registered", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  const names = [];
  const context = {
    registerTool(tool) {
      if (tool.name === "run_command") throw new Error("InvalidStateError");
      names.push(tool.name);
      return tool.name === "open_part" ? Promise.reject(new Error("taken")) : Promise.resolve();
    },
  };
  const { deps } = sampleDeps();
  const kept = await registerTools(
    { context, mcp: false },
    createAppTools(() => deps),
    new AbortController().signal,
  );
  assert.equal(names.length, 7);
  assert.ok(!names.includes("run_command"));
  // Both refusals warned of, and neither among the tools it kept.
  assert.equal(warn.mock.callCount(), 2);
  assert.equal(kept.length, 6);
  assert.ok(!kept.includes("run_command") && !kept.includes("open_part"));
});

test("an aborted signal registers nothing", () => {
  const controller = new AbortController();
  controller.abort();
  const { deps } = sampleDeps();
  registerTools(
    { context: { registerTool: () => assert.fail("registered") }, mcp: false },
    createAppTools(() => deps),
    controller.signal,
  );
});

test("results and failures in each API's shape", () => {
  assert.deepEqual(toolResult({ a: 1 }, false), { a: 1 });
  assert.deepEqual(toolResult({ a: 1 }, true), {
    content: [{ type: "text", text: '{"a":1}' }],
    structuredContent: { a: 1 },
  });
  // Structured content is an object's: a bare value goes as text alone.
  assert.deepEqual(toolResult("done", true), { content: [{ type: "text", text: '"done"' }] });
  assert.deepEqual(toolError("No.", false), { error: "No." });
  assert.deepEqual(toolError("No.", true), { content: [{ type: "text", text: "No." }], isError: true });
});

// --- list_commands and run_command -------------------------------------------

test("list_commands lists what the palette lists on an empty query, without file-only commands", () => {
  const { deps } = sampleDeps();
  const { commands, list } = tools(deps).list_commands.execute({});
  assert.equal(list, "Commands");
  // In SECTION_ORDER: Bench before Settings before Help; the search-only
  // part and Import settings… (a file only the user can pick) left out.
  assert.deepEqual(
    commands.map((c) => c.id),
    ["bench.retry", "app.settings", "app.grid", "app.github"],
  );
  assert.deepEqual(commands[0], {
    id: "bench.retry",
    title: "Retry the preview",
    section: "Bench",
    disabled: "Rendering the bench…",
    actions: ["Run"],
  });
  assert.deepEqual(commands[2], {
    id: "app.grid",
    title: "Grid step…",
    section: "Settings",
    subtitle: "5 mm",
    opens: "a list of choices",
  });
  assert.deepEqual(commands[3].actions, ["Open", "Copy link"]);
});

test("list_commands finds search-only commands by query, and opens lists with within", () => {
  const { deps } = sampleDeps();
  const { list_commands } = tools(deps);
  const found = list_commands.execute({ query: "flat plate" }).commands;
  assert.deepEqual(found, [
    {
      id: "part:basics/plate",
      title: "Flat plate",
      section: "Parts",
      badge: "exact",
      actions: ["Show in the Library"],
    },
  ]);
  const grid = list_commands.execute({ within: ["app.grid"] });
  assert.equal(grid.list, "Grid step");
  assert.equal(grid.note, "What handle drags snap to.");
  assert.deepEqual(
    grid.commands.map((c) => [c.id, c.checked ?? false]),
    [
      ["app.grid:1", false],
      ["app.grid:5", true],
    ],
  );
  const limited = list_commands.execute({ limit: 2 });
  assert.equal(limited.commands.length, 2);
  assert.equal(limited.more, 2);
});

test("list_commands says what is wrong with a path or an input", () => {
  const { deps } = sampleDeps();
  const { list_commands } = tools(deps);
  assert.throws(() => list_commands.execute({ within: ["nope"] }), /There is no command "nope" right now/);
  assert.throws(() => list_commands.execute({ within: ["app.settings"] }), /doesn't open a list/);
  assert.throws(() => list_commands.execute({ within: ["bench.retry"] }), /isn't available now: Rendering/);
  assert.throws(() => list_commands.execute({ within: "app.grid" }), /"within" has to be a list/);
  assert.throws(() => list_commands.execute({ within: Array(9).fill("app.grid") }), /at most 8/);
  assert.throws(() => list_commands.execute({ query: 42 }), /"query" has to be text/);
  assert.throws(() => list_commands.execute({ limit: 0 }), /whole number from 1 to 300/);
  assert.throws(() => list_commands.execute({ limit: 1.5 }), /whole number/);
});

test("run_command runs the first action, or one by title, the way the palette does", () => {
  const { deps, calls } = sampleDeps();
  const { run_command } = tools(deps);
  assert.deepEqual(run_command.execute({ id: "app.github" }), {
    ran: "Open the GitHub repository",
    action: "Open",
  });
  assert.deepEqual(run_command.execute({ id: "app.github", action: "copy LINK" }), {
    ran: "Open the GitHub repository",
    action: "Copy link",
  });
  run_command.execute({ id: "app.grid:1", within: ["app.grid"] });
  // A search-only command runs by id, without a query first.
  run_command.execute({ id: "part:basics/plate" });
  assert.deepEqual(calls, ["open link", "copy link", 1, "plate"]);
});

test("run_command refuses what it can't run, and says what to do instead", () => {
  const { deps, calls } = sampleDeps();
  const { run_command } = tools(deps);
  assert.throws(() => run_command.execute({ id: "nope" }), /There is no command "nope" on offer/);
  assert.throws(
    () => run_command.execute({ id: "app.grid" }),
    /opens a list of choices\. List them with list_commands and within: \["app\.grid"\]/,
  );
  assert.throws(() => run_command.execute({ id: "bench.retry" }), /can't run now: Rendering the bench…/);
  assert.throws(
    () => run_command.execute({ id: "app.github", action: "Delete" }),
    /has no action "Delete"; it has "Open", "Copy link"/,
  );
  assert.throws(() => run_command.execute({ id: "app.importSettings" }), /needs a file the user chooses/);
  // An item of a list isn't on the global one.
  assert.throws(() => run_command.execute({ id: "app.grid:1" }), /There is no command "app\.grid:1"/);
  assert.deepEqual(calls, []);
});

// --- Parts ---------------------------------------------------------------------

test("search_parts lists parts with their parameters, leaving out the hidden ones", () => {
  const { deps } = sampleDeps();
  const { search_parts } = tools(deps);
  assert.deepEqual(
    search_parts.execute({}).parts.map((p) => p.id),
    ["gridfinity/bin", "opengrid/board"],
  );
  const [bin] = search_parts.execute({ query: "gridfinity bin" }).parts;
  assert.deepEqual(bin, {
    id: "gridfinity/bin",
    name: "Bin",
    system: "Gridfinity",
    confidence: "exact",
    printNote: "Feet down.",
    params: { gx: 1, gy: 1, style: "plain" },
    options: { style: ["plain", "scoop"] },
    minimums: { gx: 1 },
    maximums: { gx: 8 },
    variants: [{ name: "lip", params: { lip: true } }],
  });
  assert.deepEqual(search_parts.execute({ query: "pin" }).parts, []);
  assert.equal(search_parts.execute({ limit: 1 }).more, 1);
  assert.throws(() => tools(sampleDeps({ parts: null }).deps).search_parts.execute({}), /still loading/);
});

test("open_part opens a part with checked parameters in the tab asked for", () => {
  const { deps, calls } = sampleDeps();
  const { open_part } = tools(deps);
  assert.deepEqual(open_part.execute({ partId: "gridfinity/bin", params: { gx: 3, style: "scoop" } }), {
    opened: "Bin",
    tab: "library",
  });
  open_part.execute({ partId: "opengrid/board", target: "bench" });
  assert.deepEqual(calls, [
    { open: "gridfinity/bin", params: { gx: 3, style: "scoop" }, target: "library" },
    { open: "opengrid/board", params: {}, target: "bench" },
  ]);
  // A variant's parameter is known; one nobody lists gets a note.
  assert.equal(open_part.execute({ partId: "gridfinity/bin", params: { lip: true } }).note, undefined);
  assert.match(
    open_part.execute({ partId: "gridfinity/bin", params: { colour: "red" } }).note,
    /"colour" isn't among the part's listed parameters/,
  );
});

test("open_part rejects what the Library's fields would", () => {
  const { deps, calls } = sampleDeps();
  const { open_part } = tools(deps);
  assert.throws(() => open_part.execute({ partId: "nope/nope" }), /There is no part "nope\/nope"/);
  // Hidden parts are only for joints.
  assert.throws(() => open_part.execute({ partId: "bitbeam/pin" }), /There is no part/);
  assert.throws(() => open_part.execute({ partId: "opengrid/board", target: "cli" }), /"target" is one of/);
  const bin = (params) => () => open_part.execute({ partId: "gridfinity/bin", params });
  assert.throws(bin({ style: "fancy" }), /"style" is one of "plain", "scoop"/);
  assert.throws(bin({ gx: 0 }), /"gx" is at least 1/);
  assert.throws(bin({ gx: 9 }), /"gx" is at most 8/);
  assert.throws(bin({ "gx); evil(": 1 }), /has to map parameter names/);
  assert.throws(bin({ gx: { nested: 1 } }), /has to map parameter names/);
  assert.throws(bin([1, 2]), /has to map parameter names/);
  assert.deepEqual(calls, []);
});

test("open_part says when the user kept what they had", () => {
  const { deps } = sampleDeps({ openPart: () => false });
  assert.deepEqual(tools(deps).open_part.execute({ partId: "opengrid/board", target: "bench" }), {
    opened: false,
    reason: "The user chose to keep what they had.",
  });
});

test("open_part waits for the user's answer when the app asks one", async () => {
  const keep = sampleDeps({ openPart: () => Promise.resolve(false) }).deps;
  assert.deepEqual(await tools(keep).open_part.execute({ partId: "opengrid/board", target: "bench" }), {
    opened: false,
    reason: "The user chose to keep what they had.",
  });
  const replace = sampleDeps({ openPart: () => Promise.resolve(true) }).deps;
  const result = await tools(replace).open_part.execute({ partId: "opengrid/board", target: "holes" });
  assert.equal(result.opened, "Board");
  assert.equal(result.tab, "holes");
});

// --- State and benches ---------------------------------------------------------

test("get_app_state reports each tab, the bench as a config without its meshes' bytes", () => {
  const { deps, imported } = sampleDeps({
    tab: "bench",
    benchSession: () => ({ assembly: sampleAssembly(), importedParts: new Map([[imported.id, imported]]) }),
    holesSession: () => ({ doc: sampleHolesDoc() }),
    renders: () => 2,
  });
  const state = tools(deps).get_app_state.execute({});
  assert.equal(state.tab, "bench");
  assert.deepEqual(state.library, {
    partId: "gridfinity/bin",
    name: "Bin",
    params: { gx: 2, gy: 1, style: "plain" },
  });
  assert.equal(state.bench.format, "connector-foundry/bench");
  assert.equal(state.bench.savedAt, undefined);
  assert.equal(state.bench.nodes.length, sampleAssembly().nodes.length);
  assert.deepEqual(
    state.bench.imports.map((i) => [i.id, i.stl]),
    [["imported:900", "(left out)"]],
  );
  // The Holes tab isn't showing, so there is no box: that is the rendered mesh's.
  const [first, second] = sampleHolesDoc().holes;
  assert.deepEqual(state.holes, {
    model: { partId: "opengrid/board", params: { cells_x: 3 } },
    holes: 2,
    newHoles: { type: "m3-cap", label: "M3 socket cap" },
    placed: [
      { id: first.id, type: "m3-cap", label: "M3 socket cap", side: "top", at: { x: -10, y: 0, z: 4 } },
      {
        id: second.id,
        type: "skadis-slot",
        label: "Skådis slot (5 × 15 mm)",
        side: "front",
        at: { x: 3, y: -20, z: 2 },
        turn: 90,
      },
    ],
  });
  assert.equal(state.rendering, true);

  const empty = tools(sampleDeps({ librarySelection: () => null }).deps).get_app_state.execute({});
  assert.deepEqual(empty, {
    tab: "library",
    preview: null,
    library: null,
    bench: null,
    holes: null,
    rendering: false,
  });
});

test("get_app_state says how the showing tab's render went, and the Bench's open slots", () => {
  const bridge = createTabBridge();
  const slots = [{ parentId: "root", slotName: "mount_0_0", on: "Plate" }];
  bridge.set({
    tab: "bench",
    preview: () => ({ status: "error", error: "No anchor nope." }),
    openSlots: () => slots,
  });
  const { deps } = sampleDeps({ tab: "bench", mounted: bridge.get });
  const state = tools(deps).get_app_state.execute({});
  assert.deepEqual(state.preview, { status: "error", error: "No anchor nope." });
  assert.deepEqual(state.openSlots, slots);
  // Right after a switch, the tab that is leaving speaks for nobody.
  const switched = tools({ ...deps, tab: "library" }).get_app_state.execute({});
  assert.equal(switched.preview, null);
  assert.equal(switched.openSlots, undefined);
});

test("the tab bridge: the latest set wins, and an older unset leaves it alone", () => {
  const bridge = createTabBridge();
  const library = { tab: "library", preview: () => ({ status: "done", error: null }) };
  const bench = { tab: "bench", preview: () => ({ status: "rendering", error: null }) };
  const unsetLibrary = bridge.set(library);
  const unsetBench = bridge.set(bench);
  unsetLibrary();
  assert.equal(bridge.get(), bench);
  unsetBench();
  assert.equal(bridge.get(), null);
});

// --- add_holes -------------------------------------------------------------------

// A plate as the Holes tab has one, 40 x 40 x 4 standing on z = 0, with a
// screw hole in its top and a turned Skådis slot in its front. Built once:
// hole ids come from a counter.
const plateCast = surfaceCaster(new BoxGeometry(40, 40, 4).translate(0, 0, 2));
let holesDoc = null;
function sampleHolesDoc() {
  if (!holesDoc) {
    const empty = createHolesDoc({ kind: "catalogue", partId: "opengrid/board", params: { cells_x: 3 } });
    const top = drillHoles(empty, { side: "top", spots: [[-10, 0, 0]] }, plateCast).doc;
    const slot = drillSpec(top, getPreset("skadis-slot"), 90);
    holesDoc = drillHoles(top, { side: "front", spots: [[3, 0, 2]], ...slot }, plateCast).doc;
  }
  return holesDoc;
}

// The Holes tab showing that plate, drilling as it does: into the session's
// document, with the real drill over the plate's mesh.
function holesDeps(overrides = {}) {
  const session = { doc: sampleHolesDoc() };
  const requests = [];
  const bridge = createTabBridge();
  bridge.set({
    tab: "holes",
    preview: () => ({ status: "done", error: null }),
    bounds: () => ({ min: [-20, -20, 0], max: [20, 20, 4.0000001] }),
    drill: (request) => {
      requests.push(request);
      const result = drillHoles(session.doc, request, plateCast);
      session.doc = result.doc;
      return result;
    },
  });
  const sample = sampleDeps({ tab: "holes", mounted: bridge.get, holesSession: () => session, ...overrides });
  return { ...sample, session, requests };
}

test("get_app_state gives the Holes tab's model its box while Holes shows", () => {
  const { deps } = holesDeps();
  const { holes } = tools(deps).get_app_state.execute({});
  assert.deepEqual(holes.bounds, { x: [-20, 20], y: [-20, 20], z: [0, 4] });
  assert.equal(holes.placed.length, 2);
  // Not rendered yet: no box, the rest as ever.
  const bridge = createTabBridge();
  bridge.set({ tab: "holes", preview: () => ({ status: "rendering", error: null }), bounds: () => null });
  const waiting = tools({ ...deps, mounted: bridge.get }).get_app_state.execute({});
  assert.equal("bounds" in waiting.holes, false);
  assert.equal(waiting.holes.holes, 2);
});

test("get_app_state lists a hole on a slope by its direction, and so many holes at most", () => {
  const { deps, session } = holesDeps();
  const sloped = { ...session.doc.holes[0], id: "slope", normal: [0, Math.SQRT1_2, Math.SQRT1_2] };
  const many = Array.from({ length: 250 }, (_, i) => ({ ...session.doc.holes[0], id: `m${i}` }));
  session.doc = { ...session.doc, holes: [sloped, ...many] };
  const { holes } = tools(deps).get_app_state.execute({});
  assert.equal(holes.holes, 251);
  assert.equal(holes.placed.length, 200);
  assert.equal(holes.morePlaced, 51);
  assert.equal(holes.placed[0].side, undefined);
  assert.deepEqual(holes.placed[0].normal, [0, 0.707, 0.707]);
});

test("add_holes drills the tab's type into a side at each spot, and says where each hole landed", () => {
  const { deps, session, requests } = holesDeps();
  const { add_holes } = tools(deps);
  const result = add_holes.execute({
    side: "top",
    at: [
      { x: 10, y: 0 },
      { x: 10, y: 10, z: 99 },
    ],
  });
  assert.deepEqual(requests[0].spots, [
    [10, 0, 0],
    [10, 10, 0],
  ]);
  assert.equal(requests[0].presetId, "m3-cap");
  const drilled = session.doc.holes.slice(2);
  assert.deepEqual(result, {
    drilled: 2,
    type: "M3 socket cap",
    side: "top",
    holes: [
      { id: drilled[0].id, at: { x: 10, y: 0, z: 4 } },
      { id: drilled[1].id, at: { x: 10, y: 10, z: 4 } },
    ],
  });
  // One spot may come without its list.
  assert.equal(add_holes.execute({ side: "bottom", at: { x: 0, y: 0 } }).holes[0].at.z, 0);
});

test("add_holes takes another type for its holes, by id or by its command's, and a turn", () => {
  const { deps, session } = holesDeps();
  const { add_holes } = tools(deps);
  const slots = add_holes.execute({ side: "back", at: [{ x: 0, z: 2 }], type: "skadis-slot", turn: 90 });
  assert.equal(slots.type, "Skådis slot (5 × 15 mm)");
  assert.deepEqual(slots.holes[0].at, { x: 0, y: 20, z: 2 });
  const slot = session.doc.holes.at(-1);
  assert.equal(slot.presetId, "skadis-slot");
  assert.equal(slot.spec.spin, 90);
  assert.equal(session.doc.nextPresetId, "m3-cap", "the user's type for new holes is left alone");

  add_holes.execute({ side: "left", at: [{ y: 0, z: 2 }], type: "holes.preset:m4-cap" });
  assert.equal(session.doc.holes.at(-1).presetId, "m4-cap");

  assert.throws(
    () => add_holes.execute({ side: "top", at: [{ x: 0, y: 0 }], type: "m99" }),
    /no hole type "m99".*holes\.preset:/,
  );
  assert.throws(
    () => add_holes.execute({ side: "top", at: [{ x: 0, y: 0 }], turn: 90 }),
    /"turn" is for a hole with a direction/,
  );
  assert.throws(
    () => add_holes.execute({ side: "top", at: [{ x: 0, y: 0 }], turn: "90" }),
    /"turn" has to be/,
  );
  assert.throws(() => add_holes.execute({ side: "top", at: [{ x: 0, y: 0 }], turn: Infinity }), /"turn"/);
});

test("add_holes sets the type's sizes for a call, and get_app_state reads a hole that is no preset back with them", () => {
  const { deps, session } = holesDeps();
  const { add_holes, get_app_state } = tools(deps);
  const size = { width: 12, height: 8, depth: 2 };
  const pocket = add_holes.execute({ side: "bottom", at: [{ x: 10, y: 10 }], type: "shape-rect", size });
  assert.equal(pocket.type, "Rectangle 12×8, 2 deep");
  assert.deepEqual(session.doc.holes.at(-1).spec, {
    kind: "rectangle",
    cornerRadius: 0,
    chamfer: 0,
    spin: 0,
    ...size,
  });
  const read = get_app_state.execute({}).holes.placed.at(-1);
  assert.equal(read.type, undefined, "no longer the preset");
  assert.equal(read.label, "Rectangle 12×8, 2 deep");
  assert.deepEqual(read.size, { cornerRadius: 0, chamfer: 0, ...size });
  assert.equal(get_app_state.execute({}).holes.placed[0].size, undefined, "a preset's sizes are its own");

  const at = [{ x: -10, y: 10 }];
  assert.throws(
    () => add_holes.execute({ side: "bottom", at, type: "shape-rect", size: { diameter: 5 } }),
    /Rectangular cutout has no size "diameter"\. It has width, height/,
  );
  assert.throws(
    () => add_holes.execute({ side: "bottom", at, type: "shape-rect", size: { width: -1 } }),
    /can't be -1/,
  );
  for (const bad of [5, "wide", [20, 10], { width: "20" }, { width: NaN }]) {
    assert.throws(
      () => add_holes.execute({ side: "bottom", at, type: "shape-rect", size: bad }),
      /"size" has to map/,
    );
  }
});

test("add_holes lists the spots that took no hole, and fails when none did", () => {
  const { deps, session } = holesDeps();
  const { add_holes } = tools(deps);
  const before = session.doc.holes.length;
  const result = add_holes.execute({
    side: "top",
    at: [
      { x: 0, y: 15 },
      { x: 30, y: 0 },
      { x: -10, y: 0 },
    ],
  });
  assert.equal(result.drilled, 1);
  assert.deepEqual(result.skipped, [
    { at: "x 30, y 0", reason: "Nothing of the model is there." },
    { at: "x -10, y 0", reason: `Hole ${session.doc.holes[0].id} is already there.` },
  ]);
  assert.equal(session.doc.holes.length, before + 1);

  assert.throws(
    () =>
      add_holes.execute({
        side: "front",
        at: [
          { x: 50, z: 2 },
          { x: 0, z: 9 },
        ],
      }),
    /^Error: No hole was drilled\. At x 50, z 2: Nothing of the model is there\. \(1 more spots took none either\.\) get_app_state's holes\.bounds/,
  );
  assert.equal(session.doc.holes.length, before + 1);
});

test("add_holes says what is wrong: no model, another tab, the side, the spots", () => {
  const { deps, requests } = holesDeps();
  const { add_holes } = tools(deps);
  const at = [{ x: 0, y: 0 }];
  assert.throws(
    () => tools({ ...deps, holesSession: () => ({ doc: null }) }).add_holes.execute({ side: "top", at }),
    /no model in Holes yet.*open_part/,
  );
  assert.throws(
    () => tools({ ...deps, tab: "library" }).add_holes.execute({ side: "top", at }),
    /on the Holes tab.*app\.holes/,
  );
  assert.throws(
    () => tools({ ...deps, mounted: () => null }).add_holes.execute({ side: "top", at }),
    /on the Holes tab/,
  );
  assert.throws(() => add_holes.execute({ at }), /"side" is required/);
  assert.throws(() => add_holes.execute({ side: "inside", at }), /"side" is one of top, bottom, front/);
  assert.throws(() => add_holes.execute({ side: "top" }), /"at" has to be a list of 1 to 100 spots/);
  assert.throws(() => add_holes.execute({ side: "top", at: [] }), /"at" has to be a list/);
  assert.throws(
    () => add_holes.execute({ side: "top", at: Array.from({ length: 101 }, () => ({ x: 0, y: 0 })) }),
    /1 to 100 spots/,
  );
  assert.throws(
    () =>
      add_holes.execute({
        side: "front",
        at: [
          { x: 0, z: 1 },
          { x: 0, y: 2 },
        ],
      }),
    /Spot 2 of "at" needs x and z.*runs along y/,
  );
  assert.throws(
    () => add_holes.execute({ side: "top", at: [{ x: 0, y: NaN }] }),
    /Spot 1 of "at" needs x and y/,
  );
  assert.throws(() => add_holes.execute({ side: "top", at: [{ x: "0", y: 0 }] }), /Spot 1/);
  assert.throws(() => add_holes.execute({ side: "top", at: [[0, 0]] }), /Spot 1/);
  assert.equal(requests.length, 0, "nothing reached the tab");
});

test("add_holes passes on the Holes tab's refusal", () => {
  const bridge = createTabBridge();
  bridge.set({
    tab: "holes",
    preview: () => ({ status: "rendering", error: null }),
    drill: () => {
      throw new Error("The model isn't rendered yet.");
    },
  });
  const { deps } = holesDeps({ mounted: bridge.get });
  assert.throws(
    () => tools(deps).add_holes.execute({ side: "top", at: [{ x: 0, y: 0 }] }),
    /isn't rendered yet/,
  );
});

// --- attach_part -----------------------------------------------------------------

function benchDeps(overrides = {}) {
  const attached = [];
  const bridge = createTabBridge();
  bridge.set({
    tab: "bench",
    preview: () => ({ status: "done", error: null }),
    openSlots: () => [
      { parentId: "root", slotName: "mount_0_0", on: "Plate" },
      { parentId: "c900", slotName: "bot", on: "cube.stl" },
    ],
    attach: (request) => {
      attached.push(request);
      return "c950";
    },
  });
  const one = { ...sampleAssembly(), nodes: sampleAssembly().nodes.slice(0, 1) };
  const sample = sampleDeps({
    tab: "bench",
    mounted: bridge.get,
    benchSession: () => ({ assembly: one, importedParts: new Map() }),
    ...overrides,
  });
  return { ...sample, attached };
}

test("attach_part attaches a part to an open slot, with checked parameters and joint", () => {
  const { deps, attached } = benchDeps();
  const { attach_part } = tools(deps);
  assert.deepEqual(
    attach_part.execute({
      partId: "gridfinity/bin",
      slotName: "mount_0_0",
      params: { gx: 2 },
      joint: "bolted",
    }),
    { attached: "Bin", nodeId: "c950", parentId: "root", slotName: "mount_0_0", joint: "bolted" },
  );
  attach_part.execute({ partId: "opengrid/board", parentId: "c900", slotName: "bot" });
  assert.deepEqual(
    attached.map(({ part, ...rest }) => ({ partId: part.id, ...rest })),
    [
      {
        partId: "gridfinity/bin",
        parentId: "root",
        slotName: "mount_0_0",
        params: { gx: 2 },
        joint: "bolted",
      },
      { partId: "opengrid/board", parentId: "c900", slotName: "bot", params: {}, joint: "fused" },
    ],
  );
});

test("attach_part says what is wrong: the tab, the part, the slot, the joint, room on the bench", () => {
  const { deps, attached } = benchDeps();
  const { attach_part } = tools(deps);
  const attach = (input) => () =>
    attach_part.execute({ partId: "gridfinity/bin", slotName: "mount_0_0", ...input });
  assert.throws(
    attach({ slotName: "mount_9_9" }),
    /mount_9_9 on root isn't an open slot\. Open ones: mount_0_0 on root, bot on c900\./,
  );
  assert.throws(attach({ parentId: "c900" }), /mount_0_0 on c900 isn't an open slot/);
  assert.throws(attach({ joint: "glued" }), /"joint" is one of fused, bolted/);
  assert.throws(attach({ params: { gx: 99 } }), /"gx" is at most 8/);
  assert.throws(attach({ partId: "bitbeam/pin" }), /There is no part "bitbeam\/pin"/);
  assert.throws(attach({ slotName: undefined }), /"slotName" is required/);
  assert.deepEqual(attached, []);

  // Not on the Bench, or nothing there yet, or no room left.
  const elsewhere = tools(sampleDeps({ tab: "library" }).deps).attach_part;
  assert.throws(() => elsewhere.execute({ partId: "gridfinity/bin", slotName: "x" }), /go there first/);
  const empty = tools(benchDeps({ benchSession: () => ({ assembly: null, importedParts: new Map() }) }).deps);
  assert.throws(
    () => empty.attach_part.execute({ partId: "gridfinity/bin", slotName: "x" }),
    /There is no bench yet/,
  );
  const full = {
    ...sampleAssembly(),
    nodes: [...sampleAssembly().nodes, { ...sampleAssembly().nodes[0], id: "c3" }],
  };
  const crowded = tools(
    benchDeps({ benchSession: () => ({ assembly: full, importedParts: new Map() }) }).deps,
  );
  assert.throws(
    () => crowded.attach_part.execute({ partId: "gridfinity/bin", slotName: "mount_0_0" }),
    /The bench has 3 parts attached, the most it takes/,
  );
});

test("attach_part waits for slots to be measured, and passes on the Bench's refusal", () => {
  const bridge = createTabBridge();
  bridge.set({
    tab: "bench",
    preview: () => ({ status: "rendering", error: null }),
    openSlots: () => [],
    attach: () => assert.fail("attached"),
  });
  const { deps } = benchDeps({ mounted: bridge.get });
  assert.throws(
    () => tools(deps).attach_part.execute({ partId: "gridfinity/bin", slotName: "mount_0_0" }),
    /There are no open slots yet: they are measured when the bench renders/,
  );
  bridge.set({
    tab: "bench",
    preview: () => ({ status: "done", error: null }),
    openSlots: () => [{ parentId: "root", slotName: "mount_0_0", on: "Plate" }],
    attach: () => {
      throw new Error("A screwed joint needs a screw pattern on one side.");
    },
  });
  assert.throws(
    () =>
      tools(deps).attach_part.execute({ partId: "gridfinity/bin", slotName: "mount_0_0", joint: "screwed" }),
    /A screwed joint needs a screw pattern/,
  );
});

test("load_bench takes get_app_state's config back, putting the meshes' bytes back in", () => {
  const { deps, calls, imported } = sampleDeps({
    benchSession: () => ({ assembly: sampleAssembly(), importedParts: new Map([[imported.id, imported]]) }),
  });
  const { get_app_state, load_bench } = tools(deps);
  const config = get_app_state.execute({}).bench;
  config.root.params.w = 60;
  assert.deepEqual(load_bench.execute({ config }), { loaded: true, parts: 3 });
  const [{ load }] = calls;
  assert.equal(load.root.params.w, 60);
  assert.notEqual(load.imports[0].stl, "(left out)");
  // What load_bench passes on is a document the app's own loader takes.
  const { assembly, importedParts } = hydrateBenchConfig(load, catalogue);
  assert.equal(assembly.root.params.w, 60);
  assert.equal(importedParts.size, 1);
  // The agent's object is copied, not passed on.
  assert.equal(config.imports[0].stl, "(left out)");
});

test("load_bench rejects what Import bench file… would, before anything changes", () => {
  const { deps, calls } = sampleDeps();
  const { load_bench } = tools(deps);
  const doc = () => ({
    format: "connector-foundry/bench",
    version: 1,
    root: { partId: "basics/plate", params: {} },
    nodes: [],
  });
  assert.throws(() => load_bench.execute({}), /"config" has to be a bench config object/);
  assert.throws(() => load_bench.execute({ config: { format: "other" } }), /isn't a Connector Foundry bench/);
  const infinite = doc();
  infinite.nodes.push({
    id: "a",
    parentId: "root",
    partId: "basics/plate",
    slotName: "mount",
    overlap: Infinity,
  });
  assert.throws(() => load_bench.execute({ config: infinite }), /non-numeric offset/);
  const meshless = doc();
  meshless.imports = [{ id: "imported:1", name: "gone.stl", anchors: [], stl: "(left out)" }];
  assert.throws(() => load_bench.execute({ config: meshless }), /"gone\.stl" isn't on the bench now/);
  assert.throws(
    () => tools(sampleDeps({ catalogueById: null }).deps).load_bench.execute({ config: doc() }),
    /still loading/,
  );
  assert.deepEqual(calls, []);
  assert.deepEqual(load_bench.execute({ config: doc() }), { loaded: true, parts: 1 });
});
