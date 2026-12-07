<script setup>
// Lista de trabajadores con resumen de habilitados, cargos y contratos por vencer.
import { computed, h, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { COMPLIANCE_PILL, fmtDate } from './workerFormat';
import { downloadCsv, today } from './download';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { num, percent, rut as fmtRut, rutEnmascarado } from '@/lib/format';
import ChartCard from '@/components/app/ChartCard.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import PersonAvatar from '@/components/app/PersonAvatar.vue';
import DataChart from '@/components/DataChart.vue';

const props = defineProps({
  workers: { type: Array, default: () => [] },
  compliance: { type: Array, default: () => [] },
  accreditation: { type: Array, default: () => [] },
  expirations: { type: Array, default: () => [] },
  loading: Boolean,
  canCreate: Boolean,
  canEdit: Boolean,
  canDeactivate: Boolean,
  canSensitive: Boolean,
  canManageUsers: Boolean,
});
const emit = defineEmits(['create', 'bulk', 'user', 'edit', 'deactivate-many', 'reactivate-many']);

const selection = ref([]);

const byWorker = (list, key = 'trabajador_id') => new Map(list.map(x => [String(x[key]), x]));
const complianceMap = computed(() => byWorker(props.compliance));
const accreditationMap = computed(() => byWorker(props.accreditation));
const expirationMap = computed(() => byWorker(props.expirations));

const fullName = w => [w.nombres, w.apellido_paterno, w.apellido_materno].filter(Boolean).join(' ');

const COMPLIANCE_BY_STATE = {
  habilitado: ['Habilitado', 'ok'],
  con_observaciones: ['Con observaciones', 'warn'],
  no_habilitado: ['No habilitado', 'bad'],
};

const rows = computed(() => props.workers.map(w => {
  const id = String(w.id);
  const c = complianceMap.value.get(id);
  const a = accreditationMap.value.get(id);
  const v = expirationMap.value.get(id);
  const pill = c ? COMPLIANCE_BY_STATE[c.estado_preventivo] || COMPLIANCE_PILL[c.estado_preventivo] || [c.estado_preventivo_label || 'Sin datos', 'neutral'] : ['Sin datos', 'muted'];
  return {
    ...w,
    nombre: fullName(w),
    obra: w.obra_nombre || a?.obra || v?.obra_nombre || '',
    cargoLabel: w.cargo || w.cargo_nombre || a?.cargo || '',
    cumplimiento: pill[0],
    cumplimientoTone: pill[1],
    cumplimientoPct: c?.porcentaje_cumplimiento ?? null,
    vencidos: c?.vencidos ?? 0,
    pendientes: c?.pendientes ?? 0,
    contrato: v ? v.modalidad || v.tipo_contrato || '' : '',
    contratoVence: v?.fecha_vencimiento || '',
    contratoDias: v?.dias_restantes ?? null,
    estado: w.activo ? 'Activo' : 'Inactivo',
  };
}));

// Resumen visual (solo trabajadores activos).
const activos = computed(() => rows.value.filter(r => r.activo));
const habilitados = computed(() => {
  const evaluados = activos.value.filter(r => r.cumplimientoTone !== 'muted');
  if (!evaluados.length) return null;
  const ok = evaluados.filter(r => r.cumplimientoTone === 'ok').length;
  return { ok, total: evaluados.length, pct: (ok / evaluados.length) * 100 };
});
const porCargo = computed(() => {
  const counts = new Map();
  for (const r of activos.value) {
    const k = r.cargoLabel || 'Sin cargo';
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  // Barras grises de mayor a menor: el cargo no usa la paleta de obras.
  const items = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return {
    labels: items.map(([name]) => name),
    values: items.map(([, value]) => value),
    colors: items.map(() => 'var(--chart-2)'),
    name: 'Personas',
    decimals: 0,
  };
});
// Contratos por vencer en el mes en curso y los 5 siguientes (vencidos cuentan en el actual).
const vencimientos = computed(() => {
  const ids = new Set(activos.value.map(r => String(r.id)));
  return props.expirations.filter(v => ids.has(String(v.trabajador_id)));
});
const MES = new Intl.DateTimeFormat('es-CL', { month: 'short', timeZone: 'UTC' });
const porVencer = computed(() => {
  const now = new Date();
  const start = Date.UTC(now.getFullYear(), now.getMonth(), 1);
  const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(now.getFullYear(), now.getMonth() + i, 1)));
  const values = months.map(() => 0);
  for (const v of vencimientos.value) {
    if (!v?.fecha_vencimiento) continue;
    const d = new Date(`${String(v.fecha_vencimiento).slice(0, 10)}T00:00:00Z`);
    const idx = d.getTime() < start ? 0 : (d.getUTCFullYear() - months[0].getUTCFullYear()) * 12 + d.getUTCMonth() - months[0].getUTCMonth();
    if (idx >= 0 && idx < 6) values[idx] += 1;
  }
  return {
    labels: months.map(m => MES.format(m).replace('.', '')),
    unit: 'contratos',
    // Un solo color de estado: rojo lo vencido o que vence este mes, gris lo que viene después.
    stacked: true,
    series: [
      { name: 'Vencidos o vencen este mes', color: 'var(--bad)', values: values.map((v, i) => (i === 0 ? v : 0)) },
      { name: 'Vencen después', color: 'var(--muted-fg)', values: values.map((v, i) => (i === 0 ? 0 : v)) },
    ],
    total: values.reduce((a, b) => a + b, 0),
    values,
  };
});

