import assert from "node:assert/strict";
import { test } from "node:test";

import {
  EASYPRINT_IMPORT_URL,
  EASYPRINT_SOURCE_NAME,
  EASYPRINT_SOURCE_URL,
  buildEasyPrintForm,
  canUploadToEasyPrint,
  easyPrintFields,
  uploadToEasyPrint,
} from "../../src/lib/easyPrint.js";

// No DOM here: a document of plain objects that records what is built and
// submitted. DataTransfer is a stand-in that keeps the files it was given.

function fakeElement(tag) {
  return {
    tag,
    children: [],
    attributes: {},
    removed: false,
    submitted: false,
    append(child) {
      this.children.push(child);
    },
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
    remove() {
      this.removed = true;
    },
    submit() {
      this.submitted = true;
    },
  };
}

function fakeDocument() {
  const body = fakeElement("body");
  return { body, createElement: fakeElement };
}

class FakeDataTransfer {
  constructor() {
    const files = [];
    this.files = files;
    this.items = { add: (file) => files.push(file) };
  }
}

const env = () => ({ doc: fakeDocument(), DataTransferCtor: FakeDataTransfer });
const stl = () => new File([new Uint8Array(84)], "bracket.stl", { type: "model/stl" });

test("the import endpoint and the attribution are the ones EasyPrint documents", () => {
  assert.equal(EASYPRINT_IMPORT_URL, "https://slicer.printables.com/import");
  assert.equal(EASYPRINT_SOURCE_NAME, "Connector Foundry");
  assert.equal(EASYPRINT_SOURCE_URL, "https://connectorfoundry.com/");
});

test("the text fields name the file and credit Connector Foundry", () => {
  assert.deepEqual(easyPrintFields("bracket.stl"), [
    ["file_name", "bracket.stl"],
    ["file_source_name", "Connector Foundry"],
    ["file_source_url", "https://connectorfoundry.com/"],
  ]);
});

test("the form POSTs multipart to the import endpoint in a new tab", () => {
  const form = buildEasyPrintForm(stl(), env());
  assert.equal(form.method, "POST");
  assert.equal(form.action, "https://slicer.printables.com/import");
  assert.equal(form.enctype, "multipart/form-data");
  assert.equal(form.target, "_blank");
  assert.equal(form.hidden, true);
  assert.equal(form.attributes.rel, "noopener");
});

test("the form carries the attribution fields and then the STL as `file`", () => {
  const file = stl();
  const form = buildEasyPrintForm(file, env());
  const fields = form.children.filter((input) => input.type === "hidden");
  assert.deepEqual(
    fields.map((input) => [input.name, input.value]),
    easyPrintFields("bracket.stl"),
  );
  const last = form.children.at(-1);
  assert.equal(last.type, "file");
  assert.equal(last.name, "file");
  assert.deepEqual(last.files, [file]);
  assert.equal(last.files[0].name, "bracket.stl");
});

test("uploadToEasyPrint submits once, synchronously, and leaves no form behind", () => {
  const e = env();
  let form;
  const append = e.doc.body.append.bind(e.doc.body);
  e.doc.body.append = (child) => {
    form = child;
    append(child);
  };
  const result = uploadToEasyPrint(stl(), e);
  assert.equal(result, undefined, "nothing to await: the click's activation is still live");
  assert.equal(form.submitted, true);
  assert.equal(form.removed, true);
  assert.equal(e.doc.body.children.length, 1);
});

test("a submit that throws still removes the form", () => {
  const e = env();
  e.doc.body.append = (child) => {
    child.submit = () => {
      throw new Error("blocked");
    };
    e.doc.body.form = child;
  };
  assert.throws(() => uploadToEasyPrint(stl(), e), /blocked/);
  assert.equal(e.doc.body.form.removed, true);
});

test("only a plain browser tab can POST a file into a new tab", () => {
  assert.equal(canUploadToEasyPrint({}), true);
  assert.equal(canUploadToEasyPrint(), true);
  assert.equal(canUploadToEasyPrint({ desktop: true }), false);
  assert.equal(canUploadToEasyPrint({ native: true }), false);
});
