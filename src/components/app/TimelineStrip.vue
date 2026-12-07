<script setup>
// Línea de tiempo horizontal: puntos por fecha, marca de hoy y plazos.
import { computed, ref } from 'vue';
import { fecha } from '@/lib/format';
import { CAPA, DATA, ENTRE_HITOS, cssTiempos, idDeGrafico, useChartEntrance } from '@/lib/chartMotion';

const props = defineProps({
  items: { type: Array, default: () => [] },
  marks: { type: Array, default: () => [] },
  today: { type: String, default: '' },
  label: { type: String, default: 'Línea de tiempo' },
});

const t = d => new Date(`${String(d).slice(0, 10)}T12:00:00`).getTime();
const range = computed(() => {
  const all = [...props.items.map(i => i.date), ...props.marks.map(m => m.date), props.today].filter(Boolean).map(t);
  if (!all.length) return null;
  const min = Math.min(...all);
  const max = Math.max(...all);
  const pad = Math.max((max - min) * 0.06, 86400000 * 2);
  return { min: min - pad, max: max + pad };
});
const x = d => (range.value ? ((t(d) - range.value.min) / (range.value.max - range.value.min)) * 100 : 0);

const groups = computed(() => {
  const by = new Map();
  for (const it of props.items) {
    const k = String(it.date).slice(0, 10);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push(it);
  }
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({
    date,
    list,
    left: x(date),
    color: list[0].color,
    title: `${fecha(date)}: ${list.map(i => i.label).join('; ')}`,
  }));
});
const resumen = computed(() => groups.value.map(g => g.title).join('. '));

const strip = ref(null);
// Con muchos hitos el paso se acorta para que todo quede quieto en DATA + CAPA.
const paso = computed(() => Math.min(ENTRE_HITOS, DATA / Math.max(1, groups.value.length)));
const finHitos = computed(() => Math.round(paso.value * Math.max(0, groups.value.length - 1) + CAPA));
const entrada = useChartEntrance(strip, {
  id: () => idDeGrafico('linea-tiempo', props.label),
  ready: () => groups.value.length > 0 || props.marks.length > 0,
  total: () => finHitos.value + CAPA,
  auto: true,
});
const tiempos = computed(() => ({
  ...cssTiempos(entrada.animar.value ? entrada.retraso.value : 0),
  '--fin-hitos': `${entrada.animar.value ? finHitos.value : 0}ms`,
}));
const hitoDelay = i => ({ '--d': `${entrada.animar.value ? Math.round(i * paso.value) : 0}ms` });
</script>

<template>
  <figure class="flex flex-col gap-1" :aria-label="label">
    <div
      ref="strip"
      :class="['relative h-14', entrada.mostrar.value && 'is-shown']"
      role="img"
      :aria-label="`${label}. ${resumen}`"
      :style="tiempos"
      :data-entrada="entrada.estado.value"
    >
      <div class="absolute inset-x-0 top-6 h-px bg-border-strong" aria-hidden="true" />
      <div
        v-if="today"
        class="timeline-strip__ref absolute top-1 flex h-11 -translate-x-1/2 flex-col items-center"
        :style="{ left: `${x(today)}%` }"
        aria-hidden="true"
      >
        <span class="w-px flex-1 border-l border-dashed border-fg-2" />
        <span class="whitespace-nowrap text-xs text-fg-2">Hoy</span>
      </div>
      <div
        v-for="m in marks"
        :key="m.key"
        class="timeline-strip__ref absolute top-0 flex -translate-x-1/2 flex-col items-center gap-0.5"
        :style="{ left: `${x(m.date)}%` }"
      >
        <span class="h-12 w-0.5 rounded-xs" :class="m.tone === 'bad' ? 'bg-bad' : m.tone === 'warn' ? 'bg-warn' : 'bg-fg-2'" aria-hidden="true" />
        <span class="whitespace-nowrap text-xs font-medium" :class="m.tone === 'bad' ? 'text-bad' : m.tone === 'warn' ? 'text-warn' : 'text-fg-2'">{{ m.label }}</span>
      </div>
      <span
        v-for="(g, i) in groups"
        :key="g.date"
        class="timeline-strip__hito absolute top-6 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-card text-[11px] font-semibold leading-none text-white tabular-nums"
        :class="g.list.length > 1 ? 'size-5' : 'size-3.5'"
        :style="[{ left: `${g.left}%`, backgroundColor: g.color }, hitoDelay(i)]"
        :title="g.title"
        aria-hidden="true"
      >{{ g.list.length > 1 ? g.list.length : '' }}</span>
    </div>
    <div class="relative h-4 text-xs text-muted-fg tabular-nums" aria-hidden="true">
      <span
        v-for="(g, i) in groups"
        :key="g.date"
        class="absolute whitespace-nowrap font-mono"
        :class="i === 0 ? '' : i === groups.length - 1 ? '-translate-x-full' : '-translate-x-1/2'"
        :style="{ left: `${g.left}%` }"
      >{{ fecha(g.date).slice(0, 5) }}</span>
    </div>
  </figure>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .timeline-strip__hito,
  .timeline-strip__ref {
    opacity: 0;
  }
  .timeline-strip__hito {
    transition: opacity var(--cm-capa) var(--cm-ease) calc(var(--cm-retraso) + var(--d, 0ms));
  }
  /* Plazos y "Hoy": referencias, al final. */
  .timeline-strip__ref {
    transition: opacity var(--cm-capa) var(--cm-ease) calc(var(--cm-retraso) + var(--fin-hitos));
  }
  .is-shown .timeline-strip__hito,
  .is-shown .timeline-strip__ref {
    opacity: 1;
  }
}
</style>
