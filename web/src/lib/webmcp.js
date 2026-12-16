// WebMCP (https://webmachinelearning.github.io/webmcp/, a W3C Community
// Group draft): a page hands the browser's AI agent tools to call — a name,
// a description, a JSON Schema for the input and a function each. These
// are the app's. No React here, so the unit tests can drive all of it; the
// app registers them through hooks/useWebMcp.js.
//
// The tools are built on what is already there rather than beside it.
// list_commands and run_command are the command palette (commands.js):
// whatever a person can do from Mod+K right now, an agent can, and a
// command added for the palette needs nothing more to reach agents.
// The rest cover what the palette has no rows for: the catalogue with its
// parameters, a part opened with parameters of the agent's, a part
// attached to a slot in one call (the palette's attach ends in a picker
// for a person), holes drilled by a side of the model and coordinates (a
// person clicks the face, which an agent can neither see nor point at),
// the state of each tab with how its preview render went, and a bench
// config loaded as a whole (benchConfig.js's format, so the agent edits
// the same document "Download bench file" saves).
//
// What only the mounted tab knows — its render's status, the Bench's open
// slots and attach, the Holes tab's model as a mesh to drill into — it
// hands over through tabBridge while mounted (hooks/useWebMcp.js's
// useWebMcpTab()), as it hands the palette its commands.
//
// Everything an agent sends is untrusted, like a shared .bench.json: an
// agent acts on pages and prompts that anyone can write. Inputs are checked
// here (shapes, names, finite numbers) and then go through the same gates
// the app's own files do (isParamSet(), checkBenchConfig()). Nothing here
// is more than a person could do with the same tab open, and every change
// to a bench is an undo step.
//
// Three versions of the API are in the wild. The draft, as of December
// 2026, registers on window.toolManager: registerTool(tool, { signal }),
// the tool's description, schemas and annotations together under
// naturalLanguageProperties (an output schema is required there), and a
// result of any JSON-ready value; document.modelContext is the agent's
// side of it (getTools(), executeTool()). Chrome 150 to 159 has the draft
// before that: registerTool on document.modelContext itself, the tool's
// description and schemas beside its name. Chrome's early preview
// (146–149) had navigator.modelContext, unregistered with
// unregisterTool(name) or the handle registerTool returned, and took MCP's
// result shape ({ content: [{ type: "text", text }] }). The desktop app
// has a fourth taker, shaped like the preview: its preload's modelContext
// (desktop/preload.cjs), through which the same tools reach coding agents
// over MCP (desktop/mcp.cjs). getModelContexts() finds each there is, and
// registerTools() speaks to each in its own terms. browserApi() names the
// browser's, for Settings to say whether an agent can reach the page.
//
// Only the desktop app's agents can export without a person: a browser's
// download asks the user, and an agent there has nowhere to save but the
// page. Through the desktop bridge, run_command on a Download command
// gives the command a save function of its own in downloadBlob()'s place
// (captureDownload()) and hands the file it gets to the main process,
// which saves it to the folder or file the agent named in `saveTo`, or to
// the export folder Settings shows — no Save dialog — and the result says
// where it went. Only that command's file: a download the user starts
// while the agent's export renders keeps its own Save dialog.

import { JOINTS, MAX_ATTACHED } from "./assembly.js";
import { checkBenchConfig, isParamSet, serializeBenchConfig } from "./benchConfig.js";
import { matchesSearch } from "./catalogueUtils.js";
import { SECTION_ORDER } from "./commandCatalog.js";
import { browseSections, rankCommands } from "./commands.js";
import { desktopBridge } from "./desktopBridge.js";
import { captureDownload } from "./download.js";
import {
  DRILL_MAX_HOLES,
  drillSpec,
  holeTypeLabel,
  SIDE_NAMES,
  sideAxes,
  sideOf,
  sizeFields,
} from "./holesDrill.js";
import { hasDirection } from "./screwHoles.js";
import { getPreset, specMatchesPreset } from "./screwPresets.js";

/** @typedef {import("./commands.js").Command} Command */
/** @typedef {import("./commands.js").CommandPage} CommandPage */
/** @typedef {import("./commands.js").CommandRegistry} CommandRegistry */

/**
 * @typedef {object} ModelContextLike
 * @property {(tool: object, options?: { signal?: AbortSignal }) => any} registerTool
 * @property {(name: string) => void} [unregisterTool] the early preview's
 * @property {(promise: Promise<unknown>) => void} [waitForToolsUntil] the draft's toolManager's
 */
/**
 * @typedef {object} FoundModelContext
 * @property {ModelContextLike} context
 * @property {boolean} mcp the preview's terms (navigator.modelContext, the desktop bridge): MCP-shaped
 *   results, no signal — a handle or unregisterTool() to unregister with
 * @property {boolean} [nested] the draft's window.toolManager: what describes the tool goes under
 *   naturalLanguageProperties
 * @property {boolean} [desktop] the desktop app's bridge, whose calls can save files (ToolHost)
 */
/**
 * What the desktop bridge hands a tool call beside its input.
 * @typedef {object} ToolHost
 * @property {(bytes: ArrayBuffer, filename: string) => Promise<string>} [saveFile] saves an export
 *   where the agent's call asked, with no dialog; resolves with the path, throws a message
 */
/**
 * @typedef {object} AppTool
 * @property {string} name
 * @property {string} title
 * @property {string} description
 * @property {object} inputSchema
 * @property {object} outputSchema what a result looks like (resultSchema()); the draft requires one, and
 *   an agent may refuse a result that doesn't fit it
 * @property {{ readOnlyHint?: boolean, untrustedContentHint?: boolean, consequentialHint?: boolean }} annotations
 *   WebMCP's
 * @property {{ destructiveHint?: boolean, idempotentHint?: boolean }} [mcpHints] MCP's hints for a tool
 *   that changes something, which WebMCP has no words for; they go to the desktop app's agents only.
 *   Left out, MCP reads a tool as one that may destroy something
 * @property {Record<string, object>} [desktopInput] input properties only the desktop app's agents get
 *   (the main process reads them, desktop/mcp.cjs)
 * @property {(input: Record<string, unknown>, host: ToolHost) => any} execute returns the result, throws a
 *   message for the agent
 */
/**
 * What the tools read and do, from App (hooks/useWebMcp.js reads the
 * latest each call).
 * @typedef {object} AppToolDeps
 * @property {CommandRegistry} registry
 * @property {any[] | null} parts the catalogue, null while it loads
 * @property {Map<string, any> | null} catalogueById
 * @property {string} tab "library", "bench" or "holes"
 * @property {() => { part: any, params: Record<string, any> } | null} librarySelection
 * @property {() => { assembly: any, importedParts: Map<string, any> }} benchSession
 * @property {() => { doc: any }} holesSession
 * @property {() => number} renders how many renders are running
 * @property {(part: any, params: Record<string, any>, target: "library" | "bench" | "holes") => boolean | Promise<boolean>} openPart
 *   false when the user chose to keep what was there
 * @property {(doc: any) => void} loadBench throws, with a message for the user, when it can't
 * @property {() => MountedTab | null} mounted what the tab on screen hands over (tabBridge)
 */
/**
 * An open slot on the Bench, as the attach markers show it.
 * @typedef {object} OpenSlot
 * @property {string} parentId the node it is on ("root", or an attached part's id in the bench config)
 * @property {string} slotName
 * @property {string} on that node's part name
 */
