<script setup>
// Resultado de obra: aún no hay costo directo, gastos generales ni utilidad (sin_datos.resultado_obra), así que se muestra qué falta.
import { ref } from 'vue';
import { AnimatePresence, motion } from 'motion-v';
import { ChevronDown, Lock } from '@lucide/vue';
import { EASE, useReducedMotion } from '@/lib/motion';

defineProps({
  mensaje: { type: String, default: '' },
});

const abierto = ref(false);
const reduced = useReducedMotion();
const FALTA = [
  { titulo: 'Costo directo', detalle: 'Materiales, mano de obra directa y equipos de cada partida.' },
  { titulo: 'Gastos generales', detalle: 'Profesionales de obra, instalación de faena, vehículos y costo financiero, más los de una reprogramación.' },
  { titulo: 'Utilidad', detalle: 'El porcentaje sobre el costo directo, contra el ingreso del contrato y de los adicionales aprobados.' },
];
</script>

<template>
  <section class="rounded-lg border border-dashed border-border-strong bg-card" data-testid="direccion-resultado" aria-labelledby="dir-resultado">
    <div class="flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
      <span class="flex items-center gap-3">
        <span class="grid size-9 place-items-center rounded-full bg-surface-2 text-muted-fg" aria-hidden="true"><Lock :size="16" /></span>
        <span class="flex flex-col">
          <h2 id="dir-resultado" class="text-sm font-semibold text-fg">Resultado de obra</h2>
          <span class="text-xs text-muted-fg" role="status">Todavía no hay datos para calcularlo</span>
        </span>
      </span>
      <span class="flex flex-wrap gap-2">
        <span v-for="f in FALTA" :key="f.titulo" class="rounded-full border border-dashed border-border-strong px-2.5 py-1 text-xs text-fg-2">{{ f.titulo }}</span>
      </span>
      <button
        type="button"
        class="ml-auto inline-flex h-8 items-center gap-1 rounded-md px-2 text-sm text-link outline-none hover:bg-layer-hover focus-visible:ring-2 focus-visible:ring-ring"
        :aria-expanded="abierto"
        aria-controls="dir-resultado-detalle"
        @click="abierto = !abierto"
      >
        Qué falta<ChevronDown :size="14" class="transition-transform duration-200" :class="abierto && 'rotate-180'" aria-hidden="true" />
      </button>
    </div>
    <AnimatePresence>
      <motion.div
        v-if="abierto"
        id="dir-resultado-detalle"
        class="overflow-hidden"
        :initial="{ height: 0, opacity: 0 }"
        :animate="{ height: 'auto', opacity: 1 }"
        :exit="{ height: 0, opacity: 0 }"
        :transition="reduced ? { duration: 0 } : { duration: 0.3, ease: EASE }"
      >
        <div class="grid gap-4 border-t border-border p-4 sm:grid-cols-3">
          <p v-for="(f, i) in FALTA" :key="f.titulo" class="flex flex-col gap-1">
            <span class="text-xs tabular-nums text-muted-fg">{{ i + 1 }} de {{ FALTA.length }}</span>
            <span class="text-sm text-fg">{{ f.titulo }}</span>
            <span class="text-xs text-muted-fg">{{ f.detalle }}</span>
          </p>
          <p class="text-xs text-muted-fg sm:col-span-3">{{ mensaje || 'Costo directo, gastos generales y utilidad por obra: aún no se cargan en el sistema.' }} Saldría del presupuesto de la obra (ONDAC e iConstruye) y de su costo real.</p>
        </div>
      </motion.div>
    </AnimatePresence>
  </section>
</template>
