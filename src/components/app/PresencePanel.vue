<script setup>
// Panel que se abre y se cierra (alto y opacidad en 160 ms). Sin motion-v porque va en la carga inicial.
defineProps({
  open: { type: Boolean, default: false },
});
</script>

<template>
  <Transition name="presencia">
    <div v-if="open" class="presencia grid">
      <div class="min-h-0 overflow-clip [overflow-clip-margin:4px]">
        <slot />
      </div>
    </div>
  </Transition>
</template>

<style>
.presencia {
  grid-template-rows: 1fr;
}
@media (prefers-reduced-motion: no-preference) {
  .presencia-enter-active,
  .presencia-leave-active {
    transition: grid-template-rows 160ms cubic-bezier(0.2, 0, 0, 1), opacity 160ms cubic-bezier(0.2, 0, 0, 1);
  }
}
.presencia-enter-from,
.presencia-leave-to {
  grid-template-rows: 0fr;
  opacity: 0;
}
</style>
