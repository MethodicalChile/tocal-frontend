<script setup>
// Maqueta: expediente DS 44 de la obra; el ítem se edita en un sheet.
import { FolderCheck } from '@lucide/vue';
import { computed, h, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { fecha } from '@/lib/format';
import { cn } from '@/lib/utils';
import PageHeader from '@/components/app/PageHeader.vue';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import MaquetaPill from '../components/MaquetaPill.vue';
import StackedBar from '@/components/app/StackedBar.vue';
import Ds44ItemSheet from '../components/Ds44ItemSheet.vue';
import { ESTADOS_DS44 } from '../data/ds44';
import { db, expediente, diasHasta } from '../store';

const route = useRoute();
const obraId = computed(() => String(route.params.obraId));

// Siembra el expediente de la obra si no existe (fuera de computed: muta el store).
watch(obraId, id => { expediente(id); }, { immediate: true });
const items = computed(() => db.expedientes[obraId.value] || []);

const ESTADO = Object.fromEntries(ESTADOS_DS44.map(e => [e.value, e]));
const segments = computed(() => ESTADOS_DS44.map(e => ({ ...e, count: items.value.filter(i => i.estado === e.value).length })));

const SAVED = [
  { value: 'todos', label: 'Todos', test: () => true },
  { value: 'observados', label: 'Observados', test: i => i.estado === 'observado' },
  { value: 'vencen', label: 'Vencen en 30 días', test: i => { const d = diasHasta(i.vigenteHasta); return d !== null && d <= 30; } },
  { value: 'sin_responsable', label: 'Sin responsable', test: i => i.estado !== 'no_aplica' && !i.responsable },
  { value: 'por_evaluar', label: 'Por evaluar', test: i => i.aplica === null },
];
const saved = ref(SAVED.some(s => s.value === route.query.vista) ? String(route.query.vista) : 'todos');
const countOf = s => items.value.filter(s.test).length;
const rows = computed(() => items.value.filter(SAVED.find(s => s.value === saved.value).test));

const aplicaLabel = i => (i.aplica === true ? 'Sí' : i.aplica === false ? 'No' : 'Por evaluar');

function vigenciaCell(i) {
  if (!i.vigenteHasta) return h('span', { class: 'text-muted-fg' }, '—');
  const d = diasHasta(i.vigenteHasta);
  const cls = d < 0 ? 'text-bad' : d <= 30 ? 'text-warn' : '';
  return h('span', { class: cls }, [fecha(i.vigenteHasta), d < 0 ? h('span', { class: 'sr-only' }, ' (vencido)') : null]);
}

const columns = [
  { accessorKey: 'codigo', header: 'Código', meta: { mono: true, code: true }, cell: ({ row }) => h('span', { class: 'whitespace-nowrap font-mono text-xs' }, row.original.codigo) },
  // Requisito en una línea con el ancho que le sobra a las demás: la fila mantiene 36px.
  { accessorKey: 'nombre', header: 'Requisito', meta: { class: 'w-full min-w-90 max-w-0' }, cell: ({ row }) => h('span', { class: 'block truncate', title: row.original.nombre }, row.original.nombre) },
  // Tema queda oculto por defecto: se usa como filtro.
  { accessorKey: 'tema', header: 'Tema' },
  { id: 'aplica', accessorFn: aplicaLabel, header: 'Aplica', meta: { class: 'w-20 whitespace-nowrap' } },
  { id: 'estado', accessorFn: r => ESTADO[r.estado].label, header: 'Estado', cell: ({ row }) => h(StatusPill, { tone: ESTADO[row.original.estado].tone, label: ESTADO[row.original.estado].label }) },
  { id: 'responsable', accessorFn: r => r.responsable || 'Sin asignar', header: 'Responsable', cell: ({ row }) => row.original.responsable || h('span', { class: 'text-muted-fg' }, 'Sin asignar') },
  {
    accessorKey: 'compromiso',
    header: 'Compromiso',
    meta: { mono: true, csv: r => fecha(r.compromiso) },
    cell: ({ row }) => {
      const i = row.original;
      if (!i.compromiso) return '—';
      const vencido = (i.estado === 'pendiente' || i.estado === 'observado') && diasHasta(i.compromiso) < 0;
      return h('span', { class: vencido ? 'text-bad' : '' }, [fecha(i.compromiso), vencido ? h('span', { class: 'sr-only' }, ' (vencido)') : null]);
    },
  },
  { accessorKey: 'vigenteHasta', header: 'Vigente hasta', meta: { mono: true, csv: r => fecha(r.vigenteHasta) }, cell: ({ row }) => vigenciaCell(row.original) },
  { id: 'revision', accessorFn: r => r.historial.at(-1)?.rev || '', header: 'Revisión', meta: { mono: true, class: 'w-14' }, cell: ({ row }) => row.original.historial.at(-1)?.rev || '—' },
];

const filters = computed(() => [
  { id: 'tema', label: 'Tema', options: [...new Set(items.value.map(i => i.tema))].sort().map(t => ({ value: t, label: t })) },
  { id: 'estado', label: 'Estado', options: ESTADOS_DS44.map(e => ({ value: e.label, label: e.label })) },
]);

const sheetOpen = ref(false);
const selected = ref(null);
function abrir(i) {
  selected.value = items.value.find(x => x.codigo === i.codigo) || null;
  sheetOpen.value = true;
}

const validadoPct = computed(() => {
  const aplicables = items.value.filter(i => i.estado !== 'no_aplica');
  return aplicables.length ? Math.round((aplicables.filter(i => i.estado === 'validado').length / aplicables.length) * 100) : 0;
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="prevencion" :icon="FolderCheck" title="DS 44 de la obra" :meta="`${items.length} requisitos del catálogo · ${validadoPct} % de los aplicables validado`">
      <template #status><MaquetaPill /></template>
    </PageHeader>

    <StackedBar :segments="segments" label="Estado del expediente DS 44" />

    <div role="group" aria-label="Filtros guardados" class="flex flex-wrap gap-1.5">
      <button
        v-for="s in SAVED"
        :key="s.value"
        type="button"
        :aria-pressed="saved === s.value"
        :class="cn(
          'inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-sm transition-colors duration-100 outline-none focus-visible:ring-2 focus-visible:ring-ring',
          saved === s.value ? 'border-primary bg-card font-medium text-fg' : 'border-border bg-card text-fg-2 hover:bg-surface-2',
        )"
        @click="saved = s.value"
      >
        {{ s.label }}
        <span class="rounded-xs bg-muted px-1 text-xs tabular-nums text-fg-2">{{ countOf(s) }}</span>
      </button>
    </div>

    <DataTable
      :key="saved"
      :columns="columns"
      :data="rows"
      row-key="codigo"
      :filters="filters"
      :page-size="20"
      search-placeholder="Buscar código o requisito"
      export-filename="expediente-ds44"
      caption="Requisitos del expediente DS 44 de la obra"
      empty-title="Ningún requisito en esta vista"
      :hidden-columns="['tema']"
      :mobile-priority="{ title: 'nombre', status: 'estado', fields: ['compromiso', 'responsable', 'vigenteHasta'] }"
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="abrir"
    />

    <Ds44ItemSheet v-model:open="sheetOpen" :item="selected" />
  </div>
</template>
