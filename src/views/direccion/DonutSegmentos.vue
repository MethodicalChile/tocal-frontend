<script setup>
// Donut por segmentos con barrido desde las 12. segments: [{ key, value, color, label }]; los en 0 no se dibujan.
import { computed, onMounted, ref } from 'vue';

const props = defineProps({
  segments: { type: Array, default: () => [] },
  size: { type: Number, default: 88 },
  stroke: { type: Number, default: 10 },
  label: { type: String, default: '' },
});

const shown = ref(false);
onMounted(() => requestAnimationFrame(() => { shown.value = true; }));

const r = computed(() => (props.size - props.stroke) / 2);
const c = computed(() => 2 * Math.PI * r.value);
const total = computed(() => props.segments.reduce((t, s) => t + Math.max(0, Number(s.value) || 0), 0));
const GAP = 2;
const arcos = computed(() => {
  const visibles = props.segments.filter(s => Number(s.value) > 0);
  const gap = visibles.length > 1 ? GAP : 0;
  let acumulado = 0;
  return visibles.map(s => {
    const frac = Number(s.value) / (total.value || 1);
    const largo = Math.max(0, frac * c.value - gap);
    const arco = { ...s, largo, offset: -acumulado };
    acumulado += frac * c.value;
    return arco;
  });
});
const aria = computed(() => props.label || props.segments.map(s => `${s.label}: ${s.value}`).join(', '));
</script>

<template>
  <div class="relative inline-grid shrink-0 place-items-center" :style="{ width: `${size}px`, height: `${size}px` }">
    <svg :width="size" :height="size" :viewBox="`0 0 ${size} ${size}`" role="img" :aria-label="aria" class="-rotate-90">
      <circle :cx="size / 2" :cy="size / 2" :r="r" fill="none" stroke="var(--muted)" :stroke-width="stroke" />
      <circle
        v-for="a in arcos"
        :key="a.key"
        class="donut-seg"
        :cx="size / 2"
        :cy="size / 2"
        :r="r"
        fill="none"
        :stroke="a.color"
        :stroke-width="stroke"
        :stroke-dasharray="`${shown ? a.largo : 0} ${c}`"
        :stroke-dashoffset="shown ? a.offset : 0"
      />
    </svg>
    <div class="absolute inset-0 grid place-items-center text-center">
      <slot />
    </div>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .donut-seg {
    transition: stroke-dasharray 700ms var(--ease-emph), stroke-dashoffset 700ms var(--ease-emph);
  }
}
</style>
