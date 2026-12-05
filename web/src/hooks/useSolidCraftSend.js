import { useEffect, useRef, useState } from "react";
import { showCommandHud } from "../lib/commandHud.js";
import { hasDesktopSolidCraft, sendToDesktopSolidCraft } from "../lib/desktopBridge.js";
import { stlBodiesTo3mf } from "../lib/threeMfWrite.js";

const LABELS = {
  idle: "Send to SolidCraft",
  sending: "Sending to SolidCraft…",
  sent: "Sent to SolidCraft",
};

export const SOLIDCRAFT_SEND_TITLE =
  "Inserts the model (every body on the Bench, each a mesh body of its own) into the design open in the SolidCraft desktop app";

/**
 * State for a "Send to SolidCraft" button in the desktop app: `send(bodiesPromise, filename)`
 * packs the rendered STL bodies into a 3MF and has the running SolidCraft insert it
 * (desktop/solidcraft.cjs). A failure goes to `onError`.
 * @param {(message: string) => void} onError
 */
export function useSolidCraftSend(onError) {
  const [state, setState] = useState(/** @type {"idle" | "sending" | "sent"} */ ("idle"));
  const resetTimer = useRef(/** @type {ReturnType<typeof setTimeout> | null} */ (null));
  // SolidCraft can take a minute to answer for a large mesh: a send still
  // on its way when the tab unmounts must not set state or start a timer.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(resetTimer.current ?? undefined);
    };
  }, []);

  /**
   * @param {Promise<Array<{ name: string, stlBuffer: ArrayBuffer | Uint8Array }>> | Array<{ name: string, stlBuffer: ArrayBuffer | Uint8Array }>} bodiesPromise
   * @param {string} filename
   */
  function send(bodiesPromise, filename) {
    clearTimeout(resetTimer.current ?? undefined);
    setState("sending");
    Promise.resolve(bodiesPromise)
      .then((bodies) => {
        const bytes = stlBodiesTo3mf(bodies.map(({ name, stlBuffer }) => ({ name, stl: stlBuffer })));
        return sendToDesktopSolidCraft(bytes, filename);
      })
      .then(
        () => {
          if (!mounted.current) return;
          setState("sent");
          showCommandHud("Sent to SolidCraft");
          resetTimer.current = setTimeout(() => setState("idle"), 2500);
        },
        (err) => {
          if (!mounted.current) return;
          setState("idle");
          onError(err?.message ?? String(err));
        },
      );
  }

  return {
    available: hasDesktopSolidCraft(),
    label: LABELS[state],
    sending: state === "sending",
    send,
  };
}
