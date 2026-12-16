import { isNativeApp } from "./nativeApp.js";

// Upload a rendered STL straight into Prusa's EasyPrint slicer, through the
// import endpoint documented at https://slicer.printables.com/developers/import:
// a multipart POST whose `file` part is the model (.stl, .3mf or .obj, up to
// 100 MB), with optional `file_name` and an attribution pair, `file_source_name`
// and `file_source_url`. EasyPrint answers with a redirect into a ready-to-slice
// project, so the form targets a new tab and the browser follows it.
//
// A form submit rather than fetch(): EasyPrint is another origin that sends no
// CORS headers, and the response is a page for the user, not data for us.
// The click reserves a named destination before rendering; after the render,
// submitting into that tab avoids requiring fresh popup activation.
//
// The desktop app and store apps open EasyPrint directly: their web views cannot
// carry a multipart POST into the browser tab they create.
// Nothing here touches the page except through its parameters, so the module
// is unit-tested in Node with a fake document.

export const EASYPRINT_IMPORT_URL = "https://slicer.printables.com/import";
export const EASYPRINT_URL = "https://www.printables.com/slice";
export const EASYPRINT_SOURCE_NAME = "Connector Foundry";
export const EASYPRINT_SOURCE_URL = "https://connectorfoundry.com/";

/**
 * Whether the page can POST a file to EasyPrint in a new tab.
 * @param {{ desktop?: boolean, native?: boolean }} where
 * @returns {boolean}
 */
export function canUploadToEasyPrint({ desktop = false, native = false } = {}) {
  return !desktop && !native;
}

/**
 * The text fields sent beside the file, in the order they are sent.
 * @param {string} fileName the name EasyPrint shows for the model
 * @returns {Array<[string, string]>}
 */
export function easyPrintFields(fileName) {
  return [
    ["file_name", fileName],
    ["file_source_name", EASYPRINT_SOURCE_NAME],
    ["file_source_url", EASYPRINT_SOURCE_URL],
  ];
}

/**
 * @typedef {object} UploadEnvironment
 * @property {Document} [doc] defaults to the page's document
 * @property {new () => DataTransfer} [DataTransferCtor] defaults to the global
 * @property {string} [target] named window to receive the POST
 */

/**
 * The hidden form that carries the file and the attribution to EasyPrint.
 * @param {File} file an STL under its `.stl` name
 * @param {UploadEnvironment} [env]
 * @returns {HTMLFormElement}
 */
export function buildEasyPrintForm(
  file,
  { doc = document, DataTransferCtor = globalThis.DataTransfer, target = "_blank" } = {},
) {
  const form = doc.createElement("form");
  form.method = "POST";
  form.action = EASYPRINT_IMPORT_URL;
  form.enctype = "multipart/form-data";
  form.target = target;
  form.hidden = true;
  if (target === "_blank") form.setAttribute("rel", "noopener");

  for (const [name, value] of easyPrintFields(file.name)) {
    const input = doc.createElement("input");
    input.type = "hidden";
    input.name = name;
    input.value = value;
    form.append(input);
  }

  // The file goes last: a server that streams the body sees the small fields
  // first and the large part after them.
  const input = doc.createElement("input");
  input.type = "file";
  input.name = "file";
  const transfer = new DataTransferCtor();
  transfer.items.add(file);
  input.files = transfer.files;
  form.append(input);
  return form;
}

/**
 * Submits the file to EasyPrint in a new tab. Call it from the click
 * handler's own task (see the header).
 * @param {File} file
 * @param {UploadEnvironment} [env]
 */
export function uploadToEasyPrint(file, env = {}) {
  const doc = env.doc ?? document;
  const form = buildEasyPrintForm(file, { ...env, doc });
  doc.body.append(form);
  try {
    form.submit();
  } finally {
    form.remove();
  }
}

/**
 * Open EasyPrint in a named tab during a user click; an async render can then
 * submit its file to that already-authorized tab without a popup blocker.
 * @returns {string | null} form target, or null when the browser blocked it
 */
export function reserveEasyPrintTab() {
  const desktop = document.documentElement.classList.contains("desktop");
  if (desktop || isNativeApp()) {
    window.open(EASYPRINT_URL, "_blank", "noopener");
    return null;
  }
  const target = `easyprint-${crypto.randomUUID()}`;
  return window.open(EASYPRINT_URL, target) ? target : null;
}
