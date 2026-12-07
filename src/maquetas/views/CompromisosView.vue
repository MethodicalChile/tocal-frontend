<script setup>
// Maqueta: compromisos de visita de todas las obras. Los atrasados van primero.
import { ChevronRight, ListChecks } from '@lucide/vue';
import { computed, h, ref } from 'vue';
import { fecha, plural, num } from '@/lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import StackedBar from '@/components/app/StackedBar.vue';
import { obraColor } from '@/lib/palette';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import MaquetaPill from '../components/MaquetaPill.vue';
import CompromisoSheet from '../components/CompromisoSheet.vue';
import { db, estadoCompromiso, obraNombre, diasHasta, obrasMaqueta } from '../store';

const ORDEN = { atrasado: 0, abierto: 1, respondido: 2, cerrado: 3 };

const rows = computed(() => db.compromisos
  .map(c => {
    const est = estadoCompromiso(c);
    const d = diasHasta(c.plazo);
    return { ...c, obra: obraNombre(c.obraId), est, estadoLabel: est.label, atraso: est.key === 'atrasado' ? -d : 0 };
  })
  .sort((a, b) => ORDEN[a.est.key] - ORDEN[b.est.key] || b.atraso - a.atraso || String(a.plazo).localeCompare(String(b.plazo))));

const resumen = computed(() => ({
  atrasados: rows.value.filter(r => r.est.key === 'atrasado').length,
  respondidos: rows.value.filter(r => r.est.key === 'respondido').length,
}));

// Barra apilada por estado sobre la tabla (atrasado, abierto, respondido, cerrado).
const ESTADOS = [
  { value: 'atrasado', label: 'Atrasados', color: 'var(--bad)' },
  { value: 'abierto', label: 'Abiertos', color: 'var(--warn)' },
  { value: 'respondido', label: 'Respondidos, por cerrar', color: 'var(--d-gerencia)' },
  { value: 'cerrado', label: 'Cerrados', color: 'var(--neutral-dot)' },
];
const segments = computed(() => ESTADOS.map(e => ({ ...e, count: rows.value.filter(r => r.est.key === e.value).length })));

const sheetOpen = ref(false);
const selectedId = ref('');
function abrir(c) {
  selectedId.value = c.id;
  sheetOpen.value = true;
}

const columns = [
  {
    accessorKey: 'obra',
    header: 'Obra',
    cell: ({ row }) => h('span', { class: 'flex items-center gap-2' }, [
      h('span', { class: 'size-2 shrink-0 rounded-full', style: { backgroundColor: obraColor(row.original.obraId) }, 'aria-hidden': 'true' }),
      row.original.obra,
    ]),
  },
  { accessorKey: 'item', header: 'Ítem', cell: ({ row }) => h('span', { class: 'line-clamp-2 whitespace-normal' }, row.original.item) },
  { accessorKey: 'responsable', header: 'Responsable', cell: ({ row }) => row.original.responsable || '—' },
  { accessorKey: 'plazo', header: 'Plazo', meta: { mono: true }, cell: ({ row }) => fecha(row.original.plazo) },
  {
    accessorKey: 'atraso',
    header: 'Días de atraso',
    meta: { align: 'right' },
    cell: ({ row }) => (row.original.atraso ? h('span', { class: 'text-bad' }, row.original.atraso) : h('span', { class: 'text-muted-fg' }, '—')),
  },
  { accessorKey: 'estadoLabel', header: 'Estado', cell: ({ row }) => h(StatusPill, row.original.est) },
  { accessorKey: 'origen', header: 'Origen' },
  {
    id: 'abrir',
    header: () => h('span', { class: 'sr-only' }, 'Acciones'),
    enableSorting: false,
    enableHiding: false,
    meta: { export: false },
    // Ícono en vez de "Ver detalle" repetido en cada fila; la fila completa también abre.
    cell: ({ row }) => h(Button, { variant: 'ghost', size: 'icon-xs', 'aria-label': `Ver detalle: ${row.original.item}`, onClick: e => { e.stopPropagation(); abrir(row.original); } }, () => h(ChevronRight, { 'aria-hidden': 'true' })),
  },
];

const filters = computed(() => [
  { id: 'obra', label: 'Obra', options: obrasMaqueta().map(o => ({ value: o.nombre, label: o.nombre })) },
  { id: 'estadoLabel', label: 'Estado', options: ['Atrasado', 'Abierto', 'Respondido', 'Cerrado'].map(v => ({ value: v, label: v })) },
]);
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="gerencia" :icon="ListChecks" title="Compromisos de visita" :meta="`${plural(rows.length, 'compromiso')} · ${plural(resumen.atrasados, 'atrasado')} · ${num(resumen.respondidos)} por cerrar`">
      <template #status><MaquetaPill /></template>
    </PageHeader>

    <section aria-label="Compromisos por estado" class="dom-gerencia rounded-lg border border-border bg-card p-4">
      <StackedBar :segments="segments" label="Compromisos por estado" />
    </section>

    <DataTable
      :columns="columns"
      :data="rows"
      :filters="filters"
      search-placeholder="Buscar compromiso"
      export-filename="compromisos-visita"
      caption="Compromisos de visita de todas las obras, atrasados primero"
      animate-rows
      empty-title="Sin compromisos"
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="abrir"
    />

    <CompromisoSheet v-model:open="sheetOpen" :compromiso-id="selectedId" />
  </div>
</template>
