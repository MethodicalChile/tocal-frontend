<script setup>
// Barra de progreso de ruta de 2 px; aparece si la navegación pasa de 100 ms.
import { onBeforeUnmount, ref, watch } from 'vue';
import { carga } from '@/lib/carga';

const fase = ref('quieta');
let tInicio = 0;
let tFin = 0;

watch(() => carga.ruta, enCurso => {
  window.clearTimeout(tInicio);
  if (enCurso) {
    window.clearTimeout(tFin);
    tInicio = window.setTimeout(() => { fase.value = 'avanza'; }, 100);
    return;
  }
  if (fase.value !== 'avanza') return;
  fase.value = 'completa';
  tFin = window.setTimeout(() => { fase.value = 'quieta'; }, 340);
});

onBeforeUnmount(() => {
  window.clearTimeout(tInicio);
  window.clearTimeout(tFin);
});
</script>

<template>
  <div class="tocal-ruta" aria-hidden="true">
    <div class="tocal-ruta__barra" :data-fase="fase" />
  </div>
</template>

<style>
.tocal-ruta { position: sticky; top: 48px; z-index: 19; height: 0; }
.tocal-ruta__barra {
  position: absolute;
  inset: 0 0 auto;
  height: 2px;
  background: var(--brand-orange);
  transform: scaleX(0);
  transform-origin: left center;
  opacity: 0;
}
.tocal-ruta__barra[data-fase='avanza'] { opacity: 1; transform: scaleX(0.85); }
.tocal-ruta__barra[data-fase='completa'] { opacity: 0; transform: scaleX(1); }
@media (prefers-reduced-motion: no-preference) {
  .tocal-ruta__barra[data-fase='avanza'] { transition: transform 6s cubic-bezier(0.2, 0, 0, 1), opacity 100ms linear; }
  .tocal-ruta__barra[data-fase='completa'] { transition: transform 160ms cubic-bezier(0.2, 0, 0, 1), opacity 160ms linear 160ms; }
}
/* Movimiento reducido: sin transiciones (transition-duration de 1 ms igual las dispararía). */
@media (prefers-reduced-motion: reduce) {
  .tocal-ruta__barra { transition: none; }
  .tocal-ruta__barra[data-fase='avanza'] { transform: scaleX(1); }
}
@media print { .tocal-ruta { display: none; } }
</style>
