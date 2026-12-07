<script setup>
// Avatar con iniciales en gris neutro. No muestra fotos de personas.
import { computed } from 'vue';
import { initials } from '@/lib/palette';

const props = defineProps({
  name: { type: String, default: '' },
  cargo: { type: String, default: '' },
  size: { type: Number, default: 24 },
});

const vars = computed(() => ({
  color: 'var(--fg-2)',
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${Math.max(10, Math.round(props.size * 0.42))}px`,
}));
</script>

<template>
  <span
    class="inline-grid shrink-0 place-items-center rounded-full bg-tag font-semibold leading-none"
    :style="vars"
    :title="cargo ? `${name} · ${cargo}` : name"
    aria-hidden="true"
  >{{ initials(name) }}</span>
</template>
