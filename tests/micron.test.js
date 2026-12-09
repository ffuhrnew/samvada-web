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
