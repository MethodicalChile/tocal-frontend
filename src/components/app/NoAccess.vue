<script setup>
// Sin permiso: dice qué permiso falta y a quién pedirlo. No ofrece reintentar.
import { computed } from 'vue';
import { Lock } from '@lucide/vue';
import EmptyState from './EmptyState.vue';

const props = defineProps({
  // Qué se intentó ver, en minúscula: "los trabajadores de esta empresa".
  what: { type: String, required: true },
  // Código del permiso que falta, p. ej. "empleados.ver".
  permission: { type: String, required: true },
  // Nombre legible del permiso, p. ej. "Ver trabajadores".
  permissionLabel: { type: String, default: '' },
  class: { type: [String, Array, Object], default: '' },
});

const description = computed(() => {
  const label = props.permissionLabel ? `${props.permissionLabel} (${props.permission})` : props.permission;
  return `Para ver ${props.what} tu rol necesita el permiso ${label}. Pídelo a quien administra los accesos de la empresa.`;
});
</script>

<template>
  <EmptyState :icon="Lock" title="Sin permiso" :description="description" :class="props.class" />
</template>
