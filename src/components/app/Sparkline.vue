<script setup>
// Sparkline SVG: línea con relleno plano y punto en el último valor; las barras crecen desde la base.
import { computed, ref } from 'vue';
import { SPARK, STAGGER_PUNTO, cssTiempos, idDeGrafico, stagger, useChartEntrance } from '@/lib/chartMotion';

const props = defineProps({
  values: { type: Array, default: () => [] },
  width: { type: Number, default: 120 },
  height: { type: Number, default: 32 },
  color: { type: String, default: '' },
  // Color solo del último punto o barra.
  accent: { type: String, default: '' },
  label: { type: String, default: '' },
  type: { type: String, default: 'line' }, // line | bar
  // Serie de referencia opcional (p. ej. programado): punteada, con la misma escala.
  reference: { type: Array, default: () => [] },
  // Escala fija opcional (p. ej. 0 a 100 en un avance).
  max: { type: Number, default: null },
  // Entrada compartida (p. ej. la de su KpiCard, para que la cifra termine con la línea).
  entrada: { type: Object, default: null },
});

const svg = ref(null);
const clean = computed(() => props.values.map(v => (v == null || Number.isNaN(Number(v)) ? null : Number(v))));
const valid = computed(() => clean.value.filter(v => v != null));
const entrada = props.entrada || useChartEntrance(svg, {
  id: () => idDeGrafico('spark', props.type, props.label),
  ready: () => valid.value.length >= 2,
  total: () => SPARK + (props.type === 'bar' ? stagger(clean.value.length - 1) : 0),
  auto: true,
});
const drawn = entrada.mostrar;
const tiempos = computed(() => cssTiempos(entrada.animar.value ? entrada.retraso.value : 0));
const pad = 2;

const refClean = computed(() => props.reference.map(v => (v == null || Number.isNaN(Number(v)) ? null : Number(v))));
const scale = computed(() => {
  const all = [...valid.value, ...refClean.value.filter(v => v != null)];
  const min = Math.min(...all, 0);
  const max = props.max ?? Math.max(...all);
  const span = max - min || 1;
  const n = Math.max(1, clean.value.length - 1, refClean.value.length - 1);
  return {
    x: i => pad + (i / n) * (props.width - pad * 2),
    y: v => props.height - pad - ((v - min) / span) * (props.height - pad * 2),
    base: props.height - pad - ((0 - min) / span) * (props.height - pad * 2),
  };
});

const points = computed(() => clean.value.map((v, i) => (v == null ? null : [scale.value.x(i), scale.value.y(v)])).filter(Boolean));
const refLine = computed(() => refClean.value
  .map((v, i) => (v == null ? null : [scale.value.x(i), scale.value.y(v)]))
  .filter(Boolean)
  .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`)
  .join(' '));
const line = computed(() => points.value.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' '));
const area = computed(() => {
  if (points.value.length < 2) return '';
  const first = points.value[0];
  const last = points.value.at(-1);
  return `${line.value} L${last[0].toFixed(1)},${scale.value.base.toFixed(1)} L${first[0].toFixed(1)},${scale.value.base.toFixed(1)} Z`;
});
const length = computed(() => {
  let total = 0;
  for (let i = 1; i < points.value.length; i += 1) {
    total += Math.hypot(points.value[i][0] - points.value[i - 1][0], points.value[i][1] - points.value[i - 1][1]);
  }
  return Math.ceil(total) || 1;
});
const bars = computed(() => {
  const n = clean.value.length || 1;
  const slot = (props.width - pad * 2) / n;
  const w = Math.max(2, slot - 3);
  return clean.value.map((v, i) => {
    const y = v == null ? scale.value.base : scale.value.y(v);
    return {
      x: pad + i * slot + (slot - w) / 2,
      y: Math.min(y, scale.value.base),
      w,
      h: Math.max(1, Math.abs(scale.value.base - y)),
      last: i === n - 1,
      // Negativas: crecen hacia abajo desde cero.
      neg: y > scale.value.base,
      delay: `${stagger(i, STAGGER_PUNTO)}ms`,
    };
  });
});
const stroke = computed(() => props.color || 'var(--dom, var(--naranjo))');
const lastColor = computed(() => props.accent || stroke.value);
</script>

<template>
  <svg
    v-if="valid.length >= 2"
    ref="svg"
    :width="width"
    :height="height"
    :viewBox="`0 0 ${width} ${height}`"
    role="img"
    :aria-label="label || 'Tendencia'"
    :class="['sparkline block max-w-full', drawn && 'is-drawn']"
    :style="tiempos"
    :data-entrada="entrada.estado.value"
    preserveAspectRatio="none"
  >
    <template v-if="type === 'bar'">
      <rect
        v-for="(b, i) in bars"
        :key="i"
        :x="b.x"
        :y="b.y"
        :width="b.w"
        :height="b.h"
        :fill="b.last ? lastColor : stroke"
        :fill-opacity="b.last || accent ? 1 : 0.45"
        :class="['sparkline__bar', b.neg && 'sparkline__bar--neg']"
        :style="{ '--d': b.delay }"
      />
    </template>
    <template v-else>
      <path v-if="refLine" :d="refLine" fill="none" stroke="var(--chart-3, var(--muted-fg))" stroke-width="1.25" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" class="sparkline__ref" />
      <path :d="area" :fill="stroke" fill-opacity="0.12" stroke="none" class="sparkline__area" />
      <path
        :d="line"
        fill="none"
        :stroke="stroke"
        stroke-width="1.75"
        stroke-linejoin="round"
        stroke-linecap="round"
        class="sparkline__line"
        :stroke-dasharray="length"
        :stroke-dashoffset="drawn ? 0 : length"
      />
      <circle v-if="points.length" :cx="points.at(-1)[0]" :cy="points.at(-1)[1]" r="2.5" :fill="lastColor" class="sparkline__dot" />
    </template>
  </svg>
</template>

<style scoped>
.sparkline__bar {
  transform-box: fill-box;
  transform-origin: bottom;
}
.sparkline__bar--neg {
  transform-origin: top;
}
@media (prefers-reduced-motion: no-preference) {
  .sparkline__line {
    transition: stroke-dashoffset var(--cm-spark) var(--cm-ease) var(--cm-retraso);
  }
  /* El punto final y el relleno llegan cuando la línea termina (80 % del trazo, ya cubierto). */
  .sparkline__dot,
  .sparkline__area {
    opacity: 0;
    transition: opacity var(--cm-capa) var(--cm-ease) calc(var(--cm-retraso) + var(--cm-spark) * 0.8);
  }
  .sparkline__bar {
    transform: scaleY(0);
    transition: transform var(--cm-spark) var(--cm-ease);
    transition-delay: calc(var(--cm-retraso) + var(--d, 0ms));
  }
  .is-drawn .sparkline__dot,
  .is-drawn .sparkline__area {
    opacity: 1;
  }
  .is-drawn .sparkline__bar {
    transform: scaleY(1);
  }
}
</style>
