// What: small pure helpers for page/file transfers: ids, cancellation, cache wording, progress.
// Why: API 1.1.0 lets a client name a transfer (`transfer=<id>`), watch `transfer.progress` events and abort it, and
//      reports cached pages (`cached`, `age`). The logic lives here, without Vue or the DOM, so it can be unit-tested.
// How: the views call these; api.js sends the id and the Browser view shows the results.

/** The core accepts ids of 1..64 characters from A-Z a-z 0-9 _ - (docs/api-v1.md). */
export const TRANSFER_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * A fresh random transfer id ("w" + 24 hex digits). `random` is injectable for tests.
 * @param {(n: number) => Uint8Array} [random]
 * @returns {string}
 */
export function newTransferId(random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n))) {
  return "w" + Array.from(random(12), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** True when the error is the answer to an aborted request (409 `cancelled`): that is not a failure. */
export function isCancelled(e) {
  return !!e && e.status === 409 && e.code === "cancelled";
}

/** "12 s", "3 min", "2 h": how old a cached page is, for people. */
export function formatAge(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  if (s < 60) return s + " s";
  if (s < 3600) return Math.round(s / 60) + " min";
  return Math.round(s / 3600) + " h";
}

/** The note shown above a page that came from the core's cache, or "" for a fresh page. */
export function cacheNote(page) {
  return page && page.cached ? "From the cache, " + formatAge(page.age) + " old." : "";
}

/** Progress 0..1 (as in the `transfer.progress` event) to a whole percent, clamped; unknown values count as 0. */
export function percent(progress) {
  const p = Number(progress);
  if (!Number.isFinite(p)) return 0;
  return Math.round(Math.min(1, Math.max(0, p)) * 100);
}
