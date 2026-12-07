<script setup>
import { cn } from "@/lib/utils";
import { Primitive } from "reka-ui";
import { defineAsyncComponent } from "vue";
import { buttonVariants } from ".";

// Diferido: el botón va en el shell y el loader no debe pesar en el bundle inicial.
const TocalLoader = defineAsyncComponent(() => import("@/components/brand/TocalLoader.vue"));

// pending: isotipo en línea y botón deshabilitado; saved: check que se dibuja en 600 ms.
const props = defineProps({
  variant: { type: null, required: false },
  size: { type: null, required: false },
  class: {
    type: [Boolean, null, String, Object, Array],
    required: false,
    skipCheck: true,
  },
  asChild: { type: Boolean, required: false },
  as: { type: [String, Object, Function], required: false, default: "button" },
  disabled: { type: Boolean, default: false },
  pending: { type: Boolean, default: false },
  saved: { type: Boolean, default: false },
});
</script>

<template>
  <Primitive
    data-slot="button"
    :data-variant="variant"
    :data-size="size"
    :data-pending="pending || undefined"
    :as="as"
    :as-child="asChild"
    :aria-busy="pending || undefined"
    :disabled="disabled || pending || undefined"
    :class="cn(buttonVariants({ variant, size }), props.class)"
  >
    <template v-if="asChild">
      <slot />
    </template>
    <template v-else>
      <TocalLoader v-if="pending" variante="linea" />
      <svg
        v-else-if="saved"
        class="btn-check"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M20 6 9 17l-5-5" pathLength="1" />
      </svg>
      <slot />
    </template>
  </Primitive>
</template>

<style>
@keyframes btn-check-draw {
  from { stroke-dashoffset: 1; }
  to { stroke-dashoffset: 0; }
}
.btn-check path {
  stroke-dasharray: 1;
  stroke-dashoffset: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .btn-check path {
    animation: btn-check-draw 600ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
  }
}
</style>
