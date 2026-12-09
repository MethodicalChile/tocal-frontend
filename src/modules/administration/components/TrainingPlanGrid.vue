<script setup>
// Programa anual de capacitaciones: un clic marca un mes como ejecutado (con permiso).
import { Check } from '@lucide/vue';
import { cn } from '@/lib/utils';
import { percent } from '@/lib/format';

defineProps({
  programs: { type: Array, default: () => [] },
  canEdit: Boolean,
});
const emit = defineEmits(['toggle']);
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const state = (p, m) => (p.meses_ejecutados?.includes(m) ? 'done' : p.meses_programados?.includes(m) ? 'planned' : 'none');
const label = (p, m) => `${p.programa}, ${MONTHS[m - 1]}: ${{ done: 'ejecutado', planned: 'programado', none: 'sin programar' }[state(p, m)]}`;
</script>

<template>
  <div class="overflow-x-auto rounded-lg border border-border bg-card">
    <table class="w-full text-sm">
      <caption class="sr-only">Programa anual de capacitaciones por mes</caption>
      <thead class="bg-surface-2 text-xs text-muted-foreground">
        <tr class="border-b border-border">
          <th scope="col" class="h-9 px-3 text-left font-medium">Programa</th>
          <th scope="col" class="h-9 px-3 text-left font-medium">Responsable</th>
          <th v-for="m in MONTHS" :key="m" scope="col" class="h-9 w-9 text-center font-medium">{{ m }}</th>
          <th scope="col" class="h-9 px-3 text-right font-medium">Avance</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="p in programs" :key="p.codigo" class="border-b border-border last:border-0">
          <th scope="row" class="px-3 py-2 text-left font-normal">
            <span class="block">{{ p.programa }}</span>
            <span class="text-xs text-muted-foreground">{{ [p.frecuencia, p.norma].filter(Boolean).join(' · ') }}</span>
          </th>
          <td class="px-3 py-2 text-fg-2">{{ p.responsable || '—' }}</td>
          <td v-for="(m, i) in MONTHS" :key="m" class="p-0.5 text-center">
            <button
              v-if="state(p, i + 1) !== 'none'"
              type="button"
              :disabled="!canEdit"
              :aria-label="label(p, i + 1)"
              :aria-pressed="state(p, i + 1) === 'done'"
              :class="cn(
                'inline-flex size-7 items-center justify-center rounded-sm border transition-colors duration-100 outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default',
                state(p, i + 1) === 'done' ? 'border-transparent bg-tag text-ok-ink' : 'border-border bg-card text-muted-foreground hover:border-primary',
              )"
              @click="emit('toggle', p.codigo, i + 1)"
            >
              <Check v-if="state(p, i + 1) === 'done'" class="size-3.5" aria-hidden="true" />
              <span v-else aria-hidden="true" class="size-1.5 rounded-full bg-current" />
            </button>
          </td>
          <td class="px-3 py-2 text-right font-mono tabular-nums">{{ percent(p.porcentaje_avance ?? 0) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
