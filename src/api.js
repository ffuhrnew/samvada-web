// API client and shared state of the web UI.
import { reactive } from "vue";
import { isCancelled } from "./transfer.js";
import { describeError, isNetworkError, shouldReloadOnOpen } from "./connection.js";

export { isCancelled };

export const state = reactive({
  status: null, settings: null, propagation: null, node: null, nodePages: [], nodeFiles: [],
  convs: [], peer: null, messages: [],
  announces: [], plugins: [], sidebar: [], pluginErrors: [],
  needToken: false, tokenRejected: false, connected: false, everConnected: false, toast: "",
  progress: {},   // running transfers: id -> 0..1 (filled from transfer.progress events, see trackTransfer)
});

let token = "";
try { token = sessionStorage.getItem("samvada_token") || ""; } catch (e) { /* private mode */ }

export function setToken(t) {
  token = t.trim();
  state.tokenRejected = false;
  try { sessionStorage.setItem("samvada_token", token); } catch (e) { /* ignore */ }
  state.needToken = false;
  start();
}

export function toast(text, ms = 5000) {
  state.toast = text;
  setTimeout(() => { if (state.toast === text) state.toast = ""; }, ms);
}

export class ApiError extends Error {
  constructor(status, code, detail) { super(detail || code); this.status = status; this.code = code; }
}

async function call(method, path, body, query) {
  const url = new URL(path, location.origin);
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v);
  const headers = {};
  if (token) headers.Authorization = "Bearer " + token;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  let r;
  try {
    r = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    // no answer at all: the core is stopped or the network is down; say so instead of the browser's "Failed to fetch"
    if (isNetworkError(e)) throw new ApiError(0, "unreachable", describeError(e, !!token));
    throw e;
  }
  let data = {};
  try { data = await r.json(); } catch (e) { /* empty body */ }
  if (r.status === 401) { state.needToken = true; state.tokenRejected = !!token; }
  if (!r.ok) throw new ApiError(r.status, data.error || r.statusText, data.detail || "");
  return data;
}

const fail = (e) => toast(e.message || String(e));
const short = (h) => (h ? h.slice(0, 8) + "…" + h.slice(-4) : "");
export const shortHash = short;
export const nameOf = (peer) => (state.convs.find((c) => c.peer === peer) || {}).name || short(peer);

// -- loading -----------------------------------------------------------------
export async function loadStatus() { state.status = await call("GET", "/api/v1/status"); }
export async function loadConvs() { state.convs = await call("GET", "/api/v1/conversations"); }
export async function loadAnnounces(aspect, q) { state.announces = await call("GET", "/api/v1/announces", undefined, { aspect, q, limit: 300 }); }
export async function loadSettings() {
  state.settings = await call("GET", "/api/v1/settings");
  state.propagation = await call("GET", "/api/v1/propagation");
}
export async function loadPlugins() {
  const d = await call("GET", "/api/v1/plugins");
  state.plugins = d.plugins; state.sidebar = d.sidebar; state.pluginErrors = d.errors || [];
}
export async function openPeer(peer) {
  state.peer = peer;
  state.messages = peer ? await call("GET", `/api/v1/conversations/${peer}/messages`, undefined, { limit: 200 }) : [];
  if (peer) { await call("POST", `/api/v1/conversations/${peer}/read`, {}); await loadConvs(); }
}

// -- actions ------------------------------------------------------------------
export async function sendMessage(peer, content) {
  try { await call("POST", `/api/v1/conversations/${peer}/messages`, { content }); }
  catch (e) { fail(e); return false; }
  await openPeer(peer); await loadConvs();
  return true;
}
export async function deleteConversation(peer) {
  await call("DELETE", `/api/v1/conversations/${peer}`);
  if (state.peer === peer) { state.peer = null; state.messages = []; }
  await loadConvs();
}
export const renameContact = (peer, name) => call("PUT", `/api/v1/directory/${peer}`, { name: name || null, favourite: false }).then(loadConvs).catch(fail);
export const saveContact = (peer, name) => call("PUT", `/api/v1/directory/${peer}`, { name: name || null, favourite: true }).then(() => toast("Saved to directory")).catch(fail);
export const saveSettings = (display_name, announce_interval_minutes) =>
  call("PATCH", "/api/v1/settings", { display_name, announce_interval_minutes }).then(() => { toast("Saved"); return Promise.all([loadSettings(), loadStatus()]); }).catch(fail);
