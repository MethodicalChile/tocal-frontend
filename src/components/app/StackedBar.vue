<script setup>
// Barra apilada con leyenda. segments: [{ value, label, count, fill, color, display }].
import { computed, ref } from 'vue';
import { percent } from '@/lib/format';
import { DATA, cssTiempos, idDeGrafico, useChartEntrance } from '@/lib/chartMotion';

const props = defineProps({
  segments: { type: Array, required: true },
  label: { type: String, default: 'Distribución' },
  // Barra de 16 px en vez de 8 px, cuando la barra es el gráfico principal de la tarjeta.
  thick: { type: Boolean, default: false },
});

const total = computed(() => props.segments.reduce((s, x) => s + x.count, 0));
const pct = n => (total.value ? (n / total.value) * 100 : 0);
const fmt = n => percent(pct(n));
const resumen = computed(() => props.segments.map(s => `${s.label}: ${s.count}`).join(', '));

const track = ref(null);
const entrada = useChartEntrance(track, {
  id: () => idDeGrafico('apilada', props.label),
  ready: () => total.value > 0,
  total: DATA,
  auto: true,
});
const visibles = computed(() => props.segments.filter(x => x.count));
// Cada segmento dura lo mismo y arranca cuando termina el anterior.
const tramo = computed(() => DATA / Math.max(1, visibles.value.length));
const segStyle = (s, i) => ({
  width: entrada.mostrar.value ? `${pct(s.count)}%` : '0%',
  backgroundColor: s.color || undefined,
  '--tramo': `${Math.round(tramo.value)}ms`,
  '--paso': `${entrada.animar.value ? Math.round(i * tramo.value) : 0}ms`,
});
</script>

<template>
  <figure class="flex flex-col gap-2">
    <div
      ref="track"
      :class="['flex w-full gap-px overflow-hidden rounded-xs bg-muted', thick ? 'h-4' : 'h-2']"
      role="img"
      :aria-label="`${label}. ${resumen}`"
      :style="cssTiempos(entrada.animar.value ? entrada.retraso.value : 0)"
      :data-entrada="entrada.estado.value"
    >
      <div
        v-for="(s, i) in visibles"
        :key="s.value"
        :class="s.fill"
        class="stacked-bar__seg h-full"
        :style="segStyle(s, i)"
      />
    </div>
    <figcaption>
      <ul class="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <li v-for="s in segments" :key="s.value" class="inline-flex items-center gap-1.5">
          <span aria-hidden="true" class="size-2 shrink-0 rounded-xs" :class="s.fill" :style="{ backgroundColor: s.color || undefined }" />
          <span class="text-fg-2">{{ s.label }}</span>
          <span class="font-medium tabular-nums text-fg">{{ s.display ?? s.count }}</span>
          <span class="tabular-nums text-muted-fg">{{ fmt(s.count) }}</span>
        </li>
      </ul>
    </figcaption>
  </figure>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .stacked-bar__seg {
    transition: width var(--tramo) var(--cm-ease) calc(var(--cm-retraso) + var(--paso));
  }
}
</style>
