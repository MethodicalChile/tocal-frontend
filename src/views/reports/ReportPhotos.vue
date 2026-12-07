<script setup>
// Fotos del informe: incluir, sección y orden, con autosave. POST /informes/:pk { action: 'photo' | 'reset_photos' }.
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';

defineProps({
  rows: { type: Array, default: () => [] },
  editable: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
});
const emit = defineEmits(['save', 'reset']);

import PhotoThumb from '@/components/app/PhotoThumb.vue';

// Secciones del informe con su nombre legible, nunca el valor crudo.
const SECTIONS = [['obra', 'Fotografías de obra'], ['problema', 'Posibles problemas']];
const LABELS = {
  obra: 'Fotografías de obra',
  problema: 'Posibles problemas',
  problemas: 'Posibles problemas',
  avance: 'Avance',
  pdr: 'Prevención (PDR)',
  calidad: 'Calidad',
};
const labelOf = v => LABELS[v] || (v ? v.charAt(0).toUpperCase() + v.slice(1).replaceAll('_', ' ') : '');
function setIncluded(r, v) {
  r.included = v === true;
  emit('save', r);
}
const options = r => (SECTIONS.some(([v]) => v === r.section) || !r.section ? SECTIONS : [[r.section, labelOf(r.section)], ...SECTIONS]);
</script>

<template>
  <section aria-labelledby="fotos-informe-title" class="flex flex-col gap-3">
    <div class="flex items-center justify-between gap-3">
      <div class="flex min-w-0 flex-col gap-0.5">
        <h2 id="fotos-informe-title" class="text-base font-semibold text-fg">Fotografías del período</h2>
        <p v-if="editable && rows.length" class="text-xs text-muted-fg">Los cambios de selección se guardan solos.</p>
      </div>
      <Button v-if="editable && rows.length" variant="ghost" size="sm" :disabled="saving" @click="emit('reset')">Restablecer selección</Button>
    </div>
    <ul v-if="rows.length" class="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      <li
        v-for="(r, idx) in rows"
        :key="r.photo.id"
        class="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-3 gap-y-2 px-3 py-1.5 sm:grid-cols-[44px_minmax(0,1fr)_auto_11rem_4.5rem]"
      >
        <PhotoThumb :src="api.file(r.photo.storage_path)" compact class="size-11 rounded-xs" />
        <span class="min-w-0 truncate text-sm text-fg" :title="r.photo.caption">{{ r.photo.caption || 'Fotografía' }}</span>
        <label class="col-start-2 flex items-center gap-2 text-sm font-normal text-fg-2 sm:col-start-auto">
          <Checkbox :model-value="r.included" :disabled="!editable" :aria-label="`Incluir foto ${idx + 1}`" @update:model-value="v => setIncluded(r, v)" />
          Incluir
        </label>
        <select
          v-model="r.section"
          :disabled="!editable"
          :aria-label="`Sección de la foto ${idx + 1}`"
          @change="emit('save', r)"
          class="col-start-2 h-7 rounded-none border-0 border-b border-input bg-field py-1 pl-2 pr-8 text-sm leading-[1.25] text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring sm:col-start-auto dark:bg-input/30"
        >
          <option v-for="[value, label] in options(r)" :key="value" :value="value">{{ label }}</option>
        </select>
        <Input
          v-model.number="r.order"
          type="number"
          min="0"
          :disabled="!editable"
          :aria-label="`Orden de la foto ${idx + 1}`"
          @change="emit('save', r)"
          class="col-start-2 h-7 text-right font-mono tabular-nums sm:col-start-auto"
        />
      </li>
    </ul>
    <p v-else class="text-sm text-muted-fg">No hay fotografías registradas en el período.</p>
  </section>
</template>
