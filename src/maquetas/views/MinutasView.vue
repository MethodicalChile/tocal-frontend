<script setup>
// Maqueta: lista de minutas de reunión de gerencia. Sin backend: store local.
import { computed, h } from 'vue';
import { useRouter } from 'vue-router';
import { NotebookPen, Plus } from '@lucide/vue';
import { fecha } from '@/lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import DataChart from '@/components/DataChart.vue';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import MaquetaPill from '../components/MaquetaPill.vue';
import { db, crearMinuta } from '../store';
import { registrarEvento } from '../flujos';
import { MINUTA_ESTADO, options } from '../status';

const router = useRouter();

const rows = computed(() => [...db.minutas]
  .sort((a, b) => b.numero - a.numero)
  .map(m => ({
    ...m,
    nTemas: m.temas.length,
    nPendientes: m.temas.filter(t => t.estado === 'nuevo' || t.estado === 'pendiente').length,
    presentes: m.asistentes.filter(a => a.estado === 'presente').length,
    convocados: m.asistentes.filter(a => a.estado !== 'difusion').length,
  })));

const columns = [
  { accessorKey: 'numero', header: 'N.º', meta: { mono: true }, cell: ({ row }) => row.original.numero },
  { accessorKey: 'fecha', header: 'Fecha', meta: { mono: true, csv: r => fecha(r.fecha) }, cell: ({ row }) => fecha(row.original.fecha) },
  { accessorKey: 'tipo', header: 'Tipo' },
  { accessorKey: 'nTemas', header: 'Temas', meta: { align: 'right' } },
  { accessorKey: 'nPendientes', header: 'Abiertos', meta: { align: 'right' } },
  {
    id: 'asistentes',
    accessorFn: r => `${r.presentes}/${r.convocados}`,
    header: 'Asistentes',
    meta: { align: 'right' },
    cell: ({ row }) => row.original.estado === 'borrador' ? `${row.original.convocados} convocados` : `${row.original.presentes} de ${row.original.convocados}`,
  },
  {
    accessorKey: 'estado',
    header: 'Estado',
    cell: ({ row }) => h(StatusPill, MINUTA_ESTADO[row.original.estado]),
  },
];

const filters = [{ id: 'estado', label: 'Estado', options: options(MINUTA_ESTADO) }];

// Temas abiertos frente a cerrados por minuta, de la más antigua a la más reciente.
const temasPorMinuta = computed(() => {
  const ms = [...rows.value].reverse();
  return {
    labels: ms.map(m => `N.º ${m.numero}`),
    unit: 'temas',
    stacked: true,
    series: [
      { name: 'Cerrados', color: 'var(--d-gerencia)', values: ms.map(m => m.nTemas - m.nPendientes) },
      { name: 'Abiertos', color: 'var(--warn)', values: ms.map(m => m.nPendientes) },
    ],
  };
});

function nueva() {
  const id = crearMinuta();
  const m = db.minutas.find(x => x.id === id);
  registrarEvento(`Minuta N.º ${m?.numero ?? ''} creada`, { detalle: 'Borrador · agrega temas y asistentes', to: `/gerencia/minutas/${id}`, dominio: 'gerencia' });
  router.push(`/gerencia/minutas/${id}`);
}
// ⌘K "Nueva minuta".
if (router.currentRoute.value.query.nueva) nueva();
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="gerencia" :icon="NotebookPen" title="Minutas de gerencia" :meta="`${rows.length} reuniones · los temas abiertos pasan a la minuta siguiente`">
      <template #status><MaquetaPill /></template>
      <template #actions>
        <Button @click="nueva">
          <Plus aria-hidden="true" />
          Nueva minuta
        </Button>
      </template>
    </PageHeader>

    <ChartCard
      title="Temas por minuta"
      unit="temas"
      domain="gerencia"
      description="Verde: cerrados en la reunión. Ámbar: abiertos, pasan a la minuta siguiente."
      :empty="!rows.length"
    >
      <DataChart type="bars" :data="temasPorMinuta" :height="180" domain="gerencia" label="Temas abiertos y cerrados por minuta" />
    </ChartCard>

    <DataTable
      :columns="columns"
      :data="rows"
      :filters="filters"
      search-placeholder="Buscar minuta"
      export-filename="minutas-gerencia"
      caption="Minutas de reunión de gerencia"
      empty-title="Sin minutas"
      empty-description="Crea la minuta de la próxima reunión."
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="r => router.push(`/gerencia/minutas/${r.id}`)"
    />
  </div>
</template>