const options = key => [...new Set(rows.value.map(r => r[key]).filter(Boolean))].sort().map(v => ({ label: v, value: v }));
// ?obra=<nombre> (enlace "Dotación en obra" del resumen de la obra): la tabla abre filtrada.
const route = useRoute();
const obraInicial = route.query.obra ? [{ id: 'obra', value: [String(route.query.obra)] }] : [];
const filters = computed(() => [
  { id: 'obra', label: 'Obra', options: options('obra') },
  { id: 'cargo', label: 'Cargo', options: options('cargoLabel') },
  { id: 'cumplimiento', label: 'Cumplimiento', options: options('cumplimiento') },
  { id: 'estado', label: 'Estado', options: [{ label: 'Activo', value: 'Activo' }, { label: 'Inactivo', value: 'Inactivo' }] },
]);

const muted = text => h('span', { class: 'text-muted-foreground' }, text);

const columns = computed(() => [
  {
    accessorKey: 'nombre',
    header: 'Nombre',
    enableHiding: false,
    meta: { csv: r => r.nombre },
    // Una sola línea (avatar y nombre, el nombre truncado con title): todas las filas de 40 px.
    cell: ({ row }) => h('span', { class: 'flex h-10 max-w-64 flex-nowrap items-center gap-2' }, [
      h(PersonAvatar, { name: row.original.nombre, cargo: row.original.cargoLabel, size: 24, class: 'shrink-0' }),
      h(RouterLink, { to: { name: 'trabajador-detalle', params: { trabajadorId: row.original.id } }, class: 'min-w-0 truncate font-medium text-fg hover:underline', title: row.original.nombre, onClick: e => e.stopPropagation() }, () => row.original.nombre),
      row.original.activo ? null : h(StatusPill, { label: 'Inactivo', tone: 'muted' }),
    ]),
  },
  // Sin el permiso «Ver datos sensibles», el RUT va enmascarado (y no entra al CSV).
  {
    accessorKey: 'rut',
    header: 'RUT',
    meta: { mono: true, export: props.canSensitive },
    enableGlobalFilter: props.canSensitive,
    // Ancho tabular fijo (12 caracteres de "12.345.678-9"): la columna no crece ni empuja a Cargo.
    cell: ({ row }) => h('span', { class: 'inline-block w-[12ch] whitespace-nowrap tabular-nums' }, !row.original.rut ? muted('—') : props.canSensitive ? fmtRut(row.original.rut) : rutEnmascarado(row.original.rut)),
  },
  // Cargo en una sola línea (mín. 180 px): "Prevencionista de riesgos" no parte la fila en dos.
  { id: 'cargo', accessorKey: 'cargoLabel', header: 'Cargo', cell: ({ row }) => (row.original.cargoLabel ? h('span', { class: 'block min-w-[180px] max-w-60 truncate whitespace-nowrap', title: row.original.cargoLabel }, row.original.cargoLabel) : muted('Sin cargo')) },
  { accessorKey: 'obra', header: 'Obra', cell: ({ row }) => row.original.obra || muted('Sin obra') },
  {
    accessorKey: 'cumplimiento',
    header: 'Cumplimiento',
    meta: { csv: r => (r.cumplimientoPct != null ? `${r.cumplimiento} (${r.cumplimientoPct}%)` : r.cumplimiento) },
    // El % de requisitos cumplidos va en el tooltip del pill: la columna queda angosta.
    cell: ({ row }) => h('span', {
      class: 'inline-flex',
      title: row.original.cumplimientoPct != null ? `${percent(row.original.cumplimientoPct)} de requisitos cumplidos` : undefined,
    }, [h(StatusPill, { label: row.original.cumplimiento, tone: row.original.cumplimientoTone })]),
  },
  {
    id: 'vencimientos',
    accessorFn: r => r.vencidos * 1000 + r.pendientes,
    header: 'Vencimientos',
    meta: { csv: r => `${r.vencidos} vencidos, ${r.pendientes} pendientes` },
    cell: ({ row }) => {
      const r = row.original;
      if (!r.vencidos && !r.pendientes) return muted('Al día');
      return h('span', { class: 'flex flex-col leading-tight tabular-nums' }, [
        r.vencidos ? h('span', { class: 'text-bad' }, `${r.vencidos} vencido${r.vencidos === 1 ? '' : 's'}`) : null,
        r.pendientes ? h('span', { class: 'text-fg-2' }, `${r.pendientes} pendiente${r.pendientes === 1 ? '' : 's'}`) : null,
      ]);
    },
  },
  {
    accessorKey: 'contrato',
    header: 'Contrato',
    meta: { csv: r => (r.contrato ? `${r.contrato} hasta ${fmtDate(r.contratoVence)}` : '') },
    cell: ({ row }) => {
      const r = row.original;
      // Sin vencimiento informado: indefinido o sin fecha de término (no se inventa el tipo).
      if (!r.contrato) return h('span', { class: 'text-xs text-muted-foreground', title: 'Contrato indefinido o sin fecha de término informada' }, 'Sin vencimiento');
      // Un plazo fijo vencido que sigue trabajando se transforma en indefinido (art. 159 N.º 4).
      const vencido = r.contratoDias != null && r.contratoDias < 0;
      const tono = vencido ? 'text-bad' : r.contratoDias != null && r.contratoDias <= 7 ? 'text-warn' : 'text-muted-foreground';
      return h('span', { class: 'flex min-w-32 flex-col whitespace-normal leading-tight' }, [
        h('span', r.contrato),
        r.contratoVence ? h('span', { class: ['whitespace-nowrap text-xs tabular-nums', tono] }, [vencido ? 'venció ' : 'vence ', h('span', { class: 'font-mono' }, fmtDate(r.contratoVence))]) : null,
      ]);
    },
  },
  { accessorKey: 'estado', header: 'Estado', cell: ({ row }) => h(StatusPill, { label: row.original.estado, tone: row.original.activo ? 'neutral' : 'muted' }) },
  // Título de la tarjeta móvil: nombre y, con permiso para ver datos sensibles, el RUT en mono.
  {
    id: 'tarjeta',
    accessorFn: r => r.nombre,
    header: 'Trabajador',
    enableHiding: false,
    enableSorting: false,
    enableGlobalFilter: false,
    meta: { export: false },
    cell: ({ row }) => h('span', { class: 'flex flex-col gap-0.5' }, [
      h('span', { class: 'flex flex-wrap items-center gap-2' }, [
        h(RouterLink, { to: { name: 'trabajador-detalle', params: { trabajadorId: row.original.id } }, class: 'font-medium text-fg hover:underline', onClick: e => e.stopPropagation() }, () => row.original.nombre),
        row.original.activo ? null : h(StatusPill, { label: 'Inactivo', tone: 'muted' }),
      ]),
      props.canSensitive && row.original.rut ? h('span', { class: 'font-mono text-xs font-normal text-muted-foreground' }, fmtRut(row.original.rut)) : null,
    ]),
  },
  ...(props.canEdit
    ? [{
        id: 'acciones', header: '', enableSorting: false, enableHiding: false, meta: { export: false },
        cell: ({ row }) => h('div', { class: 'flex justify-end', onClick: e => e.stopPropagation() }, h(Button, { size: 'xs', variant: 'ghost', onClick: () => emit('edit', row.original) }, () => 'Editar')),
      }]
    : []),
]);

