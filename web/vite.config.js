import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import cspPlugin from "./scripts/vite-plugin-csp.mjs";
import iosSplashPlugin from "./scripts/vite-plugin-ios-splash.mjs";
import openscadWasmMemoPlugin from "./scripts/vite-plugin-openscad-wasm-memo.mjs";
import scadWatchPlugin from "./scripts/vite-plugin-scad-watch.mjs";
import sitePlugin from "./scripts/vite-plugin-site.mjs";
import serviceWorkerPlugin from "./scripts/vite-plugin-sw.mjs";

// Five kinds of page: the landing page (index.html), the app
// (app/index.html), the intro video (intro/index.html), the marketing
// kit (marketing/index.html), the guides
// (docs/, generated) and a page for every part and preset (parts/,
// generated) — the site plugin lists them as the build's inputs and
// fills in their shared parts.
export default defineConfig({
  // The site is served from the root of its own domain (connectorfoundry.org).
  // Until 2026-11 it was a GitHub Pages project site under /connector-foundry/;
  // dnnsmnstrr.github.io/connector-foundry/ now redirects here, path and all.
  // BASE_PATH is for hosting a build under a subpath again.
  base: process.env.BASE_PATH || "/",
  plugins: [
    react(),
    scadWatchPlugin(),
    openscadWasmMemoPlugin(),
    sitePlugin(),
    serviceWorkerPlugin(),
    iosSplashPlugin(),
    cspPlugin(),
  ],
  // Vite's default 5173 unless the launcher assigns a port through PORT
  // (the desktop app's preview does, when 5173 is taken by something else).
  server: { port: Number(process.env.PORT) || 5173 },
  worker: {
    format: "es",
    // Build-time worker bundling is a separate Rollup pass with its own
    // plugin list; `plugins` above only reaches the worker in dev.
    plugins: () => [openscadWasmMemoPlugin()],
  },
  optimizeDeps: {
    exclude: ["openscad-wasm"],
    // Only the STEP worker imports it, and only once someone imports a
    // STEP file — left to be discovered then, the dev server would
    // pre-bundle it mid-import and reload the page, losing the upload.
    include: ["occt-import-js"],
  },
  build: {
    chunkSizeWarningLimit: 20000,
  },
});