/**
 * @typedef {object} AttachRequest
 * @property {string} parentId
 * @property {string} slotName
 * @property {any} part a catalogue entry
 * @property {Record<string, any>} params over what the part starts with on that slot
 * @property {string} joint one of assembly.js's JOINTS
 */
/**
 * What the mounted tab hands the tools (useWebMcpTab()).
 * @typedef {object} MountedTab
 * @property {"library" | "bench" | "holes"} tab
 * @property {() => { status: string, error: string | null }} preview its preview render, as
 *   useRender reports it: "idle", "rendering" (a render scheduled or running), "done", "error"
 * @property {() => OpenSlot[]} [openSlots] the Bench's: where a part can go now, once the
 *   parts' renders have measured their slots
 * @property {(request: AttachRequest) => string} [attach] the Bench's: attaches as the attach
 *   picker does, an undo step; returns the new node's id, throws a message for the agent
 * @property {() => { min: number[], max: number[] } | null} [bounds] the Holes tab's: its model's
 *   box in the model's coordinates, null until the model has rendered
 * @property {(request: DrillRequest) => import("./holesDrill.js").DrillResult} [drill] the Holes
 *   tab's: drills into its model as clicks on a face do (holesDrill.js's drillHoles()), one undo
 *   step, and selects the new holes; throws a message for the agent
 */
/**
 * Holes for the Holes tab to drill (holesDrill.js's drillHoles() takes the same).
 * @typedef {object} DrillRequest
 * @property {string} side one of holesDrill.js's SIDE_NAMES
 * @property {number[][]} spots [x, y, z] each, the one through the side ignored
 * @property {any} spec
 * @property {string | null} presetId
 */

// The longest a text input may be: a command id, a query, a part id.
const TEXT_MAX = 200;
// How deep a list of choices nests: Attach a part… → a slot → a part.
const WITHIN_MAX = 8;
const LIST_LIMIT = 100;
const PART_LIMIT = 50;
const TABS = ["library", "bench", "holes"];
// How many open slots an error message names before "…".
const SLOTS_SHOWN = 12;
// How many of the Holes tab's holes get_app_state lists: a pattern or two
// in full, and never a page of them.
const HOLES_SHOWN = 200;
// More sizes than any hole type has: a "size" longer than this is not one.
const SIZE_MAX = 20;
// The command id a hole type goes by in list_commands, which is where an
// agent finds one: add_holes takes the id with or without it.
const PRESET_COMMAND = "holes.preset:";
// How long run_command waits for a Download command's file: most render
// first, a big bench for a minute or more. Under desktop/mcp.cjs's two
// minutes for the whole call, so the agent hears why rather than a timeout.
const DOWNLOAD_WAIT_MS = 100_000;
// The palette actions that save a file: Download STL/.scad/config, Export settings….
const DOWNLOAD_ACTIONS = new Set(["Download", "Export"]);

/**
 * Where the mounted tab hands over what only it knows. The latest set
 * wins, and an older unset leaves a newer one alone — StrictMode's
 * mount-unmount-mount, or a tab switch whose new tab mounts before the old
 * one's cleanup runs — as commands.js's drop target does.
 */
export function createTabBridge() {
  /** @type {{ token: object, tab: MountedTab } | null} */
  let current = null;
  return {
    /** @param {MountedTab} tab @returns {() => void} the unset */
    set(tab) {
      const token = {};
      current = { token, tab };
      return () => {
        if (current?.token === token) current = null;
      };
    },
    /** @returns {MountedTab | null} */
    get() {
      return current?.tab ?? null;
    },
  };
}

// The one the app uses; tests make their own.
export const tabBridge = createTabBridge();

/**
 * Where the page can register tools: the browser's WebMCP — the draft's
 * window.toolManager, else Chrome 150 to 159's document.modelContext, else
 * the preview's; none in most browsers, as of 2026, where Chrome has it
 * behind a flag or an origin trial — and, in the desktop app, its bridge
 * to coding agents. Empty in a browser without WebMCP. The newest the
 * browser has wins: one that has toolManager keeps document.modelContext
 * for the agent's side, with no registerTool on it.
 * @param {any} [doc]
 * @param {any} [nav]
 * @param {any} [desktop] the desktop app's window.foundryDesktop
 * @param {any} [win]
 * @returns {FoundModelContext[]}
 */
export function getModelContexts(
  doc = globalThis.document,
  nav = globalThis.navigator,
  desktop = desktopBridge(),
  win = globalThis.window,
) {
  /** @type {FoundModelContext[]} */
  const found = [];
  if (typeof win?.toolManager?.registerTool === "function")
    found.push({ context: win.toolManager, mcp: false, nested: true });
  else if (typeof doc?.modelContext?.registerTool === "function")
    found.push({ context: doc.modelContext, mcp: false });
  else if (typeof nav?.modelContext?.registerTool === "function")
    found.push({ context: nav.modelContext, mcp: true });
  if (typeof desktop?.modelContext?.registerTool === "function")
    found.push({ context: desktop.modelContext, mcp: true, desktop: true });
  return found;
}

/**
 * Whether this browser takes a page's tools, for Settings to say so: the
 * desktop app's bridge doesn't count, it has its own switch.
 * @param {any} [doc]
 * @param {any} [nav]
 * @param {any} [win]
 * @returns {boolean}
 */
export function hasBrowserWebMcp(
  doc = globalThis.document,
  nav = globalThis.navigator,
  win = globalThis.window,
) {
  return getModelContexts(doc, nav, null, win).length > 0;
}

/**
 * A tool's result as the API wants it: the draft's any JSON-ready value,
 * or MCP's — the value as text, and as it is beside that
 * (structuredContent), which a tool with an output schema owes an MCP
 * client.
 * @param {unknown} value
 * @param {boolean} mcp
 */
export function toolResult(value, mcp) {
  if (!mcp) return value;
  return {
    content: [{ type: "text", text: JSON.stringify(value) }],
    ...(isObject(value) ? { structuredContent: value } : {}),
  };
}

/**
 * A failure, as a result rather than a rejection: best practice is a
 * message the model can read and correct its input from, and a rejection
 * reaches some agents as a bare "error". MCP's shape has a flag for it.
 * @param {string} message
 * @param {boolean} mcp
 */
export function toolError(message, mcp) {
  return mcp ? { content: [{ type: "text", text: message }], isError: true } : { error: message };
}

/**
 * Registers `tools` until `signal` aborts. A tool the browser refuses (a
 * name already taken, a schema it can't read) is skipped with a warning:
 * the rest still work, and the app never depends on any of them.
 * @param {FoundModelContext} found
 * @param {AppTool[]} tools
 * @param {AbortSignal} signal
 * @param {{ onCall?: (name: string, ok: boolean) => void }} [options] `onCall` hears of each call an
 *   agent made and whether it worked, for Settings to show that one is at work
 * @returns {Promise<string[]>} the names the taker kept, once each has answered
 */
