<script setup>
// Ilustración de estado vacío: planta en líneas de plano que se dibuja una vez al montar.
const STROKES = [
  // Muros exteriores con vano de puerta abajo.
  'M10 8H86V48H52M40 48H10V8',
  // Tabique interior.
  'M56 8V30',
  // Giro de la puerta (hoja y arco).
  'M40 48V36M40 36A12 12 0 0 1 52 48',
  // Cota superior con sus remates.
  'M10 3H86M10 1V5M86 1V5',
  // Eje del recinto chico.
  'M71 14V42',
];
</script>

<template>
  <svg
    class="plan-sketch"
    width="96"
    height="56"
    viewBox="0 0 96 56"
    fill="none"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path
      v-for="(d, i) in STROKES"
      :key="i"
      :d="d"
      pathLength="1"
      :stroke-width="i === 0 ? 1.5 : 1"
      :stroke-opacity="i >= 3 ? 0.55 : 1"
      :stroke-dasharray="i === 4 ? '0.04 0.03' : undefined"
      class="plan-sketch__line"
      :class="i === 4 && 'plan-sketch__line--axis'"
      :style="{ '--i': i }"
    />
  </svg>
</template>

<style scoped>
.plan-sketch__line:not(.plan-sketch__line--axis) {
  stroke-dasharray: 1;
  stroke-dashoffset: 0;
}
@keyframes plan-sketch-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
@keyframes plan-sketch-fade {
  from { opacity: 0; }
  to { opacity: 1; }
}
@media (prefers-reduced-motion: no-preference) {
  .plan-sketch__line:not(.plan-sketch__line--axis) {
    animation: plan-sketch-draw 800ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
    animation-delay: calc(var(--i) * 80ms);
  }
  .plan-sketch__line--axis {
    animation: plan-sketch-fade 400ms cubic-bezier(0.16, 1, 0.3, 1) 400ms backwards;
  }
}
</style>
