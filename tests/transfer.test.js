// Unit tests for the transfer helpers (ids, cancellation, cache wording, progress); `npm test`, node:test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cacheNote, formatAge, isCancelled, newTransferId, percent, TRANSFER_ID } from "../src/transfer.js";

test("newTransferId makes ids the core accepts, and different ones", () => {
  const ids = new Set(Array.from({ length: 50 }, () => newTransferId()));
  assert.equal(ids.size, 50);
  for (const id of ids) assert.match(id, TRANSFER_ID);
  assert.equal(newTransferId(() => new Uint8Array([0, 1, 255])), "w0001ff");
  assert.ok(!TRANSFER_ID.test("") && !TRANSFER_ID.test("a b") && !TRANSFER_ID.test("x".repeat(65)) && TRANSFER_ID.test("x".repeat(64)));
});

test("isCancelled is only the 409 cancelled answer", () => {
  assert.equal(isCancelled({ status: 409, code: "cancelled" }), true);
  assert.equal(isCancelled({ status: 409, code: "transfer_exists" }), false);
  assert.equal(isCancelled({ status: 504, code: "cancelled" }), false);
  assert.equal(isCancelled(null), false);
  assert.equal(isCancelled(new Error("x")), false);
});

test("formatAge and cacheNote", () => {
  assert.equal(formatAge(0), "0 s");
  assert.equal(formatAge(42.4), "42 s");
  assert.equal(formatAge(60), "1 min");
  assert.equal(formatAge(299), "5 min");
  assert.equal(formatAge(7200), "2 h");
  assert.equal(formatAge(undefined), "0 s");
  assert.equal(cacheNote({ cached: true, age: 12 }), "From the cache, 12 s old.");
  assert.equal(cacheNote({ cached: false, age: 0 }), "");
  assert.equal(cacheNote({ content: "x" }), "");
  assert.equal(cacheNote(null), "");
});

test("percent clamps and tolerates junk", () => {
  assert.equal(percent(0), 0);
  assert.equal(percent(0.5), 50);
  assert.equal(percent(1), 100);
  assert.equal(percent(1.7), 100);
  assert.equal(percent(-1), 0);
  assert.equal(percent("0.25"), 25);
  assert.equal(percent(undefined), 0);
  assert.equal(percent(NaN), 0);
});
