<script setup>
// Cifra con barra plana. `reference` marca una referencia (p. ej. avance programado).
import { computed, ref } from 'vue';
import { cn } from '@/lib/utils';
import { num } from '@/lib/format';
import { DATA, cssTiempos, idDeGrafico, useChartEntrance } from '@/lib/chartMotion';

const props = defineProps({
  label: { type: String, default: '' },
  value: { type: Number, default: null },
  max: { type: Number, default: 100 },
  suffix: { type: String, default: '%' },
  decimals: { type: Number, default: 0 },
  reference: { type: Number, default: null },
  referenceLabel: { type: String, default: 'Programado' },
  tone: { type: String, default: 'accent' },
  // Color CSS de la barra (p. ej. el de la obra); manda sobre tone.
  color: { type: String, default: '' },
  class: { type: [String, Array, Object], default: '' },
});

const FILL = {
  accent: 'bg-primary',
  neutral: 'bg-grafito',
  ok: 'bg-ok',
  warn: 'bg-warn',
  bad: 'bg-bad',
};

const hasValue = computed(() => typeof props.value === 'number' && Number.isFinite(props.value));
const ratio = v => Math.min(100, Math.max(0, (v / (props.max || 100)) * 100));
const meter = ref(null);
const entrada = useChartEntrance(meter, {
  id: () => idDeGrafico('metrica', props.label),
  ready: () => hasValue.value,
  total: DATA,
  auto: true,
});
const shown = entrada.mostrar;
const width = computed(() => (hasValue.value && shown.value ? ratio(props.value) : 0));
const refPos = computed(() => (typeof props.reference === 'number' ? ratio(props.reference) : null));
const display = computed(() =>
  hasValue.value
    ? num(props.value, props.decimals)
    : '—',
);
</script>

<template>
  <div :class="cn('flex min-w-0 flex-col gap-1.5', props.class)">
    <div class="flex items-baseline justify-between gap-3">
      <span v-if="label" class="truncate text-xs font-medium text-muted-foreground">{{ label }}</span>
      <span class="text-sm font-semibold tabular-nums text-foreground">
        {{ display }}<span v-if="hasValue && suffix" class="font-normal text-muted-foreground">{{ '\u00a0' + suffix }}</span>
      </span>
    </div>
    <div
      ref="meter"
      class="relative h-1 w-full overflow-hidden bg-muted"
      role="meter"
      :aria-label="label || 'Indicador'"
      aria-valuemin="0"
      :aria-valuemax="max"
      :aria-valuenow="hasValue ? value : undefined"
      :style="cssTiempos(entrada.animar.value ? entrada.retraso.value : 0)"
      :data-entrada="entrada.estado.value"
    >
      <div :class="cn('metric-inline__fill h-full', !color && (FILL[tone] || FILL.accent))" :style="{ width: `${width}%`, backgroundColor: color || undefined }" />
      <span
        v-if="refPos !== null"
        class="absolute inset-y-0 w-0.5 bg-foreground"
        :style="{ left: `${refPos}%` }"
        :title="`${referenceLabel}: ${num(reference, decimals)} ${suffix}`"
      />
    </div>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .metric-inline__fill {
    transition: width var(--cm-data) var(--cm-ease) var(--cm-retraso);
  }
}
</style>
