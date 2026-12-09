<script setup>
// Tabla de obras del panel; clic en la fila abre su resumen.
import { h } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { num, obraPath, percent, uf } from '@/lib/format';
import { rubroKey, rubroLabel } from '@/lib/rubro';
import DataTable from '@/components/app/DataTable.vue';
import MetricInline from '@/components/app/MetricInline.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import RubroDot from '@/components/app/RubroDot.vue';
import { obraColor } from '@/lib/palette';

defineProps({
  rows: { type: Array, default: () => [] },
  loading: { type: Boolean, default: false },
  title: { type: String, default: 'Obras' },
  heading: { type: String, default: 'h2' },
});

const router = useRouter();
const dash = '—';
const atrasada = r => r.activa && r.real != null && r.programado != null && r.real < r.programado;
const estado = r => (!r.activa ? 'Cerrada' : atrasada(r) ? 'Atrasada' : 'En ejecución');

const columns = [
  {
    accessorKey: 'nombre',
    header: 'Obra',
    enableHiding: false,
    cell: ({ row }) => h('span', { class: 'inline-flex min-w-0 items-center gap-2' }, [
      h('span', { class: 'size-2 shrink-0 rounded-full', style: { backgroundColor: obraColor(row.original.id) }, 'aria-hidden': 'true' }),
      h(RouterLink, {
        to: obraPath(row.original.id),
        class: 'truncate font-medium text-fg hover:underline underline-offset-4',
        onClick: e => e.stopPropagation(),
      }, () => row.original.nombre),
    ]),
  },
  {
    id: 'mandante',
    accessorFn: r => r.obra?.mandante || '',
    header: 'Mandante',
    cell: ({ row }) => h('span', { class: 'text-fg-2' }, row.original.obra?.mandante || dash),
  },
  {
    id: 'rubro',
    accessorFn: r => rubroLabel(rubroKey(r.obra)),
    header: 'Rubro',
    cell: ({ row }) => h(RubroDot, { obra: row.original.obra }),
  },
  {
    accessorKey: 'real',
    header: 'Avance real / programado',
    meta: { label: 'Avance', csv: r => r.real },
    cell: ({ row }) => {
      const { real, programado } = row.original;
      const gap = real != null && programado != null ? real - programado : null;
      return h('span', { class: 'inline-flex items-center gap-3' }, [
        h(MetricInline, { value: real, reference: programado, decimals: 1, color: obraColor(row.original.id), class: 'w-40' }),
        gap == null ? null : h('span', { class: ['w-16 text-right text-xs tabular-nums', gap < 0 ? 'font-medium text-bad' : 'text-fg-2'] }, `${gap > 0 ? '+' : gap < 0 ? '−' : '±'}${num(Math.abs(gap), 1)} pp`),
      ]);
    },
  },
  {
    accessorKey: 'checklist',
    header: '% checklist',
    meta: { align: 'right' },
    cell: ({ row }) => (row.original.checklist == null ? dash : percent(row.original.checklist, 1)),
  },
  {
    accessorKey: 'edpUltimo',
    header: 'Último EDP',
    meta: { align: 'right', csv: r => r.edpUltimo },
    cell: ({ row }) => (row.original.edpUltimo == null
      ? dash
      : h('span', { class: 'inline-flex flex-col items-end leading-tight' }, [
          h('span', uf(row.original.edpUltimo)),
          row.original.edpPeriodo ? h('span', { class: 'font-sans text-xs text-muted-fg' }, row.original.edpPeriodo) : null,
        ])),
  },
  {
    accessorKey: 'rdi',
    header: 'RDI abiertas',
    meta: { align: 'right' },
    cell: ({ row }) => (row.original.rdi == null ? dash : num(row.original.rdi)),
  },
  {
    id: 'estado',
    accessorFn: r => estado(r),
    header: 'Estado',
    cell: ({ row }) => h(StatusPill, {
      tone: !row.original.activa ? 'neutral' : atrasada(row.original) ? 'bad' : 'ok',
      label: estado(row.original),
    }),
  },
];

const filters = [
  { id: 'estado', label: 'Estado', options: ['En ejecución', 'Atrasada', 'Cerrada'].map(v => ({ label: v, value: v })) },
];
</script>

<template>
  <section aria-labelledby="obras-tabla-title" class="flex flex-col gap-3">
    <component :is="heading" id="obras-tabla-title" class="text-sm font-semibold text-fg">{{ title }}</component>
    <DataTable
      :columns="columns"
      :data="rows"
      :filters="filters"
      :loading="loading"
      loading-text="Cargando obras"
      :page-size="50"
      search-placeholder="Buscar obra"
      export-filename="obras"
      caption="Obras con mandante, avance, checklist, EDP y RDI"
      empty-title="No tienes obras asignadas"
      :mobile-priority="{ title: 'nombre', status: 'estado', fields: ['mandante', 'real', 'checklist', 'edpUltimo', 'rdi'] }"
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="row => router.push(obraPath(row.id))"
    />
  </section>
</template>
