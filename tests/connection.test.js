// Unit tests for the connection helpers (unreachable core, rejected token, reload after reconnect); `npm test`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { describeError, isNetworkError, shouldReloadOnOpen } from "../src/connection.js";

test("a failed fetch (TypeError) is an unreachable core", () => {
  assert.ok(isNetworkError(new TypeError("Failed to fetch")));
  assert.ok(!isNetworkError(new Error("x")) && !isNetworkError(null));
  assert.match(describeError(new TypeError("NetworkError when attempting to fetch resource."), true), /cannot be reached/);
  assert.match(describeError({ status: 0, code: "unreachable" }, false), /cannot be reached/);
});

test("401 says whether the token was missing or rejected", () => {
  assert.match(describeError({ status: 401, code: "unauthorized" }, false), /needs an access token/);
  assert.match(describeError({ status: 401, code: "unauthorized" }, true), /did not accept this token/);
});

test("other errors keep the core's own text; 403 names the code", () => {
  assert.equal(describeError({ status: 400, code: "invalid_hash", message: "bad hash" }, true), "bad hash");
  assert.equal(describeError({ status: 400, code: "invalid_hash" }, true), "invalid_hash");
  assert.match(describeError({ status: 403, code: "cross_origin" }, true), /cross_origin/);
  assert.equal(describeError(undefined, true), "Unknown error.");
});

test("reload only after a reconnect, not at the first connect", () => {
  assert.equal(shouldReloadOnOpen(false), false);
  assert.equal(shouldReloadOnOpen(true), true);
});