export function registerTools(
  { context, mcp, nested = false, desktop = false },
  tools,
  signal,
  options = {},
) {
  /** @type {Promise<string | null>[]} */
  const kept = [];
  for (const tool of tools) {
    if (signal.aborted) break;
    const described = {
      title: tool.title,
      description: tool.description,
      inputSchema: desktop ? withDesktopInput(tool) : tool.inputSchema,
      outputSchema: tool.outputSchema,
      // MCP's hints only where MCP is spoken: a browser's dictionary has no such members.
      annotations: desktop ? { ...tool.annotations, ...tool.mcpHints } : tool.annotations,
    };
    const execute = async (/** @type {unknown} */ input, /** @type {unknown} */ client) => {
      try {
        const value = await tool.execute(inputObject(input), desktop ? hostOf(client) : {});
        options.onCall?.(tool.name, true);
        return toolResult(value, mcp);
      } catch (err) {
        options.onCall?.(tool.name, false);
        return toolError(messageOf(err), mcp);
      }
    };
    const definition = nested
      ? { name: tool.name, naturalLanguageProperties: described, execute }
      : { name: tool.name, ...described, execute };
    const refused = (/** @type {unknown} */ err) => {
      // Aborted while the browser was still answering: the app left, nothing was refused.
      if (!signal.aborted) console.warn(`WebMCP: the browser refused the tool "${tool.name}"`, err);
      return null;
    };
    let handle;
    try {
      // Not the signal where it isn't taken: the desktop bridge can't
      // carry one across to its preload.
      handle = mcp ? context.registerTool(definition) : context.registerTool(definition, { signal });
    } catch (err) {
      refused(err);
      continue;
    }
    // The draft returns a promise (rejected for a name already taken),
    // and the abort signal unregisters; the others have to be told.
    kept.push(
      typeof handle?.then === "function"
        ? Promise.resolve(handle).then(() => tool.name, refused)
        : Promise.resolve(tool.name),
    );
    if (!mcp) continue;
    signal.addEventListener(
      "abort",
      () => {
        try {
          if (typeof handle?.unregister === "function") handle.unregister();
          else context.unregisterTool?.(tool.name);
        } catch {
          // Gone already (the page is being torn down): nothing to undo.
        }
      },
      { once: true },
    );
  }
  return Promise.all(kept).then((names) => names.filter((name) => name !== null));
}

/**
 * Tells the browser that the page's tools are still on their way: the
 * draft's toolManager.waitForToolsUntil(), so an agent that looks at the
 * page as it loads waits for the list rather than finding it empty.
 * start() as the page's script starts (main.jsx), release() once the tools
 * are registered and have a catalogue to answer from (hooks/useWebMcp.js);
 * the browser gives up waiting on its own after a while. Nothing where the
 * browser has no such thing.
 */
export function createToolsHold() {
  let release = () => {};
  return {
    /**
     * @param {any} [win]
     * @param {any} [doc] Chrome 159 has it on document.modelContext, behind a switch of its own
     */
    start(win = globalThis.window, doc = globalThis.document) {
      const holder = [win?.toolManager, doc?.modelContext].find(
        (taker) => typeof taker?.waitForToolsUntil === "function",
      );
      if (!holder) return;
      const ready = new Promise((resolve) => {
        release = () => resolve(undefined);
      });
      try {
        holder.waitForToolsUntil(ready);
      } catch {
        // Not allowed here (a frame without the "tools" permission): no tools, nothing to wait for.
      }
    },
    release() {
      release();
    },
  };
}

// The one the app uses; tests make their own.
export const toolsHold = createToolsHold();

/**
 * What Settings shows of agents at work (components/AgentSettings.jsx):
 * the tools each taker kept, and the calls made since the page loaded.
 * One for the page; a store rather than React state, since the tools are
 * registered once, outside any render.
 */
export function createAgentActivity() {
  /** @type {{ browserTools: string[], desktopTools: string[], calls: number, last: { name: string, ok: boolean, at: number } | null }} */
  let state = { browserTools: [], desktopTools: [], calls: 0, last: null };
  /** @type {Set<() => void>} */
  const listeners = new Set();
  const set = (/** @type {Partial<typeof state>} */ next) => {
    state = { ...state, ...next };
    for (const listener of listeners) listener();
  };
  return {
    get: () => state,
    /** @param {() => void} listener @returns {() => void} the unsubscribe */
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** @param {boolean} desktop @param {string[]} names */
    registered(desktop, names) {
      set(desktop ? { desktopTools: names } : { browserTools: names });
    },
    /** @param {string} name @param {boolean} ok */
    called(name, ok) {
      set({ calls: state.calls + 1, last: { name, ok, at: Date.now() } });
    },
  };
}

// The one the app uses; tests make their own.
export const agentActivity = createAgentActivity();

/**
 * A tool's output schema: its result's members, and the one a failed call
 * has instead (toolError()). Nothing is required and more is allowed — an
 * agent may refuse a result that doesn't fit, and the checking that counts
 * is on the way in.
 * @param {Record<string, object>} properties
 */
function resultSchema(properties) {
  return {
    type: "object",
    properties: {
      error: {
        type: "string",
        description: "Why the call did nothing, when it failed. Nothing else is set then.",
      },
      ...properties,
    },
  };
}

/**
 * A tool's input schema with the properties only the desktop app's agents get.
 * @param {AppTool} tool
 */
function withDesktopInput(tool) {
  if (!tool.desktopInput) return tool.inputSchema;
  const schema = /** @type {{ properties?: object }} */ (tool.inputSchema);
  return { ...schema, properties: { ...schema.properties, ...tool.desktopInput } };
}

/**
 * What the desktop bridge's preload handed over beside the input.
 * @param {unknown} client
 * @returns {ToolHost}
 */
function hostOf(client) {
  const saveFile = /** @type {any} */ (client)?.saveFile;
  return typeof saveFile === "function" ? { saveFile } : {};
}

/** @param {unknown} err */
function messageOf(err) {
  return err instanceof Error ? err.message : String(err);
}

/** @param {unknown} v */
function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** @param {unknown} input @returns {Record<string, unknown>} */
function inputObject(input) {
  if (input === undefined || input === null) return {};
  if (!isObject(input)) throw new Error("The input has to be an object.");
  return /** @type {Record<string, unknown>} */ (input);
}

/**
 * An optional text field, trimmed; throws when it is something else.
 * @param {Record<string, unknown>} input
 * @param {string} key
 * @returns {string | undefined}
 */
function optionalText(input, key) {
  const v = input[key];
  if (v === undefined || v === null) return undefined;
  if (typeof v !== "string" || v.length > TEXT_MAX) {
    throw new Error(`"${key}" has to be text of at most ${TEXT_MAX} characters.`);
  }
  return v.trim();
}

/** @param {Record<string, unknown>} input @param {string} key */
function requiredText(input, key) {
  const v = optionalText(input, key);
  if (!v) throw new Error(`"${key}" is required.`);
  return v;
}

/**
 * @param {Record<string, unknown>} input
 * @param {string} key
 * @param {number} fallback
 * @param {number} max
 */
function limitOf(input, key, fallback, max) {
  const v = input[key];
  if (v === undefined || v === null) return fallback;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1 || v > max) {
    throw new Error(`"${key}" has to be a whole number from 1 to ${max}.`);
  }
  return v;
}

/** @param {Record<string, unknown>} input @returns {string[]} */
function withinOf(input) {
  const v = input.within;
  if (v === undefined || v === null) return [];
  if (
    !Array.isArray(v) ||
    v.length > WITHIN_MAX ||
    !v.every((id) => typeof id === "string" && id.length > 0 && id.length <= TEXT_MAX)
  ) {
    throw new Error(`"within" has to be a list of at most ${WITHIN_MAX} command ids.`);
  }
  return v;
}

// --- The palette's lists ---------------------------------------------------
// The same walk the palette makes (components/CommandPalette.jsx): from the
// global list, each id in `within` names a command whose page is the next
// list. A page that searches the registry too (a part picker) finds the
// rest of the app's commands by id, as the palette does by query.

/** @param {CommandPage} page @returns {Command[]} */
function ownItems(page) {
  return /** @type {Command[]} */ (page.items().filter(Boolean));
}

