<script setup>
// Heatmap semanas × respuesta del checklist DS 44; la intensidad es el conteo sobre el máximo de la fila.
import { computed, ref } from 'vue';
import { num } from '@/lib/format';
import { ENTRE_COLUMNAS, REFERENCIA, STAGGER_TOPE, cssTiempos, idDeGrafico, useChartEntrance } from '@/lib/chartMotion';

const props = defineProps({
  // [{ numero, cumple, no_cumple, no_aplica }]
  weeks: { type: Array, default: () => [] },
});

const ROWS = [
  { key: 'cumple', label: 'Cumple', color: 'var(--d-prevencion)' },
  { key: 'no_cumple', label: 'No cumple', color: 'var(--bad)' },
  { key: 'no_aplica', label: 'No aplica', color: 'var(--muted-fg)', cap: 35 },
];

// En móvil, solo las últimas 4 semanas, para que la actual nunca quede fuera.
const MOBILE_WEEKS = 4;
const hiddenOnMobile = i => i < props.weeks.length - MOBILE_WEEKS;

const tabla = ref(null);
const paso = computed(() => Math.min(ENTRE_COLUMNAS, STAGGER_TOPE / Math.max(1, props.weeks.length)));
const entrada = useChartEntrance(tabla, {
  id: idDeGrafico('heatmap', 'checklist DS 44'),
  ready: () => props.weeks.length > 0,
  total: () => REFERENCIA + paso.value * props.weeks.length,
  auto: true,
});
const tiempos = computed(() => ({ ...cssTiempos(entrada.animar.value ? entrada.retraso.value : 0), '--cm-celda': `${REFERENCIA}ms` }));
const celdaDelay = i => ({ '--d': `${entrada.animar.value ? Math.round(i * paso.value) : 0}ms` });

const grid = computed(() => ROWS.map(row => {
  const values = props.weeks.map(w => Number(w[row.key]) || 0);
  const max = Math.max(1, ...values);
  return {
    ...row,
    cells: props.weeks.map((w, i) => ({
      key: `${row.key}-${w.numero}`,
      value: values[i],
      week: w.numero,
      // Sin ocurrencias: gris de capa, sin color (el color solo cuando hay dato).
      mix: values[i] ? Math.round(14 + (values[i] / max) * ((row.cap || 85) - 14)) : 0,
    })),
  };
}));
</script>

<template>
  <div class="overflow-x-auto">
    <table
      ref="tabla"
      :class="['w-full border-separate border-spacing-1 text-xs', entrada.mostrar.value && 'is-shown']"
      aria-label="Respuestas del checklist DS 44 por semana"
      :style="tiempos"
      :data-entrada="entrada.estado.value"
    >
      <thead>
        <tr>
          <th scope="col" class="w-24 text-left font-medium text-muted-fg"><span class="sr-only">Respuesta</span></th>
          <th
            v-for="(w, i) in weeks"
            :key="w.numero"
            scope="col"
            :class="['min-w-9 text-center font-medium text-muted-fg tabular-nums', hiddenOnMobile(i) && 'max-sm:hidden']"
          >S{{ w.numero }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in grid" :key="row.key">
          <th scope="row" class="whitespace-nowrap pr-2 text-left font-medium text-fg-2">
            <span class="mr-1.5 inline-block size-2 rounded-xs align-middle" :style="{ background: row.color }" aria-hidden="true" />
            {{ row.label }}
          </th>
          <td
            v-for="(c, i) in row.cells"
            :key="c.key"
            :class="['heat-cell h-8 rounded-sm text-center font-medium text-fg tabular-nums', hiddenOnMobile(i) && 'max-sm:hidden']"
            :style="[{ background: c.mix ? `color-mix(in srgb, ${row.color} calc(var(--heat-k) * ${c.mix}%), transparent)` : 'var(--muted-2)' }, celdaDelay(i)]"
            :title="`Semana ${c.week}: ${num(c.value)} ${row.label.toLowerCase()}`"
          >
            <span class="inline-block min-w-6 rounded-xs bg-card px-1 leading-5">{{ num(c.value) }}</span>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="weeks.length > MOBILE_WEEKS" class="mt-1 text-xs text-muted-fg sm:hidden">Últimas {{ MOBILE_WEEKS }} semanas de {{ weeks.length }}. En pantalla ancha se ven todas.</p>
  </div>
</template>

<style scoped>
/* La cifra va en una etiqueta con fondo de tarjeta: AA en claro y oscuro sin importar la celda. */
.heat-cell {
  --heat-k: 1;
}
@media (prefers-reduced-motion: no-preference) {
  table:not(.is-shown) .heat-cell {
    opacity: 0;
  }
  .heat-cell {
    transition: opacity var(--cm-celda) var(--cm-ease) calc(var(--cm-retraso) + var(--d, 0ms));
  }
}
</style>
