<script setup>
// Una obra en Dirección: cifras contra su referencia; al presionarla se despliega el detalle.
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { AnimatePresence, motion } from 'motion-v';
import { ArrowUpRight, ChevronDown, FileText } from '@lucide/vue';
import { EASE, useReducedMotion } from '@/lib/motion';
import { formatPp, num, numeroAbbr, obraPath, percent } from '@/lib/format';
import { obraColor } from '@/lib/palette';
import DataChart from '@/components/DataChart.vue';
import DeviationBar from '@/components/app/DeviationBar.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { saldoDeEdp } from '@/lib/obraFinanzas';
import DotacionBar from './DotacionBar.vue';
import { ESTADO_ADICIONAL, esErrorDeEstudio, fechaCorta, motivoTexto, nivelDe, ufEntero } from './formato';

const props = defineProps({
  obra: { type: Object, required: true },
  abierta: { type: Boolean, default: false },
  ventana: { type: Number, default: 4 },
  umbral: { type: Number, default: 3 },
});
defineEmits(['alternar']);

const reduced = useReducedMotion();
const o = computed(() => props.obra);
const nivel = computed(() => nivelDe(o.value));
const RAIL = { bad: 'bg-sev-bad', warn: 'bg-sev-warn', ok: 'bg-sev-ok' };
const motivos = computed(() => (o.value.semaforo?.motivos || []).map(motivoTexto));
const color = computed(() => obraColor(o.value.id));

const a = computed(() => o.value.avance);
const desvioTone = computed(() => (a.value?.desvio_pp < 0 ? 'text-bad' : a.value?.desvio_pp > 0 ? 'text-ok' : 'text-muted-fg'));
const saldo = computed(() => saldoDeEdp(o.value.edp, o.value.adicionales?.aprobado_uf));

// Prevención: las últimas semanas con parte, la ventana marcada.
const semanas = computed(() => (o.value.prevencion?.semanas || []).slice(-props.ventana));
const celda = s => (s.accidentes ? 'bg-sev-bad' : s.incidentes ? 'bg-sev-warn' : 'bg-muted');

// Plazo: avance del tiempo entre inicio y término contractual, a la fecha de corte.
const plazo = computed(() => {
  const p = o.value.plazo || {};
  if (!p.inicio || !p.termino_contrato || p.dias_restantes == null) return null;
  const ini = new Date(`${p.inicio}T12:00:00`);
  const fin = new Date(`${p.termino_contrato}T12:00:00`);
  const totalDias = Math.max(1, Math.round((fin - ini) / 86400000));
  const transcurrido = Math.min(100, Math.max(0, ((totalDias - p.dias_restantes) / totalDias) * 100));
  return { ...p, transcurrido };
});

// Curva S: arreglos paralelos del contrato pasados a puntos por semana.
const curva = computed(() => {
  const c = o.value.curva;
  if (!c?.semanas?.length) return null;
  return {
    points: c.semanas.map((semana, i) => ({ semana, programado: c.programado?.[i] ?? null, real: c.real?.[i] ?? null, reprogramado: c.reprogramado?.[i] ?? null })),
    today: a.value?.semana ?? undefined,
  };
});

const adic = computed(() => o.value.adicionales || null);
const adicSeg = computed(() => {
  const x = adic.value;
  if (!x?.presentado_uf) return [];
  return [
    { key: 'aprobado', label: 'Aprobado', value: x.aprobado_uf, color: 'var(--ok)' },
    { key: 'recorte', label: 'Recortado', value: x.recorte_uf, color: 'var(--warn)' },
    { key: 'rechazado', label: 'Rechazado', value: x.rechazado_uf, color: 'var(--bad)' },
    { key: 'revision', label: 'En revisión', value: x.en_revision_uf, color: 'var(--chart-3)' },
  ].filter(s => Number(s.value) > 0);
});
const adicTotal = computed(() => adicSeg.value.reduce((t, s) => t + Number(s.value), 0) || 1);

const panel = { initial: { height: 0, opacity: 0 }, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0 } };
const trans = computed(() => (reduced.value ? { duration: 0 } : { duration: 0.35, ease: EASE }));
</script>

