<script setup>
// Select nativo con el estilo de los controles. options: [{ value, label }] o [[value, label]].
import { computed } from 'vue';
import { cn } from '@/lib/utils';

defineOptions({ inheritAttrs: false });

const model = defineModel({ type: [String, Number, Boolean, null], default: '' });
const props = defineProps({
  options: { type: Array, default: () => [] },
  placeholder: { type: String, default: '' },
  size: { type: String, default: 'default' },
  class: { type: [String, Array, Object], default: '' },
});

const normalized = computed(() =>
  props.options.map(o => (Array.isArray(o) ? { value: o[0], label: o[1] } : typeof o === 'object' ? o : { value: o, label: String(o) })),
);
</script>

<template>
  <select
    v-model="model"
    v-bind="$attrs"
    :class="cn(
      'min-w-24 rounded-none border-0 border-b border-input bg-field py-1.5 pl-2 pr-8 text-sm leading-[1.25] text-fg outline-none transition-colors duration-100 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
      size === 'sm' ? 'h-7 py-1' : 'h-8',
      props.class,
    )"
  >
    <option v-if="placeholder" value="">{{ placeholder }}</option>
    <slot>
      <option v-for="o in normalized" :key="String(o.value)" :value="o.value" :disabled="o.disabled">{{ o.label }}</option>
    </slot>
  </select>
</template>
