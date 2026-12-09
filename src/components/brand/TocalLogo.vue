<script setup>
// Logo vectorial. variant: isotipo | completo; size: alto en px; tone="mono" usa currentColor; sin label es decorativo; draw lo traza (login).
import { computed } from 'vue';
import { TOWERS, ARC_ISOTIPO, ARC_COMPLETO, WORDMARK, VIEWBOX } from './logoGeometry';

const props = defineProps({
  variant: { type: String, default: 'isotipo', validator: v => ['isotipo', 'completo'].includes(v) },
  size: { type: Number, default: 24 },
  tone: { type: String, default: 'color', validator: v => ['color', 'mono'].includes(v) },
  label: { type: String, default: '' },
  draw: { type: Boolean, default: false },
});

const viewBox = computed(() => VIEWBOX[props.variant] || VIEWBOX.isotipo);
const width = computed(() => {
  const [, , w, h] = viewBox.value.split(' ').map(Number);
  return Math.round((props.size * w) / h * 10) / 10;
});
const arc = computed(() => (props.variant === 'completo' ? ARC_COMPLETO : ARC_ISOTIPO));
</script>

<template>
  <svg
    xmlns="http://www.w3.org/2000/svg"
    :viewBox="viewBox"
    :width="width"
    :height="size"
    :class="['tocal-logo', `tocal-logo--${tone}`, draw && 'tocal-logo--draw']"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
    focusable="false"
  >
    <path class="tl-orange tl-shape" :d="TOWERS.back" pathLength="1" :style="{ '--i': 0 }" />
    <path class="tl-concrete tl-shape" :d="TOWERS.concrete" pathLength="1" :style="{ '--i': 1 }" />
    <path class="tl-steel tl-shape" :d="TOWERS.steel" pathLength="1" :style="{ '--i': 2 }" />
    <path class="tl-orange tl-front tl-shape" :d="TOWERS.front" pathLength="1" :style="{ '--i': 3 }" />
    <path class="tl-orange tl-shape" :d="arc" pathLength="1" :style="{ '--i': 4 }" />
    <g v-if="variant === 'completo'" class="tl-word" fill="none" stroke-width="3" stroke-miterlimit="1.5">
      <path v-for="(d, i) in WORDMARK" :key="i" :d="d" pathLength="1" :style="{ '--i': i }" />
    </g>
  </svg>
</template>

<style scoped>
.tocal-logo {
  display: block;
  flex: none;
}

.tocal-logo--color .tl-orange { fill: var(--brand-orange, #f26b21); }
.tocal-logo--color .tl-concrete { fill: var(--brand-concrete, #89898d); }
.tocal-logo--color .tl-steel { fill: var(--brand-steel, #56565b); }
.tocal-logo--color .tl-word { stroke: var(--logo-word, #3a3a3a); }

/* Una tinta: los planos se separan por opacidad para no perder la torre frontal. */
.tocal-logo--mono path { fill: currentColor; }
.tocal-logo--mono .tl-concrete { fill-opacity: 0.55; }
.tocal-logo--mono .tl-steel { fill-opacity: 0.8; }
.tocal-logo--mono .tl-word { stroke: currentColor; }
.tocal-logo--mono .tl-word path { fill: none; }

/* Dibujo del login: contorno (stroke-dashoffset) y luego relleno; el contorno se apaga. */
@keyframes tl-draw {
  0% { stroke-dashoffset: 1; stroke-opacity: 1; fill-opacity: 0; }
  60% { stroke-dashoffset: 0; stroke-opacity: 1; fill-opacity: 0; }
  100% { stroke-dashoffset: 0; stroke-opacity: 0; fill-opacity: 1; }
}
@keyframes tl-write {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
@media (prefers-reduced-motion: no-preference) {
  .tocal-logo--draw .tl-shape {
    stroke-width: 1.5;
    stroke-dasharray: 1;
    stroke-opacity: 0;
    animation: tl-draw 900ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
    animation-delay: calc(var(--i) * 90ms);
  }
  .tocal-logo--draw .tl-orange { stroke: var(--brand-orange, #f26b21); }
  .tocal-logo--draw .tl-concrete { stroke: var(--brand-concrete, #89898d); }
  .tocal-logo--draw .tl-steel { stroke: var(--brand-steel, #56565b); }
  .tocal-logo--draw .tl-word path {
    stroke-dasharray: 1;
    animation: tl-write 500ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
    animation-delay: calc(500ms + var(--i) * 70ms);
  }
}
</style>
