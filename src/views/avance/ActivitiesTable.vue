<script setup>
// Partidas entregadas por la API con avance programado y real. Sin datos, no se muestra.
import { computed, h, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { num, obraPath, percent } from '@/lib/format';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';

const props = defineProps({
  activities: { type: Array, default: () => [] },
  obraId: { type: String, required: true },
  editable: { type: Boolean, default: false },
});

const onlyLate = ref(false);
const lateCount = computed(() => props.activities.filter(a => a.late).length);
const rows = computed(() =>
  props.activities
    .filter(a => !onlyLate.value || a.late)
    .map(a => ({ ...a, id: a.obj?.id, item: a.obj?.item, descripcion: a.obj?.descripcion, peso: a.obj?.peso })),
);

const STATUS = { ok: ['Al día', 'ok'], atraso: ['Atrasada', 'bad'], pendiente: ['Pendiente', 'neutral'] };
const pctCell = v => percent(v);

const columns = [
  { accessorKey: 'item', header: 'Ítem', meta: { mono: true }, enableHiding: false },
  {
    accessorKey: 'descripcion',
    header: 'Partida',
    cell: ({ row }) => {
      const a = row.original;
      const text = a.descripcion || '—';
      const cls = ['block truncate', a.group ? 'font-medium text-fg' : 'text-fg-2', a.depth ? 'pl-4' : ''];
      return !a.group && props.editable
        ? h(RouterLink, { to: `${obraPath(props.obraId, 'actividad')}/${a.id}`, class: [...cls, 'hover:underline underline-offset-4'], title: text }, () => text)
        : h('span', { class: cls, title: text }, text);
    },
  },
  { accessorKey: 'peso', header: 'Peso', meta: { align: 'right' }, cell: ({ row }) => (row.original.peso == null ? '—' : percent(Number(row.original.peso) * 100, 1)) },
  { accessorKey: 'programado', header: 'Programado', meta: { align: 'right' }, cell: ({ row }) => pctCell(row.original.programado) },
  { accessorKey: 'real', header: 'Real', meta: { align: 'right' }, cell: ({ row }) => pctCell(row.original.real) },
  {
    id: 'estado',
    accessorFn: r => (r.late ? 'Atrasada' : STATUS[r.obj?.status]?.[0] || ''),
    header: 'Estado',
    cell: ({ row }) => {
      const a = row.original;
      if (a.group) return '';
      const [label, tone] = a.late ? STATUS.atraso : STATUS[a.obj?.status] || [];
      return label ? h(StatusPill, { label, tone }) : '—';
    },
  },
];
</script>

<template>
  <section v-if="activities.length" aria-labelledby="partidas-title" class="flex flex-col gap-3">
    <h2 id="partidas-title" class="text-base font-semibold text-fg">Partidas</h2>
    <DataTable
      :columns="columns"
      :data="rows"
      :page-size="50"
      density="compact"
      search-placeholder="Buscar partida"
      export-filename="partidas"
      caption="Avance por partida"
    >
      <template #toolbar>
        <div v-if="lateCount" class="flex items-center gap-2">
          <Switch id="solo-atrasadas" v-model="onlyLate" />
          <Label for="solo-atrasadas" class="text-sm">Solo atrasadas ({{ lateCount }})</Label>
        </div>
      </template>
    </DataTable>
  </section>
</template>
