<script setup>
// What: draws a plugin's declarative page (core ui.Page): text blocks, tables, forms, buttons, progress bars.
// Why: plugins ship no front end code; every UI draws the same node tree itself (see docs/plugin-api-v1.md).
// How: nodes are rendered by `type`; unknown node types and keys are skipped on purpose (the contract lets the core
//      add more). `refresh_seconds` > 0 reloads the page on a timer, but never while a field is being edited.
import { onMounted, onUnmounted, reactive, ref } from "vue";
import { pluginPage, pluginAction, toast } from "../api.js";
import Micron from "./Micron.vue";
import { resolveLink } from "../micron.js";

const props = defineProps({ plugin: String, path: String });
const page = ref(null);
const forms = reactive({});
let timer = null;
let dirty = false;      // the person typed into a form since the last load: do not replace the page under them

const defaultFor = (f) => f.default !== undefined ? f.default : f.kind === "checkbox" ? false : f.kind === "select" ? (f.options?.[0]?.value ?? "") : "";
// select options are [{value, label}]; accept plain strings too so older plugins keep working
const optValue = (o) => (o !== null && typeof o === "object" ? o.value : o);
const optLabel = (o) => (o !== null && typeof o === "object" ? (o.label ?? o.value) : o);

function adopt(p) {
  page.value = p;
  dirty = false;
  (p.children || []).forEach((n, i) => {
    if (n.type === "form") forms[i] = Object.fromEntries((n.fields || []).map((f) => [f.name, defaultFor(f)]));
  });
  clearTimeout(timer);
  if (p.refresh_seconds > 0) timer = setTimeout(refresh, Math.max(1, p.refresh_seconds) * 1000);
}
async function load() {
  try { adopt(await pluginPage(props.plugin, props.path)); }
  catch (e) { page.value = { title: props.plugin, children: [{ type: "text", text: "Cannot load page: " + e.message }] }; }
}
// Timed reload: skipped (and retried later) while the person is editing, and quiet on errors (the page stays as it is).
async function refresh() {
  const seconds = page.value?.refresh_seconds || 0;
  if (!seconds) return;
  if (!dirty) {
    try { adopt(await pluginPage(props.plugin, props.path)); return; } catch (e) { /* keep the old page */ }
  }
  timer = setTimeout(refresh, seconds * 1000);
}
function values(i, node) {
  const v = { ...forms[i] };
  for (const f of node.fields || []) if (f.kind === "number" && v[f.name] !== "") v[f.name] = Number(v[f.name]);
  return v;
}
async function run(action, vals) {
  try {
    const r = await pluginAction(props.plugin, action, vals);
    if (r.page) adopt(r.page); else await load();
  } catch (e) { toast(e.message); }
}
const submit = (i, node) => run(node.action, values(i, node));
const press = (node) => run(node.action, node.values || {});
const percent = (v) => Math.round(Math.min(1, Math.max(0, v)) * 100);
// Links in Micron blocks of plugin pages open in the page browser or a conversation, like on NomadNet pages.
function follow(link) {
  const r = resolveLink(link.target, null);
  if (r.type === "page" || r.type === "file") location.hash = "#/web/" + r.node + r.path;
  else if (r.type === "lxmf") location.hash = "#/conv/" + r.peer;
  else toast("Not supported yet: " + link.target);
}
onMounted(load);
onUnmounted(() => clearTimeout(timer));
</script>

<template>
  <section class="page" v-if="page">
    <h1>{{ page.title }}</h1>
    <template v-for="(n, i) in page.children" :key="i">
      <h2 v-if="n.type === 'heading'">{{ n.text }}</h2>
      <p v-else-if="n.type === 'text'" class="pre">{{ n.text }}</p>
      <Micron v-else-if="n.type === 'micron'" :source="n.source" @link="follow" />
      <div v-else-if="n.type === 'table'" class="tablewrap">
        <table>
          <thead><tr><th v-for="c in n.columns" :key="c">{{ c }}</th></tr></thead>
          <tbody><tr v-for="(row, r) in n.rows" :key="r"><td v-for="(c, k) in row" :key="k">{{ c }}</td></tr></tbody>
        </table>
      </div>
      <dl v-else-if="n.type === 'keyvalue'" class="kv">
        <template v-for="(it, k) in n.items" :key="k"><dt>{{ it.key }}</dt><dd>{{ it.value }}</dd></template>
      </dl>
      <ul v-else-if="n.type === 'bullets'" class="bullets"><li v-for="(t, k) in n.items" :key="k">{{ t }}</li></ul>
      <div v-else-if="n.type === 'progress'" class="progress">
        <div v-if="n.label" class="small">{{ n.label }}<template v-if="n.value != null"> – {{ percent(n.value) }} %</template></div>
        <div class="bar" :class="{ unknown: n.value == null }" role="progressbar" :aria-valuenow="n.value == null ? undefined : percent(n.value)" aria-valuemin="0" aria-valuemax="100">
          <div class="fill" :style="n.value == null ? {} : { width: percent(n.value) + '%' }"></div>
        </div>
      </div>
      <hr v-else-if="n.type === 'divider'" />
      <button v-else-if="n.type === 'button'" class="button-node" @click="press(n)">{{ n.label || n.action }}</button>
      <form v-else-if="n.type === 'form'" class="card" @submit.prevent="submit(i, n)" @input="dirty = true" @change="dirty = true">
        <label v-for="f in n.fields" :key="f.name" :class="{ check: f.kind === 'checkbox' }">
          <template v-if="f.kind === 'checkbox'"><input type="checkbox" v-model="forms[i][f.name]" /> {{ f.label || f.name }}</template>
          <template v-else>
            {{ f.label || f.name }}
            <select v-if="f.kind === 'select'" v-model="forms[i][f.name]">
              <option v-for="o in f.options || []" :key="optValue(o)" :value="optValue(o)">{{ optLabel(o) }}</option>
            </select>
            <textarea v-else-if="f.kind === 'multiline'" v-model="forms[i][f.name]" rows="4"></textarea>
            <input v-else v-model="forms[i][f.name]" :type="f.kind === 'number' ? 'number' : f.kind === 'password' ? 'password' : 'text'" />
          </template>
          <span v-if="f.help" class="small hint">{{ f.help }}</span>
        </label>
        <button class="primary">{{ n.submit || "Send" }}</button>
      </form>
    </template>
  </section>
</template>
