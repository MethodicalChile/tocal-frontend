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
  <li
    data-slot="breadcrumb-separator"
    role="presentation"
    aria-hidden="true"
    :class="cn('text-subtle-fg [&>svg]:size-3.5', props.class)"
  >
    <slot>
      <span aria-hidden="true">/</span>
    </slot>
  </li>
</template>