export const announceNow = () => call("POST", "/api/v1/announce", {}).then(() => toast("Announce sent")).catch(fail);
export const syncPropagation = () => call("POST", "/api/v1/propagation/sync", {}).then(() => toast("Sync started")).catch(fail);
export const setPropagation = (node) => call("PUT", "/api/v1/propagation", { node }).then(() => { toast("Propagation node set"); return loadSettings(); }).catch(fail);
export const setPlugin = (name, on) =>
  call("POST", `/api/v1/plugins/${name}/${on ? "enable" : "disable"}`, {}).then(loadPlugins).catch(fail);
export const pluginPage = (name, path) => call("GET", `/api/v1/plugins/${name}/page`, undefined, { path });
export const pluginAction = (name, action, values) => call("POST", `/api/v1/plugins/${name}/actions/${action}`, values);

// -- hosted node (second name) and its pages ------------------------------------------
export async function loadNode() {
  state.node = await call("GET", "/api/v1/node");
  state.nodePages = await call("GET", "/api/v1/node/pages");
  // Older cores (before the file API) answer 404 here; the page editor must keep working then.
  state.nodeFiles = await call("GET", "/api/v1/node/files").catch(() => []);
}
export const saveNode = (changes) =>
  call("PATCH", "/api/v1/node", changes).then((n) => { state.node = n; toast("Node saved"); return loadStatus(); }).catch(fail);
export const readNodePage = (name) => call("GET", `/api/v1/node/pages/${encodeURIComponent(name)}`);
export const writeNodePage = (name, content) =>
  call("PUT", `/api/v1/node/pages/${encodeURIComponent(name)}`, { content }).then(() => { toast("Page saved"); return loadNode(); });
export const deleteNodePage = (name) =>
  call("DELETE", `/api/v1/node/pages/${encodeURIComponent(name)}`).then(loadNode).catch(fail);

// Files the own node offers for download (request path /file/<name>); the body carries the bytes as base64, up to 500 kB.
export const writeNodeFile = (name, content_base64) =>
  call("PUT", `/api/v1/node/files/${encodeURIComponent(name)}`, { content_base64 }).then(() => { toast("File saved"); return loadNode(); });
export const deleteNodeFile = (name) =>
  call("DELETE", `/api/v1/node/files/${encodeURIComponent(name)}`).then(loadNode).catch(fail);

// -- page browser (remote NomadNet nodes) ---------------------------------------------
// Blocks while Reticulum finds a route and opens a link (can take up to a minute); errors come back as ApiError.
// `identify` makes the core tell the node who we are (Reticulum link.identify) before the request.
// opts.refresh: skip the core's page cache (API 1.1.0); opts.transfer: our own id, so progress events arrive and
// cancelTransfer(id) can abort the request (it then ends with ApiError 409 `cancelled`, see isCancelled).
export function browse(node, path, fields, vars, identify = false, opts = {}) {
  if (fields && Object.keys(fields).length || vars && Object.keys(vars).length)
    return call("POST", `/api/v1/pages/${node}`, { path, fields: fields || {}, vars: vars || {}, identify, transfer: opts.transfer });
  return call("GET", `/api/v1/pages/${node}`, undefined,
    { path, identify: identify ? 1 : undefined, refresh: opts.refresh ? 1 : undefined, transfer: opts.transfer });
}