<template>
  <article
    class="overflow-hidden rounded-lg border bg-card transition-colors duration-150"
    :class="abierta ? 'border-border-strong' : 'border-border hover:border-border-strong'"
    :data-semaforo="o.semaforo?.nivel"
    data-obra-fila
  >
    <button
      type="button"
      class="@container group relative grid w-full grid-cols-[5px_minmax(0,1fr)] text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      :aria-expanded="abierta"
      :aria-controls="`obra-det-${o.id}`"
      @click="$emit('alternar')"
    >
      <span :class="['h-full', RAIL[nivel.tone]]" aria-hidden="true" />
      <span class="grid grid-cols-2 items-center gap-x-6 gap-y-4 p-4 pl-5 @3xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto_minmax(0,0.9fr)_auto_20px]">
        <!-- Obra y semáforo -->
        <span class="col-span-2 flex min-w-0 flex-col gap-1.5 @3xl:col-span-1">
          <span class="flex min-w-0 items-center gap-2">
            <span class="sr-only">Semáforo {{ nivel.label.toLowerCase() }}:</span>
            <span class="truncate text-sm font-semibold text-fg" :title="o.nombre">{{ o.nombre }}</span>
            <span v-if="o.plazo?.reprogramada" class="shrink-0 rounded-full bg-tag px-1.5 text-[11px] text-fg">Reprogramada</span>
          </span>
          <span class="flex min-w-0 flex-wrap gap-1">
            <span v-for="m in motivos.slice(0, 2)" :key="m" class="max-w-full truncate rounded-full bg-tag px-2 py-0.5 text-[11px] text-fg-2">{{ m }}</span>
            <span v-if="motivos.length > 2" class="rounded-full px-1 py-0.5 text-[11px] tabular-nums text-muted-fg">+{{ motivos.length - 2 }}</span>
            <span v-if="!motivos.length" class="text-[11px] text-muted-fg">{{ o.activa ? 'Sin alertas' : 'Obra cerrada' }}</span>
          </span>
        </span>

        <!-- Avance real contra programado al corte -->
        <span class="flex min-w-0 flex-col gap-1.5">
          <span class="flex items-baseline justify-between gap-2 text-[11px] text-muted-fg"><span>Avance</span><span v-if="a" class="font-medium tabular-nums" :class="desvioTone" data-desvio>{{ formatPp(a.desvio_pp) }}</span></span>
          <template v-if="a">
            <DeviationBar :real="a.real" :programado="a.programado_al_corte" :color="color" :label="`Avance de ${o.nombre}`" :height="8" />
            <span class="text-xs tabular-nums text-fg-2"><span class="font-medium text-fg">{{ percent(a.real, 1) }}</span> de {{ percent(a.programado_al_corte, 1) }}</span>
          </template>
          <span v-else class="text-xs text-muted-fg">Sin curva cargada</span>
        </span>

        <!-- Personas -->
        <span class="flex min-w-0 flex-col gap-1.5">
          <span class="text-[11px] text-muted-fg">Personas</span>
          <template v-if="o.personas">
            <DotacionBar :personas="o.personas" :label="`Personas en ${o.nombre}`" />
            <span class="text-xs tabular-nums text-fg-2"><span class="font-medium text-fg">{{ num(o.personas.total) }}</span> · ref. {{ num(o.personas.referencia) }}</span>
          </template>
          <span v-else class="text-xs text-muted-fg">Sin dotación</span>
        </span>

        <!-- RDI -->
        <span class="flex flex-col items-start gap-0.5">
          <span class="text-[11px] text-muted-fg">RDI</span>
          <span class="text-2xl font-light leading-7 tabular-nums" :class="o.rdi?.sin_responder ? (o.rdi.sobre_15_dias ? 'text-bad' : 'text-fg') : 'text-muted-fg'">{{ num(o.rdi?.sin_responder ?? 0) }}</span>
          <span v-if="o.rdi?.sin_responder && o.rdi.dias_mas_antigua != null" class="whitespace-nowrap text-[11px] tabular-nums text-muted-fg">{{ num(o.rdi.dias_mas_antigua) }} d</span>
        </span>

        <!-- Por facturar -->
        <span class="flex min-w-0 items-center gap-2.5">
          <template v-if="saldo">
            <ProgressRing :value="saldo.pctCursado" :size="40" :stroke="5" :show-value="false" color="var(--d-finanzas)" :label="`Cursado de ${o.nombre}`" />
            <span class="flex min-w-0 flex-col">
              <span class="text-[11px] text-muted-fg">Por facturar</span>
              <span class="truncate text-sm tabular-nums text-fg">{{ ufEntero(saldo.saldo) }}</span>
              <span class="text-[11px] tabular-nums text-muted-fg">{{ percent(saldo.pctCursado, 0) }} cursado</span>
            </span>
          </template>
          <span v-else class="text-xs text-muted-fg">Sin EDP</span>
        </span>

        <!-- Prevención: una celda por semana (amarillo incidente, rojo accidente) -->
        <span class="flex flex-col gap-1.5">
          <span class="text-[11px] text-muted-fg">Prevención</span>
          <span class="flex gap-1" role="img" :aria-label="`${o.prevencion?.incidentes_ventana ?? 0} incidentes y ${o.prevencion?.accidentes_ventana ?? 0} accidentes en ${ventana} semanas`">
            <span v-for="s in semanas" :key="s.semana" class="size-4 rounded-xs" :class="celda(s)" :title="`Semana ${s.semana}: ${s.incidentes} inc., ${s.accidentes} acc.`" />
            <span v-if="!semanas.length" class="text-xs text-muted-fg">—</span>
          </span>
          <span class="whitespace-nowrap text-[11px] tabular-nums" :class="o.prevencion?.alerta ? 'font-medium text-bad' : 'text-muted-fg'">
            {{ num(o.prevencion?.incidentes_ventana ?? 0) }} inc. · {{ num(o.prevencion?.accidentes_ventana ?? 0) }} acc.
          </span>
        </span>

        <ChevronDown :size="18" class="hidden text-muted-fg transition-transform duration-200 @3xl:block" :class="abierta && 'rotate-180'" aria-hidden="true" />
      </span>
    </button>

    <AnimatePresence>
      <motion.div v-if="abierta" :id="`obra-det-${o.id}`" v-bind="panel" :transition="trans" class="overflow-hidden" data-testid="direccion-detalle">
        <div class="grid gap-6 border-t border-border bg-surface-2/60 p-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <!-- Todos los motivos del semáforo y la marca de reprogramación. -->
          <ul v-if="motivos.length || o.plazo?.reprogramada" class="flex flex-wrap items-center gap-1.5 lg:col-span-2" aria-label="Motivos del semáforo">
            <li class="inline-flex items-center gap-1.5 pr-1 text-xs font-medium text-fg">
              <span class="size-2 rounded-full" :class="RAIL[nivel.tone]" aria-hidden="true" />Semáforo {{ nivel.label.toLowerCase() }}
            </li>
            <li v-for="m in motivos" :key="m" class="rounded-full bg-card px-2.5 py-0.5 text-xs text-fg-2 ring-1 ring-border">{{ m }}</li>
            <li v-if="o.plazo?.reprogramada" class="rounded-full bg-tag px-2.5 py-0.5 text-xs text-fg">Reprogramada</li>
          </ul>

          <!-- Curva S -->
          <section class="flex min-w-0 flex-col gap-2" :aria-label="`Curva S de ${o.nombre}`">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <h3 class="text-sm font-semibold text-fg">Curva S</h3>
              <span v-if="a?.dias_desvio" class="text-xs tabular-nums" :class="a.dias_desvio < 0 ? 'text-bad' : 'text-ok'">
                {{ a.dias_desvio < 0 ? 'Atraso' : 'Adelanto' }} de {{ num(Math.abs(a.dias_desvio)) }} días
              </span>
            </div>
            <DataChart v-if="curva" type="curve" :data="curva" :height="240" :narrow-height="240" domain="avance" :chart-id="`direccion-curva-${o.id}`" :label="`Curva S de ${o.nombre}`" />
            <p v-else class="rounded-md bg-surface-2 px-3 py-6 text-center text-sm text-muted-fg">Sin curva S cargada.</p>
          </section>

          <div class="flex min-w-0 flex-col gap-5">
            <!-- Plazo -->
            <section class="flex flex-col gap-2" aria-label="Plazo">
              <h3 class="text-sm font-semibold text-fg">Plazo</h3>
              <template v-if="plazo">
                <span class="relative h-2 overflow-hidden rounded-full bg-muted">
                  <span class="absolute inset-y-0 left-0 rounded-full bg-fg-2" :style="{ width: `${plazo.transcurrido}%` }" />
                </span>
                <span class="flex justify-between text-xs tabular-nums text-muted-fg">
                  <span>{{ fechaCorta(plazo.inicio) }}</span>
                  <span class="font-medium text-fg">{{ num(plazo.dias_restantes) }} días</span>
                  <span>{{ fechaCorta(plazo.termino_contrato) }}</span>
                </span>
              </template>
              <p v-else class="text-xs text-muted-fg">Sin término contractual cargado.</p>
            </section>

            <!-- Adicionales -->
            <section class="flex flex-col gap-2" aria-label="Adicionales">
              <div class="flex items-baseline justify-between gap-2">
                <h3 class="text-sm font-semibold text-fg">Adicionales</h3>
                <span v-if="adic?.presentados" class="text-xs tabular-nums text-muted-fg">{{ ufEntero(adic.aprobado_uf) }} de {{ ufEntero(adic.presentado_uf) }}</span>
              </div>
              <template v-if="adicSeg.length">
                <span class="flex h-2 gap-0.5 overflow-hidden rounded-full" role="img" :aria-label="adicSeg.map(s => `${s.label} ${ufEntero(s.value)}`).join(', ')">
                  <span v-for="s in adicSeg" :key="s.key" class="h-full" :style="{ width: `${(s.value / adicTotal) * 100}%`, backgroundColor: s.color }" />
                </span>
                <ul class="flex flex-col divide-y divide-border">
                  <li v-for="d in adic.detalle" :key="d.numero" class="flex items-start justify-between gap-3 py-1.5 text-xs">
                    <span class="min-w-0">
                      <span class="text-fg">N.º {{ d.numero }} · {{ d.descripcion }}</span>
                      <span v-if="d.motivo" class="block text-muted-fg">{{ d.motivo }}</span>
                      <span v-if="d.estado === 'rechazado' && esErrorDeEstudio(d.motivo)" class="block font-medium text-bad">Error de estudio</span>
                    </span>
                    <span class="flex shrink-0 flex-col items-end gap-0.5">
                      <StatusPill :tone="ESTADO_ADICIONAL[d.estado]?.tone || 'neutral'" :label="ESTADO_ADICIONAL[d.estado]?.label || d.estado" />
                      <span class="tabular-nums text-muted-fg">{{ ufEntero(d.aprobado_uf ?? d.presentado_uf) }}</span>
                    </span>
                  </li>
                </ul>
              </template>
              <p v-else class="text-xs text-muted-fg">Sin adicionales presentados.</p>
            </section>

            <!-- Informes por aprobar y acceso a la obra -->
            <section class="flex flex-col gap-2" aria-label="Informes por aprobar">
              <ul v-if="o.informes_borrador?.length" class="flex flex-col gap-1">
                <li v-for="inf in o.informes_borrador" :key="inf.id">
                  <RouterLink :to="`${obraPath(o.id, 'informes')}/${inf.id}`" class="flex items-center gap-2 rounded-md px-2 py-1.5 text-xs text-fg hover:bg-layer-hover">
                    <FileText :size="14" class="shrink-0 text-muted-fg" aria-hidden="true" />
                    <span class="min-w-0 flex-1 truncate">{{ numeroAbbr(inf.titulo) }}</span>
                    <span class="shrink-0 text-muted-fg">por aprobar</span>
                  </RouterLink>
                </li>
              </ul>
              <RouterLink :to="obraPath(o.id)" class="inline-flex items-center gap-1 self-start text-sm text-link hover:underline">
                Abrir obra<ArrowUpRight :size="14" aria-hidden="true" />
              </RouterLink>
            </section>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  </article>
</template>
