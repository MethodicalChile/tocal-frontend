<script setup>
// Pulso de la cartera: cuatro tarjetas contra su referencia, con detalle por obra al presionar.
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { AnimatePresence, motion } from 'motion-v';
import { ChevronDown, FileWarning, HardHat, TrafficCone, Wallet } from '@lucide/vue';
import { EASE, useReducedMotion } from '@/lib/motion';
import { num, obraPath, percent } from '@/lib/format';
import { obraColor } from '@/lib/palette';
import AnimatedNumber from '@/components/app/AnimatedNumber.vue';
import { DOTS as DOT } from '@/components/app/StatusPill.vue';
import { saldoDeEdp } from '@/lib/obraFinanzas';
import DonutSegmentos from './DonutSegmentos.vue';
import DotacionBar from './DotacionBar.vue';
import { motivoTexto, nivelDe, ufEntero } from './formato';

const props = defineProps({
  obras: { type: Array, default: () => [] },
  totales: { type: Object, default: () => ({}) },
});

const reduced = useReducedMotion();
const abierta = ref(null);
const alternar = key => { abierta.value = abierta.value === key ? null : key; };

const activas = computed(() => props.obras.filter(o => o.activa));

// Semáforo: cuántas obras activas hay en cada nivel.
const niveles = computed(() => {
  const t = props.totales || {};
  const rojo = Number(t.obras_rojo) || 0;
  const ambar = Number(t.obras_ambar) || 0;
  const verde = Math.max(0, (Number(t.obras_activas) || 0) - rojo - ambar);
  return [
    { key: 'rojo', label: 'Rojo', value: rojo, color: 'var(--bad)' },
    { key: 'ambar', label: 'Ámbar', value: ambar, color: 'var(--warn)' },
    { key: 'verde', label: 'Verde', value: verde, color: 'var(--ok)' },
  ];
});

// Personas: Tocal y subcontrato en obra, contra la suma de las referencias por obra.
const personas = computed(() => {
  const conDato = activas.value.filter(o => o.personas);
  const tocal = Number(props.totales?.personas_tocal) || 0;
  const sub = Number(props.totales?.personas_subcontrato) || 0;
  const referencia = conDato.reduce((t, o) => t + (Number(o.personas.referencia) || 0), 0);
  return { tocal, sub, total: tocal + sub, referencia, obras: conDato.length };
});

// RDI sin responder por obra y la más antigua de todas.
const rdi = computed(() => {
  const filas = activas.value.map(o => ({ o, n: Number(o.rdi?.sin_responder) || 0, dias: o.rdi?.dias_mas_antigua ?? null }));
  const max = Math.max(1, ...filas.map(f => f.n));
  const masAntigua = Math.max(0, ...filas.filter(f => f.n).map(f => Number(f.dias) || 0));
  return { filas, max, masAntigua, total: Number(props.totales?.rdi_sin_responder) || 0 };
});

// Saldo por facturar (lib/obraFinanzas).
const saldos = computed(() => activas.value
  .map(o => ({ o, s: saldoDeEdp(o.edp, o.adicionales?.aprobado_uf) }))
  .filter(x => x.s));
const saldo = computed(() => {
  const total = saldos.value.reduce((t, x) => t + x.s.total, 0);
  const cursado = saldos.value.reduce((t, x) => t + x.s.cursado, 0);
  const porFacturar = saldos.value.reduce((t, x) => t + x.s.saldo, 0);
  return { total, cursado, porFacturar, pct: total ? (cursado / total) * 100 : 0 };
});

const TARJETAS = [
  { key: 'semaforo', titulo: 'Semáforo', icon: TrafficCone },
  { key: 'personas', titulo: 'Personas en obra', icon: HardHat },
  { key: 'rdi', titulo: 'RDI sin responder', icon: FileWarning },
  { key: 'facturar', titulo: 'Por facturar', icon: Wallet },
];

const panel = { initial: { height: 0, opacity: 0 }, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0 } };
const trans = computed(() => (reduced.value ? { duration: 0 } : { duration: 0.32, ease: EASE }));
</script>

