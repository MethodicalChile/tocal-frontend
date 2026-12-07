<script setup>
// Fondo cálido del asistente IA: lavado estático con el naranjo Tocal, solo en su contenedor.
</script>

<template>
  <div class="ia-fondo" aria-hidden="true" />
</template>

<style>
/* Sin scoped: el selector .dark tiene que alcanzar el <html>. */
.ia-fondo {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background-color: #f8f2ed;
  background-image:
    radial-gradient(ellipse 80% 55% at 50% 0%, rgb(242 107 33 / 0.12), rgb(242 107 33 / 0.08) 45%, rgb(242 107 33 / 0) 85%),
    radial-gradient(ellipse 70% 65% at 100% 100%, rgb(242 107 33 / 0.22), rgb(242 107 33 / 0.12) 40%, rgb(242 107 33 / 0) 80%),
    radial-gradient(ellipse 55% 55% at 100% 0%, rgb(242 107 33 / 0.12), rgb(242 107 33 / 0) 75%),
    linear-gradient(rgb(242 107 33 / 0.04), rgb(242 107 33 / 0.04));
}

/* Oscuro: el mismo lavado, más contenido, sobre #161616 y sin neón. */
.dark .ia-fondo {
  background-color: #181513;
  background-image:
    radial-gradient(ellipse 80% 55% at 50% 0%, rgb(242 107 33 / 0.1), rgb(242 107 33 / 0) 80%),
    radial-gradient(ellipse 70% 65% at 100% 100%, rgb(242 107 33 / 0.14), rgb(242 107 33 / 0) 78%),
    radial-gradient(ellipse 55% 55% at 100% 0%, rgb(242 107 33 / 0.07), rgb(242 107 33 / 0) 72%);
}
</style>
