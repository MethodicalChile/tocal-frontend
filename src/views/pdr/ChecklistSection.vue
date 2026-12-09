<script setup>
// Aspecto del checklist en un Collapsible. 1/2/3 responde y ↑↓ mueve el foco (lo maneja PdrView).
import { computed } from 'vue';
import { ChevronDown, Paperclip } from '@lucide/vue';
import { evidenciasItem, hallazgoDeItem } from '@/maquetas/flujos';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const props = defineProps({
  name: { type: String, required: true },
  rows: { type: Array, required: true }, // [{ answer, index }]
  disabled: { type: Boolean, default: false },
  // Para la evidencia y los hallazgos de cada ítem (estado local de los flujos).
  obraId: { type: String, default: '' },
  semana: { type: [String, Number], default: '' },
});
const open = defineModel('open', { type: Boolean, default: true });
const emit = defineEmits(['set', 'detail']);
const itemKey = answer => answer.item?.id ?? answer.id;
const nEvidencias = answer => evidenciasItem(props.obraId, String(props.semana), itemKey(answer)).length;
const hallazgo = answer => hallazgoDeItem(props.obraId, String(props.semana), itemKey(answer));

const stats = computed(() => {
  let cumple = 0;
  let noCumple = 0;
  let answered = 0;
  for (const { answer } of props.rows) {
    if (answer.estado === 'cumple') cumple++;
    if (answer.estado === 'no_cumple') noCumple++;
    if (OPTIONS.some(o => o.value === answer.estado)) answered++;
  }
  const evaluables = cumple + noCumple;
  return { pct: evaluables ? (cumple / evaluables) * 100 : null, answered, noCumple, cumple, evaluables };
});
</script>

<script>
// Respuestas y su atajo de teclado (también los usa PdrView).
export const OPTIONS = [
  { value: 'cumple', label: 'Cumple', key: '1', dot: 'var(--ok)' },
  { value: 'no_cumple', label: 'No cumple', key: '2', dot: 'var(--bad)' },
  { value: 'no_aplica', label: 'N/A', key: '3', dot: 'var(--neutral-dot)' },
];
</script>

<template>
  <Collapsible v-model:open="open" class="border-b border-border last:border-b-0">
    <CollapsibleTrigger
      class="group flex h-10 w-full items-center gap-2 px-3 text-left outline-none hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronDown :size="16" class="shrink-0 text-muted-fg transition-transform duration-160 group-data-[state=closed]:-rotate-90" aria-hidden="true" />
      <span class="min-w-0 flex-1 truncate text-sm font-medium text-fg">{{ name }}</span>
      <!-- Dos cifras con su nombre: "respondidos 4/4 · cumplen 3/4" (no un % suelto junto a un conteo). -->
      <span class="text-xs tabular-nums text-muted-fg">
        respondidos {{ stats.answered }}/{{ rows.length }}
        <template v-if="stats.evaluables">
          ·
          <span :class="stats.noCumple ? 'font-medium text-bad' : 'text-fg-2'">cumplen {{ stats.cumple }}/{{ stats.evaluables }}</span>
        </template>
      </span>
    </CollapsibleTrigger>
    <CollapsibleContent>
      <ol v-auto-animate class="divide-y divide-border border-t border-border">
        <li
          v-for="{ answer, index } in rows"
          :key="answer.id"
          :data-row="index"
          tabindex="0"
          :aria-label="`${answer.item?.codigo || ''} ${answer.item?.texto || ''}`"
          class="grid gap-2 px-3 py-2 outline-none focus-within:bg-surface-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[3rem_minmax(0,1fr)_auto_auto] sm:items-center"
        >
          <span class="font-mono text-xs tabular-nums text-muted-fg">{{ answer.item?.codigo }}</span>
          <span class="flex flex-col gap-1 text-sm text-fg">
            {{ answer.item?.texto || answer.item?.descripcion }}
            <span v-if="hallazgo(answer)" class="text-xs" :class="hallazgo(answer).estado === 'cerrado' ? 'text-ok' : 'text-bad'">
              Hallazgo {{ hallazgo(answer).codigo }} · {{ hallazgo(answer).estado === 'cerrado' ? 'cerrado' : `abierto, ${hallazgo(answer).accion.responsable}` }}
            </span>
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            orientation="horizontal"
            :model-value="answer.estado"
            :disabled="disabled"
            :aria-label="`Respuesta ítem ${answer.item?.codigo || ''}`"
            @update:model-value="v => v && emit('set', index, v)"
          >
            <ToggleGroupItem
              v-for="opt in OPTIONS"
              :key="opt.value"
              :value="opt.value"
              class="ck-opt"
              :aria-label="`${opt.label} (tecla ${opt.key})`"
            >
              <span class="ck-dot" :style="{ backgroundColor: opt.dot }" aria-hidden="true" />
              {{ opt.label }}
            </ToggleGroupItem>
          </ToggleGroup>
          <button
            type="button"
            class="inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-xs text-fg-2 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            :class="answer.estado === 'no_cumple' && !hallazgo(answer) ? 'border-bad text-bad' : ''"
            @click="emit('detail', index)"
          >
            <Paperclip :size="14" aria-hidden="true" />
            <span class="tabular-nums">{{ nEvidencias(answer) || '' }}</span>
            {{ answer.estado === 'no_cumple' && !hallazgo(answer) ? 'Hallazgo' : 'Detalle' }}
            <span class="sr-only">del ítem {{ answer.item?.codigo || '' }}, evidencia y hallazgo</span>
          </button>
        </li>
      </ol>
    </CollapsibleContent>
  </Collapsible>
</template>

<style scoped>
/* Segmentado Cumple / No cumple / N/A: el color vive solo en el punto. */
.ck-opt[data-state='on'] {
  background-color: #e0e0e0;
  color: #161616;
}
:global(.dark) .ck-opt[data-state='on'] {
  background-color: #525252;
  color: #f4f4f4;
}
.ck-dot {
  display: none;
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border-radius: 9999px;
}
.ck-opt[data-state='on'] .ck-dot {
  display: inline-block;
}
</style>
