<script setup>
// What: NomadNet page browser for remote nodes.
// Why: the core fetches pages over Reticulum (GET/POST /api/v1/pages/{node}); this view shows and navigates them.
// How: the URL hash is the address (#/web/<node>/page/x.mu), so the browser's back/forward buttons work.
//      Links are resolved with resolveLink(); form fields go along as the link asks (linkRequest()).
//      Links to /file/... are downloaded (GET /api/v1/files/{node}) instead of opened; "Identify" tells the node who we are.
//      API 1.1.0: pages come from the core's cache when they can (note + "Reload" asks the node again with refresh=1; back/forward
//      may use the cache); every page load and download carries its own transfer id, so a progress bar and "Cancel" work.
import { computed, ref, watch } from "vue";
import { browse, cancelTransfer, downloadFile, endTransfer, isCancelled, state, toast, trackTransfer } from "../api.js";
import { linkRequest, resolveLink } from "../micron.js";
import { cacheNote, newTransferId, percent } from "../transfer.js";
import Micron from "./Micron.vue";

const props = defineProps({ node: String, path: String });
const address = ref("");
const page = ref(null);
const error = ref(null);
const loading = ref(false);
const cancelled = ref(false);  // the last load was aborted by the user (shown as a note, not as an error)
const identify = ref(false);   // send our identity to the node (Reticulum link.identify) with every request
const downloading = ref("");   // name of the file being downloaded, shown as a status line
const transfer = ref("");      // id of the page load in flight ("" = none)
const dlTransfer = ref("");    // id of the download in flight
const note = computed(() => cacheNote(page.value));
const pagePercent = computed(() => (transfer.value ? percent(state.progress[transfer.value]) : 0));
const dlPercent = computed(() => (dlTransfer.value ? percent(state.progress[dlTransfer.value]) : 0));
let pending = null;        // form values that go with the next load (set by a link click)
let seq = 0;               // ignores answers to requests that were superseded by a newer navigation

// opts.refresh: ask the node again instead of taking the page from the core's cache (the Reload button).
async function load(opts = {}) {
  if (!props.node) { page.value = null; error.value = null; return; }
  address.value = props.node + ":" + props.path;
  const mine = ++seq;
  const extra = pending; pending = null;
  // A newer navigation replaces the request in flight: stop it, so it does not keep the radio busy.
  if (transfer.value) { const old = transfer.value; endTransfer(old); cancelTransfer(old).catch(() => {}); }
  const id = newTransferId();
  transfer.value = id; trackTransfer(id);
  loading.value = true; error.value = null; cancelled.value = false;
  try {
    const r = await browse(props.node, props.path, extra?.fields, extra?.vars, identify.value, { refresh: !!opts.refresh, transfer: id });
    if (mine === seq) page.value = r;
  } catch (e) {
    if (mine !== seq) return;
    if (isCancelled(e)) { cancelled.value = true; return; }   // aborted by the user: not an error, the old page stays
    page.value = null;
    error.value = e.code === "unknown_destination" || e.code === "no_path" || e.code === "no_link"
      ? errorText(e) : "Could not load the page: " + e.message;
  } finally {
    if (mine === seq) { loading.value = false; transfer.value = ""; }
    endTransfer(id);
  }
}
const reload = () => load({ refresh: true });
const cancelLoad = () => { if (transfer.value) cancelTransfer(transfer.value).catch((e) => toast(e.message)); };
const cancelDownload = () => { if (dlTransfer.value) cancelTransfer(dlTransfer.value).catch((e) => toast(e.message)); };
// The watcher must not hand its (new, old) arguments to load() as options.
watch(() => [props.node, props.path], () => load(), { immediate: true });

function go(node, path) {
  const target = "#/web/" + node + path;
  if (location.hash === target) load(); else location.hash = target;
}
const back = () => history.back();
function submitAddress() {
  const r = resolveLink(address.value, props.node);
  if (r.type === "page") go(r.node, r.path);
  else if (r.type === "file") download(r.node, r.path);
  else toast("Address must look like <32 hex>:/page/index.mu");
}
function errorText(e) {
  return e.code === "unknown_destination" ? "This node has not been announced to us yet. A path request was sent – try again in a moment."
    : e.code === "no_path" || e.code === "no_link" ? "The node is not reachable right now (" + e.code + ")."
    : e.message;
}
// Files can be large and the node may be far away: the core holds the whole file in memory (max 10 MB) before answering.
// The core cannot stream it to us, but it reports progress and the user can cancel.
async function download(node, path) {
  if (downloading.value) return;
  downloading.value = path.split("/").pop();
  const id = newTransferId();
  dlTransfer.value = id; trackTransfer(id);
  try {
    const f = await downloadFile(node, path, identify.value, id);
    toast("Saved " + f.name + " (" + f.size + " B)");
  } catch (e) {
    toast(isCancelled(e) ? "Download cancelled" : "Download failed: " + errorText(e));
  } finally { endTransfer(id); dlTransfer.value = ""; downloading.value = ""; }
}
function follow(link, values) {
  const r = resolveLink(link.target, props.node);
  if (r.type === "file") download(r.node, r.path);
  else if (r.type === "page") { pending = linkRequest(link, values); go(r.node, r.path); }
  else if (r.type === "lxmf") location.hash = "#/conv/" + r.peer;
  else toast("Not supported yet: " + link.target);
}
</script>

<template>
  <section class="page browser">
    <form class="toolbar" @submit.prevent="submitAddress">
      <button type="button" title="Back" @click="back">←</button>
      <button type="button" title="Reload from the node (skips the cache)" :disabled="!node" @click="reload">↻</button>
      <input v-model="address" class="mono grow" placeholder="node hash:/page/index.mu" />
      <label class="small check" title="Tell the node who you are (needed by some nodes)"><input type="checkbox" v-model="identify" /> Identify</label>
      <button class="primary">Open</button>
    </form>
    <div v-if="downloading" class="transfer">
      <p class="hint">Downloading {{ downloading }} … <template v-if="dlPercent">{{ dlPercent }} %</template><template v-else>(can take a while)</template></p>
      <progress max="1" :value="dlPercent ? dlPercent / 100 : undefined"></progress>
      <button type="button" @click="cancelDownload">Cancel</button>
    </div>
    <div v-if="loading" class="transfer">
      <p class="hint">Opening a link to the node … <template v-if="pagePercent">{{ pagePercent }} %</template><template v-else>(can take up to a minute)</template></p>
      <progress max="1" :value="pagePercent ? pagePercent / 100 : undefined"></progress>
      <button type="button" @click="cancelLoad">Cancel</button>
    </div>
    <p v-if="cancelled && !loading" class="hint">Cancelled.</p>
    <div v-if="error" class="card"><p class="error">{{ error }}</p><button @click="reload">Try again</button></div>
    <template v-else-if="page">
      <p v-if="note" class="hint cachenote">{{ note }} <a href="#" @click.prevent="reload">Reload</a></p>
      <div class="pagebox"><Micron :source="page.content" interactive @link="follow" /></div>
    </template>
    <p v-else-if="!node && !loading" class="empty">Open a node from the Network list (Nodes) or enter an address above.</p>
  </section>
</template>
