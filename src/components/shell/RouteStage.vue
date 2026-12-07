<script setup>
// Escenario de rutas: crossfade de 150 ms y entrada escalonada de bloques. Sobre 400 ms de carga muestra TocalLoader.
// La clave es el componente: cambiar de obra o de ?tab= no remonta la vista.
import { defineAsyncComponent } from 'vue';
import { RouterView } from 'vue-router';
import { carga } from '@/lib/carga';
import { staggerIn, useReducedMotion } from '@/lib/motionCore';

// Diferido: no pesa en el bundle inicial.
const TocalLoader = defineAsyncComponent(() => import('@/components/brand/TocalLoader.vue'));

const reduced = useReducedMotion();

const ids = new WeakMap();
let next = 0;
function keyOf(vnode) {
  const type = vnode?.type;
  if (!type || typeof type !== 'object') return 'vista';
  if (!ids.has(type)) ids.set(type, `vista-${(next += 1)}`);
  return ids.get(type);
}

// Bloques de la vista: hijos directos de su raíz (encabezado, filas del bento, tablas).
function enterBlocks(el) {
  const root = el?.firstElementChild;
  if (!root) return;
  staggerIn(root.children.length > 1 ? root.children : [root]);
}
const vStagger = { mounted: enterBlocks };
</script>

<template>
  <TocalLoader v-if="carga.rutaLenta" variante="pantalla" :retraso="0" :texto="carga.destino" @reintentar="$router.go(0)" />
  <div v-show="!carga.rutaLenta">
    <RouterView v-slot="{ Component }">
      <component :is="Component" v-if="reduced" />
      <Transition v-else name="ruta" mode="out-in">
        <div :key="keyOf(Component)" v-stagger data-route-stage>
          <component :is="Component" />
        </div>
      </Transition>
    </RouterView>
  </div>
</template>

<style>
.ruta-enter-active,
.ruta-leave-active {
  transition: opacity 150ms cubic-bezier(0.16, 1, 0.3, 1);
}
.ruta-enter-from,
.ruta-leave-to {
  opacity: 0;
}
</style>
