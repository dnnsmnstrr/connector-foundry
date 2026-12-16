// What the desktop window's page may ask of the main process: seven
// things, two of them for coding agents (mcp-server.cjs). The page stays
// sandboxed with no Node; this is the whole surface, exposed as
// window.foundryDesktop.
//
// `modelContext` is where the page registers its WebMCP tools
// (src/lib/webmcp.js), shaped like Chrome's early-preview
// navigator.modelContext: registerTool() returns a handle to unregister
// with, and a tool's result is MCP's ({ content, isError }). The tools'
// descriptions go to the main process, which lists them to agents; a call
// comes back here by id and runs the page's own execute(), with a
// saveFile() beside the input: an export the call made, saved where the
// agent asked (mcp.cjs decides where; the page only names the file).
//
// `mcp` is the Settings switch: whether the server is on, its address and
// token, a new token, and the folder agents' exports go to.
//
// `updates` is the updater (updates.cjs): its status, a check, the
// switches for automatic checks and interface updates, the restart (or
// reload) that installs a downloaded update, and the page's word that it
// started, which an interface update has to give in time to be kept.
//
// `slicer` opens a rendered model (.3mf or .stl) directly in the user's
// desktop slicer via a temporary file (slicer.cjs), skipping the Save
// dialog: in the one Settings names by its id, or the system's own. `list`
// is the installed slicers Settings offers.
//
// `solidcraft` inserts a rendered model (.3mf or .stl) into the design open
// in a running SolidCraft, through that app's control channel
// (solidcraft.cjs).
//
// `launchFiles` is a model or bench file the app was opened with
// (launch-files.cjs): take() hands over the one that is waiting, if any,
// and onFile() says when another has come in.
//
// `menu` is the menu bar's items that are the page's own commands
// (menu.cjs: Settings…, Export STL…, Find…, the tabs): take() hands over
// the ids of the one that was chosen, if any, and onCommand() says when
// one has been. setTab() tells it which tab the page shows, for View's tick.

const { contextBridge, ipcRenderer } = require("electron");

/** @type {Map<string, { name: string, title?: string, description: string, inputSchema: unknown, outputSchema?: unknown, annotations: unknown, execute: Function }>} */
const tools = new Map();

function publish() {
  ipcRenderer.send(
    "mcp:tools",
    [...tools.values()].map(({ name, title, description, inputSchema, outputSchema, annotations }) => ({
      name,
      title,
      description,
      inputSchema,
      outputSchema,
      annotations,
    })),
  );
}

ipcRenderer.on("mcp:call", async (_event, { id, name, input }) => {
  const tool = tools.get(name);
  let result;
  try {
    const saveFile = async (bytes, filename) => {
      const saved = await ipcRenderer.invoke("mcp:save", { id, bytes, filename });
      if (typeof saved?.path !== "string") throw new Error(saved?.error ?? "The file couldn't be saved.");
      return saved.path;
    };
    result = tool
      ? await tool.execute(input ?? {}, { saveFile })
      : { content: [{ type: "text", text: `There is no tool "${name}" now.` }], isError: true };
  } catch (err) {
    result = { content: [{ type: "text", text: String(err?.message ?? err) }], isError: true };
  }
  ipcRenderer.send("mcp:result", { id, result });
});

contextBridge.exposeInMainWorld("foundryDesktop", {
  modelContext: {
    registerTool(tool) {
      // Read now: the page's object arrives as a copy whose functions call
      // back into the page.
      const entry = {
        name: String(tool?.name ?? ""),
        title: typeof tool?.title === "string" ? tool.title : undefined,
        description: String(tool?.description ?? ""),
        inputSchema: tool?.inputSchema ?? { type: "object" },
        outputSchema: tool?.outputSchema ?? undefined,
        annotations: tool?.annotations ?? {},
        execute: tool?.execute,
      };
      if (!entry.name || typeof entry.execute !== "function")
        throw new Error("A tool needs a name and execute().");
      if (tools.has(entry.name)) throw new Error(`The tool "${entry.name}" is registered already.`);
      tools.set(entry.name, entry);
      publish();
      return {
        unregister() {
          if (tools.get(entry.name) !== entry) return;
          tools.delete(entry.name);
          publish();
        },
      };
    },
  },
  mcp: {
    status: () => ipcRenderer.invoke("mcp:status"),
    setEnabled: (on) => ipcRenderer.invoke("mcp:set-enabled", on === true),
    newToken: () => ipcRenderer.invoke("mcp:new-token"),
    chooseExportFolder: () => ipcRenderer.invoke("mcp:choose-export-folder"),
    /** Calls `listener` with the new status whenever it changes; returns the unsubscribe. */
    onStatus(listener) {
      const handler = (_event, status) => listener(status);
      ipcRenderer.on("mcp:status", handler);
      return () => ipcRenderer.removeListener("mcp:status", handler);
    },
  },
  updates: {
    status: () => ipcRenderer.invoke("updates:status"),
    check: () => ipcRenderer.invoke("updates:check"),
    install: () => ipcRenderer.invoke("updates:install"),
    setAutoCheck: (on) => ipcRenderer.invoke("updates:set-auto-check", on === true),
    setKeepUpdated: (on) => ipcRenderer.invoke("updates:set-keep-updated", on === true),
    loaded: () => ipcRenderer.send("updates:loaded"),
    /** Calls `listener` with the new status whenever it changes; returns the unsubscribe. */
    onStatus(listener) {
      const handler = (_event, status) => listener(status);
      ipcRenderer.on("updates:status", handler);
      return () => ipcRenderer.removeListener("updates:status", handler);
    },
  },
  slicer: {
    open: (bytes, filename, slicer) => ipcRenderer.invoke("slicer:open", { bytes, filename, slicer }),
    list: () => ipcRenderer.invoke("slicer:list"),
  },
  solidcraft: {
    send: (bytes, filename) => ipcRenderer.invoke("solidcraft:send", { bytes, filename }),
  },
  launchFiles: {
    take: () => ipcRenderer.invoke("launch:take"),
    /** Calls `listener` when a file has come in to take; returns the unsubscribe. */
    onFile(listener) {
      const handler = () => listener();
      ipcRenderer.on("launch:file", handler);
      return () => ipcRenderer.removeListener("launch:file", handler);
    },
  },
  menu: {
    take: () => ipcRenderer.invoke("menu:take"),
    // Calls `listener` when an item was chosen and waits to be taken; returns the unsubscribe.
    onCommand(listener) {
      const handler = () => listener();
      ipcRenderer.on("menu:command", handler);
      return () => ipcRenderer.removeListener("menu:command", handler);
    },
    setTab: (tab) => ipcRenderer.send("menu:tab", String(tab)),
  },
});