/**
 * @param {CommandRegistry} registry
 * @param {CommandPage} page
 * @param {string} id
 */
function findOnPage(registry, page, id) {
  return (
    ownItems(page).find((c) => c.id === id) ??
    (page.searchCommands ? (registry.collect().find((c) => c.id === id) ?? null) : null)
  );
}

/**
 * @param {CommandRegistry} registry
 * @param {string[]} within
 * @returns {{ page: CommandPage, root: boolean }}
 */
function resolveList(registry, within) {
  /** @type {CommandPage} */
  let page = { id: "root", title: "Commands", items: () => registry.collect() };
  for (const [depth, id] of within.entries()) {
    const command = findOnPage(registry, page, id);
    const where = depth === 0 ? "" : ` in "${page.title}"`;
    if (!command) {
      throw new Error(`There is no command "${id}"${where} right now. list_commands shows what there is.`);
    }
    if (command.disabled)
      throw new Error(`"${command.title}" isn't available now${disabledReason(command)}.`);
    if (!command.page) throw new Error(`"${command.title}" doesn't open a list; run it with run_command.`);
    page = command.page();
  }
  return { page, root: within.length === 0 };
}

/** @param {Command} command */
function disabledReason(command) {
  return typeof command.disabled === "string" ? `: ${command.disabled}` : "";
}

/** @param {Command} command */
function runnableActions(command) {
  return (command.actions ?? []).filter((a) => typeof a.run === "function");
}

/**
 * A command as an agent sees it: what it is called and does, not how the
 * palette draws it (no icons, thumbnails or key hints). Null for one an
 * agent can't use — its only action is a file the user picks.
 * @param {Command} command
 */
function describeCommand(command) {
  const actions = runnableActions(command).map((a) => a.title);
  if (!actions.length && !command.page) return null;
  return {
    id: command.id,
    title: command.title,
    section: command.section,
    ...(command.subtitle ? { subtitle: command.subtitle } : {}),
    ...(command.badge ? { badge: command.badge } : {}),
    ...(command.checked ? { checked: true } : {}),
    ...(command.disabled ? { disabled: typeof command.disabled === "string" ? command.disabled : true } : {}),
    ...(command.page ? { opens: "a list of choices" } : {}),
    ...(actions.length ? { actions } : {}),
  };
}

// --- The catalogue -----------------------------------------------------------

/** @param {any} part */
function describePart(part) {
  return {
    id: part.id,
    name: part.name,
    system: part.system,
    confidence: part.confidence,
    ...(part.print_note ? { printNote: part.print_note } : {}),
    params: { ...(part.defaults ?? {}) },
    ...(part.options ? { options: part.options } : {}),
    ...(part.minimums ? { minimums: part.minimums } : {}),
    ...(part.maximums ? { maximums: part.maximums } : {}),
    ...(part.variants?.length
      ? { variants: part.variants.map((/** @type {any} */ v) => ({ name: v.name, params: v.params })) }
      : {}),
  };
}

/**
 * The parameters an agent gave a part, checked against what the catalogue
 * says about them: a value from a fixed list has to be on it, a number has
 * to be inside its floor and ceiling — what the Library's fields enforce.
 * A name the catalogue doesn't list passes with a note (a variant can set
 * one the defaults leave out); OpenSCAD ignores a parameter its module
 * doesn't take.
 * @param {any} part
 * @param {unknown} params
 * @returns {{ params: Record<string, any>, unknown: string[] }}
 */
function checkPartParams(part, params) {
  if (params === undefined || params === null) return { params: {}, unknown: [] };
  if (!isParamSet(params)) {
    throw new Error(
      '"params" has to map parameter names to text, true/false, finite numbers, or lists of those.',
    );
  }
  const set = /** @type {Record<string, any>} */ (params);
  const known = new Set(Object.keys(part.defaults ?? {}));
  for (const variant of part.variants ?? [])
    for (const key of Object.keys(variant.params ?? {})) known.add(key);
  for (const [key, value] of Object.entries(set)) {
    const options = part.options?.[key];
    if (Array.isArray(options) && !options.includes(value)) {
      throw new Error(`"${key}" is one of ${options.map((o) => JSON.stringify(o)).join(", ")}.`);
    }
    const min = part.minimums?.[key];
    if (typeof min === "number" && typeof value === "number" && value < min) {
      throw new Error(`"${key}" is at least ${min}.`);
    }
    const max = part.maximums?.[key];
    if (typeof max === "number" && typeof value === "number" && value > max) {
      throw new Error(`"${key}" is at most ${max}.`);
    }
  }
  return { params: set, unknown: Object.keys(set).filter((key) => !known.has(key)) };
}

/**
 * A note on parameters the catalogue doesn't list, for a tool's result.
 * @param {string[]} unknown
 */
function unknownNote(unknown) {
  if (!unknown.length) return {};
  return {
    note:
      `${unknown.map((k) => JSON.stringify(k)).join(", ")} isn't among the part's listed parameters; ` +
      "OpenSCAD ignores one its module doesn't take.",
  };
}

// --- State -------------------------------------------------------------------

/**
 * The bench as its config document, with each imported mesh's STL left
 * out: it is megabytes of base64 an agent can do nothing with.
 * load_bench puts it back from the bench, by id.
 * @param {AppToolDeps} deps
 */
function benchConfig(deps) {
  const { assembly, importedParts } = deps.benchSession();
  if (!assembly || !deps.catalogueById) return null;
  // When it was saved means nothing here: it is now.
  const { savedAt, ...doc } = serializeBenchConfig(
    assembly,
    new Map([...deps.catalogueById, ...importedParts]),
  );
  return { ...doc, imports: doc.imports.map((imp) => ({ ...imp, stl: "(left out)" })) };
}

/**
 * The Holes tab's document for an agent: the model, the type the next
 * holes get, and each hole with where it is — what add_holes needs to
 * aim by, and to see what it did. The model's box is the mounted tab's
 * (it is the rendered mesh's), so it is there only while Holes shows.
 * @param {any} doc
 * @param {MountedTab | null} own the Holes tab, while it is the one showing
 */
function holesState(doc, own) {
  if (!doc) return null;
  const { source } = doc;
  const bounds = own?.bounds?.() ?? null;
  return {
    model:
      source?.kind === "catalogue"
        ? { partId: source.partId, params: { ...(source.params ?? {}) } }
        : { imported: source?.name ?? "an imported model" },
    holes: doc.holes.length,
    ...(doc.name ? { name: doc.name } : {}),
    ...(doc.nextSpec
      ? { newHoles: describeHoleType({ spec: doc.nextSpec, presetId: doc.nextPresetId }) }
      : {}),
    placed: doc.holes.slice(0, HOLES_SHOWN).map(describeHole),
    ...(doc.holes.length > HOLES_SHOWN ? { morePlaced: doc.holes.length - HOLES_SHOWN } : {}),
    ...(bounds
      ? { bounds: Object.fromEntries(AXES.map((axis, i) => [axis, [mm(bounds.min[i]), mm(bounds.max[i])]])) }
      : {}),
  };
}

const AXES = ["x", "y", "z"];

// A coordinate for an agent: to a thousandth of a millimetre, no -0.
/** @param {number} n */
function mm(n) {
  return Math.round(n * 1000) / 1000 || 0;
}

/** @param {number[]} point */
function spotOf(point) {
  return Object.fromEntries(AXES.map((axis, i) => [axis, mm(point[i])]));
}

