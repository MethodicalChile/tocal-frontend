<script setup>
// Maqueta: contratos por trabajador, anexo de prórroga y simulador de finiquito.
import { FileSignature } from '@lucide/vue';
import { computed, h, onMounted, ref } from 'vue';
import { fecha, plural, rut as fmtRut } from '@/lib/format';
import { state, can, ensurePermissions } from '@/lib/state';
import { workforceApi } from '@/modules/administration/services/workforceApi';
import { documentsApi } from '@/modules/administration/services/documentsApi';
import PageHeader from '@/components/app/PageHeader.vue';
import { obraColor } from '@/lib/palette';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import PageTabs from '@/modules/administration/components/PageTabs.vue';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import MaquetaPill from '../components/MaquetaPill.vue';
import AnexoWizard from '../components/AnexoWizard.vue';
import FiniquitoSimulador from '../components/FiniquitoSimulador.vue';
import { TIPOS_CONTRATO, vencimientoContrato as vencimiento } from '../data/contratos';
import { db, obraNombre, diasHasta, obrasMaqueta } from '../store';

const tab = ref('ejemplo');

function estado(c) {
  if (c.finiquitado) return { label: 'Finiquitado', tone: 'muted' };
  const d = diasHasta(vencimiento(c));
  if (d === null) return { label: 'Vigente', tone: 'ok' };
  if (d < 0) return { label: 'Vencido', tone: 'bad' };
  if (d <= 30) return { label: 'Vence pronto', tone: 'warn' };
  return { label: 'Vigente', tone: 'ok' };
}

const rows = computed(() => db.contratos
  .map(c => ({ ...c, obra: c.obraId ? obraNombre(c.obraId) : 'Casa matriz', tipoLabel: TIPOS_CONTRATO[c.tipo], venc: vencimiento(c), dias: c.finiquitado ? null : diasHasta(vencimiento(c)), est: estado(c), estadoLabel: estado(c).label }))
  .sort((a, b) => (a.dias ?? 9999) - (b.dias ?? 9999)));

const vencenPronto = computed(() => rows.value.filter(r => r.est.label === 'Vence pronto' || r.est.label === 'Vencido').length);
const vencidos = computed(() => rows.value.filter(r => r.est.label === 'Vencido').length);
// El encabezado solo dice "o ya vencieron" si hay contratos vencidos.
const metaVencen = computed(() => `${rows.value.length} contratos · ${vencenPronto.value} ${vencidos.value ? 'vencen en 30 días o ya vencieron' : 'vencen en 30 días'}`);

// Línea de 60 días: un punto por contrato que vence; los vencidos se juntan a la izquierda.
const VENTANA = 60;
const colorDe = r => (r.obraId ? obraColor(r.obraId) : 'var(--neutral-dot)');
const timeline = computed(() => {
  const items = rows.value.filter(r => r.dias !== null && r.dias <= VENTANA).map(r => ({
    id: r.id,
    trabajador: r.trabajador,
    obra: r.obra,
    color: colorDe(r),
    dias: r.dias,
    venc: r.venc,
    vencido: r.dias < 0,
  }));
  const usados = new Map();
  return items.map(it => {
    const key = it.vencido ? 'vencido' : String(Math.round(it.dias / 2));
    const fila = usados.get(key) || 0;
    usados.set(key, fila + 1);
    return { ...it, fila, left: it.vencido ? null : `${(it.dias / VENTANA) * 100}%` };
  });
});
const timelineFilas = computed(() => Math.max(1, ...timeline.value.map(t => t.fila + 1)));
const obrasTimeline = computed(() => {
  const seen = new Map();
  for (const t of timeline.value) if (!seen.has(t.obra)) seen.set(t.obra, t.color);
  return [...seen.entries()].map(([nombre, color]) => ({ nombre, color }));
});
const TICKS = [0, 15, 30, 45, 60];

function vencCell(r) {
  if (!r.venc) return h('span', { class: 'font-sans text-muted-fg' }, 'Sin vencimiento');
  const parts = [h('span', {}, fecha(r.venc))];
  if (r.tipo === 'obra_faena' && !r.termino) parts.push(h('span', { class: 'block max-w-40 truncate text-xs font-sans text-muted-fg', title: `Estimado · ${r.hito}` }, `Estimado · ${r.hito}`));
  return h('span', {}, parts);
}

const diasClass = d => (d === null ? 'text-muted-fg' : d < 0 ? 'text-bad' : d <= 30 ? 'text-warn' : '');
const diasTexto = d => (d === null ? '' : d < 0 ? `vencido hace ${plural(-d, 'día')}` : d === 0 ? 'vence hoy' : `en ${plural(d, 'día')}`);

