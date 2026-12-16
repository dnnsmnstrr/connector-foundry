import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  agentActivity,
  createAppTools,
  getModelContexts,
  registerTools,
  tabBridge,
  toolsHold,
} from "../lib/webmcp.js";

/**
 * Offers the app's WebMCP tools (lib/webmcp.js) to the browser's AI agent
 * and, in the desktop app, to coding agents (desktop/mcp.cjs), while the
 * caller is mounted — App, once. Where there is neither, nothing happens.
 * The tools are registered once and read the latest `deps` through a ref
 * when called, so they see the tab and the bench as they are then, not as
 * they were at registration; re-registering on every render would fire
 * the browser's toolchange each keystroke.
 *
 * What each taker kept, and each call an agent makes, goes to
 * agentActivity for Settings to show (useAgentActivity()). The browser
 * was told at the page's start to wait for the tools (main.jsx,
 * toolsHold); it is let go once they are registered and the catalogue
 * they answer from has loaded.
 * @param {import("../lib/webmcp.js").AppToolDeps} deps
 */
export function useWebMcp(deps) {
  const depsRef = useRef(deps);
  depsRef.current = deps;
  useEffect(() => {
    const found = getModelContexts();
    if (!found.length) return undefined;
    const controller = new AbortController();
    const tools = createAppTools(() => depsRef.current);
    for (const context of found) {
      const desktop = Boolean(context.desktop);
      registerTools(context, tools, controller.signal, { onCall: agentActivity.called }).then((names) => {
        // StrictMode's first mount is gone by the time its tools answer.
        if (!controller.signal.aborted) agentActivity.registered(desktop, names);
      });
    }
    return () => {
      controller.abort();
      agentActivity.registered(false, []);
      agentActivity.registered(true, []);
    };
  }, []);
  const loaded = Boolean(deps.parts);
  useEffect(() => {
    if (loaded) toolsHold.release();
  }, [loaded]);
}

/**
 * The tools agents have now and the calls they made since the page loaded
 * (lib/webmcp.js's agentActivity), live.
 */
export function useAgentActivity() {
  return useSyncExternalStore(agentActivity.subscribe, agentActivity.get);
}

/**
 * What a tab hands the tools while it is mounted (lib/webmcp.js's
 * tabBridge): how its preview render went; on the Bench, its open slots
 * and attach; on Holes, its model's box and drill. The latest `tab` is
 * read when a tool asks, through a ref, so its closures are this render's;
 * it is cheap to pass on every render, since nothing is built until then.
 * Set whether or not the browser has WebMCP: one object is cheaper than
 * asking.
 * @param {import("../lib/webmcp.js").MountedTab} tab
 */
export function useWebMcpTab(tab) {
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const name = tab.tab;
  const bench = Boolean(tab.attach);
  const holes = Boolean(tab.drill);
  useEffect(
    () =>
      tabBridge.set({
        tab: name,
        preview: () => tabRef.current.preview(),
        ...(bench
          ? {
              openSlots: () => tabRef.current.openSlots?.() ?? [],
              attach: (request) => {
                if (!tabRef.current.attach) throw new Error("Parts are attached on the Bench.");
                return tabRef.current.attach(request);
              },
            }
          : {}),
        ...(holes
          ? {
              bounds: () => tabRef.current.bounds?.() ?? null,
              drill: (request) => {
                if (!tabRef.current.drill) throw new Error("Holes are drilled on the Holes tab.");
                return tabRef.current.drill(request);
              },
            }
          : {}),
      }),
    [name, bench, holes],
  );
}
