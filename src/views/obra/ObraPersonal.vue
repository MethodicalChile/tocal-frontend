<script setup>
// Personal con asignación vigente en la obra y su estado preventivo-documental.
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, h, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { api } from '@/lib/api';
import { can } from '@/lib/state';
import { fecha } from '@/lib/format';
import { documentsApi } from '@/modules/administration/services/documentsApi';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';

const props = defineProps({
  empresaId: { type: String, default: '' },
  obraId: { type: String, default: '' },
});

const assignments = ref([]);
const workers = ref([]);
const compliance = ref(new Map());
const loading = ref(false);
const error = ref('');
let version = 0;

const results = r => (Array.isArray(r?.results) ? r.results : []);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

async function load() {
  const v = ++version;
  assignments.value = [];
  workers.value = [];
  compliance.value = new Map();
  error.value = '';
  if (!props.empresaId || !props.obraId) return;
  loading.value = true;
  const base = `/empresas/${encodeURIComponent(props.empresaId)}`;
  try {
    const [asig, trab] = await Promise.all([
      api.get(`${base}/obras/${encodeURIComponent(props.obraId)}/trabajadores/asignaciones`),
      api.get(`${base}/trabajadores`),
    ]);
    if (v !== version) return;
    assignments.value = results(asig);
    workers.value = results(trab);
  } catch (e) {
    if (v === version) error.value = e.message || 'No fue posible consultar el personal asignado.';
  } finally {
    if (v === version) loading.value = false;
  }
  if (can('documentos.ver')) {
    try {
      const comp = await documentsApi.complianceDashboard(props.empresaId, { obra_id: props.obraId });
      if (v === version) compliance.value = new Map((comp?.trabajadores || []).map(r => [String(r.trabajador_id), r]));
    } catch { /* El estado preventivo es opcional. */ }
  }
}

watch(() => [props.empresaId, props.obraId], load, { immediate: true });

const workerById = computed(() => new Map(workers.value.map(w => [String(w.id), w])));
const fullName = w => w?.nombre || [w?.nombres, w?.apellido_paterno, w?.apellido_materno].filter(Boolean).join(' ');

const rows = computed(() => {
  const t = today();
  const seen = new Set();
  return assignments.value
    .map(a => {
      const id = String(a.trabajador_id ?? a.trabajador?.id ?? '');
      const w = workerById.value.get(id) || a.trabajador;
      return {
        id: a.id,
        trabajadorId: id,
        nombre: a.trabajador_nombre || fullName(w) || 'Trabajador',
        cargo: a.cargo_nombre || a.cargo?.nombre || 'Sin cargo',
        desde: a.fecha_inicio,
        hasta: a.fecha_fin,
        activo: w?.activo !== false,
        estado: compliance.value.get(id),
      };
    })
    .filter(r => r.activo && r.desde && String(r.desde).slice(0, 10) <= t && (!r.hasta || String(r.hasta).slice(0, 10) >= t))
    .filter(r => (seen.has(r.trabajadorId) ? false : seen.add(r.trabajadorId)));
});

const TONE = { habilitado: 'ok', con_observaciones: 'warn', no_habilitado: 'bad' };

const columns = [
  {
    accessorKey: 'nombre',
    header: 'Trabajador',
    cell: ({ row }) => (can('empleados.ver') && row.original.trabajadorId
      ? h(RouterLink, { to: `/administracion/trabajadores/${row.original.trabajadorId}`, class: 'text-fg hover:underline underline-offset-4' }, () => row.original.nombre)
      : row.original.nombre),
  },
  { accessorKey: 'cargo', header: 'Cargo' },
  { accessorKey: 'desde', header: 'Desde', meta: { mono: true, csv: r => fecha(r.desde) }, cell: ({ row }) => fecha(row.original.desde) },
  {
    id: 'estado',
    accessorFn: r => r.estado?.estado_preventivo_label || '',
    header: 'Estado preventivo',
    cell: ({ row }) => {
      const e = row.original.estado;
      return e ? h(StatusPill, { tone: TONE[e.estado_preventivo] || 'neutral', label: e.estado_preventivo_label || e.estado_preventivo }) : '—';
    },
  },
];
</script>

<template>
  <section aria-labelledby="personal-title" class="flex flex-col gap-3">
    <div class="flex items-baseline justify-between gap-3">
      <h2 id="personal-title" class="text-base font-semibold text-fg">Personal asignado</h2>
      <span v-if="rows.length" class="text-sm tabular-nums text-muted-fg">{{ rows.length }} personas vigentes</span>
    </div>
    <ErrorState v-if="error" :message="error" @retry="load" />
    <DataTable
      v-else
      :columns="columns"
      :data="rows"
      :loading="loading"
      loading-text="Cargando personal de la obra"
      :page-size="10"
      search-placeholder="Buscar trabajador"
      export-filename="personal-obra"
      caption="Personal asignado a la obra"
      empty-title="Sin personal asignado"
      empty-description="Las asignaciones se registran en Trabajadores."
    />
  </section>
</template>
