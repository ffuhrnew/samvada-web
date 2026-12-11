// What: small pure helpers for connection problems: unreachable core, rejected token, reconnect handling.
// Why: a stopped core, a wrong token and a dropped WebSocket must each show a clear message instead of a raw
//      "Failed to fetch", and after a reconnect the lists must be reloaded (events are hints, not a log:
//      docs/api-v1.md). Kept free of Vue and the DOM so it can be unit-tested.
// How: api.js calls these from its fetch wrapper and from the WebSocket handlers.

/** A fetch() that never got an answer throws a TypeError (browsers word it differently); that means "core unreachable". */
export function isNetworkError(e) {
  return e instanceof TypeError || (!!e && e.name === "TypeError");
}

/**
 * Text for the user, by error: unreachable core, wrong token, anything else (the core's own message).
 * @param {{status?: number, code?: string, message?: string} | null | undefined} e
 * @param {boolean} hadToken whether a token was sent with the request
 */
export function describeError(e, hadToken) {
  if (!e) return "Unknown error.";
  if (isNetworkError(e) || e.status === 0) return "The core cannot be reached. Is it running? The page keeps trying to reconnect.";
  if (e.status === 401) return hadToken ? "The core did not accept this token." : "This core needs an access token.";
  if (e.status === 403) return "The core refused the request (" + (e.code || "forbidden") + ").";
  return e.message || e.code || "Error " + (e.status || "");
}

/**
 * Should the views reload their data now? Yes when the WebSocket opens again after it had been connected before:
 * events may have been missed in between.
 * @param {boolean} wasConnectedBefore
 */
export function shouldReloadOnOpen(wasConnectedBefore) {
  return wasConnectedBefore === true;
}
