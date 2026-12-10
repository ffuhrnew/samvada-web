<script setup>
// What: NomadNet page browser for remote nodes.
// Why: the core fetches pages over Reticulum (GET/POST /api/v1/pages/{node}); this view shows and navigates them.
// How: the URL hash is the address (#/web/<node>/page/x.mu), so the browser's back/forward buttons work.
//      Links are resolved with resolveLink(); form fields go along as the link asks (linkRequest()).
//      Links to /file/... are downloaded (GET /api/v1/files/{node}) instead of opened; "Identify" tells the node who we are.
import { ref, watch } from "vue";
import { browse, downloadFile, toast } from "../api.js";
import { linkRequest, resolveLink } from "../micron.js";
import Micron from "./Micron.vue";

const props = defineProps({ node: String, path: String });
const address = ref("");
const page = ref(null);
const error = ref(null);
const loading = ref(false);
const identify = ref(false);   // send our identity to the node (Reticulum link.identify) with every request
const downloading = ref("");   // name of the file being downloaded, shown as a status line
let pending = null;        // form values that go with the next load (set by a link click)
let seq = 0;               // ignores answers to requests that were superseded by a newer navigation

async function load() {
  if (!props.node) { page.value = null; error.value = null; return; }
  address.value = props.node + ":" + props.path;
  const mine = ++seq;
  const extra = pending; pending = null;
  loading.value = true; error.value = null;
  try {
    const r = await browse(props.node, props.path, extra?.fields, extra?.vars, identify.value);
    if (mine === seq) page.value = r;
  } catch (e) {
    if (mine !== seq) return;
    page.value = null;
    error.value = e.code === "unknown_destination" || e.code === "no_path" || e.code === "no_link"
      ? errorText(e) : "Could not load the page: " + e.message;
  } finally { if (mine === seq) loading.value = false; }
}
watch(() => [props.node, props.path], load, { immediate: true });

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
async function download(node, path) {
  if (downloading.value) return;
  downloading.value = path.split("/").pop();
  try {
    const f = await downloadFile(node, path, identify.value);
    toast("Saved " + f.name + " (" + f.size + " B)");
  } catch (e) { toast("Download failed: " + errorText(e)); }
  finally { downloading.value = ""; }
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
      <button type="button" title="Reload" :disabled="!node" @click="load">↻</button>
      <input v-model="address" class="mono grow" placeholder="node hash:/page/index.mu" />
      <label class="small check" title="Tell the node who you are (needed by some nodes)"><input type="checkbox" v-model="identify" /> Identify</label>
      <button class="primary">Open</button>
    </form>
    <p v-if="downloading" class="hint">Downloading {{ downloading }} … (can take a while)</p>
    <p v-if="loading" class="hint">Opening a link to the node … (can take up to a minute)</p>
    <div v-if="error" class="card"><p class="error">{{ error }}</p><button @click="load">Try again</button></div>
    <div v-else-if="page" class="pagebox"><Micron :source="page.content" interactive @link="follow" /></div>
    <p v-else-if="!node && !loading" class="empty">Open a node from the Network list (Nodes) or enter an address above.</p>
  </section>
</template>
