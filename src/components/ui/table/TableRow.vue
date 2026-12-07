<script setup>
import { cn } from "@/lib/utils";

const props = defineProps({
  class: {
    type: [Boolean, null, String, Object, Array],
    required: false,
    skipCheck: true,
  },
});
</script>

<template>
  <tr
    data-slot="table-row"
    :class="
      cn(
        'hover:bg-layer-hover data-[state=selected]:bg-muted border-b border-border transition-colors',
        props.class,
      )
    "
  >
    <slot />
  </tr>
</template>
