// A Content-Security-Policy for every page the build writes, as a <meta>
// tag: GitHub Pages sends no headers we control, so this is the only way
// the website gets one. The desktop app serves the same pages with its own
// policy as a header (desktop/main.cjs); a page under both has to satisfy
// both, so this one allows nothing the app needs that the desktop's
// refuses, and adds only what the website alone uses.
//
// What it is for: a shared bench link, an imported model or a settings file
// is content somebody else wrote (SECURITY.md, "What counts"). If one ever
// slipped markup past the app's checks, the policy keeps it from running
// script, loading it from elsewhere, or posting the user's data to another
// site.
//
// What a <meta> policy cannot do, and a header could: frame-ancestors
// (another site framing the page) and report-uri are ignored in a meta tag,
// and workers created from a URL take their policy from their own response,
// not from the page — the OpenSCAD, STEP and mesh workers run under none.
// The meta tag only governs what comes after it, so it goes straight after
// <meta charset>, ahead of every script. (Capacitor's Android shell, on a
// WebView too old for document-start scripts, injects its bridge as the
// head's first child: before this tag, so it still runs.)
//
// Build only: the dev server injects inline scripts of its own (React
// Refresh's preamble) and talks to its HMR socket, and neither is worth a
// policy that differs from the deployed one.
import { createHash } from "node:crypto";

// script-src gets each page's own inline scripts by hash (the landing
// page's old-link redirect, which has to run before anything paints).
// 'wasm-unsafe-eval' is OpenSCAD's: in a worker it needs none, but
// Safari's fallback renders on the page itself (openscad-client.js).
// style-src keeps 'unsafe-inline', as the desktop's does: the app page's
// boot splash is an inline <style>, the guides' Markdown can carry style
// attributes, and an injected style cannot run script or send data
// anywhere img-src and connect-src would let it.
// frame-src is the guides' videos, loaded from YouTube's no-cookie domain
// only when clicked (src/site/docs.js). form-action is "Print with
// EasyPrint", a form POST to Prusa's importer (src/lib/easyPrint.js).
const DIRECTIVES = [
  ["default-src", "'self'"],
  ["script-src", "'self'", "'wasm-unsafe-eval'"],
  ["style-src", "'self'", "'unsafe-inline'"],
  ["img-src", "'self'", "data:", "blob:"],
  ["media-src", "'self'"],
  ["worker-src", "'self'"],
  ["connect-src", "'self'"],
  ["frame-src", "https://www.youtube-nocookie.com"],
  ["form-action", "'self'", "https://slicer.printables.com"],
  ["object-src", "'none'"],
  ["base-uri", "'none'"],
];

// A <script> without src whose type runs as script (no type, a JavaScript
// MIME type, or "module"): a JSON or importmap block is not script-src's.
const INLINE_SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const RUNS = /^(?:|module|(?:text|application)\/(?:x-)?(?:java|ecma)script)$/i;

/**
 * The text of each inline script in a page, in order.
 * @param {string} html
 * @returns {string[]}
 */
export function inlineScripts(html) {
  const found = [];
  for (const [, attrs, body] of html.matchAll(INLINE_SCRIPT)) {
    if (/\ssrc\s*=/i.test(` ${attrs}`)) continue;
    const type = /\stype\s*=\s*["']?([^"'\s>]*)/i.exec(` ${attrs}`)?.[1] ?? "";
    if (RUNS.test(type)) found.push(body);
  }
  return found;
}

/**
 * A CSP hash source for a script's exact text.
 * @param {string} text
 */
export function scriptHash(text) {
  return `'sha256-${createHash("sha256").update(text, "utf8").digest("base64")}'`;
}

/**
 * The policy for a page with these inline scripts.
 * @param {string[]} [scripts] the page's inline scripts' text
 * @returns {string}
 */
export function contentSecurityPolicy(scripts = []) {
  const hashes = [...new Set(scripts.map(scriptHash))];
  return DIRECTIVES.map(([name, ...sources]) =>
    [name, ...sources, ...(name === "script-src" ? hashes : [])].join(" "),
  ).join("; ");
}

/**
 * The page with its policy in a <meta> tag straight after <meta charset>.
 * Throws for what the policy would silently break: a page without a
 * charset tag to anchor it, an inline event handler or a javascript: URL
 * (which no hash can allow), or a page that has a policy already.
 * @param {string} html
 * @param {string} [page] the page's path, for the error message
 * @returns {string}
 */
export function withCsp(html, page = "a page") {
  if (/http-equiv\s*=\s*["']?content-security-policy/i.test(html)) {
    throw new Error(`${page} already has a Content-Security-Policy meta tag`);
  }
  // Inside a tag, not in text: "<p>on=" is prose, `<a onclick=` is not.
  const handler = /<[a-z][^>]*?\son[a-z]+\s*=/i.exec(html);
  if (handler) throw new Error(`${page} has an inline event handler, which the CSP blocks: ${handler[0]}`);
  if (/\s(?:href|src|action)\s*=\s*["']?\s*javascript:/i.test(html)) {
    throw new Error(`${page} has a javascript: URL, which the CSP blocks`);
  }
  const charset = /<meta\s+charset\s*=\s*["']?[\w-]+["']?\s*\/?>/i.exec(html);
  if (!charset) throw new Error(`${page} has no <meta charset> to put the CSP after`);
  const at = charset.index + charset[0].length;
  const tag = `\n    <meta http-equiv="Content-Security-Policy" content="${contentSecurityPolicy(inlineScripts(html))}" />`;
  return html.slice(0, at) + tag + html.slice(at);
}

export default function cspPlugin() {
  return {
    name: "foundry-csp",
    apply: "build",
    transformIndexHtml: {
      // After every other transform, so the inline scripts it hashes are
      // the ones the page ships with.
      order: "post",
      handler(html, ctx) {
        return withCsp(html, ctx.path);
      },
    },
  };
}
