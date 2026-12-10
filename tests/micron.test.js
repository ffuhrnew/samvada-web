// Unit tests for the Micron parser; run with `npm test` (node:test, no extra dependencies).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parse } from "../src/micron.js";

test("headings, styles, colours, links, dividers, literal blocks", () => {
  const src = "# c\n>Head\n`!bold`! `F0f0green`f `[Label`abc:/p.mu]\n-\n`=\n`!raw`!\n`=";
  const lines = parse(src);
  assert.equal(lines[0].kind, "heading");
  assert.equal(lines[0].segs[0].text, "Head");
  assert.equal(lines[1].segs[0].style.bold, true);
  assert.equal(lines[1].segs[2].style.fg, "#00ff00");
  assert.equal(lines[1].segs.at(-1).link.target, "abc:/p.mu");
  assert.equal(lines[2].kind, "divider");
  assert.equal(lines[3].segs[0].text, "`!raw`!");
});

test("input fields", () => {
  const [line] = parse("`<12|name`Erika> `<?agree|yes|I agree*>");
  const inputs = line.segs.filter((s) => s.input).map((s) => s.input);
  assert.deepEqual(inputs[0], { kind: "text", name: "name", value: "Erika", width: 12 });
  assert.equal(inputs[1].kind, "checkbox");
  assert.equal(inputs[1].checked, true);
  assert.equal(inputs[1].label, "I agree");
});

import { resolveLink, linkRequest } from "../src/micron.js";
const A = "a".repeat(32), B = "b".repeat(32);

test("resolveLink: other node, same node, bare hash, lxmf, unsupported", () => {
  assert.deepEqual(resolveLink(`${B}:/page/x.mu`, A), { type: "page", node: B, path: "/page/x.mu" });
  assert.deepEqual(resolveLink(":/page/y.mu", A), { type: "page", node: A, path: "/page/y.mu" });
  assert.deepEqual(resolveLink(B.toUpperCase(), A), { type: "page", node: B, path: "/page/index.mu" });
  assert.deepEqual(resolveLink(`lxmf@${B}`, A), { type: "lxmf", peer: B });
  assert.equal(resolveLink(`${B}:/file/a.zip`, A).type, "file");      // downloads since core API 1.0.0
  assert.equal(resolveLink("https://example.org", A).type, "unsupported");
});

test("linkRequest: named fields, all fields, variables", () => {
  const values = { name: "Erika", agree: "1" };
  assert.deepEqual(linkRequest({ fields: ["name", "x=1"] }, values), { fields: { name: "Erika" }, vars: { x: "1" } });
  assert.deepEqual(linkRequest({ fields: ["*"] }, values), { fields: values, vars: {} });
  assert.deepEqual(linkRequest({ fields: [] }, values), { fields: {}, vars: {} });
});

test("resolveLink: /file/ paths are downloads, other paths stay unsupported", () => {
  assert.deepEqual(resolveLink(A + ":/file/doc.pdf", null), { type: "file", node: A, path: "/file/doc.pdf" });
  assert.deepEqual(resolveLink(":/file/a b.txt", B), { type: "file", node: B, path: "/file/a b.txt" });
  assert.equal(resolveLink(A + ":/other/x", null).type, "unsupported");
});
