<script setup>
// Anillo de progreso SVG. Entra una vez por sesión con barrido desde las 12; la cifra cuenta a la par.
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { num } from '@/lib/format';
import { countTo } from '@/lib/motion';
import { DATA, cssTiempos, idDeGrafico, useChartEntrance } from '@/lib/chartMotion';

const props = defineProps({
  value: { type: Number, default: null },
  max: { type: Number, default: 100 },
  size: { type: Number, default: 40 },
  stroke: { type: Number, default: 4 },
  color: { type: String, default: '' },
  label: { type: String, default: '' },
  decimals: { type: Number, default: 0 },
  showValue: { type: Boolean, default: true },
  // Marca opcional (p. ej. programado) como un tic sobre el anillo.
  reference: { type: Number, default: null },
  // Tramo opcional a continuación del valor (p. ej. EDP en revisión), en gris rayado.
  pending: { type: Number, default: null },
  // Entrada compartida (p. ej. con la cifra que va al lado del anillo, para que cuenten a la par).
  entrada: { type: Object, default: null },
});

const svg = ref(null);
const hasValue = computed(() => typeof props.value === 'number' && Number.isFinite(props.value));
const entrada = props.entrada || useChartEntrance(svg, {
  id: () => idDeGrafico('anillo', props.label),
  ready: () => hasValue.value,
  total: DATA,
  auto: true,
});
const mounted = entrada.mostrar;

const ratio = computed(() => (hasValue.value ? Math.min(1, Math.max(0, props.value / (props.max || 100))) : 0));
const r = computed(() => (props.size - props.stroke) / 2);
const c = computed(() => 2 * Math.PI * r.value);
const offset = computed(() => c.value * (1 - (mounted.value ? ratio.value : 0)));
// Tramo pendiente: arranca donde termina el valor y entra con él.
const pendingRatio = computed(() => {
  const v = Number(props.pending);
  if (!Number.isFinite(v) || v <= 0) return 0;
  return Math.min(1 - ratio.value, Math.max(0, v / (props.max || 100)));
});
const pendingDash = computed(() => `${c.value * (mounted.value ? pendingRatio.value : 0)} ${c.value}`);
const pendingRotate = computed(() => -90 + ratio.value * 360);
const patternId = `ring-rayado-${Math.random().toString(36).slice(2, 8)}`;
const refAngle = computed(() => {
  if (typeof props.reference !== 'number') return null;
  const a = Math.min(1, Math.max(0, props.reference / (props.max || 100))) * 2 * Math.PI - Math.PI / 2;
  const mid = props.size / 2;
  const inner = r.value - props.stroke / 2 - 1;
  const outer = r.value + props.stroke / 2 + 1;
  return { x1: mid + inner * Math.cos(a), y1: mid + inner * Math.sin(a), x2: mid + outer * Math.cos(a), y2: mid + outer * Math.sin(a) };
});
// Cifra del centro: cuenta junto con el barrido en la entrada; después transiciona desde el valor anterior.
const counted = ref(mounted.value && hasValue.value ? props.value : 0);
let counter = null;
watch([mounted, () => props.value], ([visible, value]) => {
  if (!visible || typeof value !== 'number') return;
  counter?.stop();
  const delay = entrada.animar.value ? entrada.retraso.value / 1000 : 0;
  counter = countTo(counted.value, value, v => { counted.value = v; }, DATA / 1000, delay);
}, { immediate: true });
onBeforeUnmount(() => counter?.stop());
const text = computed(() => (hasValue.value ? num(props.value, props.decimals) : '—'));
const shownText = computed(() => (hasValue.value ? num(counted.value, props.decimals) : '—'));
const fontSize = computed(() => Math.max(10, Math.round(props.size * 0.26)));
// Con max distinto de 100 es un conteo ("3 de 3"), no un porcentaje.
const aria = computed(() => {
  const value = !hasValue.value ? 'sin dato' : props.max === 100 ? `${text.value} %` : `${text.value} de ${num(props.max)}`;
  return `${props.label ? `${props.label}: ` : ''}${value}`;
});
const tiempos = computed(() => cssTiempos(entrada.animar.value ? entrada.retraso.value : 0));
</script>

<template>
  <svg
    ref="svg"
    :width="size"
    :height="size"
    :viewBox="`0 0 ${size} ${size}`"
    role="img"
    :aria-label="aria"
    class="progress-ring shrink-0"
    :style="tiempos"
    :data-entrada="entrada.estado.value"
  >
    <defs v-if="pendingRatio > 0">
      <pattern :id="patternId" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="4" height="4" class="progress-ring__pending-bg" />
        <line x1="0" y1="0" x2="0" y2="4" class="progress-ring__pending-line" stroke-width="1.5" />
      </pattern>
    </defs>
    <circle :cx="size / 2" :cy="size / 2" :r="r" fill="none" class="progress-ring__track" :stroke-width="stroke" />
    <circle
      v-if="pendingRatio > 0"
      :cx="size / 2"
      :cy="size / 2"
      :r="r"
      fill="none"
      class="progress-ring__pending"
      :stroke="`url(#${patternId})`"
      :stroke-width="stroke"
      :stroke-dasharray="pendingDash"
      :transform="`rotate(${pendingRotate} ${size / 2} ${size / 2})`"
    />
    <circle
      :cx="size / 2"
      :cy="size / 2"
      :r="r"
      fill="none"
      class="progress-ring__fill"
      :stroke="color || 'var(--dom, var(--naranjo))'"
      :stroke-width="stroke"
      stroke-linecap="butt"
      :stroke-dasharray="c"
      :stroke-dashoffset="offset"
      :transform="`rotate(-90 ${size / 2} ${size / 2})`"
    />
    <line
      v-if="refAngle"
      :x1="refAngle.x1"
      :y1="refAngle.y1"
      :x2="refAngle.x2"
      :y2="refAngle.y2"
      class="progress-ring__ref"
      stroke-width="1.5"
    />
    <text
      v-if="showValue"
      :x="size / 2"
      :y="size / 2"
      text-anchor="middle"
      dominant-baseline="central"
      class="progress-ring__text"
      :font-size="fontSize"
     aria-hidden="true">{{ shownText }}</text>
  </svg>
</template>

<style scoped>
.progress-ring__track {
  stroke: var(--border);
}
@media (prefers-reduced-motion: no-preference) {
  .progress-ring__fill {
    transition: stroke-dashoffset var(--cm-data) var(--cm-ease) var(--cm-retraso);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .progress-ring__pending {
    transition: stroke-dasharray var(--cm-data) var(--cm-ease) var(--cm-retraso);
  }
}
.progress-ring__pending-bg {
  fill: var(--border);
}
.progress-ring__pending-line {
  stroke: var(--muted-fg);
}
.progress-ring__ref {
  stroke: var(--fg);
}
.progress-ring__text {
  fill: var(--fg);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