/**
 * A hole type as add_holes takes it: `type` while the spec still is its
 * preset (the id add_holes' "type" takes), and what the sidebar calls it.
 * One that is no preset any more (a cutout given its own width and depth)
 * comes with its sizes, by the names add_holes' "size" takes.
 * @param {{ spec: any, presetId?: string | null }} hole
 */
function describeHoleType(hole) {
  const preset = hole.presetId && specMatchesPreset(hole.spec, hole.presetId);
  return {
    ...(preset ? { type: hole.presetId } : {}),
    label: holeTypeLabel(hole),
    ...(preset
      ? {}
      : { size: Object.fromEntries(sizeFields(hole.spec).map((key) => [key, hole.spec[key]])) }),
  };
}

/**
 * add_holes' sizes, checked for shape: names to finite numbers. Which
 * names the type has, and which numbers it can be, is drillSpec()'s to say.
 * @param {unknown} size
 * @returns {Record<string, number> | undefined}
 */
function sizeOf(size) {
  if (size === undefined || size === null) return undefined;
  const entries = isObject(size) ? Object.entries(/** @type {object} */ (size)) : null;
  if (
    !entries ||
    entries.length > SIZE_MAX ||
    !entries.every(([key, v]) => key.length <= TEXT_MAX && typeof v === "number" && Number.isFinite(v))
  ) {
    throw new Error('"size" has to map a hole type\'s sizes to numbers of mm: { "width": 20, "depth": 2 }.');
  }
  return Object.fromEntries(entries);
}

/** @param {any} hole */
function describeHole(hole) {
  const side = sideOf(hole.normal);
  return {
    id: hole.id,
    ...describeHoleType(hole),
    // A hole clicked onto a slope has no side's name, only its direction.
    ...(side ? { side } : { normal: hole.normal.map(mm) }),
    at: spotOf(hole.point),
    ...(hasDirection(hole.spec) && hole.spec.spin ? { turn: hole.spec.spin } : {}),
  };
}

/**
 * add_holes' spots as points, each checked: the two coordinates across the
 * side have to be there and finite; the one through it is found on the
 * model, so one given is left unread.
 * @param {unknown} at
 * @param {string} side
 * @returns {number[][]}
 */
function spotsOf(at, side) {
  const { across, through } = sideAxes(side);
  const spots = isObject(at) ? [at] : at;
  if (!Array.isArray(spots) || spots.length < 1 || spots.length > DRILL_MAX_HOLES) {
    throw new Error(
      `"at" has to be a list of 1 to ${DRILL_MAX_HOLES} spots, each with ${across[0]} and ${across[1]} in mm.`,
    );
  }
  return spots.map((spot, i) => {
    const given = /** @type {Record<string, unknown>} */ (isObject(spot) ? spot : {});
    if (!across.every((axis) => typeof given[axis] === "number" && Number.isFinite(given[axis]))) {
      throw new Error(
        `Spot ${i + 1} of "at" needs ${across[0]} and ${across[1]} as numbers of mm: ` +
          `a hole in the ${side} runs along ${through}.`,
      );
    }
    return AXES.map((axis) => (across.includes(axis) ? /** @type {number} */ (given[axis]) : 0));
  });
}

/** A spot as the agent gave it, for a message: "x 10, y -5". */
function spotText(/** @type {number[]} */ point, /** @type {string} */ side) {
  return sideAxes(side)
    .across.map((axis) => `${axis} ${mm(point[AXES.indexOf(axis)])}`)
    .join(", ");
}

// --- The tools ---------------------------------------------------------------

/**
 * The app's tools. `get` returns the latest deps on each call, so a tool
 * always sees the tab and bench as they are when the agent calls it.
 * @param {() => AppToolDeps} get
 * @returns {AppTool[]}
 */
