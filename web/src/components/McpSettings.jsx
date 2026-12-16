import { useEffect, useState } from "react";
import { useDesktopMcp } from "../hooks/useDesktopMcp.js";
import { MCP_CLIENTS, canSetUp, mcpSetup } from "../lib/agentSetup.js";
import InfoTip from "./InfoTip.jsx";
import { askConfirm } from "../lib/confirm.js";

// Settings > AI agents, the desktop app's part (AgentSettings.jsx has the
// rest): the switch for its MCP server (desktop/mcp.cjs), which lets a
// coding agent on this computer — Claude Code and the like — use the same
// tools an AI agent in a browser gets (lib/webmcp.js). Turned on, it shows
// where agents connect and the token they need, and the setup to copy in
// the terms of the agent picked (lib/agentSetup.js: a command for Claude
// Code or Gemini CLI, a piece of Codex's config, or the JSON most other
// agents' config files take), and the folder an agent's exports go to
// when it names none (they skip the Save dialog). The palette has the same
// (App.jsx's app.mcp* commands). Nothing in a browser.

const COPIED_MS = 2000;

/**
 * Copies `text` to the clipboard; resolves whether it could.
 * @param {string} text
 */
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function McpSettings() {
  const mcp = useDesktopMcp();
  // Which agent the setup below is written for.
  const [client, setClient] = useState(MCP_CLIENTS[0].id);
  // "copied" for a moment after the button did, or "failed".
  const [copied, setCopied] = useState(/** @type {"copied" | "failed" | null} */ (null));
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  if (!mcp) return null;
  const { status } = mcp;
  const chosen = MCP_CLIENTS.find((c) => c.id === client) ?? MCP_CLIENTS[0];
  const setup = mcpSetup(chosen.id, status);

  async function copySetup() {
    if (!setup) return;
    setCopied((await copy(setup)) ? "copied" : "failed");
  }

  async function replaceToken() {
    if (
      await askConfirm("Make a new token?", {
        detail: "Coding agents set up with the old one can't connect until they have the new one.",
        confirmLabel: "Make a new token",
      })
    )
      mcp.newToken();
  }

  return (
    <>
      <h4 className="settings-section has-info-tip">
        Coding agents
        <InfoTip
          label="About coding agents"
          text="Lets a coding agent on this computer, like Claude Code, Codex or Cursor, work in this window over MCP: find and attach parts, drill holes, load benches, run commands and export. You see what it does, and Undo reverses it. Only programs with the token can connect."
        />
      </h4>
      <div className="settings-group">
        <label className="field field-checkbox">
          <input
            type="checkbox"
            checked={status?.enabled ?? false}
            disabled={!status}
            onChange={(e) => mcp.setEnabled(e.target.checked)}
          />
          <span className="field-label">Let coding agents use the app (MCP)</span>
        </label>
      </div>
      {status?.enabled && canSetUp(status) && (
        <div className="settings-group settings-mcp">
          <label className="field">
            <span className="field-label">Address</span>
            <input type="text" readOnly value={status.url} onFocus={(e) => e.target.select()} />
          </label>
          <label className="field">
            <span className="field-label">Token</span>
            <input type="text" readOnly value={status.token} onFocus={(e) => e.target.select()} />
          </label>
          <div className="field">
            <label className="field-label" htmlFor="mcp-setup-client">
              Set up
            </label>
            <select
              id="mcp-setup-client"
              value={chosen.id}
              onChange={(e) => {
                setClient(e.target.value);
                setCopied(null);
              }}
            >
              {MCP_CLIENTS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <textarea
              className="settings-mcp-setup"
              readOnly
              rows={chosen.id === "json" ? 8 : 3}
              spellCheck={false}
              aria-label={`Setup for ${chosen.label}`}
              aria-describedby="mcp-setup-where"
              value={setup ?? ""}
              onFocus={(e) => e.target.select()}
            />
            <p className="muted settings-help" id="mcp-setup-where">
              {chosen.where}
            </p>
            <div className="settings-backup">
              <button type="button" className="bench-modal-cancel" onClick={copySetup}>
                {copied === "copied" ? "Copied" : "Copy"}
              </button>
              <button type="button" className="bench-modal-cancel" onClick={replaceToken}>
                New token…
              </button>
            </div>
          </div>
          <div className="field">
            <span className="field-label" id="mcp-export-folder">
              Agents' exports go to
            </span>
            <div className="settings-backup settings-mcp-folder">
              <input
                type="text"
                readOnly
                aria-labelledby="mcp-export-folder"
                value={status.exportFolder}
                onFocus={(e) => e.target.select()}
              />
              <button type="button" className="bench-modal-cancel" onClick={() => mcp.chooseExportFolder()}>
                Change…
              </button>
            </div>
          </div>
          {copied === "failed" && (
            <p className="error-text settings-backup-error" role="alert">
              The app couldn't copy it. Select the text above and copy it from there.
            </p>
          )}
        </div>
      )}
      {status?.error && (
        <p className="error-text settings-backup-error" role="alert">
          {status.error}
        </p>
      )}
    </>
  );
}
