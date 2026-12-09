<script setup>
// Personas finiquitadas con historial en la empresa, para recontratar en una nueva obra.
import { computed, h } from 'vue';
import { Printer } from '@lucide/vue';
import { fmtDate } from './workerFormat';
import { printTable } from './download';
import DataTable from '@/components/app/DataTable.vue';
import { Button } from '@/components/ui/button';
import { rut as fmtRut } from '@/lib/format';

const props = defineProps({
  people: { type: Array, default: () => [] },
  loading: Boolean,
  canCreate: Boolean,
  canSensitive: Boolean,
});
const emit = defineEmits(['rehire']);

const fullName = p => [p.nombres, p.apellido_paterno, p.apellido_materno].filter(Boolean).join(' ');
const rows = computed(() => props.people.map((p, i) => ({ ...p, _key: p.id ?? p.rut ?? i, nombre: fullName(p) })));

const columns = computed(() => [
  { accessorKey: 'nombre', header: 'Nombre', enableHiding: false },
  ...(props.canSensitive ? [{ accessorKey: 'rut', header: 'RUT', meta: { mono: true }, cell: ({ row }) => fmtRut(row.original.rut) }] : []),
  { accessorKey: 'cargo', header: 'Cargo' },
  { accessorKey: 'obra_origen', header: 'Última obra' },
  { accessorKey: 'ciclos_completados', header: 'Ciclos', meta: { align: 'right' } },
  { accessorKey: 'fecha_finiquito', header: 'Finiquito', meta: { mono: true, csv: r => fmtDate(r.fecha_finiquito) }, cell: ({ row }) => fmtDate(row.original.fecha_finiquito) },
  { accessorKey: 'causal', header: 'Causal' },
  { accessorKey: 'evaluacion_terreno', header: 'Evaluación en terreno' },
  ...(props.canCreate
    ? [{
        id: 'acciones', header: '', enableSorting: false, enableHiding: false, meta: { export: false },
        cell: ({ row }) => h('div', { class: 'flex justify-end' }, h(Button, { size: 'xs', variant: 'ghost', onClick: () => emit('rehire', row.original) }, () => 'Recontratar')),
      }]
    : []),
]);

function print() {
  printTable({
    title: 'Personal finiquitado disponible para reingreso',
    columns: ['Nombre', ...(props.canSensitive ? ['RUT'] : []), 'Cargo', 'Última obra', 'Finiquito', 'Causal', 'Evaluación'],
    rows: rows.value.map(p => [p.nombre, ...(props.canSensitive ? [p.rut] : []), p.cargo, p.obra_origen, fmtDate(p.fecha_finiquito), p.causal, p.evaluacion_terreno]),
    landscape: true,
  });
}
</script>

<template>
  <DataTable
    :columns="columns"
    :data="rows"
    :loading="loading"
    loading-text="Cargando personas para recontratar"
    row-key="_key"
    search-placeholder="Buscar persona"
    export-filename="bolsa_reingreso"
    caption="Personal finiquitado disponible para reingreso"
    empty-title="Sin personal finiquitado registrado"
    empty-description="Cuando se cierre un ciclo laboral con finiquito, la persona aparecerá aquí."
  >
    <template #toolbar>
      <Button variant="outline" size="sm" :disabled="!rows.length" @click="print">
        <Printer aria-hidden="true" />
        Imprimir
      </Button>
    </template>
  </DataTable>
</template>