export function createAppTools(get) {
  /** @returns {Map<string, any>} */
  const catalogue = () => {
    const byId = get().catalogueById;
    if (!byId) throw new Error("The catalogue is still loading; try again in a moment.");
    return byId;
  };
  /** The catalogue part `input.partId` names. Hidden ones are only for joints (a Bitbeam pin). */
  const catalogPart = (/** @type {Record<string, unknown>} */ input) => {
    const partId = requiredText(input, "partId");
    const part = catalogue().get(partId);
    if (!part || part.hidden) throw new Error(`There is no part "${partId}". search_parts lists them.`);
    return part;
  };

  return [
    {
      name: "list_commands",
      title: "List commands",
      description:
        "Lists what can be done in Connector Foundry, a designer for 3D-printable connector parts, right now: " +
        "the commands its command palette (Cmd/Ctrl+K) offers. They follow the tab in use (Library, Bench, " +
        "Holes) and what is selected, so list again after a change. Without a query the everyday commands " +
        "are listed; parts, hole types, camera views and guides are found with a query. A command marked " +
        '"opens" leads to a list of choices (Grid step, Attach a part…): list those by passing its id in ' +
        '"within". Run a command with run_command.',
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              'Words to look for, as typed into the palette: "download stl", "m3", "gridfinity bin".',
          },
          within: {
            type: "array",
            items: { type: "string" },
            description: 'Ids of the commands whose lists to open, outermost first: ["bench.attach"].',
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: 300,
            description: `At most this many (${LIST_LIMIT}).`,
          },
        },
      },
      outputSchema: resultSchema({
        list: { type: "string", description: "The list's title." },
        note: { type: "string", description: "What the list says about itself." },
        error: { type: "string", description: "Why the call failed, or why the list has nothing to offer." },
        commands: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: 'What run_command and "within" take.' },
              title: { type: "string" },
              section: { type: "string" },
              subtitle: { type: "string" },
              badge: { type: "string" },
              checked: {
                type: "boolean",
                description: "The setting it toggles is on, or it is the choice in use.",
              },
              disabled: {
                type: ["string", "boolean"],
                description: "It can't run now: why, where the app says.",
              },
              opens: { type: "string", description: "It leads to a list of choices rather than running." },
              actions: {
                type: "array",
                items: { type: "string" },
                description: "Its actions' titles, the first the default.",
              },
            },
          },
        },
        more: { type: "integer", description: "How many more there are past the limit." },
      }),
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute(input) {
        const { registry } = get();
        const query = optionalText(input, "query") ?? "";
        const within = withinOf(input);
        const limit = limitOf(input, "limit", LIST_LIMIT, 300);
        const { page, root } = resolveList(registry, within);
        const own = ownItems(page);
        /** @type {Command[]} */
        let commands;
        if (query) {
          commands = rankCommands(own, query).map((r) => r.command);
          if (page.searchCommands) {
            const ownIds = new Set(own.map((c) => c.id));
            const more = registry.collect().filter((c) => !ownIds.has(c.id));
            commands.push(...rankCommands(more, query).map((r) => r.command));
          }
        } else {
          commands = browseSections(own, { sectionOrder: root ? SECTION_ORDER : [] }).flatMap((s) => s.items);
        }
        const rows = commands.map(describeCommand).filter((row) => row !== null);
        return {
          list: page.title,
          ...(page.note ? { note: page.note } : {}),
          ...(page.error ? { error: page.error } : {}),
          commands: rows.slice(0, limit),
          ...(rows.length > limit ? { more: rows.length - limit } : {}),
        };
      },
    },
    {
      name: "run_command",
      title: "Run a command",
      description:
        "Runs one of the commands list_commands lists, as pressing Enter on it in the command palette " +
        'would — or another of its actions, by title ("Copy link", "Open in Bench"). A command from a list ' +
        'of choices needs the same "within" it was listed with. Changes to a bench or holes can be undone ' +
        "by the user (Undo). The app updates once it has run: get_app_state shows the result.",
      inputSchema: {
        type: "object",
        properties: {
          id: { type: "string", description: "The command's id, from list_commands." },
          within: {
            type: "array",
            items: { type: "string" },
            description: "The ids of the lists it is on, as passed to list_commands.",
          },
          action: {
            type: "string",
            description: "Which of its actions, by title. The first one if left out.",
          },
        },
        required: ["id"],
      },
      desktopInput: {
        saveTo: {
          type: "string",
          description:
            "For a Download or Export command: where the file goes, with no Save dialog. An absolute path " +
            'to a folder (ending in "/", or one that exists), where the file keeps the name the app gives ' +
            "it, or to the file itself, which is replaced if it exists. Left out, the file goes to the " +
            "export folder in the app's Settings (Downloads unless the user changed it). The result says " +
            "where it went.",
        },
      },
      outputSchema: resultSchema({
        ran: { type: "string", description: "The command's title." },
        action: { type: "string", description: "Which of its actions ran." },
        saved: { type: "string", description: "Where the file it made was saved (the desktop app only)." },
      }),
      // Whatever the palette can: remove a part, reset a setting, and in
      // the desktop app replace the file "saveTo" names. MCP's defaults
      // (may destroy, not idempotent) say that already.
      annotations: {},
      execute(input, host) {
        const { registry } = get();
        const id = requiredText(input, "id");
        const within = withinOf(input);
        const actionTitle = optionalText(input, "action");
        const { page } = resolveList(registry, within);
        const command = findOnPage(registry, page, id);
        if (!command) {
          throw new Error(
            `There is no command "${id}" ${within.length ? `in "${page.title}"` : "on offer"} right now. ` +
              "list_commands shows what there is.",
          );
        }
        if (command.disabled) throw new Error(`"${command.title}" can't run now${disabledReason(command)}.`);
        const actions = runnableActions(command);
        if (!actionTitle && command.page) {
          throw new Error(
            `"${command.title}" opens a list of choices. List them with list_commands and within: ` +
              `${JSON.stringify([...within, id])}.`,
          );
        }
        const action = actionTitle
          ? actions.find((a) => a.title.toLowerCase() === actionTitle.toLowerCase())
          : command.actions?.[0];
        if (!action) {
          const titles = actions.map((a) => JSON.stringify(a.title)).join(", ");
          throw new Error(
            actionTitle
              ? `"${command.title}" has no action "${actionTitle}"${titles ? `; it has ${titles}` : ""}.`
              : `"${command.title}" has nothing to run.`,
          );
        }
        if (typeof action.run !== "function") {
          throw new Error(`"${command.title}" needs a file the user chooses; ask them to run it themselves.`);
        }
        // The desktop app's agent gets the file saved for it, and hears where.
        if (host?.saveFile && DOWNLOAD_ACTIONS.has(action.title)) {
          return saveDownload(action.run, host.saveFile).then((saved) => ({
            ran: command.title,
            action: action.title,
            saved,
          }));
        }
        action.run();
        return { ran: command.title, action: action.title };
      },
    },
    {
      name: "search_parts",
      title: "Search the parts catalogue",
      description:
        "Searches the catalogue of parts: connectors and accessories for Gridfinity, openGrid, Multiboard, " +
        "Skådis and other systems. Each part comes with its parameters and their defaults, the values a " +
        "parameter can take, and its named variants. Open one with open_part. Without a query, lists them all.",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: 'Words in the part\'s name, system or id: "gridfinity bin", "opengrid board".',
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: PART_LIMIT,
            description: `At most this many (${PART_LIMIT}).`,
          },
        },
      },
      outputSchema: resultSchema({
        parts: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: "What open_part and attach_part take." },
              name: { type: "string" },
              system: { type: "string" },
              confidence: {
                type: "string",
                description: "How closely it is checked against its system's own parts.",
              },
              printNote: { type: "string" },
              params: { type: "object", description: "Its parameters with their defaults." },
              options: { type: "object", description: "The values a parameter is limited to, by parameter." },
              minimums: { type: "object", description: "The least a number may be, by parameter." },
              maximums: { type: "object", description: "The most a number may be, by parameter." },
              variants: {
                type: "array",
                items: {
                  type: "object",
                  properties: { name: { type: "string" }, params: { type: "object" } },
                },
                description: "Named sets of parameters.",
              },
            },
          },
        },
        more: { type: "integer", description: "How many more matched past the limit." },
      }),
      annotations: { readOnlyHint: true },
      execute(input) {
        const parts = get().parts;
        if (!parts) throw new Error("The catalogue is still loading; try again in a moment.");
        const words = (optionalText(input, "query") ?? "").split(/\s+/).filter(Boolean);
        const limit = limitOf(input, "limit", PART_LIMIT, PART_LIMIT);
        // Parts the catalogue marks hidden are ones only joints use (a
        // Bitbeam pin); the user's own hidden systems are a tidier list,
        // not parts that are off limits, so they are found here.
        const found = parts.filter((p) => !p.hidden && words.every((w) => matchesSearch(p, w)));
        return {
          parts: found.slice(0, limit).map(describePart),
          ...(found.length > limit ? { more: found.length - limit } : {}),
        };
      },
    },
    {
      name: "open_part",
      title: "Open a part",
      description:
        "Opens a catalogue part with the given parameters: in the Library to preview and download it, on " +
        "the Bench as the base of a new assembly, or in Holes to drill holes into it. Parameters left out " +
        "keep their defaults (search_parts lists them). Replacing a bench or placed holes asks the user first.",
      inputSchema: {
        type: "object",
        properties: {
          partId: { type: "string", description: 'The part\'s id, from search_parts: "gridfinity/bin".' },
          params: {
            type: "object",
            description: 'Parameter values by name: { "gx": 2, "gy": 3 }.',
            additionalProperties: true,
          },
          target: { type: "string", enum: TABS, description: "Which tab to open it in (library)." },
        },
        required: ["partId"],
      },
      outputSchema: resultSchema({
        opened: {
          type: ["string", "boolean"],
          description: "The part's name, or false when the user kept what they had.",
        },
        tab: { type: "string", enum: TABS },
        reason: { type: "string", description: "Why it wasn't opened." },
        note: { type: "string", description: "Parameters given that the part doesn't list." },
      }),
      // Replaces what a tab shows, a bench or placed holes only once the
      // user agreed; the same call twice ends in the same place.
      annotations: {},
      mcpHints: { destructiveHint: false, idempotentHint: true },
      execute(input) {
        const deps = get();
        const part = catalogPart(input);
        const target = optionalText(input, "target") ?? "library";
        if (!TABS.includes(target)) throw new Error(`"target" is one of ${TABS.join(", ")}.`);
        const { params, unknown } = checkPartParams(part, input.params);
        const tab = /** @type {"library" | "bench" | "holes"} */ (target);
        // The answer waits on the user when there is a bench or holes to
        // replace (the app's own dialog, lib/confirm.js); the checks above
        // still throw at once.
        const answer = (/** @type {boolean} */ opened) =>
          opened
            ? { opened: part.name, tab, ...unknownNote(unknown) }
            : { opened: false, reason: "The user chose to keep what they had." };
        const opened = deps.openPart(part, params, tab);
        return opened instanceof Promise ? opened.then(answer) : answer(opened);
      },
    },
    {
      name: "attach_part",
      title: "Attach a part",
      description:
        "Attaches a catalogue part to an open slot on the Bench, as picking it in Attach a part… does: it " +
        "starts with the parameters it would get there (a grid part sized to the surface, a part turned " +
        "upright on a side face), and params given here go over those. get_app_state lists the open " +
        "slots once the bench has rendered. A bench takes at most " +
        `${MAX_ATTACHED} attached parts. The user can undo it.`,
      inputSchema: {
        type: "object",
        properties: {
          partId: { type: "string", description: 'The part\'s id, from search_parts: "basics/plate".' },
          parentId: {
            type: "string",
            description: 'The node the slot is on, from get_app_state\'s openSlots ("root" if left out).',
          },
          slotName: {
            type: "string",
            description: 'The slot, from get_app_state\'s openSlots: "mount_0_0".',
          },
          params: {
            type: "object",
            description: "Parameter values by name, over the ones it starts with.",
            additionalProperties: true,
          },
          joint: { type: "string", enum: JOINTS, description: "How it joins the part below (fused)." },
        },
        required: ["partId", "slotName"],
      },
      outputSchema: resultSchema({
        attached: { type: "string", description: "The part's name." },
        nodeId: {
          type: "string",
          description: "The new node's id, as the bench config and parentId name it.",
        },
        parentId: { type: "string" },
        slotName: { type: "string" },
        joint: { type: "string", enum: JOINTS },
        note: { type: "string", description: "Parameters given that the part doesn't list." },
      }),
      // Adds, and a second call adds a second part.
      annotations: {},
      mcpHints: { destructiveHint: false },
      execute(input) {
        const deps = get();
        const mounted = deps.mounted();
        if (mounted?.tab !== "bench" || !mounted.attach || !mounted.openSlots) {
          throw new Error(
            'Parts are attached on the Bench: go there first (run_command with id "app.bench").',
          );
        }
        const part = catalogPart(input);
        const parentId = optionalText(input, "parentId") || "root";
        const slotName = requiredText(input, "slotName");
        const joint = optionalText(input, "joint") || "fused";
        if (!JOINTS.includes(joint)) throw new Error(`"joint" is one of ${JOINTS.join(", ")}.`);
        const { params, unknown } = checkPartParams(part, input.params);
        const { assembly } = deps.benchSession();
        if (!assembly) throw new Error('There is no bench yet: start one with open_part and target "bench".');
        if (assembly.nodes.length >= MAX_ATTACHED) {
          throw new Error(
            `The bench has ${MAX_ATTACHED} parts attached, the most it takes. Remove one first.`,
          );
        }
        const open = mounted.openSlots();
        if (!open.some((s) => s.parentId === parentId && s.slotName === slotName)) {
          if (!open.length) {
            throw new Error(
              "There are no open slots yet: they are measured when the bench renders. Check " +
                "get_app_state's preview, then try again.",
            );
          }
          const names = open.slice(0, SLOTS_SHOWN).map((s) => `${s.slotName} on ${s.parentId}`);
          throw new Error(
            `${slotName} on ${parentId} isn't an open slot. Open ones: ${names.join(", ")}` +
              `${open.length > SLOTS_SHOWN ? ", …" : ""}.`,
          );
        }
        const nodeId = mounted.attach({ parentId, slotName, part, params, joint });
        return { attached: part.name, nodeId, parentId, slotName, joint, ...unknownNote(unknown) };
      },
    },
    {
      name: "add_holes",
      title: "Drill holes",
      description:
        'Drills holes into the model on the Holes tab (open_part with target "holes" puts one there), as ' +
        "clicking its faces does. A hole goes into one side of the model — top (+Z), bottom (-Z), front " +
        "(-Y), back (+Y), left (-X) or right (+X) — at a spot given by the two coordinates across that " +
        "side, in mm in the model's own coordinates: get_app_state's holes.bounds is the model's box, and " +
        "holes.placed lists the holes already there. It starts on the first surface that side shows at " +
        "the spot (inside an open bin, its floor). The holes are of the tab's type for new holes " +
        '(holes.newHoles) unless "type" names another, at that type\'s own sizes unless "size" sets some ' +
        '(a 2 mm deep pocket is the "shape-rect" type with a width, a height and a depth). A spot off the ' +
        "model, on a slope or a curve, or on " +
        "a hole already there takes no hole and is listed under skipped with the reason. The new holes end " +
        "up selected, so the Holes commands for a selection (list_commands) act on them, and the user can " +
        "undo the call in one step. The preview renders afterwards: check get_app_state's preview.",
      inputSchema: {
        type: "object",
        properties: {
          side: { type: "string", enum: SIDE_NAMES, description: "The side of the model the holes go into." },
          at: {
            type: "array",
            minItems: 1,
            maxItems: DRILL_MAX_HOLES,
            items: {
              type: "object",
              properties: { x: { type: "number" }, y: { type: "number" }, z: { type: "number" } },
            },
            description:
              "Where, one entry a hole: x and y for the top and bottom, x and z for the front and back, " +
              'y and z for the left and right: [{ "x": -10, "y": 0 }, { "x": 10, "y": 0 }].',
          },
          type: {
            type: "string",
            description:
              'A hole type\'s id, for these holes only: what follows "holes.preset:" in the id list_commands ' +
              'gives it (query "m3", "magnet", "skadis"): "m3-cap", "skadis-slot".',
          },
          turn: {
            type: "number",
            description:
              "For a hole with a direction (a slot, a rectangle, a thread): degrees it is turned on its " +
              "face, counter-clockwise seen from outside. At 0 it points up a side wall (+Z), and along +Y " +
              "on the top and bottom.",
          },
          size: {
            type: "object",
            additionalProperties: { type: "number" },
            description:
              "Sizes in mm for these holes, over the type's own, by its fields' names: a cutout's " +
              '("shape-rect", "shape-cylinder") width, height, cornerRadius or diameter, and depth (0 goes ' +
              'through): { "width": 20, "height": 12, "depth": 2 }. A rectangle\'s height runs the way it ' +
              "points. A name the type doesn't have is refused with the ones it has.",
          },
        },
        required: ["side", "at"],
      },
      outputSchema: resultSchema({
        drilled: { type: "integer", description: "How many holes were made." },
        type: { type: "string", description: "What the sidebar calls their type." },
        side: { type: "string", enum: SIDE_NAMES },
        holes: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string" },
              at: { type: "object", description: "Where it starts on the model: x, y and z in mm." },
            },
          },
        },
        skipped: {
          type: "array",
          items: {
            type: "object",
            properties: { at: { type: "string" }, reason: { type: "string" } },
          },
          description: "The spots that took no hole, and why.",
        },
      }),
      // Adds; a spot drilled already is skipped, so a repeat changes nothing.
      annotations: {},
      mcpHints: { destructiveHint: false, idempotentHint: true },
      execute(input) {
        const deps = get();
        const mounted = deps.mounted();
        const doc = deps.holesSession().doc;
        if (!doc) {
          throw new Error('There is no model in Holes yet: open one with open_part and target "holes".');
        }
        if (deps.tab !== "holes" || mounted?.tab !== "holes" || !mounted.drill) {
          throw new Error(
            'Holes are drilled on the Holes tab: go there first (run_command with id "app.holes").',
          );
        }
        const side = requiredText(input, "side");
        if (!SIDE_NAMES.includes(side)) throw new Error(`"side" is one of ${SIDE_NAMES.join(", ")}.`);
        const spots = spotsOf(input.at, side);
        const typed = optionalText(input, "type");
        const preset = typed
          ? getPreset(typed.startsWith(PRESET_COMMAND) ? typed.slice(PRESET_COMMAND.length) : typed)
          : null;
        if (typed && !preset) {
          throw new Error(
            `There is no hole type "${typed}". list_commands finds them by a query ("m3", "skadis"): ` +
              `a type's id is what follows "${PRESET_COMMAND}" in its command's.`,
          );
        }
        const turn = input.turn ?? undefined;
        if (turn !== undefined && !(typeof turn === "number" && Number.isFinite(turn))) {
          throw new Error('"turn" has to be a number of degrees.');
        }
        const { spec, presetId } = drillSpec(
          doc,
          preset,
          /** @type {number | undefined} */ (turn),
          sizeOf(input.size),
        );
        const { added, skipped } = mounted.drill({ side, spots, spec, presetId });
        const missed = skipped.map(({ index, reason }) => ({ at: spotText(spots[index], side), reason }));
        if (!added.length) {
          throw new Error(
            `No hole was drilled. At ${missed[0].at}: ${missed[0].reason}` +
              `${missed.length > 1 ? ` (${missed.length - 1} more spots took none either.)` : ""} ` +
              "get_app_state's holes.bounds is the model's box.",
          );
        }
        return {
          drilled: added.length,
          type: holeTypeLabel({ spec, presetId }),
          side,
          holes: added.map(({ id, point }) => ({ id, at: spotOf(point) })),
          ...(missed.length ? { skipped: missed } : {}),
        };
      },
    },
    {
      name: "get_app_state",
      title: "Read the app's state",
      description:
        "Says which tab is showing and what is on each: the Library's part and its parameters, the Bench's " +
        "assembly as a bench config (the document load_bench takes), and the Holes tab's model, the type " +
        "its new holes get (newHoles) and each hole with its side and position in mm (placed). Imported " +
        "meshes' STL data is left out. preview is how the showing tab's " +
        'render went: "rendering" until it lands, then "done", or "error" with the message — check it ' +
        "after a change, since a bad parameter or slot only shows there. On the Bench, openSlots lists " +
        "where attach_part can put a part. On Holes, holes.bounds is the model's box, each axis from its " +
        "least to its most, for add_holes to aim by.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      outputSchema: resultSchema({
        tab: { type: "string", enum: TABS },
        preview: {
          type: ["object", "null"],
          properties: {
            status: { type: "string", enum: ["idle", "rendering", "done", "error"] },
            error: { type: ["string", "null"] },
          },
          description: "The showing tab's render.",
        },
        library: {
          type: ["object", "null"],
          properties: { partId: { type: "string" }, name: { type: "string" }, params: { type: "object" } },
        },
        bench: { type: ["object", "null"], description: "The bench config, which load_bench takes back." },
        openSlots: {
          type: "array",
          items: {
            type: "object",
            properties: {
              parentId: { type: "string" },
              slotName: { type: "string" },
              on: { type: "string", description: "The name of the part the slot is on." },
            },
          },
          description: "Where attach_part can put a part (while the Bench shows).",
        },
        holes: {
          type: ["object", "null"],
          properties: {
            model: { type: "object" },
            holes: { type: "integer", description: "How many holes there are." },
            name: { type: "string" },
            newHoles: { type: "object", description: "The type the next holes get." },
            placed: {
              type: "array",
              items: { type: "object" },
              description: "Each hole: its type, side and position.",
            },
            morePlaced: { type: "integer" },
            bounds: { type: "object", description: "The model's box: x, y and z, each [least, most] in mm." },
          },
        },
        rendering: { type: "boolean", description: "A render is running somewhere in the app." },
      }),
      // Bench and part names are the user's, and a shared bench link
      // brings someone else's.
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute() {
        const deps = get();
        const selection = deps.librarySelection();
        // Only the showing tab's: right after a switch, the tab that is
        // leaving may not have handed over yet.
        const mounted = deps.mounted();
        const own = mounted?.tab === deps.tab ? mounted : null;
        return {
          tab: deps.tab,
          preview: own ? own.preview() : null,
          library: selection
            ? { partId: selection.part.id, name: selection.part.name, params: { ...selection.params } }
            : null,
          bench: benchConfig(deps),
          ...(own?.openSlots ? { openSlots: own.openSlots() } : {}),
          holes: holesState(deps.holesSession().doc, own?.tab === "holes" ? own : null),
          rendering: deps.renders() > 0,
        };
      },
    },
    {
      name: "load_bench",
      title: "Load a bench",
      description:
        "Replaces the Bench's assembly with a bench config and shows the Bench. Read the current one with " +
        "get_app_state, change it (a part's params, a joint, a rotation), and pass the whole document back. " +
        'An imported mesh may keep "stl": "(left out)" when it is on the bench now. To attach a part, use ' +
        "attach_part: which slots a part has depends on its rendered size. Joints: " +
        `${JOINTS.join(", ")}. The user can undo it.`,
      inputSchema: {
        type: "object",
        properties: {
          config: {
            type: "object",
            description:
              'A bench config: { "format": "connector-foundry/bench", "version": 1, "root", "nodes" }.',
            additionalProperties: true,
          },
        },
        required: ["config"],
      },
      outputSchema: resultSchema({
        loaded: { type: "boolean" },
        parts: { type: "integer", description: "How many parts the bench has now, its base included." },
      }),
      // Replaces the bench (an undo step); the same config twice is the same bench.
      annotations: {},
      mcpHints: { destructiveHint: true, idempotentHint: true },
      execute(input) {
        const deps = get();
        catalogue();
        if (!isObject(input.config)) throw new Error('"config" has to be a bench config object.');
        // Through JSON and back: whatever the agent's object was, what is
        // checked is plain data (no getters, no Infinity — that turns into
        // null, which the check rejects).
        const doc = JSON.parse(JSON.stringify(input.config));
        restoreMeshes(doc, deps);
        checkBenchConfig(doc);
        deps.loadBench(doc);
        return { loaded: true, parts: 1 + doc.nodes.length };
      },
    },
  ];
}