<template>
  <section aria-label="Pulso de la cartera" class="flex flex-col gap-3" data-testid="direccion-pulso">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <button
        v-for="t in TARJETAS"
        :key="t.key"
        type="button"
        class="group relative flex min-h-40 flex-col gap-3 overflow-hidden rounded-lg border bg-card p-5 text-left outline-none transition-[border-color,transform] duration-150 hover:-translate-y-px hover:border-border-strong focus-visible:ring-2 focus-visible:ring-ring"
        :class="abierta === t.key ? 'border-naranjo' : 'border-border'"
        :aria-expanded="abierta === t.key"
        :aria-controls="`pulso-${t.key}`"
        :data-pulso="t.key"
        @click="alternar(t.key)"
      >
        <span class="absolute inset-x-0 top-0 h-0.5 origin-left bg-naranjo transition-transform duration-300" :class="abierta === t.key ? 'scale-x-100' : 'scale-x-0'" aria-hidden="true" />
        <span class="flex items-center gap-2 text-sm text-muted-fg">
          <component :is="t.icon" :size="16" aria-hidden="true" />
          {{ t.titulo }}
          <ChevronDown :size="16" class="ml-auto transition-transform duration-200" :class="abierta === t.key && 'rotate-180'" aria-hidden="true" />
        </span>

        <!-- Semáforo: donut por nivel y el número de obras activas al centro. -->
        <span v-if="t.key === 'semaforo'" class="flex flex-1 items-center gap-5">
          <DonutSegmentos :segments="niveles" :size="92" :stroke="11" :label="`Obras activas por semáforo: ${niveles.map(n => `${n.value} ${n.label.toLowerCase()}`).join(', ')}`">
            <span class="flex flex-col items-center leading-none">
              <AnimatedNumber :value="Number(totales.obras_activas) || 0" class="text-xl font-light text-fg" />
              <span class="mt-0.5 text-[9px] uppercase tracking-wide text-muted-fg">obras</span>
            </span>
          </DonutSegmentos>
          <span class="flex flex-col gap-1.5 text-sm">
            <span v-for="n in niveles" :key="n.key" class="inline-flex items-center gap-2">
              <span class="size-2.5 rounded-full" :style="{ backgroundColor: n.color }" aria-hidden="true" />
              <span class="w-5 font-medium tabular-nums text-fg">{{ n.value }}</span>
              <span class="text-muted-fg">{{ n.label.toLowerCase() }}</span>
            </span>
          </span>
        </span>

        <!-- Personas: una rueda para Tocal y otra para subcontrato. -->
        <span v-else-if="t.key === 'personas'" class="flex flex-1 items-center gap-4">
          <DonutSegmentos
            :segments="[{ key: 'tocal', label: 'Tocal', value: personas.tocal, color: 'var(--d-personas)' }, { key: 'sub', label: 'Subcontrato', value: personas.sub, color: 'var(--chart-3)' }]"
            :size="92"
            :stroke="11"
            :label="`${personas.tocal} de Tocal y ${personas.sub} de subcontrato`"
          >
            <span class="flex flex-col items-center leading-none">
              <AnimatedNumber :value="personas.total" class="text-xl font-light text-fg" />
              <span class="mt-0.5 text-[9px] uppercase tracking-wide text-muted-fg">en obra</span>
            </span>
          </DonutSegmentos>
          <span class="flex min-w-0 flex-col gap-1.5 text-sm">
            <span class="inline-flex items-center gap-2"><span class="size-2.5 rounded-full bg-d-personas" aria-hidden="true" /><span class="font-medium tabular-nums text-fg">{{ num(personas.tocal) }}</span><span class="text-muted-fg">Tocal</span></span>
            <span class="inline-flex items-center gap-2"><span class="size-2.5 rounded-full bg-chart-3" aria-hidden="true" /><span class="font-medium tabular-nums text-fg">{{ num(personas.sub) }}</span><span class="text-muted-fg">subcontrato</span></span>
            <span v-if="personas.referencia" class="text-xs tabular-nums text-muted-fg">ref. {{ num(personas.referencia) }}</span>
          </span>
        </span>

        <!-- RDI: la cifra grande y una barra por obra. -->
        <span v-else-if="t.key === 'rdi'" class="flex flex-1 items-end justify-between gap-4">
          <span class="flex flex-col gap-1">
            <AnimatedNumber :value="rdi.total" class="text-5xl font-light leading-none" :class="rdi.total ? 'text-bad' : 'text-fg'" />
            <span class="text-xs tabular-nums text-muted-fg">{{ rdi.total ? `la más antigua: ${num(rdi.masAntigua)} días` : 'meta: cero' }}</span>
          </span>
          <span class="flex h-16 items-end gap-1.5" aria-hidden="true">
            <span
              v-for="(f, i) in rdi.filas"
              :key="f.o.id"
              class="pulso-barra w-3 rounded-t-xs"
              :style="{ height: `${Math.max(6, (f.n / rdi.max) * 100)}%`, backgroundColor: f.n ? obraColor(f.o.id) : 'var(--muted)', '--d': `${i * 60}ms` }"
            />
          </span>
        </span>

        <!-- Por facturar: saldo y el anillo de lo cursado sobre el contrato vigente. -->
        <span v-else class="flex flex-1 items-center gap-5">
          <DonutSegmentos
            :segments="[{ key: 'cursado', label: 'Cursado', value: saldo.cursado, color: 'var(--d-finanzas)' }, { key: 'saldo', label: 'Por facturar', value: saldo.porFacturar, color: 'var(--muted)' }]"
            :size="92"
            :stroke="11"
            :label="`Cursado ${percent(saldo.pct, 0)} del contrato vigente`"
          >
            <span class="flex flex-col items-center leading-none">
              <span class="text-lg font-light tabular-nums text-fg">{{ percent(saldo.pct, 0) }}</span>
              <span class="mt-0.5 text-[9px] uppercase tracking-wide text-muted-fg">cursado</span>
            </span>
          </DonutSegmentos>
          <span class="flex min-w-0 flex-col gap-1">
            <span class="flex items-baseline gap-1 leading-none">
              <span class="text-xs text-muted-fg">UF</span>
              <AnimatedNumber :value="Math.round(saldo.porFacturar)" class="text-2xl font-light text-fg" />
            </span>
            <span class="text-xs tabular-nums text-muted-fg">de {{ ufEntero(saldo.total) }}</span>
          </span>
        </span>
      </button>
    </div>

    <!-- Detalle por obra de la tarjeta abierta. -->
    <AnimatePresence mode="wait">
      <motion.div
        v-if="abierta"
        :id="`pulso-${abierta}`"
        :key="abierta"
        v-bind="panel"
        :transition="trans"
        class="overflow-hidden"
      >
        <div class="rounded-lg border border-border bg-card p-5" :data-pulso-detalle="abierta">
          <!-- Semáforo: cada obra con sus motivos. -->
          <ul v-if="abierta === 'semaforo'" class="grid gap-3 md:grid-cols-2">
            <li v-for="o in activas" :key="o.id" class="flex min-w-0 gap-3 rounded-md bg-surface-2 p-3">
              <span class="mt-1.5 size-2.5 shrink-0 rounded-full" :class="DOT[nivelDe(o).tone]" aria-hidden="true" />
              <span class="flex min-w-0 flex-col gap-1.5">
                <span class="truncate text-sm font-medium text-fg">{{ o.nombre }}</span>
                <span class="flex flex-wrap gap-1.5">
                  <span v-for="m in (o.semaforo?.motivos || []).map(motivoTexto)" :key="m" class="rounded-full bg-tag px-2 py-0.5 text-xs text-fg-2">{{ m }}</span>
                  <span v-if="!(o.semaforo?.motivos || []).length" class="text-xs text-muted-fg">Sin alertas</span>
                </span>
              </span>
            </li>
          </ul>

          <!-- Personas: barra Tocal + subcontrato contra la referencia de cada obra. -->
          <ul v-else-if="abierta === 'personas'" class="flex flex-col gap-4">
            <li v-for="o in activas" :key="o.id" class="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_8rem]">
              <span class="flex min-w-0 items-center gap-2 text-sm text-fg">
                <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(o.id) }" aria-hidden="true" />
                <span class="truncate">{{ o.nombre }}</span>
              </span>
              <DotacionBar v-if="o.personas" :personas="o.personas" :label="`Personas en ${o.nombre}`" class="h-3" />
              <span v-else class="text-xs text-muted-fg">Sin dotación cargada</span>
              <span v-if="o.personas" class="text-right text-xs tabular-nums text-muted-fg">
                {{ num(o.personas.tocal) }} + {{ num(o.personas.subcontrato) }}
                <span :class="o.personas.brecha < 0 ? 'text-bad' : 'text-fg-2'"> · {{ o.personas.brecha > 0 ? '+' : '' }}{{ num(o.personas.brecha) }} ref.</span>
              </span>
            </li>
            <li class="flex flex-wrap gap-4 border-t border-border pt-3 text-xs text-muted-fg">
              <span class="inline-flex items-center gap-1.5"><span class="h-2 w-3 rounded-xs bg-d-personas" aria-hidden="true" />Tocal</span>
              <span class="inline-flex items-center gap-1.5"><span class="h-2 w-3 rounded-xs bg-chart-3" aria-hidden="true" />Subcontrato</span>
              <span class="inline-flex items-center gap-1.5"><span class="h-3 w-0.5 bg-fg" aria-hidden="true" />Referencia: 1 persona por cada 1.000 UF</span>
            </li>
          </ul>

          <!-- RDI: cuántas sin responder por obra y hace cuánto la más antigua. -->
          <ul v-else-if="abierta === 'rdi'" class="flex flex-col gap-3">
            <li v-for="f in rdi.filas" :key="f.o.id">
              <RouterLink :to="obraPath(f.o.id, 'rdi')" class="group grid items-center gap-x-4 gap-y-1 rounded-md px-2 py-1.5 hover:bg-layer-hover sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_8rem]">
                <span class="flex min-w-0 items-center gap-2 text-sm text-fg">
                  <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(f.o.id) }" aria-hidden="true" />
                  <span class="truncate group-hover:underline">{{ f.o.nombre }}</span>
                </span>
                <span class="h-3 overflow-hidden rounded-full bg-muted">
                  <span class="block h-full rounded-full" :style="{ width: `${(f.n / rdi.max) * 100}%`, backgroundColor: f.n ? 'var(--bad)' : 'transparent' }" />
                </span>
                <span class="text-right text-xs tabular-nums" :class="f.n ? 'text-fg' : 'text-muted-fg'">
                  <span class="font-medium">{{ num(f.n) }}</span><template v-if="f.n && f.dias != null"> · {{ num(f.dias) }} d</template>
                </span>
              </RouterLink>
            </li>
          </ul>

          <!-- Por facturar: cursado y saldo de cada obra sobre su contrato vigente. -->
          <ul v-else class="flex flex-col gap-4">
            <li v-for="x in saldos" :key="x.o.id" class="grid items-center gap-x-4 gap-y-1 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)_10rem]">
              <span class="flex min-w-0 items-center gap-2 text-sm text-fg">
                <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(x.o.id) }" aria-hidden="true" />
                <span class="truncate">{{ x.o.nombre }}</span>
              </span>
              <span class="flex h-3 overflow-hidden rounded-full bg-muted" role="img" :aria-label="`${x.o.nombre}: cursado ${percent(x.s.pctCursado, 1)}`">
                <span class="h-full bg-d-finanzas" :style="{ width: `${x.s.pctCursado}%` }" />
              </span>
              <span class="text-right text-xs tabular-nums text-muted-fg">
                <span class="font-medium text-fg">{{ ufEntero(x.s.saldo) }}</span> · {{ percent(x.s.pctCursado, 0) }} cursado
              </span>
            </li>
            <li class="border-t border-border pt-3 text-xs text-muted-fg">Contrato más adicionales aprobados, menos lo cursado en EDP.</li>
          </ul>
        </div>
      </motion.div>
    </AnimatePresence>
  </section>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .pulso-barra {
    animation: pulso-crece 600ms var(--ease-emph) both;
    animation-delay: var(--d, 0ms);
    transform-origin: bottom;
  }
}
@keyframes pulso-crece {
  from { transform: scaleY(0); }
  to { transform: scaleY(1); }
}
</style>
