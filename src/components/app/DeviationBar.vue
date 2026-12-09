<script setup>
// Barra real frente a programado, con la desviación en rojo (atraso) o verde (adelanto).
import { computed, ref } from 'vue';
import { num } from '@/lib/format';
import { CAPA, DATA, cssTiempos, idDeGrafico, useChartEntrance } from '@/lib/chartMotion';

const props = defineProps({
  real: { type: Number, default: null },
  programado: { type: Number, default: null },
  color: { type: String, default: '' },
  label: { type: String, default: 'Avance real frente a programado' },
  height: { type: Number, default: 8 },
});

const bar = ref(null);
const entrada = useChartEntrance(bar, {
  id: () => idDeGrafico('desviacion', props.label),
  ready: () => typeof props.real === 'number',
  total: DATA + CAPA,
  auto: true,
});
const shown = entrada.mostrar;
const tiempos = computed(() => cssTiempos(entrada.animar.value ? entrada.retraso.value : 0));

const clamp = v => Math.min(100, Math.max(0, Number(v) || 0));
const has = v => typeof v === 'number' && Number.isFinite(v);
const r = computed(() => (has(props.real) ? clamp(props.real) : 0));
const pr = computed(() => (has(props.programado) ? clamp(props.programado) : null));
const diff = computed(() => (has(props.real) && pr.value != null ? props.real - props.programado : null));
const gap = computed(() => {
  if (diff.value == null || Math.abs(diff.value) < 0.05) return null;
  const from = Math.min(r.value, pr.value);
  return { left: `${from}%`, width: `${Math.abs(r.value - pr.value)}%`, behind: diff.value < 0 };
});
const fillStyle = computed(() => ({
  width: shown.value ? `${diff.value != null && diff.value > 0 ? pr.value : r.value}%` : '0%',
  backgroundColor: props.color || 'var(--dom, var(--naranjo))',
}));
const aria = computed(() => {
  if (!has(props.real)) return `${props.label}: sin dato`;
  const base = `${props.label}: real ${num(props.real, 1)} %`;
  return pr.value == null ? base : `${base}, programado ${num(props.programado, 1)} %, desviación ${num(diff.value, 1)} pp`;
});
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1">
    <div
      ref="bar"
      class="relative w-full overflow-hidden rounded-xs bg-muted"
      :style="[{ height: `${height}px` }, tiempos]"
      role="meter"
      :aria-label="aria"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="has(real) ? real : undefined"
      :data-entrada="entrada.estado.value"
    >
      <div class="deviation-bar__fill absolute inset-y-0 left-0" :style="fillStyle" />
      <div
        v-if="gap"
        class="deviation-bar__fill deviation-bar__gap absolute inset-y-0"
        :class="[gap.behind ? 'deviation-bar__gap--bad' : 'bg-ok', shown && 'is-shown']"
        :style="{ left: gap.left, width: gap.width }"
      />
      <span v-if="pr != null" class="absolute -inset-y-0 w-0.5 bg-fg" :style="{ left: `calc(${pr}% - 1px)` }" />
    </div>
    <slot :diff="diff" />
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .deviation-bar__fill {
    transition: width var(--cm-data) var(--cm-ease) var(--cm-retraso);
  }
  .deviation-bar__gap {
    opacity: 0;
    transition: width var(--cm-data) var(--cm-ease), opacity var(--cm-capa) var(--cm-ease) calc(var(--cm-retraso) + var(--cm-data));
  }
  .deviation-bar__gap.is-shown {
    opacity: 1;
  }
}
/* Atraso: tramo rojo; la cifra de desviación acompaña siempre en texto. */
.deviation-bar__gap--bad {
  background-color: var(--bad);
}
</style>
