<script setup>
// Bloque de la grilla 2×2 del resumen de obra: título, contenido y "Ver detalle".
import { RouterLink } from 'vue-router';
import { computed } from 'vue';
import { ArrowRight } from '@lucide/vue';
import { DOMAINS } from '@/lib/palette';

const props = defineProps({
  // Dominio del bloque: cuadro de color junto al título (azul plazos, ámbar presupuesto…).
  domain: { type: String, default: '' },
  title: { type: String, required: true },
  to: { type: [String, Object], default: '' },
  linkLabel: { type: String, default: 'Ver detalle' },
});
const dom = computed(() => DOMAINS[props.domain]?.className || '');
</script>

<template>
  <section :class="['flex min-w-0 flex-col gap-3 bg-card p-4', dom]" :aria-label="title">
    <div class="flex items-center justify-between gap-3">
      <h2 class="flex items-center gap-2 text-sm font-semibold text-fg">
        {{ title }}
      </h2>
      <RouterLink
        v-if="to"
        :to="to"
        class="inline-flex items-center gap-1 rounded-sm text-sm text-muted-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        :aria-label="`${linkLabel}: ${title}`"
      >
        {{ linkLabel }}
        <ArrowRight :size="14" aria-hidden="true" />
      </RouterLink>
    </div>
    <slot />
  </section>
</template>
