<script setup>
// Ícono de módulo monocromo en gris, sin cuadrito de fondo. `domain` se conserva por compatibilidad.
import { computed } from 'vue';
import { DOMAINS } from '@/lib/palette';

const props = defineProps({
  icon: { type: [Object, Function], required: true },
  domain: { type: String, default: '' },
  size: { type: Number, default: 28 },
});

const cls = computed(() => DOMAINS[props.domain]?.className || '');
const box = computed(() => ({ width: `${props.size}px`, height: `${props.size}px` }));
</script>

<template>
  <span
    :class="['inline-grid shrink-0 place-items-center text-muted-fg', cls]"
    :style="box"
    aria-hidden="true"
  >
    <component :is="icon" :size="Math.round(size * 0.57)" />
  </span>
</template>
