<script setup>
// Maqueta: tablero de prevención, una tarjeta por obra con medidores y umbral.
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { CircleAlert, Gauge } from '@lucide/vue';
import { num, percent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { obraColor } from '@/lib/palette';
import { state } from '@/lib/state';
import PageHeader from '@/components/app/PageHeader.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import MaquetaPill from '../components/MaquetaPill.vue';
import { OBRAS } from '../data/obras';
import { obraNombre } from '../store';
import { UMBRALES, indicadoresObra, mesAnterior, mesLabel } from '../indicadores';

const mes = mesAnterior();

// Texto que acompaña al fondo rojo: el color nunca va solo.
const fuera = c => (c.umbral.startsWith('máx') ? 'sobre el máximo' : 'bajo el mínimo');
// escala: tope del medidor para un valor (los % van de 0 a 100).
const COLS = [
  { key: 'checklist', label: 'Checklist', formula: 'Promedio de cumplimiento del checklist semanal de la obra', umbral: `mín. ${percent(UMBRALES.checklist)}`, limite: UMBRALES.checklist, escala: () => 100, fmt: v => percent(v, 1), bajo: v => v < UMBRALES.checklist },
  { key: 'ds44', label: 'DS 44 validado', formula: 'Ítems del expediente DS 44 validados / ítems que aplican × 100', umbral: `mín. ${percent(UMBRALES.ds44)}`, limite: UMBRALES.ds44, escala: () => 100, fmt: v => percent(v), bajo: v => v < UMBRALES.ds44 },
  { key: 'confiabilidad', label: 'Confiabilidad', formula: 'Semanas con la evaluación enviada a tiempo / semanas del período × 100', umbral: `mín. ${percent(UMBRALES.confiabilidad)}`, limite: UMBRALES.confiabilidad, escala: () => 100, fmt: v => percent(v), bajo: v => v < UMBRALES.confiabilidad },
  { key: 'accidentabilidad', label: 'Accidentabilidad del mes', formula: 'Tasa de accidentabilidad = accidentes CTP del mes / dotación promedio × 100', umbral: `máx. ${percent(UMBRALES.accidentabilidad, 1)}`, limite: UMBRALES.accidentabilidad, escala: v => Math.max(UMBRALES.accidentabilidad * 3, (v || 0) * 1.2), fmt: v => percent(v, 2), bajo: v => v > UMBRALES.accidentabilidad },
  { key: 'medidasVencidas', label: 'Medidas vencidas', formula: 'Medidas de accidentes y fiscalizaciones pendientes con plazo cumplido', umbral: 'máx. 0', limite: UMBRALES.medidasVencidas, escala: v => Math.max(4, (v || 0) + 1), fmt: v => num(v), bajo: v => v > UMBRALES.medidasVencidas },
];
const fueraDeMeta = (f, c) => f.ind[c.key] != null && c.bajo(f.ind[c.key]);
const pos = (v, c) => `${Math.min(100, Math.max(0, ((v || 0) / c.escala(v)) * 100))}%`;
const limitePos = (f, c) => `${Math.min(100, (c.limite / c.escala(f.ind[c.key])) * 100)}%`;

const filas = computed(() => OBRAS.map(o => ({ obra: o, ind: indicadoresObra(o.id, mes) })));
const bajoUmbral = computed(() => filas.value.reduce((s, f) => s + COLS.filter(c => fueraDeMeta(f, c)).length, 0));
const enSesion = id => state.obras.some(o => String(o.id) === String(id));
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="prevencion" :icon="Gauge" title="Tablero de prevención" :meta="`${mesLabel(mes)} · ${filas.length} obras · ${bajoUmbral} indicadores bajo el umbral`">
      <template #status><MaquetaPill /></template>
    </PageHeader>

    <!-- Small multiples: una tarjeta por obra, mismos 5 medidores en el mismo orden y escala. -->
    <ul class="dom-prevencion grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Indicadores de prevención por obra">
      <li
        v-for="f in filas"
        :key="f.obra.id"
        class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
      >
        <div class="flex items-start justify-between gap-3">
          <h2 class="flex min-w-0 items-center gap-2 text-sm font-semibold text-fg">
            <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(f.obra.id) }" aria-hidden="true" />
            <RouterLink v-if="enSesion(f.obra.id)" :to="`/obras/${encodeURIComponent(f.obra.id)}/ds44`" class="truncate underline-offset-4 hover:underline">{{ obraNombre(f.obra.id) }}</RouterLink>
            <span v-else class="truncate">{{ obraNombre(f.obra.id) }}</span>
          </h2>
          <StatusPill v-if="!f.obra.activa" tone="muted" label="Cerrada" />
          <StatusPill v-else-if="COLS.some(c => fueraDeMeta(f, c))" tone="bad" :label="`${COLS.filter(c => fueraDeMeta(f, c)).length} fuera de meta`" />
          <StatusPill v-else tone="ok" label="En meta" />
        </div>
        <dl class="flex flex-col gap-1">
          <div
            v-for="c in COLS"
            :key="c.key"
            :class="cn(
              'grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5 rounded-sm px-2 py-1.5',
              fueraDeMeta(f, c) ? 'border-transparent font-semibold text-bad' : 'border-transparent',
            )"
          >
            <dt class="flex items-baseline gap-1.5 text-xs" :title="c.formula">
              <span class="font-medium text-fg-2">{{ c.label }}</span>
              <span class="whitespace-nowrap text-muted-fg">{{ c.umbral }}</span>
            </dt>
            <dd class="whitespace-nowrap text-sm font-semibold tabular-nums text-fg">
              <CircleAlert v-if="fueraDeMeta(f, c)" class="mr-1 inline size-3 -translate-y-px text-bad" aria-hidden="true" />
              {{ f.ind[c.key] == null ? '—' : c.fmt(f.ind[c.key]) }}
              <span v-if="fueraDeMeta(f, c)" class="sr-only">, {{ fuera(c) }}</span>
            </dd>
            <dd class="relative col-span-2 h-1.5 rounded-full bg-muted" aria-hidden="true">
              <div
                v-if="f.ind[c.key] != null"
                class="meter-fill absolute inset-y-0 left-0 rounded-full"
                :style="{ width: pos(f.ind[c.key], c), backgroundColor: fueraDeMeta(f, c) ? 'var(--bad)' : 'var(--d-prevencion)' }"
              />
              <div class="absolute -top-1 h-3.5 w-0.5 rounded-xs bg-fg" :style="{ left: `calc(${limitePos(f, c)} - 1px)` }" />
            </dd>
          </div>
        </dl>
      </li>
    </ul>
    <p class="-mt-2 text-xs text-muted-fg">La línea vertical de cada medidor es el umbral. Rojo con banda: fuera de meta.</p>

    <dl class="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
      <div class="flex flex-col gap-0.5">
        <dt class="text-xs font-medium text-muted-fg">Checklist</dt>
        <dd class="text-fg-2">Cumplimiento promedio de la evaluación semanal de la obra.</dd>
      </div>
      <div class="flex flex-col gap-0.5">
        <dt class="text-xs font-medium text-muted-fg">DS 44 validado</dt>
        <dd class="text-fg-2">Ítems validados sobre los que aplican en el expediente de la obra.</dd>
      </div>
      <div class="flex flex-col gap-0.5">
        <dt class="text-xs font-medium text-muted-fg">Confiabilidad</dt>
        <dd class="text-fg-2">Semanas con la evaluación enviada a tiempo.</dd>
      </div>
      <div class="flex flex-col gap-0.5">
        <dt class="text-xs font-medium text-muted-fg">Accidentabilidad</dt>
        <dd class="text-fg-2">Accidentes CTP del mes / dotación promedio × 100. En una obra chica, un solo accidente la dispara: la meta mensual de 0,3 % equivale a cerca de 3,6 % al año.</dd>
      </div>
      <div class="flex flex-col gap-0.5">
        <dt class="text-xs font-medium text-muted-fg">Medidas vencidas</dt>
        <dd class="text-fg-2">Medidas de accidentes y fiscalizaciones pendientes con plazo cumplido.</dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .meter-fill {
    transition: width 220ms cubic-bezier(0.2, 0, 0, 1);
  }
}
</style>
