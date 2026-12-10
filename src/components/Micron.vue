<script setup>
// What: renders Micron (NomadNet page markup).
// Why: used for remote pages in the browser, for previews of the own node's pages and for plugin pages.
// How: with `interactive`, input fields become real inputs and links emit "link" with the current field values;
//      without it, links only emit (so the parent decides) and inputs are shown as text.
import { computed, reactive, watch } from "vue";
import { parse } from "../micron.js";

const props = defineProps({ source: String, interactive: Boolean });
const emit = defineEmits(["link"]);
const lines = computed(() => parse(props.source || ""));
const values = reactive({});

// Reset the field values whenever a new page arrives: defaults come from the markup.
watch(lines, (ls) => {
  for (const k of Object.keys(values)) delete values[k];
  for (const l of ls) for (const s of l.segs) {
    const i = s.input;
    if (!i) continue;
    if (i.kind === "checkbox") values[i.name] = i.checked ? i.value : "";
    else if (i.kind === "radio") { if (i.checked || !(i.name in values)) values[i.name] = i.checked ? i.value : values[i.name] || ""; }
    else values[i.name] = i.value || "";
  }
}, { immediate: true });

const css = (s) => ({
  color: s.fg || undefined, background: s.bg || undefined, fontWeight: s.bold ? "bold" : undefined,
  fontStyle: s.italic ? "italic" : undefined, textDecoration: s.underline ? "underline" : undefined,
});
const toggle = (i, on) => { values[i.name] = on ? i.value : ""; };
</script>

<template>
  <div class="micron">
    <template v-for="(l, n) in lines" :key="n">
      <hr v-if="l.kind === 'divider'" :style="{ marginLeft: l.depth * 1.5 + 'em' }" />
      <div v-else :class="['mc-' + l.kind, 'mc-h' + l.level]" :style="{ textAlign: l.align, paddingLeft: l.depth * 1.5 + 'em' }">
        <template v-for="(s, j) in l.segs" :key="j">
          <a v-if="s.link" href="#" :style="css(s.style)" :title="s.link.target" @click.prevent="emit('link', s.link, { ...values })">{{ s.text }}</a>
          <template v-else-if="s.input && interactive">
            <label v-if="s.input.kind === 'checkbox'" class="mc-check">
              <input type="checkbox" :checked="values[s.input.name] === s.input.value" @change="toggle(s.input, $event.target.checked)" />{{ s.input.label }}
            </label>
            <label v-else-if="s.input.kind === 'radio'" class="mc-check">
              <input type="radio" :name="'mc-' + s.input.name" :checked="values[s.input.name] === s.input.value" @change="values[s.input.name] = s.input.value" />{{ s.input.label }}
            </label>
            <input v-else class="mc-field" :type="s.input.kind === 'password' ? 'password' : 'text'" v-model="values[s.input.name]"
                   :style="{ width: Math.min(s.input.width || 24, 60) + 'ch' }" />
          </template>
          <span v-else-if="s.input" class="mc-input">{{ s.input.kind === "checkbox" || s.input.kind === "radio" ? (s.input.checked ? "[x] " : "[ ] ") + s.input.label : "[" + (s.input.value || s.input.name) + "]" }}</span>
          <span v-else :style="css(s.style)">{{ s.text }}</span>
        </template>
        <br v-if="!l.segs.length" />
      </div>
    </template>
  </div>
</template>
