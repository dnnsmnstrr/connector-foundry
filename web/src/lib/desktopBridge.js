// The desktop app's window.foundryDesktop (desktop/preload.cjs): where the
// page registers its tools for coding agents (lib/webmcp.js), the
// Settings switch for the MCP server that serves them (desktop/mcp.cjs),
// the updater (desktop/updates.cjs, read through lib/desktopUpdates.js),
// the menu bar's commands (desktop/menu.cjs, read through
// lib/desktopMenu.js), the direct slicer hand-off (desktop/slicer.cjs) and
// the hand-off to a running SolidCraft (desktop/solidcraft.cjs).
// Absent in a browser.

/**
 * What the MCP server is doing, as the main process reports it.
 * @typedef {object} DesktopMcpStatus
 * @property {boolean} enabled the user's switch
 * @property {boolean} listening whether agents can connect now
 * @property {string} url the endpoint, http://127.0.0.1:<port>/mcp
 * @property {string | null} token the bearer token, made the first time it is turned on
 * @property {string} exportFolder where an agent's export goes when it names no place (Downloads by default)
 * @property {string | null} error why it isn't listening although it is on (the port taken)
 */
/**
 * @typedef {object} DesktopMcp
 * @property {() => Promise<DesktopMcpStatus | null>} status
 * @property {(on: boolean) => Promise<DesktopMcpStatus | null>} setEnabled
 * @property {() => Promise<DesktopMcpStatus | null>} newToken
 * @property {() => Promise<DesktopMcpStatus | null>} chooseExportFolder asks the user for a folder
 * @property {(listener: (status: DesktopMcpStatus) => void) => () => void} onStatus
 */
/**
 * What the updater is doing, as the main process reports it.
 * @typedef {object} DesktopUpdateStatus
 * @property {string} version the running app's
 * @property {boolean} autoCheck whether it checks on its own
 * @property {boolean} keepUpdated whether it takes interface updates
 * @property {string} web the version of the interface the window shows, the app's own or an interface update's
 * @property {"idle" | "checking" | "up-to-date" | "available" | "downloading" | "ready" | "installing" | "error"} state
 *   "available" is newer but not installable from here (`manual` says why); "ready" is downloaded
 * @property {string | null} latest the newest version the last check found
 * @property {number | null} progress 0–1 while downloading
 * @property {string | null} releaseUrl that version's release page
 * @property {number | null} checkedAt when the last check finished (ms since the epoch)
 * @property {string | null} error why the last check, download or install failed
 * @property {string | null} manual why this copy can't install updates itself
 * @property {string | null} justUpdated the version this launch was updated to, if it was
 * @property {boolean} reload "ready" is an interface update, which a reload loads
 * @property {boolean} shellNeeded the newest version's interface needs a newer app than this one
 */
/**
 * @typedef {object} DesktopUpdates
 * @property {() => Promise<DesktopUpdateStatus | null>} status
 * @property {() => Promise<DesktopUpdateStatus | null>} check checks, and downloads what it finds
 * @property {() => Promise<boolean>} install restarts the app to install a downloaded update
 * @property {(on: boolean) => Promise<DesktopUpdateStatus | null>} setAutoCheck
 * @property {(on: boolean) => Promise<DesktopUpdateStatus | null>} setKeepUpdated
 * @property {() => void} loaded tells the updater the page started, which an interface update must in time
 * @property {(listener: (status: DesktopUpdateStatus) => void) => () => void} onStatus
 */
/**
 * @typedef {object} DesktopSlicerResult
 * @property {boolean} ok
 * @property {string} [path]
 * @property {string} [slicer]
 * @property {string} [error]
 */
/**
 * @typedef {object} DesktopSlicer
 * @property {(bytes: ArrayBuffer | Uint8Array, filename: string) => Promise<DesktopSlicerResult>} open
 */
/**
 * @typedef {object} DesktopSolidCraftResult
 * @property {boolean} ok
 * @property {string} [path] the temporary file SolidCraft read
 * @property {string} [component] the name of the component SolidCraft made of it
 * @property {string} [error]
 */