// Progress of running transfers: trackTransfer(id) before the request, endTransfer(id) after it; in between
// state.progress[id] follows the transfer.progress events (only tracked ids are kept, so nothing piles up).
export function trackTransfer(id) { state.progress[id] = 0; }
export function endTransfer(id) { delete state.progress[id]; }
// Abort a running transfer. 404 means it is already over, which is fine.
export const cancelTransfer = (id) => call("DELETE", `/api/v1/transfers/${encodeURIComponent(id)}`).catch((e) => { if (e.status !== 404) throw e; });

// Download a file of a remote node (GET /api/v1/files/{node}?path=/file/name, up to 10 MB, kept in memory).
// A plain link cannot carry the Authorization header, so the bytes are fetched here and saved through a temporary blob URL.
export async function downloadFile(node, path, identify = false, transfer = "") {
  const url = new URL(`/api/v1/files/${node}`, location.origin);
  url.searchParams.set("path", path);
  if (identify) url.searchParams.set("identify", "1");
  if (transfer) url.searchParams.set("transfer", transfer);
  const r = await fetch(url, { headers: token ? { Authorization: "Bearer " + token } : {} });
  if (r.status === 401) state.needToken = true;
  if (!r.ok) {
    let d = {}; try { d = await r.json(); } catch (e) { /* not JSON */ }
    throw new ApiError(r.status, d.error || r.statusText, d.detail || "");
  }
  // The core names the download in Content-Disposition; fall back to the last path part.
  const m = /filename="([^"]*)"/.exec(r.headers.get("Content-Disposition") || "");
  const name = m ? m[1] : path.split("/").pop() || "download";
  const blob = await r.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  return { name, size: blob.size };
}

// -- live events -----------------------------------------------------------------
let ws = null;
let timer = null;
export const listeners = new Set();   // views can subscribe to ("event", data)

function connect() {
  clearTimeout(timer);
  const url = (location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws" + (token ? "?token=" + encodeURIComponent(token) : "");
  ws = new WebSocket(url);
  ws.onopen = () => {
    const reconnect = shouldReloadOnOpen(state.everConnected);
    state.connected = true;
    state.everConnected = true;
    // events may have been missed while the connection was down: reload what the views show
    if (reconnect) reloadAll();
  };
  ws.onmessage = (m) => {
    let b; try { b = JSON.parse(m.data); } catch (e) { return; }
    onEvent(b.event, b.data || {});
    listeners.forEach((fn) => fn(b.event, b.data || {}));
  };
  ws.onclose = () => { state.connected = false; timer = setTimeout(connect, 3000); };
}

/** After a reconnect: load the lists again (events are hints, not a log) and tell the open views. */
async function reloadAll() {
  try {
    await loadStatus();
    await Promise.all([loadConvs(), loadSettings(), loadPlugins(), loadNode()]);
    if (state.peer) await openPeer(state.peer);
  } catch (e) { /* the next reconnect tries again; call() already set needToken on 401 */ }
  listeners.forEach((fn) => fn("announces.changed", {}));
}

let annTimer = null;
async function onEvent(name, data) {
  if (name === "lxmf.received" || name === "lxmf.state") {
    await loadConvs();
    if (state.peer && data.peer === state.peer) await openPeer(state.peer);
    else if (name === "lxmf.received") toast("New message from " + nameOf(data.peer));
  } else if (name === "transfer.progress") {
    if (data.transfer in state.progress) state.progress[data.transfer] = data.progress;
  } else if (name === "announce.sent") {
    // The core announced itself (first announce after startup or a manual/periodic one): refresh the readiness flag.
    loadStatus().catch(() => {});
  } else if (name === "announce.received") {
    clearTimeout(annTimer);
    annTimer = setTimeout(() => listeners.forEach((fn) => fn("announces.changed", {})), 1500);
  }
}

export async function start() {
  try {
    await loadStatus();
    await Promise.all([loadConvs(), loadSettings(), loadPlugins(), loadNode()]);
  } catch (e) { if (!state.needToken) fail(e); }
  if (ws) ws.close();
  connect();
}
