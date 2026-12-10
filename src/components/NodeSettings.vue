<script setup>
// What: settings of the hosted NomadNet node (the core's second name) and an editor for its pages.
// Why: the node is off by default; people switch it on, name it and write Micron pages here.
// How: GET/PATCH /api/v1/node and /api/v1/node/pages; the editor shows a live preview with the shared Micron renderer.
import { computed, ref, watch } from "vue";
import { state, loadNode, saveNode, readNodePage, writeNodePage, deleteNodePage, toast } from "../api.js";
import Micron from "./Micron.vue";

const name = ref("");
const editing = ref(null);       // page name being edited, or null
const content = ref("");
const newName = ref("");
watch(() => state.node, (n) => { if (n) name.value = n.name; }, { immediate: true });
const own = computed(() => state.node?.address ? "#/web/" + state.node.address + "/page/index.mu" : null);

async function edit(page) {
  try { content.value = (await readNodePage(page)).content; editing.value = page; }
  catch (e) { toast(e.message); }
}
function create() {
  let n = newName.value.trim();
  if (!n) return;
  if (!n.endsWith(".mu")) n += ".mu";
  editing.value = n; content.value = ">" + n.replace(/\.mu$/, "") + "\n\n"; newName.value = "";
}
async function save() {
  try { await writeNodePage(editing.value, content.value); } catch (e) { toast(e.message); }
}
async function remove(page) {
  if (!confirm("Delete page " + page + "?")) return;
  await deleteNodePage(page);
  if (editing.value === page) editing.value = null;
}
</script>

<template>
  <div class="card" v-if="state.node">
    <h2>Your node</h2>
    <p class="hint">Your second name: a NomadNet node that serves the pages below to anyone who opens a link to it.</p>
    <label class="plugin"><input type="checkbox" :checked="state.node.enabled" @change="saveNode({ enabled: $event.target.checked })" />
      <span><b>Host a node</b><br /><span class="small">{{ state.node.enabled ? "on – announced with your other announces" : "off" }}</span></span></label>
    <dl v-if="state.node.address"><dt>Node address</dt><dd class="mono">{{ state.node.address }}</dd></dl>
    <label>Node name <input v-model="name" maxlength="100" /></label>
    <div class="row">
      <button class="primary" @click="saveNode({ name })">Save name</button>
      <a v-if="own" class="button" :href="own">Open own node</a>
    </div>

    <h2>Pages</h2>
    <table class="pages">
      <tr v-for="p in state.nodePages" :key="p.name">
        <td class="mono">{{ p.name }}</td><td class="small">{{ p.size }} B</td>
        <td class="actions"><button @click="edit(p.name)">Edit</button><button @click="remove(p.name)">Delete</button></td>
      </tr>
      <tr v-if="!state.nodePages.length"><td class="empty">No pages yet (index.mu is created when the node starts).</td></tr>
    </table>
    <form class="row" @submit.prevent="create"><input v-model="newName" placeholder="new page, e.g. about.mu" /><button>New page</button></form>

    <div v-if="editing" class="editor">
      <h3 class="mono">{{ editing }}</h3>
      <div class="editgrid">
        <textarea v-model="content" class="mono" spellcheck="false"></textarea>
        <div class="pagebox preview"><Micron :source="content" /></div>
      </div>
      <div class="row"><button class="primary" @click="save">Save page</button><button @click="editing = null">Close</button></div>
    </div>
  </div>
</template>