const selectedRows = computed(() => {
  const ids = new Set(selection.value.map(String));
  return rows.value.filter(r => ids.has(String(r.id)));
});

function exportSelection() {
  downloadCsv(
    `trabajadores_seleccion_${today()}.csv`,
    ['Nombre', ...(props.canSensitive ? ['RUT'] : []), 'Cargo', 'Obra', 'Cumplimiento', 'Estado'],
    selectedRows.value.map(r => [r.nombre, ...(props.canSensitive ? [r.rut || ''] : []), r.cargoLabel, r.obra, r.cumplimiento, r.estado]),
  );
}

function deactivateSelection() {
  const active = selectedRows.value.filter(r => r.activo);
  if (!active.length) return;
  emit('deactivate-many', active, () => { selection.value = []; });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <section v-if="activos.length" aria-label="Resumen de trabajadores" class="dom-personas mb-3 grid gap-4 lg:grid-cols-12">
      <article class="flex items-center gap-4 rounded-lg border border-border bg-card p-4 lg:col-span-3">
        <ProgressRing :value="habilitados?.pct ?? null" :size="88" :stroke="10" color="var(--ok)" label="Trabajadores habilitados" />
        <div class="flex min-w-0 flex-col gap-1">
          <h3 class="text-sm font-medium text-fg-2">Habilitados</h3>
          <p class="text-2xl font-semibold leading-none text-fg tabular-nums">{{ habilitados ? `${num(habilitados.ok)} de ${num(habilitados.total)}` : '—' }}</p>
          <p class="text-xs text-muted-fg">Con documentos y requisitos preventivos al día</p>
        </div>
      </article>
      <ChartCard class="lg:col-span-5" title="Dotación por cargo" unit="personas" domain="personas" description="Trabajadores activos, de mayor a menor dotación.">
        <DataChart type="hbars" :data="porCargo" :height="Math.max(160, porCargo.labels.length * 28 + 16)" domain="personas" chart-id="dotacion-por-cargo" label="Trabajadores activos por cargo" />
      </ChartCard>
      <ChartCard
        class="lg:col-span-4"
        title="Contratos por vencer"
        unit="por mes"
        domain="personas"
        :description="porVencer.total ? `${num(porVencer.values[0])} de los contratos de la tabla vencen este mes o ya vencieron.` : ''"
        :empty="!porVencer.total"
        empty-text="Ningún contrato vence en los próximos seis meses."
      >
        <DataChart type="bars" :data="porVencer" :height="180" domain="personas" label="Contratos por vencer por mes" />
      </ChartCard>
    </section>

    <div
      v-if="selection.length"
      class="flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface-2 px-3 py-1.5 text-sm"
      role="region"
      aria-label="Acciones sobre la selección"
    >
      <span class="tabular-nums text-fg-2">{{ selection.length }} seleccionado{{ selection.length === 1 ? '' : 's' }}</span>
      <div class="ml-auto flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" @click="exportSelection">Exportar selección</Button>
        <Button v-if="canDeactivate && selectedRows.some(r => r.activo)" size="sm" variant="ghost" @click="deactivateSelection">Desactivar</Button>
        <Button v-if="canEdit && selectedRows.some(r => !r.activo)" size="sm" variant="ghost" @click="emit('reactivate-many', selectedRows.filter(r => !r.activo), () => { selection = []; })">Reactivar</Button>
        <Button size="sm" variant="ghost" @click="selection = []">Quitar selección</Button>
      </div>
    </div>

    <DataTable
      v-model:selection="selection"
      :columns="columns"
      :data="rows"
      :filters="filters"
      :initial-filters="obraInicial"
      :loading="loading"
      loading-text="Cargando trabajadores"
      selectable
      :hidden-columns="['estado', 'tarjeta']"
      search-placeholder="Buscar por nombre o RUT"
      export-filename="trabajadores"
      caption="Trabajadores de la empresa"
      empty-title="Sin trabajadores registrados"
      empty-description="Registra la primera ficha o carga una nómina desde Excel."
      :mobile-priority="{ title: 'tarjeta', status: 'cumplimiento', fields: ['cargo', 'obra', 'vencimientos', 'contrato'] }"
    >
      <template v-if="canCreate" #empty-actions>
        <Button variant="outline" size="sm" @click="emit('create')">Registrar trabajador</Button>
      </template>
    </DataTable>
  </div>
</template>
