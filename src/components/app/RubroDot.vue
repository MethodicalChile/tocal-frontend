<script setup>
// Rubro como texto neutro, sin punto de color.
import { computed } from 'vue';
import { rubroKey, rubroLabel } from '@/lib/rubro';

const props = defineProps({ obra: { type: Object, default: null } });
const key = computed(() => rubroKey(props.obra));
</script>

<template>
  <span class="inline-flex items-center whitespace-nowrap text-sm text-fg-2">{{ rubroLabel(key) }}</span>
</template>
