<script setup>
// Cabecera de página: título, subtítulo, acciones y tabs.
import { computed } from 'vue';
import { DOMAINS } from '@/lib/palette';

const props = defineProps({
  title: { type: String, required: true },
  meta: { type: String, default: '' },
  as: { type: String, default: 'h1' },
  // Dominio de la vista: se conserva por compatibilidad; ya no pinta la cabecera.
  domain: { type: String, default: '' },
  icon: { type: [Object, Function], default: null },
});

const dom = computed(() => DOMAINS[props.domain] || null);
</script>

<template>
  <header :class="['flex flex-col gap-3', $slots.tabs ? 'border-b border-border' : 'pb-2', dom?.className]">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex min-w-0 flex-col gap-1">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-2">
          <slot name="leading" />
          <component :is="icon" v-if="icon" :size="20" class="shrink-0 text-muted-fg" aria-hidden="true" />
          <component :is="as" class="page-title text-xl font-normal text-foreground sm:text-2xl">
            {{ title }}
          </component>
          <slot name="status" />
        </div>
        <div v-if="meta || $slots.meta" class="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <slot name="meta">{{ meta }}</slot>
        </div>
      </div>
      <div v-if="$slots.actions" class="flex flex-wrap items-center gap-2">
        <slot name="actions" />
      </div>
    </div>
    <div v-if="$slots.tabs" class="-mb-px">
      <slot name="tabs" />
    </div>
  </header>
</template>

<style scoped>
.page-title {
  letter-spacing: -0.01em;
}
/* Título de página con una barra de marca en naranjo a la izquierda. */
h1.page-title {
  position: relative;
  padding-left: 14px;
}
h1.page-title::before {
  content: '';
  position: absolute;
  left: 0;
  top: 18%;
  bottom: 18%;
  width: 4px;
  border-radius: 2px;
  background: var(--naranjo);
}
</style>
