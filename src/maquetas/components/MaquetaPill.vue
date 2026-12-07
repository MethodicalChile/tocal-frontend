<script setup>
// Marca neutral de las pantallas sin backend: van en el slot #status del PageHeader.
import StatusPill from '@/components/app/StatusPill.vue';
</script>

<template>
  <StatusPill tone="neutral" label="Maqueta · datos de ejemplo" data-maqueta />
</template>
