<script setup>
// KPI: label, cifra, variación y sparkline. La cifra cuenta desde 0 la primera vez, junto con su sparkline; fuera de meta va en rojo.
import { computed, ref } from 'vue';
import { ArrowDownRight, ArrowRight, ArrowUpRight } from '@lucide/vue';
import { DOMAINS } from '@/lib/palette';
import { num } from '@/lib/format';
import Sparkline from './Sparkline.vue';
import AnimatedNumber from './AnimatedNumber.vue';
import { DATA, SPARK, STAGGER_TOPE, cssTiempos, idDeGrafico, stagger, useChartEntrance } from '@/lib/chartMotion';

const props = defineProps({
  label: { type: String, required: true },
  value: { type: [Number, String], default: null },
  decimals: { type: Number, default: 0 },
  unit: { type: String, default: '' },
  prefix: { type: String, default: '' },
  domain: { type: String, default: 'marca' },
  icon: { type: [Object, Function], default: null },
  delta: { type: Number, default: null },
  deltaSuffix: { type: String, default: '' },
  deltaLabel: { type: String, default: '' },
  // true: subir es bueno (verde); false: subir es malo (rojo).
  higherIsBetter: { type: Boolean, default: true },
  spark: { type: Array, default: () => [] },
  sparkType: { type: String, default: 'line' },
  sparkLabel: { type: String, default: '' },
  hint: { type: String, default: '' },
  offTarget: { type: Boolean, default: false },
  // Si la figura o la sparkline aún no llegan, la entrada espera para que entren junto con la cifra.
  loading: { type: Boolean, default: false },
});

const card = ref(null);
const conSpark = computed(() => props.spark.length >= 2);
const entrada = useChartEntrance(card, {
  id: () => idDeGrafico('kpi', props.label),
  ready: () => !props.loading && (typeof props.value === 'number' || conSpark.value),
  total: () => (conSpark.value ? SPARK : DATA),
  auto: true,
});

// Figura propia (slot): marcas .kpi-fig-barra (crece) o .kpi-fig-celda (opacidad) con paso(i, n).
const tiempos = computed(() => cssTiempos(entrada.animar.value ? entrada.retraso.value : 0));
function paso(i, n) {
  if (!entrada.animar.value) return {};
  const d = n > 1 ? Math.min(stagger(i), (STAGGER_TOPE * i) / (n - 1)) : 0;
  return { '--d': `${Math.round(d)}ms`, '--dur': `${Math.round(DATA - d)}ms` };
}

const display = computed(() => {
  if (props.value == null || props.value === '') return '—';
  if (typeof props.value === 'number') return num(props.value, props.decimals);
  return props.value;
});

const deltaTone = computed(() => {
  if (props.delta == null || props.delta === 0) return 'neutral';
  const up = props.delta > 0;
  return up === props.higherIsBetter ? 'ok' : 'bad';
});
const DeltaIcon = computed(() => (props.delta > 0 ? ArrowUpRight : props.delta < 0 ? ArrowDownRight : ArrowRight));
const deltaText = computed(() => {
  if (props.delta == null) return '';
  const sign = props.delta > 0 ? '+' : props.delta < 0 ? '−' : '±';
  return `${sign}${num(Math.abs(props.delta), props.decimals)}${props.deltaSuffix ? ` ${props.deltaSuffix}` : ''}`;
});
const domainCls = computed(() => (props.offTarget ? 'dom-bad' : DOMAINS[props.domain]?.className || ''));
// Último punto de la sparkline en el color del dato (o rojo si está fuera de meta).
const sparkAccent = computed(() => (props.offTarget ? 'var(--bad)' : 'var(--dom, var(--fg))'));
</script>

<template>
  <article
    ref="card"
    :class="['kpi-card card-lift flex min-w-0 flex-col gap-4 bg-card p-5', domainCls]"
    :data-off-target="offTarget || undefined"
  >
    <div class="flex items-center gap-2">
      <component :is="icon" v-if="icon" :size="16" class="shrink-0 text-muted-fg" aria-hidden="true" />
      <h3 class="truncate text-sm font-normal text-muted-fg">{{ label }}</h3>
    </div>

    <p class="flex min-w-0 items-baseline gap-1 leading-none">
      <span v-if="prefix" class="text-sm text-muted-fg">{{ prefix }}</span>
      <AnimatedNumber
        v-if="typeof value === 'number'"
        :value="value"
        :decimals="decimals"
        :entrada="entrada"
        :duration="conSpark ? SPARK : DATA"
        :class="['kpi-card__value truncate font-light', offTarget ? 'text-bad' : 'text-fg']"
      />
      <span v-else :class="['kpi-card__value truncate font-light tabular-nums', offTarget ? 'text-bad' : 'text-fg']">{{ display }}</span>
      <span v-if="unit && display !== '—'" class="text-sm text-muted-fg">{{ unit }}</span>
    </p>

    <!-- Figura en su propia fila, para que las tarjetas queden alineadas entre sí. -->
    <div v-if="spark.length >= 2" class="min-w-0">
      <Sparkline :values="spark" :entrada="entrada" :type="sparkType" color="var(--spark)" :accent="sparkAccent" :width="280" :height="40" class="h-10 w-full" :label="sparkLabel || `Tendencia de ${label.toLowerCase()}`" />
    </div>
    <div v-else-if="$slots.figure" :class="['kpi-card__figure flex min-w-0 flex-col', entrada.mostrar.value && 'is-shown']" :style="tiempos">
      <slot name="figure" :paso="paso" />
    </div>

    <p class="mt-auto flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-fg">
      <span
        v-if="delta != null"
        :class="[
          'inline-flex items-center gap-0.5 font-medium tabular-nums',
          deltaTone === 'ok' && 'text-ok',
          deltaTone === 'bad' && 'text-bad',
          deltaTone === 'neutral' && 'text-fg-2',
        ]"
      >
        <component :is="DeltaIcon" :size="12" aria-hidden="true" />
        {{ deltaText }}
      </span>
      <span v-if="deltaLabel && delta != null">{{ deltaLabel }}</span>
      <span v-if="hint">{{ hint }}</span>
    </p>
  </article>
</template>

<style scoped>
.kpi-card__value {
  font-size: 2rem;
  line-height: 2.5rem;
  letter-spacing: 0;
}
@media (max-width: 640px) {
  .kpi-card__value {
    font-size: 1.75rem;
    line-height: 2.25rem;
  }
}
/* Entrada de la figura propia: barras desde la base y celdas con opacidad, en orden. */
@media (prefers-reduced-motion: no-preference) {
  .kpi-card__figure :slotted(.kpi-fig-barra) {
    transform-origin: bottom;
    transition: transform var(--dur, var(--cm-data)) var(--cm-ease) calc(var(--cm-retraso) + var(--d, 0ms));
  }
  .kpi-card__figure :slotted(.kpi-fig-celda) {
    transition: opacity var(--dur, var(--cm-data)) var(--cm-ease) calc(var(--cm-retraso) + var(--d, 0ms));
  }
  .kpi-card__figure:not(.is-shown) :slotted(.kpi-fig-barra) {
    transform: scaleY(0);
  }
  .kpi-card__figure:not(.is-shown) :slotted(.kpi-fig-celda) {
    opacity: 0;
  }
}
</style>
