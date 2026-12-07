<script setup>
// Texto con cifras: solo los números van en Geist Mono ("86 días" → <mono>86</mono> días).
import { computed } from 'vue';
import { splitNumeric } from '@/lib/format';

const props = defineProps({
  text: { type: [String, Number], default: '' },
});

const parts = computed(() => splitNumeric(props.text));
</script>

<template>
  <span class="tabular-nums"><template v-for="(p, i) in parts" :key="i"><span v-if="p.num" class="font-mono">{{ p.text }}</span><template v-else>{{ p.text }}</template></template></span>
</template>
