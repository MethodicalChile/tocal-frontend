<script setup>
// Acción primaria de una pestaña. Con providePageActions() se dibuja en las acciones del PageHeader; si no, en su lugar.
import { inject } from 'vue';
import { PAGE_ACTIONS_KEY } from './pageActions';

const target = inject(PAGE_ACTIONS_KEY, null);
</script>

<template>
  <Teleport v-if="target" defer :to="target">
    <slot />
  </Teleport>
  <slot v-else />
</template>