// Tarjeta móvil: vencimiento y días en una sola fila, lo primero que se lee después del estado.
function plazoCell(r) {
  if (!r.venc) return h('span', { class: 'text-muted-fg' }, 'Sin vencimiento');
  const parts = [h('span', { class: 'font-mono' }, fecha(r.venc))];
  if (r.dias !== null) parts.push(h('span', { class: diasClass(r.dias) }, ` · ${diasTexto(r.dias)}`));
  if (r.tipo === 'obra_faena' && !r.termino) parts.push(h('span', { class: 'block text-xs text-muted-fg' }, `Estimado · ${r.hito}`));
  return h('span', {}, parts);
}

const columns = [
  { accessorKey: 'trabajador', header: 'Trabajador' },
  { accessorKey: 'rut', header: 'RUT', meta: { mono: true }, cell: ({ row }) => h('span', { class: 'whitespace-nowrap' }, fmtRut(row.original.rut)) },
  { accessorKey: 'cargo', header: 'Cargo', meta: { class: 'max-w-44' }, cell: ({ row }) => h('span', { class: 'block truncate', title: row.original.cargo }, row.original.cargo) },
  { accessorKey: 'obra', header: 'Obra' },
  { accessorKey: 'tipoLabel', header: 'Tipo' },
  { accessorKey: 'inicio', header: 'Inicio', meta: { mono: true, csv: r => fecha(r.inicio) }, cell: ({ row }) => fecha(row.original.inicio) },
  { accessorKey: 'venc', header: 'Vencimiento', meta: { mono: true, priority: 'high', csv: r => fecha(r.venc) }, cell: ({ row }) => vencCell(row.original) },
  {
    accessorKey: 'dias',
    header: 'Días',
    meta: { align: 'right', priority: 'high' },
    cell: ({ row }) => {
      const d = row.original.dias;
      if (d === null) return h('span', { class: 'text-muted-fg' }, '—');
      return h('span', { class: diasClass(d) }, d);
    },
  },
  // Solo para la tarjeta móvil (oculta en la tabla y fuera del CSV).
  { id: 'plazo', accessorFn: r => r.venc || 'Sin vencimiento', header: 'Vence', enableHiding: false, enableSorting: false, meta: { export: false }, cell: ({ row }) => plazoCell(row.original) },
  { id: 'anexos', accessorFn: r => r.anexos.length, header: 'Anexos', meta: { align: 'right' } },
  { accessorKey: 'estadoLabel', header: 'Estado', cell: ({ row }) => h(StatusPill, row.original.est) },
];

const filters = computed(() => [
  { id: 'tipoLabel', label: 'Tipo', options: Object.values(TIPOS_CONTRATO).map(t => ({ value: t, label: t })) },
  { id: 'obra', label: 'Obra', options: [...obrasMaqueta().map(o => o.nombre), 'Casa matriz'].map(v => ({ value: v, label: v })) },
  { id: 'estadoLabel', label: 'Estado', options: ['Vigente', 'Vence pronto', 'Vencido', 'Finiquitado'].map(v => ({ value: v, label: v })) },
]);

// ---- Detalle
const sheetOpen = ref(false);
const selectedId = ref('');
const sel = computed(() => db.contratos.find(c => c.id === selectedId.value) || null);
function abrir(c) {
  selectedId.value = c.id;
  sheetOpen.value = true;
}
const selItems = computed(() => sel.value ? [
  { label: 'RUT', value: fmtRut(sel.value.rut), mono: true },
  { label: 'Cargo', value: sel.value.cargo },
  { label: 'Obra', value: sel.value.obraId ? obraNombre(sel.value.obraId) : 'Casa matriz' },
  { label: 'Tipo', value: TIPOS_CONTRATO[sel.value.tipo] },
  { label: 'Inicio', value: fecha(sel.value.inicio), mono: true },
  { label: 'Término', value: sel.value.termino ? fecha(sel.value.termino) : sel.value.terminoEstimado ? `${fecha(sel.value.terminoEstimado)} (estimado)` : 'Sin término', hint: sel.value.hito ? `Hito: ${sel.value.hito}` : '' },
] : []);

const anexoOpen = ref(false);
const finiquitoOpen = ref(false);
function abrirAnexo() { sheetOpen.value = false; anexoOpen.value = true; }
function abrirFiniquito() { sheetOpen.value = false; finiquitoOpen.value = true; }

