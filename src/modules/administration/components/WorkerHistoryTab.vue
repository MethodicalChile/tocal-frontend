<script setup>
// Historial: eventos de auditoría que mencionan al trabajador. Requiere permiso de auditoría.
import { computed, h, onMounted, ref } from 'vue';
import { authorizationApi } from '../services/authorizationApi';
import { fmtDateTime } from './workerFormat';
import DataTable from '@/components/app/DataTable.vue';
import ErrorState from '@/components/app/ErrorState.vue';
import NoAccess from '@/components/app/NoAccess.vue';

const props = defineProps({
  empresaId: { type: String, required: true },
  trabajadorId: { type: String, required: true },
  workerName: { type: String, default: '' },
});

const logs = ref([]);
const loading = ref(true);
const denied = ref(false);
const error = ref('');

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const res = await authorizationApi.auditLogs(props.empresaId);
    logs.value = Array.isArray(res) ? res : res?.results || [];
  } catch (e) {
    if (e?.status === 403) denied.value = true;
    else error.value = e?.message || 'No fue posible cargar el historial.';
  } finally {
    loading.value = false;
  }
}
onMounted(load);

const name = computed(() => props.workerName.trim().toLowerCase());
const rows = computed(() => logs.value.filter(l => {
  if (String(l.entidad_id) === String(props.trabajadorId) && /trabajador/.test(l.entidad || '')) return true;
  const det = JSON.stringify(l.detalle || {}).toLowerCase();
  return Boolean(name.value) && det.includes(name.value);
}));

const humanize = s => (s ? String(s).replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()) : '—');
const columns = [
  { accessorKey: 'creado_en', header: 'Fecha', meta: { mono: true, csv: l => fmtDateTime(l.creado_en) }, cell: ({ row }) => fmtDateTime(row.original.creado_en) },
  { id: 'accion', accessorFn: l => humanize(l.accion), header: 'Acción' },
  { id: 'entidad', accessorFn: l => humanize(l.entidad), header: 'Sobre' },
  { accessorKey: 'actor_username', header: 'Usuario', meta: { mono: true } },
  {
    id: 'detalle',
    accessorFn: l => Object.entries(l.detalle || {}).map(([k, v]) => `${humanize(k)}: ${v}`).join(' · '),
    header: 'Detalle',
    cell: ({ getValue }) => h('span', { class: 'block max-w-md truncate text-fg-2', title: getValue() }, getValue() || '—'),
  },
];
</script>

<template>
  <NoAccess v-if="denied" what="el historial del trabajador" permission="auditoria.ver" permission-label="Ver bitácora de auditoría" />
  <ErrorState v-else-if="error" :message="error" @retry="load" />
  <div v-else class="flex flex-col gap-3">
    <p class="text-sm text-muted-foreground">Eventos recientes de la auditoría de la empresa relacionados con este trabajador.</p>
    <DataTable
      :columns="columns"
      :data="rows"
      :loading="loading"
      loading-text="Cargando historial del trabajador"
      search-placeholder="Buscar en el historial"
      :export-filename="`historial_${trabajadorId}`"
      caption="Historial del trabajador"
      empty-title="Sin eventos registrados para este trabajador"
    />
  </div>
</template>
