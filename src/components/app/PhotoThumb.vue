<script setup>
// Fotografía de obra. Si no carga, muestra "Sin archivo".
import { ref, watch } from 'vue';
import { ImageOff } from '@lucide/vue';
import { cn } from '@/lib/utils';

const props = defineProps({
  src: { type: String, default: '' },
  alt: { type: String, default: '' },
  compact: { type: Boolean, default: false },
  loading: { type: String, default: 'lazy' },
  class: { type: [String, Array, Object], default: '' },
});

const failed = ref(!props.src);
watch(() => props.src, v => { failed.value = !v; });
</script>

<template>
  <img
    v-if="!failed"
    :src="src"
    :alt="alt"
    :loading="loading"
    :class="cn('object-cover', props.class)"
    @error="failed = true"
  />
  <span
    v-else
    role="img"
    :aria-label="alt ? `${alt} (archivo no disponible)` : 'Archivo no disponible'"
    :class="cn('flex flex-col items-center justify-center gap-1 border border-dashed border-border bg-surface-2 text-muted-foreground', props.class)"
  >
    <ImageOff :class="compact ? 'size-4' : 'size-5'" aria-hidden="true" />
    <span v-if="!compact" class="text-xs">Sin archivo</span>
  </span>
</template>