// ---- Ciclo laboral (solo lectura): contratos reales si el endpoint responde.
const sistema = ref([]);
const sistemaCargado = ref(false);
onMounted(async () => {
  try {
    await ensurePermissions();
    const empresa = state.activeCompanyId;
    if (!empresa || !can('empleados.ver')) return;
    const trabajadores = (await workforceApi.trabajadores(empresa)).slice(0, 8);
    const ciclos = await Promise.allSettled(trabajadores.map(t => documentsApi.workerLaborCycle(empresa, t.id)));
    const vistos = new Set();
    const list = [];
    ciclos.forEach((r, i) => {
      if (r.status !== 'fulfilled') return;
      const t = trabajadores[i];
      for (const c of r.value?.contratos || []) {
        if (vistos.has(c.id)) continue;
        vistos.add(c.id);
        list.push({ ...c, trabajador: [t.nombres, t.apellido_paterno].filter(Boolean).join(' ') || 'Trabajador' });
      }
    });
    sistema.value = list;
  } catch {
    sistema.value = [];
  } finally {
    sistemaCargado.value = true;
  }
});

const tabs = computed(() => [
  { value: 'ejemplo', label: 'Contratos', count: rows.value.length },
  ...(sistema.value.length ? [{ value: 'sistema', label: 'Registrados en el sistema', count: sistema.value.length }] : []),
]);