/**
 * Runs a Download command and saves the file it makes through the desktop
 * app, rather than letting downloadBlob() open a Save dialog.
 * @param {NonNullable<import("./commands.js").CommandAction["run"]>} run
 * @param {NonNullable<ToolHost["saveFile"]>} saveFile
 * @returns {Promise<string>} where it went
 */
async function saveDownload(run, saveFile) {
  const file = await captureDownload((save) => run(save), DOWNLOAD_WAIT_MS);
  return saveFile(await file.blob.arrayBuffer(), file.filename);
}

/**
 * Puts each imported mesh's STL back from the bench where the agent left it
 * out, by the id get_app_state gave it.
 * @param {any} doc
 * @param {AppToolDeps} deps
 */
function restoreMeshes(doc, deps) {
  if (!Array.isArray(doc?.imports) || !doc.imports.some((/** @type {any} */ imp) => isLeftOut(imp?.stl))) {
    return;
  }
  const { assembly, importedParts } = deps.benchSession();
  const current = assembly
    ? serializeBenchConfig(assembly, new Map([...(deps.catalogueById ?? []), ...importedParts]))
    : null;
  const stlById = new Map((current?.imports ?? []).map((imp) => [imp.id, imp.stl]));
  for (const imp of doc.imports) {
    if (!isObject(imp) || !isLeftOut(imp.stl)) continue;
    const stl = stlById.get(imp.id);
    if (stl === undefined) {
      throw new Error(
        `The imported mesh "${imp.name ?? imp.id}" isn't on the bench now, so its STL can't be left out.`,
      );
    }
    imp.stl = stl;
  }
}

/** @param {unknown} stl */
function isLeftOut(stl) {
  return stl === undefined || stl === null || stl === "(left out)";
}
