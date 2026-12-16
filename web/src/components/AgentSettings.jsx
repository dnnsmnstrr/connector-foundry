import { useEffect, useState } from "react";
import { useAgentActivity } from "../hooks/useWebMcp.js";
import {
  AGENTS_GUIDE_URL,
  WEBMCP_FLAG_URL,
  devtoolsClaudeCommand,
  devtoolsJsonConfig,
  devtoolsPrompt,
} from "../lib/agentSetup.js";
import { SITE_URL } from "../lib/commandCatalog.js";
import { desktopBridge } from "../lib/desktopBridge.js";
import { hasBrowserWebMcp } from "../lib/webmcp.js";
import InfoTip from "./InfoTip.jsx";
import McpSettings from "./McpSettings.jsx";

// Settings > AI agents: the ways an AI agent can work the app, and whether
// each is open right now — the one place that says the app can be driven
// at all, which nothing on screen did before.
//
// In a browser: whether this browser hands the page's tools to its own AI
// agent (WebMCP, lib/webmcp.js), with the flag that turns it on in Chrome
// where it doesn't; and how a coding agent reaches the same tools, through
// Chrome DevTools for agents (lib/agentSetup.js writes the setup out).
// In the desktop app: its MCP server's switch and setup (McpSettings.jsx).
// Both end with what agents have done since the page loaded (the tools on
// offer and the last call, hooks/useWebMcp.js's useAgentActivity()), and
// the guide.

const COPIED_MS = 2000;

// "just now", "3 min ago": how long since an agent's last call, coarse
// on purpose — the line is read at a glance. A call newer than the clock
// the line was drawn with reads "just now" as well.
/** @param {number} at @param {number} now */
function ago(at, now) {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ago`;
}

export default function AgentSettings() {
  const desktop = Boolean(desktopBridge()?.mcp);
  const activity = useAgentActivity();
  // Which copy button just copied, or "failed".
  const [copied, setCopied] = useState(/** @type {string | null} */ (null));
  useEffect(() => {
    if (!copied) return undefined;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  // The time the activity line counts back from: kept in state, because a
  // render may not read the clock, and moved on twice a minute so "3 min
  // ago" stays true while Settings is open.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  /** @param {string} which @param {string} text */
  async function copy(which, text) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
    } catch {
      setCopied("failed");
    }
  }
  /** @param {string} which @param {string} label */
  const copyLabel = (which, label) => (copied === which ? "Copied" : label);

  const webMcp = hasBrowserWebMcp();
  const tools = desktop ? activity.desktopTools : activity.browserTools;
  const appUrl = `${SITE_URL}app/`;

  return (
    <>
      {!desktop && (
        <>
          <h4 className="settings-section has-info-tip">
            This browser's AI agent
            <InfoTip
              label="About this browser's AI agent"
              text="Where a browser has an AI agent that takes a page's tools (WebMCP), the app tells it what it can do: run any command, search the parts, open a part with parameters, attach parts on the Bench, drill holes and load a bench. You see what it does, and Undo reverses it. Nothing leaves the page: the tools run here."
            />
          </h4>
          <div className="settings-group settings-agents">
            {webMcp ? (
              <p className="settings-agents-status is-on" role="status">
                <strong>On.</strong>{" "}
                {tools.length
                  ? `This browser's agent has the app's ${tools.length} tools.`
                  : "This browser takes the app's tools."}{" "}
                Ask it for a part, a bench or holes.
              </p>
            ) : (
              <div>
                <p className="settings-agents-status" role="status">
                  <strong>Not in this browser.</strong> It doesn't hand a page's tools to an AI agent.
                </p>
                <p className="muted settings-help">
                  Chrome 150 and newer does once WebMCP is switched on: open the address below in Chrome,
                  choose Enabled and relaunch.
                </p>
                <div className="field settings-mcp">
                  <div className="settings-backup settings-mcp-folder">
                    <input
                      type="text"
                      readOnly
                      aria-label="Chrome's WebMCP switch"
                      value={WEBMCP_FLAG_URL}
                      onFocus={(e) => e.target.select()}
                    />
                    <button
                      type="button"
                      className="bench-modal-cancel"
                      onClick={() => copy("flag", WEBMCP_FLAG_URL)}
                    >
                      {copyLabel("flag", "Copy")}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          <h4 className="settings-section has-info-tip">
            Coding agents
            <InfoTip
              label="About coding agents"
              text="A coding agent like Claude Code, Codex or Cursor reaches the app in a browser through Chrome DevTools for agents, an MCP server from the Chrome team: it opens a Chrome of its own with WebMCP on, and lists and runs the app's tools there."
            />
          </h4>
          <div className="settings-group settings-agents">
            <div>
              <p className="muted settings-help">
                Add Chrome DevTools for agents to your coding agent, then ask it to open the app and use its
                tools.
              </p>
              <div className="settings-backup settings-agents-buttons">
                <button
                  type="button"
                  className="bench-modal-cancel"
                  onClick={() => copy("claude", devtoolsClaudeCommand())}
                >
                  {copyLabel("claude", "Copy Claude Code command")}
                </button>
                <button
                  type="button"
                  className="bench-modal-cancel"
                  onClick={() => copy("json", devtoolsJsonConfig())}
                >
                  {copyLabel("json", "Copy JSON config")}
                </button>
                <button
                  type="button"
                  className="bench-modal-cancel"
                  onClick={() => copy("prompt", devtoolsPrompt(appUrl))}
                >
                  {copyLabel("prompt", "Copy a first prompt")}
                </button>
              </div>
            </div>
            <p className="muted settings-help">
              The <a href={`${SITE_URL}#download`}>desktop app</a> needs none of that: it has an MCP server of
              its own, and saves an agent's exports where the agent says.
            </p>
          </div>
        </>
      )}

      {desktop && <McpSettings />}

      {copied === "failed" && (
        <p className="error-text settings-backup-error" role="alert">
          The app couldn't copy it.
        </p>
      )}

      <p className="muted settings-help settings-agents-activity" role="status">
        {activity.last
          ? `An agent's last call: ${activity.last.name}${activity.last.ok ? "" : " (refused)"}, ${ago(activity.last.at, now)}. ${activity.calls} since the app opened.`
          : tools.length
            ? "No agent has used the app since it opened."
            : null}{" "}
        <a href={AGENTS_GUIDE_URL} target="_blank" rel="noopener noreferrer">
          How agents use the app <span aria-hidden="true">↗</span>
        </a>
      </p>
    </>
  );
}