const sistemaColumns = [
  { accessorKey: 'codigo', header: 'Código', meta: { mono: true } },
  { accessorKey: 'trabajador', header: 'Trabajador' },
  { accessorKey: 'cargo_nombre', header: 'Cargo' },
  { accessorKey: 'obra_nombre', header: 'Obra', cell: ({ row }) => row.original.obra_nombre || 'Casa matriz' },
  { accessorKey: 'modalidad', header: 'Tipo' },
  { accessorKey: 'fecha_ingreso', header: 'Inicio', meta: { mono: true }, cell: ({ row }) => fecha(row.original.fecha_ingreso) },
  { accessorKey: 'fecha_vencimiento_contrato', header: 'Vencimiento', meta: { mono: true }, cell: ({ row }) => (row.original.fecha_vencimiento_contrato ? fecha(row.original.fecha_vencimiento_contrato) : '—') },
  { accessorKey: 'anexos_count', header: 'Anexos', meta: { align: 'right' } },
  { id: 'activo', accessorFn: r => (r.es_activo ? 'Vigente' : 'Terminado'), header: 'Estado', cell: ({ row }) => h(StatusPill, row.original.es_activo ? { tone: 'ok', label: 'Vigente' } : { tone: 'muted', label: 'Terminado' }) },
];
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="personas" :icon="FileSignature" title="Contratos" :meta="metaVencen">
      <template #status><MaquetaPill /></template>
      <template v-if="tabs.length > 1" #tabs>
        <PageTabs v-model="tab" :tabs="tabs" label="Origen de los contratos" id-prefix="contratos" />
      </template>
    </PageHeader>

    <section v-if="tab === 'ejemplo'" id="contratos-ejemplo-panel" :role="tabs.length > 1 ? 'tabpanel' : undefined" :aria-labelledby="tabs.length > 1 ? 'contratos-ejemplo' : undefined" class="flex flex-col gap-4">
      <figure v-if="timeline.length" class="dom-personas flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <figcaption class="flex flex-wrap items-baseline justify-between gap-2">
          <span class="flex items-center gap-2">
            <span class="text-sm font-semibold text-fg">Vencimientos en los próximos {{ VENTANA }} días</span>
          </span>
          <span class="text-xs text-muted-fg">Un punto por contrato, con el color de su obra</span>
        </figcaption>
        <div class="flex gap-3">
          <!-- Franja de vencidos -->
          <div class="flex w-16 shrink-0 flex-col items-center gap-1 rounded-sm bg-surface-2 px-1 py-1.5" :style="{ minHeight: `${timelineFilas * 14 + 28}px` }">
            <span class="text-xs font-medium text-bad">Vencidos</span>
            <span v-if="!vencidos" class="text-xs text-muted-fg">Ninguno</span>
            <span class="flex flex-wrap justify-center gap-1">
              <span
                v-for="t in timeline.filter(x => x.vencido)"
                :key="t.id"
                class="size-2.5 rounded-full ring-2 ring-card"
                :style="{ backgroundColor: t.color }"
                :title="`${t.trabajador} · ${t.obra} · venció el ${fecha(t.venc)}`"
              />
            </span>
          </div>
          <div class="relative mr-6 min-w-0 flex-1" :style="{ height: `${timelineFilas * 14 + 28}px` }">
            <div class="absolute inset-x-0 bottom-5 h-px bg-border" aria-hidden="true" />
            <div
              v-for="tk in TICKS"
              :key="tk"
              class="absolute bottom-0 flex -translate-x-1/2 flex-col items-center"
              :style="{ left: `${(tk / VENTANA) * 100}%` }"
              aria-hidden="true"
            >
              <span :class="['h-2 w-px', tk === 0 ? 'bg-fg' : 'bg-border-strong']" />
              <span class="whitespace-nowrap text-xs tabular-nums text-muted-fg">{{ tk === 0 ? 'Hoy' : `+${tk}\u00a0d` }}</span>
            </div>
            <span
              v-for="t in timeline.filter(x => !x.vencido)"
              :key="t.id"
              class="absolute size-2.5 -translate-x-1/2 rounded-full ring-2 ring-card"
              :style="{ left: t.left, bottom: `${24 + t.fila * 14}px`, backgroundColor: t.color }"
              :title="`${t.trabajador} · ${t.obra} · vence el ${fecha(t.venc)} (${diasTexto(t.dias)})`"
            />
          </div>
        </div>
        <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-fg">
          <li v-for="o in obrasTimeline" :key="o.nombre" class="inline-flex items-center gap-1.5">
            <span class="size-2 rounded-full" :style="{ backgroundColor: o.color }" aria-hidden="true" />{{ o.nombre }}
          </li>
        </ul>
        <p class="sr-only">{{ timeline.map(t => `${t.trabajador}, ${t.obra}, ${t.vencido ? 'vencido' : diasTexto(t.dias)}`).join('. ') }}</p>
      </figure>
      <DataTable
        :columns="columns"
        :data="rows"
        :filters="filters"
        search-placeholder="Buscar trabajador o RUT"
        export-filename="contratos"
        caption="Contratos por trabajador, los más próximos a vencer primero"
        empty-title="Sin contratos"
        :hidden-columns="['anexos', 'inicio', 'plazo']"
        :mobile-priority="{ title: 'trabajador', status: 'estadoLabel', fields: ['plazo', 'obra', 'cargo'] }"
        class="[&_tbody_tr]:cursor-pointer"
        @row-click="abrir"
      />
    </section>

    <section v-else id="contratos-sistema-panel" role="tabpanel" aria-labelledby="contratos-sistema" class="flex flex-col gap-3">
      <p class="text-sm text-muted-fg">Leído del endpoint ciclo-laboral de cada trabajador. Solo lectura.</p>
      <DataTable
        :columns="sistemaColumns"
        :data="sistema"
        :searchable="false"
        export-filename="contratos-sistema"
        caption="Contratos registrados en el sistema"
      />
    </section>

    <Sheet v-model:open="sheetOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <template v-if="sel">
          <SheetHeader class="border-b border-border">
            <SheetTitle>{{ sel.trabajador }}</SheetTitle>
            <SheetDescription class="flex items-center gap-2">
              <StatusPill v-bind="estado(sel)" />
              <span>Maqueta · datos de ejemplo</span>
            </SheetDescription>
          </SheetHeader>
          <div class="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
            <KeyValueList :items="selItems" :columns="1" />
            <section aria-labelledby="anexos-title" class="flex flex-col gap-2">
              <h3 id="anexos-title" class="text-sm font-semibold text-fg">Anexos <span class="font-normal text-muted-fg tabular-nums">· {{ sel.anexos.length }}</span></h3>
              <ul v-if="sel.anexos.length" class="flex flex-col divide-y divide-border rounded-md border border-border">
                <li v-for="a in sel.anexos" :key="a.id" class="flex flex-col px-3 py-2">
                  <span class="text-sm text-fg">{{ a.tipo }}<template v-if="a.nuevoTermino"> hasta {{ fecha(a.nuevoTermino) }}</template></span>
                  <span class="text-xs text-muted-fg">{{ fecha(a.fecha) }}<template v-if="a.nota"> · {{ a.nota }}</template></span>
                </li>
              </ul>
              <p v-else class="text-sm text-muted-fg">Sin anexos.</p>
            </section>
          </div>
          <SheetFooter class="flex-row flex-wrap justify-end gap-2 border-t border-border">
            <Button variant="outline" :disabled="sel.finiquitado || sel.tipo === 'indefinido'" @click="abrirAnexo">Registrar prórroga</Button>
            <Button :disabled="sel.finiquitado" @click="abrirFiniquito">Simular finiquito</Button>
          </SheetFooter>
        </template>
      </SheetContent>
    </Sheet>

    <AnexoWizard v-model:open="anexoOpen" :contrato="sel" />
    <FiniquitoSimulador v-model:open="finiquitoOpen" :contrato="sel" />
  </div>
</template>
