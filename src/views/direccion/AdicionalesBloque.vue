<script setup>
// Adicionales de todas las obras: presentado frente a aprobado y pestañas por estado. Rechazos y recortes primero. Sumas, nunca promedios.
import { computed, ref } from 'vue';
import { AnimatePresence, motion } from 'motion-v';
import { EASE, useReducedMotion } from '@/lib/motion';
import { num, percent } from '@/lib/format';
import { obraColor } from '@/lib/palette';
import AnimatedNumber from '@/components/app/AnimatedNumber.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { ESTADO_ADICIONAL, esErrorDeEstudio, ufEntero } from './formato';

const props = defineProps({
  obras: { type: Array, default: () => [] },
});

const reduced = useReducedMotion();
const sum = key => props.obras.reduce((t, o) => t + (Number(o.adicionales?.[key]) || 0), 0);
const totales = computed(() => ({
  presentados: sum('presentados'),
  presentado: sum('presentado_uf'),
  aprobado: sum('aprobado_uf'),
  recorte: sum('recorte_uf'),
  rechazado: sum('rechazado_uf'),
  revision: sum('en_revision_uf'),
}));
const segmentos = computed(() => [
  { key: 'aprobado', label: 'Aprobado', value: totales.value.aprobado, color: 'var(--ok)' },
  { key: 'recorte', label: 'Recortado', value: totales.value.recorte, color: 'var(--warn)' },
  { key: 'rechazado', label: 'Rechazado', value: totales.value.rechazado, color: 'var(--bad)' },
  { key: 'revision', label: 'En revisión', value: totales.value.revision, color: 'var(--chart-3)' },
]);
const base = computed(() => segmentos.value.reduce((t, s) => t + s.value, 0) || 1);

const items = computed(() => props.obras.flatMap(o => (o.adicionales?.detalle || [])
  .map(d => ({ ...d, obraId: o.id, obra: o.nombre, estudio: d.estado === 'rechazado' && esErrorDeEstudio(d.motivo) }))));
const PESTANAS = [
  { key: 'lecciones', label: 'Rechazos y recortes', filtro: d => d.estado === 'rechazado' || d.estado === 'aprobado_otro_monto' },
  { key: 'aprobados', label: 'Aprobados', filtro: d => d.estado === 'aprobado' },
  { key: 'revision', label: 'En revisión', filtro: d => d.estado === 'presentado' },
];
const pestana = ref('lecciones');
const lista = computed(() => items.value.filter(PESTANAS.find(p => p.key === pestana.value).filtro));
const cuenta = key => items.value.filter(PESTANAS.find(p => p.key === key).filtro).length;
const trans = computed(() => (reduced.value ? { duration: 0 } : { duration: 0.22, ease: EASE }));
</script>

