<script setup>
// Prevención por obra como mapa de semanas (amarillo incidentes, rojo accidentes), con el umbral de la API.
import { computed, ref } from 'vue';
import { num } from '@/lib/format';
import { diasPerdidosTexto } from '@/lib/accidentesVentana';
import { obraColor } from '@/lib/palette';
import ChartCard from '@/components/app/ChartCard.vue';

const props = defineProps({
  obras: { type: Array, default: () => [] },
  umbral: { type: Number, default: 3 },
  ventana: { type: Number, default: 4 },
});

const SEMANAS = 8;
const filas = computed(() => props.obras
  .filter(o => o.activa || o.prevencion?.incidentes || o.prevencion?.accidentes)
  .map(o => {
    const sem = (o.prevencion?.semanas || []).slice(-SEMANAS);
    // Relleno a la izquierda para que todas las filas terminen en la semana de corte.
    const vacias = Array.from({ length: Math.max(0, SEMANAS - sem.length) }, (_, i) => ({ vacia: true, key: `v${i}` }));
    return { o, celdas: [...vacias, ...sem.map(s => ({ ...s, key: s.semana }))] };
  }));
const alertas = computed(() => filas.value.filter(f => f.o.prevencion?.alerta).length);

const seleccion = ref(null);
const tono = c => (c.vacia ? 'bg-transparent border border-dashed border-border' : c.accidentes ? 'bg-sev-bad text-on-solid' : c.incidentes ? 'bg-sev-warn text-fg' : 'bg-muted text-transparent');
const enVentana = i => i >= SEMANAS - props.ventana;
</script>

<template>
  <ChartCard title="Prevención de riesgos" :unit="`últimas ${SEMANAS} semanas`" :empty="!filas.length" empty-text="Sin registros de prevención en este corte." data-testid="direccion-prevencion">
    <template #actions>
      <span v-if="alertas" class="inline-flex items-center gap-1.5 rounded-full bg-tag px-2 py-0.5 text-xs font-medium text-bad" role="status">
        <span class="size-1.5 rounded-full bg-sev-bad" aria-hidden="true" />{{ alertas === 1 ? '1 obra en alerta' : `${num(alertas)} obras en alerta` }}
      </span>
    </template>

    <div class="flex flex-col gap-2">
      <div
        v-for="f in filas"
        :key="f.o.id"
        class="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,13rem)_auto_minmax(0,1fr)]"
        :data-alerta="f.o.prevencion?.alerta || undefined"
      >
        <span class="flex min-w-0 items-center gap-2 text-sm text-fg">
          <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(f.o.id) }" aria-hidden="true" />
          <span class="truncate" :title="f.o.nombre">{{ f.o.nombre }}</span>
        </span>
        <span class="flex gap-1">
          <button
            v-for="(c, i) in f.celdas"
            :key="c.key"
            type="button"
            :disabled="c.vacia"
            class="prev-celda grid size-7 place-items-center rounded-xs text-[11px] font-semibold tabular-nums outline-none transition-transform duration-150 enabled:hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring"
            :class="[tono(c), !enVentana(i) && !c.vacia && 'opacity-45', seleccion?.o === f.o.id && seleccion?.semana === c.semana && 'ring-2 ring-fg']"
            :style="{ '--d': `${i * 35}ms` }"
            :aria-label="c.vacia ? 'Sin parte' : `${f.o.nombre}, semana ${c.semana}: ${c.incidentes} incidentes y ${c.accidentes} accidentes`"
            @click="seleccion = seleccion?.o === f.o.id && seleccion?.semana === c.semana ? null : { o: f.o.id, nombre: f.o.nombre, ...c }"
          >{{ c.vacia ? '' : (c.accidentes || c.incidentes || '') }}</button>
        </span>
        <span class="flex items-center justify-end gap-4 text-xs tabular-nums text-muted-fg">
          <span :class="f.o.prevencion?.alerta ? 'font-semibold text-bad' : ''">{{ num(f.o.prevencion?.incidentes_ventana ?? 0) }}/{{ umbral }} inc.</span>
          <span :class="f.o.prevencion?.accidentes_ventana ? 'font-semibold text-bad' : ''">{{ num(f.o.prevencion?.accidentes_ventana ?? 0) }} acc.</span>
          <span class="hidden md:inline" :title="f.o.prevencion?.dias_por_determinar ? 'Hay accidentes sin licencia médica aún' : undefined">{{ diasPerdidosTexto({ dias: f.o.prevencion?.dias_perdidos ?? 0, sinDias: f.o.prevencion?.dias_por_determinar || 0 }, num) }} d perd.</span>
        </span>
      </div>
    </div>

    <p v-if="seleccion" class="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg" aria-live="polite">
      <span class="font-medium">{{ seleccion.nombre }}</span>, semana {{ seleccion.semana }}:
      {{ num(seleccion.incidentes) }} {{ seleccion.incidentes === 1 ? 'incidente' : 'incidentes' }} y {{ num(seleccion.accidentes) }} {{ seleccion.accidentes === 1 ? 'accidente' : 'accidentes' }}.
    </p>

    <p class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-fg">
      <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-xs bg-sev-warn" aria-hidden="true" />Incidentes</span>
      <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-xs bg-sev-bad" aria-hidden="true" />Accidentes</span>
      <span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-xs bg-muted" aria-hidden="true" />Sin eventos</span>
      <span>Cifras: últimas {{ ventana }} semanas · alerta desde {{ umbral }} incidentes</span>
    </p>
  </ChartCard>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .prev-celda {
    animation: prev-entra 400ms var(--ease-emph) both;
    animation-delay: var(--d, 0ms);
  }
}
@keyframes prev-entra {
  from { opacity: 0; transform: scale(0.6); }
}
</style>