/**
 * @typedef {object} DesktopSolidCraft
 * @property {(bytes: ArrayBuffer | Uint8Array, filename: string) => Promise<DesktopSolidCraftResult>} send
 */
/**
 * The menu bar's items that are the page's commands (desktop/menu.cjs, read through lib/desktopMenu.js).
 * @typedef {object} DesktopMenu
 * @property {() => Promise<string[] | null>} take the command ids of the item that was chosen, if one waits
 * @property {(listener: () => void) => () => void} onCommand says when an item was chosen; returns the unsubscribe
 * @property {(tab: string) => void} [setTab] which tab the page shows, for the View menu's tick
 */
/**
 * @typedef {object} DesktopBridge
 * @property {{ registerTool: (tool: object) => { unregister: () => void } }} modelContext
 * @property {DesktopMcp} mcp
 * @property {DesktopUpdates} updates
 * @property {DesktopMenu} [menu]
 * @property {DesktopSlicer} [slicer]
 * @property {DesktopSolidCraft} [solidcraft] absent in an app from before it could (an interface update on an older shell)
 */

/**
 * The bridge, or null outside the desktop app.
 * @returns {DesktopBridge | null}
 */
export function desktopBridge() {
  const bridge = /** @type {any} */ (globalThis).foundryDesktop;
  return bridge && typeof bridge === "object" ? bridge : null;
}

/**
 * Whether the desktop app's direct slicer hand-off is available.
 * @returns {boolean}
 */
export function hasDesktopSlicer() {
  return typeof desktopBridge()?.slicer?.open === "function";
}

/**
 * Writes `bytes` to a temporary file named `filename` (.3mf or .stl) and
 * opens it in the user's desktop slicer without a Save dialog.
 * @param {ArrayBuffer | Uint8Array} bytes
 * @param {string} filename
 * @returns {Promise<DesktopSlicerResult>}
 */
export async function openInDesktopSlicer(bytes, filename) {
  const open = desktopBridge()?.slicer?.open;
  if (typeof open !== "function") {
    throw new Error("Opening directly in a slicer is only available in the desktop app.");
  }
  const result = await open(bytes, filename);
  if (!result?.ok) {
    throw new Error(result?.error || "Couldn't open the model in a slicer.");
  }
  return result;
}

/**
 * Whether the desktop app can hand a model to a running SolidCraft.
 * @returns {boolean}
 */
export function hasDesktopSolidCraft() {
  return typeof desktopBridge()?.solidcraft?.send === "function";
}

/**
 * Writes `bytes` to a temporary file named `filename` (.3mf or .stl) and
 * has the running SolidCraft insert it into its active design.
 * @param {ArrayBuffer | Uint8Array} bytes
 * @param {string} filename
 * @returns {Promise<DesktopSolidCraftResult>}
 */
export async function sendToDesktopSolidCraft(bytes, filename) {
  const send = desktopBridge()?.solidcraft?.send;
  if (typeof send !== "function") {
    throw new Error("Sending to SolidCraft is only available in the desktop app.");
  }
  const result = await send(bytes, filename);
  if (!result?.ok) {
    throw new Error(result?.error || "Couldn't send the model to SolidCraft.");
  }
  return result;
}

/**
 * What to paste into Claude Code's terminal to add the server, user-wide:
 * the app is one per computer, not one per project.
 * @param {DesktopMcpStatus} status
 */
export function claudeCodeCommand(status) {
  return `claude mcp add --scope user --transport http connector-foundry ${status.url} --header "Authorization: Bearer ${status.token}"`;
}

/**
 * The same as an `mcpServers` entry, the JSON most agents' config files take.
 * @param {DesktopMcpStatus} status
 */
export function mcpJsonConfig(status) {
  return JSON.stringify(
    {
      mcpServers: {
        "connector-foundry": {
          type: "http",
          url: status.url,
          headers: { Authorization: `Bearer ${status.token}` },
        },
      },
    },
    null,
    2,
  );
}
