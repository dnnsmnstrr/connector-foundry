import { useEffect, useState } from "react";
import { fetchPublic } from "../lib/publicAsset.js";

// The part list — catalogue.yaml, parsed into public/catalogue.json by
// sync-scad.mjs.
// `parts` is null until loaded; `error` is a message if it never will be.
// `presets` is the file's `presets` list as it is (a list, or empty):
// lib/cataloguePresets.js's usablePresets() checks it against the parts.
export function useCatalogue() {
  const [parts, setParts] = useState(null);
  const [presets, setPresets] = useState(/** @type {any[]} */ ([]));
  const [error, setError] = useState(null);
  useEffect(() => {
    let cancelled = false;
    fetchPublic("catalogue.json")
      .then((res) => res.json())
      .then((doc) => {
        if (!doc || !Array.isArray(doc.parts)) throw new Error("catalogue.json has no `parts` list");
        if (cancelled) return;
        setPresets(Array.isArray(doc.presets) ? doc.presets : []);
        setParts(doc.parts);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return { parts, presets, error };
}

// lib/constants.scad's simple top-level literals (FIT_CLEARANCE etc.),
// extracted by sync-scad.mjs — the catalogue-default side of the global
// settings override layer. Null until loaded; {} if unavailable, since
// the Settings modal degrades to "no default to diff against".
export function useGlobalDefaults() {
  const [defaults, setDefaults] = useState(null);
  useEffect(() => {
    let cancelled = false;
    fetchPublic("global-defaults.json")
      .then((res) => res.json())
      .then((doc) => {
        if (!cancelled) setDefaults(doc && typeof doc === "object" ? doc : {});
      })
      .catch(() => {
        if (!cancelled) setDefaults({});
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return defaults;
}
