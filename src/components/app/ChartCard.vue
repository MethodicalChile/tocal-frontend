<script setup>
// Tarjeta de gráfico. `domain` fija --dom para las marcas; `accent` se conserva por compatibilidad.
import { computed } from 'vue';
import { DOMAINS } from '@/lib/palette';

const props = defineProps({
  title: { type: String, required: true },
  unit: { type: String, default: '' },
  description: { type: String, default: '' },
  domain: { type: String, default: '' },
  empty: { type: Boolean, default: false },
  emptyText: { type: String, default: 'Aún no hay datos para este gráfico.' },
  as: { type: String, default: 'h2' },
  accent: { type: Boolean, default: false },
});

const cls = computed(() => DOMAINS[props.domain]?.className || '');
</script>

<template>
  <figure
    :class="[
      'chart-card card-lift flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-card p-4',
      cls,
    ]"
  >
    <figcaption class="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
      <div class="flex min-w-0 items-center gap-2">
        <component :is="as" class="truncate text-sm font-semibold text-fg">{{ title }}</component>
        <span v-if="unit" class="shrink-0 text-xs text-muted-fg">({{ unit }})</span>
      </div>
      <div v-if="$slots.actions" class="flex items-center gap-2">
        <slot name="actions" />
      </div>
      <p v-if="description" class="basis-full text-xs text-muted-fg">{{ description }}</p>
    </figcaption>
    <div v-if="empty" role="status" class="grid min-h-24 flex-1 place-items-center bg-surface-2 px-4 py-6 text-center text-sm text-muted-fg">
      {{ emptyText }}
    </div>
    <slot v-else />
  </figure>
</template>
