<script setup>
// Estado vacío: dice qué falta y cómo agregarlo. Sin icono usa PlanSketch; con `icon`, solo el ícono.
import { cn } from '@/lib/utils';
import PlanSketch from './PlanSketch.vue';

const props = defineProps({
  title: { type: String, default: 'Sin registros' },
  description: { type: String, default: '' },
  icon: { type: [Object, Function], default: null },
  brand: { type: Boolean, default: false },
  class: { type: [String, Array, Object], default: '' },
});
</script>

<template>
  <div
    role="status"
    :class="cn('flex flex-col items-center justify-center gap-2 px-6 py-10 text-center', props.class)"
  >
    <component :is="icon" v-if="icon && !brand" :size="20" class="text-muted-foreground" aria-hidden="true" />
    <PlanSketch v-else class="mb-1 text-muted-fg/60" />
    <p class="text-sm font-medium text-foreground">{{ title }}</p>
    <p v-if="description" class="max-w-prose text-sm text-muted-foreground">{{ description }}</p>
    <div v-if="$slots.default" class="mt-2 flex flex-wrap items-center justify-center gap-2">
      <slot />
    </div>
  </div>
</template>
