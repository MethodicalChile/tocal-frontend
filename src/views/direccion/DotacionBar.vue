<script setup>
// Personas en obra: Tocal + subcontrato contra la referencia de 1 persona por 1.000 UF.
import { computed, ref } from 'vue';
import { num } from '@/lib/format';
import { DATA, cssTiempos, idDeGrafico, useChartEntrance } from '@/lib/chartMotion';

const props = defineProps({
  personas: { type: Object, default: null },
  label: { type: String, default: 'Personas en obra' },
});

const tocal = computed(() => Number(props.personas?.tocal) || 0);
const sub = computed(() => Number(props.personas?.subcontrato) || 0);
const total = computed(() => tocal.value + sub.value);
const ref_ = computed(() => (props.personas?.referencia == null ? null : Number(props.personas.referencia)));
const escala = computed(() => Math.max(total.value, ref_.value || 0, 1));
const pct = v => (v / escala.value) * 100;

const track = ref(null);
const entrada = useChartEntrance(track, {
  id: () => idDeGrafico('dotacion', props.label),
  ready: () => total.value > 0,
  total: DATA,
  auto: true,
});
const tramo = DATA / 2;
const seg = (v, i, color) => ({
  width: entrada.mostrar.value ? `${pct(v)}%` : '0%',
  backgroundColor: color,
  '--tramo': `${tramo}ms`,
  '--paso': `${entrada.animar.value ? i * tramo : 0}ms`,
});
const aria = computed(() => {
  if (!props.personas) return `${props.label}: sin registro de dotación`;
  const base = `${props.label}: ${num(tocal.value)} de Tocal y ${num(sub.value)} de subcontrato`;
  return ref_.value == null ? base : `${base}, referencia ${num(ref_.value)}`;
});
</script>

<template>
  <div
    ref="track"
    class="relative h-2 w-full overflow-visible"
    role="img"
    :aria-label="aria"
    :style="cssTiempos(entrada.animar.value ? entrada.retraso.value : 0)"
    :data-entrada="entrada.estado.value"
  >
    <div class="flex h-full w-full gap-px overflow-hidden rounded-xs bg-muted">
      <div class="dotacion-bar__seg h-full" :style="seg(tocal, 0, 'var(--d-personas)')" />
      <div class="dotacion-bar__seg h-full" :style="seg(sub, 1, 'var(--chart-3)')" />
    </div>
    <span
      v-if="ref_ != null"
      class="absolute -top-0.5 -bottom-0.5 w-0.5 bg-fg"
      :style="{ left: `calc(${pct(ref_)}% - 1px)` }"
      aria-hidden="true"
    />
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .dotacion-bar__seg {
    transition: width var(--tramo) var(--cm-ease) calc(var(--cm-retraso) + var(--paso));
  }
}
</style>