<template>
  <ChartCard title="Adicionales" :empty="!totales.presentados" empty-text="No hay adicionales presentados en este corte." data-testid="direccion-adicionales">
    <div class="flex flex-wrap items-end gap-x-8 gap-y-3">
      <div class="flex flex-col gap-1">
        <span class="text-xs text-muted-fg">Aprobado</span>
        <span class="flex items-baseline gap-1 leading-none">
          <span class="text-xs text-muted-fg">UF</span>
          <AnimatedNumber :value="Math.round(totales.aprobado)" class="text-3xl font-light text-fg" />
        </span>
      </div>
      <div class="flex flex-col gap-1">
        <span class="text-xs text-muted-fg">Presentado</span>
        <span class="text-lg font-light tabular-nums text-fg-2">{{ ufEntero(totales.presentado) }}</span>
      </div>
      <div class="flex flex-col gap-1">
        <span class="text-xs text-muted-fg">Adicionales</span>
        <span class="text-lg font-light tabular-nums text-fg-2">{{ num(totales.presentados) }}</span>
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <span class="flex h-3 w-full gap-0.5 overflow-hidden rounded-full" role="img" :aria-label="segmentos.map(s => `${s.label} ${ufEntero(s.value)}`).join(', ')">
        <span
          v-for="(s, i) in segmentos.filter(x => x.value > 0)"
          :key="s.key"
          class="adic-seg h-full"
          :style="{ flexGrow: s.value, flexBasis: 0, backgroundColor: s.color, '--d': `${i * 90}ms` }"
        />
      </span>
      <span class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-fg">
        <span v-for="s in segmentos" :key="s.key" class="inline-flex items-center gap-1.5">
          <span class="size-2 rounded-full" :style="{ backgroundColor: s.color }" aria-hidden="true" />
          {{ s.label }} <span class="tabular-nums text-fg">{{ ufEntero(s.value) }}</span>
          <span class="tabular-nums">{{ percent((s.value / base) * 100, 0) }}</span>
        </span>
      </span>
    </div>

    <div class="flex flex-col gap-3">
      <div class="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1" role="tablist" aria-label="Adicionales por estado">
        <button
          v-for="p in PESTANAS"
          :key="p.key"
          type="button"
          role="tab"
          :aria-selected="pestana === p.key"
          class="relative -mb-px inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring"
          :class="pestana === p.key ? 'font-medium text-fg' : 'text-muted-fg hover:text-fg'"
          @click="pestana = p.key"
        >
          {{ p.label }}<span class="rounded-full bg-tag px-1.5 text-[11px] tabular-nums">{{ cuenta(p.key) }}</span>
          <motion.span v-if="pestana === p.key" layout-id="adic-tab" class="absolute inset-x-0 bottom-0 h-0.5 bg-naranjo" :transition="trans" />
        </button>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          :key="pestana"
          role="tabpanel"
          :aria-label="PESTANAS.find(p => p.key === pestana).label"
          :initial="reduced ? false : { opacity: 0, y: 6 }"
          :animate="{ opacity: 1, y: 0 }"
          :exit="reduced ? undefined : { opacity: 0, y: -4 }"
          :transition="trans"
        >
          <ul class="flex flex-col divide-y divide-border">
          <li
            v-for="d in lista"
            :key="`${d.obraId}-${d.numero}`"
            class="flex items-start justify-between gap-3 py-2.5"
            :data-leccion="pestana === 'lecciones' || undefined"
          >
            <span class="flex min-w-0 flex-col gap-0.5">
              <span class="flex min-w-0 items-center gap-2 text-xs text-muted-fg">
                <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(d.obraId) }" aria-hidden="true" />
                <span class="truncate">{{ d.obra }} · N.º {{ d.numero }}</span>
              </span>
              <span class="text-sm text-fg">{{ d.descripcion }}</span>
              <span v-if="d.motivo" class="text-xs text-fg-2">{{ d.motivo }}</span>
              <span v-if="d.estado === 'rechazado'" class="text-xs" :class="d.estudio ? 'font-medium text-bad' : 'text-muted-fg'">
                {{ d.estudio ? 'Error de estudio: incluirlo en la próxima oferta' : 'Rechazo del mandante' }}
              </span>
            </span>
            <span class="flex shrink-0 flex-col items-end gap-1 text-xs tabular-nums">
              <StatusPill :tone="ESTADO_ADICIONAL[d.estado]?.tone || 'neutral'" :label="ESTADO_ADICIONAL[d.estado]?.label || d.estado" />
              <span class="text-fg">{{ ufEntero(d.presentado_uf) }}<template v-if="d.estado === 'aprobado_otro_monto'"> → {{ ufEntero(d.aprobado_uf) }}</template></span>
              <span v-if="d.estado === 'aprobado_otro_monto'" class="text-warn">recorte {{ ufEntero(d.presentado_uf - d.aprobado_uf) }}</span>
            </span>
          </li>
          <li v-if="!lista.length" class="py-6 text-center text-sm text-muted-fg">Nada en este estado.</li>
          </ul>
        </motion.div>
      </AnimatePresence>
    </div>
  </ChartCard>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .adic-seg {
    animation: adic-crece 700ms var(--ease-emph) both;
    animation-delay: var(--d, 0ms);
    transform-origin: left;
  }
}
@keyframes adic-crece {
  from { transform: scaleX(0); }
}
</style>
