<script setup>
// Pestaña General. Ver datos sensibles hace una consulta nueva que el servidor registra.
import { computed, h, ref } from 'vue';
import { EyeOff, ShieldAlert } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { fmtDate } from './workerFormat';
import DataTable from '@/components/app/DataTable.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import { Button } from '@/components/ui/button';
import { num, rut as fmtRut, rutEnmascarado } from '@/lib/format';

const props = defineProps({
  record: { type: Object, required: true },
  assignments: { type: Array, default: () => [] },
  habilitacion: { type: Object, default: null },
  empresaId: { type: String, required: true },
  trabajadorId: { type: String, required: true },
  canReadSensitive: Boolean,
});

const today = () => new Date().toISOString().slice(0, 10);
const vigente = a => Boolean(a.fecha_inicio) && a.fecha_inicio <= today() && (!a.fecha_fin || a.fecha_fin >= today());
const sorted = computed(() => [...props.assignments].sort((a, b) => String(b.fecha_inicio || '').localeCompare(String(a.fecha_inicio || ''))));

const ficha = computed(() => [
  { label: 'Nombres', value: props.record.nombres },
  { label: 'Apellidos', value: [props.record.apellido_paterno, props.record.apellido_materno].filter(Boolean).join(' ') },
  { label: 'RUT', value: props.canReadSensitive ? fmtRut(props.record.rut) : props.record.rut ? rutEnmascarado(props.record.rut) : null, mono: true },
  { label: 'Estado', value: props.record.activo === false ? 'Inactivo' : 'Activo' },
  { label: 'Cuenta web', value: props.record.usuario_nombre || props.record.usuario_email || 'Sin cuenta (solo ficha de terreno)' },
  { label: 'Obras registradas', value: String(new Set(props.assignments.map(a => a.obra_id)).size), mono: true },
]);

// Un anillo por requisito: documentos, capacitaciones y EPP (cumplidos de obligatorios).
const hab = computed(() => {
  const h = props.habilitacion;
  if (!h) return [];
  const item = (key, label, a, b) => (a == null && b == null ? null : { key, label, done: Number(a ?? 0), total: Number(b ?? 0) });
  return [
    item('docs', 'Documentos obligatorios', h.documental?.aprobados, h.documental?.total_obligatorios),
    item('cap', 'Capacitaciones obligatorias', h.capacitaciones?.cumplidos ?? h.capacitaciones?.vigentes, h.capacitaciones?.total_obligatorias ?? h.capacitaciones?.total_obligatorios),
    item('epp', 'EPP vigentes', h.epp?.entregas_vigentes ?? h.epp?.vigentes, h.epp?.total_obligatorios),
  ].filter(Boolean);
});
const ringColor = i => (i.total && i.done >= i.total ? 'var(--d-prevencion)' : 'var(--bad)');
const habilitado = computed(() => props.habilitacion?.estado_habilitacion === 'habilitado');

const assignmentColumns = [
  { id: 'obra', accessorFn: a => a.obra_nombre || a.obra_id, header: 'Obra' },
  { id: 'cargo', accessorFn: a => a.cargo_nombre || a.cargo_id, header: 'Cargo' },
  { accessorKey: 'fecha_inicio', header: 'Inicio', meta: { mono: true, csv: a => fmtDate(a.fecha_inicio) }, cell: ({ row }) => fmtDate(row.original.fecha_inicio) },
  { accessorKey: 'fecha_fin', header: 'Término', meta: { mono: true, csv: a => fmtDate(a.fecha_fin) }, cell: ({ row }) => fmtDate(row.original.fecha_fin) },
  { id: 'estado', accessorFn: a => (vigente(a) ? 'Vigente' : 'Terminada'), header: 'Estado', cell: ({ getValue }) => h(StatusPill, { label: getValue(), tone: getValue() === 'Vigente' ? 'ok' : 'muted' }) },
];

// Datos sensibles: se piden al servidor solo cuando la persona decide verlos.
const sensitive = ref(null);
const revealing = ref(false);
const revealError = ref('');
async function reveal() {
  revealing.value = true;
  revealError.value = '';
  try {
    const cycle = await documentsApi.workerLaborCycle(props.empresaId, props.trabajadorId);
    const c = cycle?.contrato;
    sensitive.value = c
      ? [
          { label: 'Previsión de salud', value: c.salud },
          { label: 'AFP', value: c.afp },
          { label: 'Fecha de nacimiento', value: c.fecha_nacimiento ? fmtDate(c.fecha_nacimiento) : null, mono: true },
          { label: 'Nacionalidad', value: c.nacionalidad },
          { label: 'Estado civil', value: c.estado_civil },
          { label: 'Correo de notificación DT', value: c.correo_electronico_dt },
          { label: 'Banco', value: [c.banco, c.tipo_cuenta].filter(Boolean).join(' · ') || null },
          { label: 'N.º de cuenta', value: c.numero_cuenta, mono: true },
          { label: 'Contacto de emergencia', value: c.emergencia_nombre ? `${c.emergencia_nombre}${c.emergencia_parentesco ? ` (${c.emergencia_parentesco})` : ''}` : null, hint: c.emergencia_telefono || '' },
        ]
      : [];
  } catch (e) {
    revealError.value = e?.message || 'No fue posible consultar los datos sensibles.';
  } finally {
    revealing.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <section class="flex flex-col gap-3" aria-labelledby="wg-ficha">
      <h2 id="wg-ficha" class="text-base font-semibold text-fg">Ficha</h2>
      <KeyValueList :items="ficha" />
    </section>

    <section v-if="habilitacion" class="flex flex-col gap-3" aria-labelledby="wg-hab">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="wg-hab" class="text-base font-semibold text-fg">Habilitación preventiva</h2>
        <StatusPill :label="habilitado ? 'Habilitado' : 'No habilitado'" :tone="habilitado ? 'ok' : 'bad'" />
      </div>
      <ul class="dom-prevencion grid gap-3 sm:grid-cols-3">
        <li v-for="i in hab" :key="i.key" class="flex items-center gap-3 rounded-lg border border-border bg-card p-4">
          <ProgressRing :value="i.done" :max="i.total || 1" :size="48" :stroke="5" :show-value="false" :color="ringColor(i)" :label="i.label" />
          <div class="flex min-w-0 flex-col gap-0.5">
            <span class="text-xl font-semibold tabular-nums text-fg">{{ num(i.done) }}/{{ num(i.total) }}</span>
            <span class="text-xs text-muted-fg">{{ i.label }}</span>
          </div>
        </li>
      </ul>
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="wg-asig">
      <!-- Título a la izquierda y Exportar CSV a la derecha, en la misma fila. -->
      <DataTable
        :columns="assignmentColumns"
        :data="sorted"
        :searchable="false"
        :column-toggle="false"
        :export-filename="`asignaciones_${trabajadorId}`"
        caption="Asignaciones a obra"
        empty-title="Sin asignaciones registradas"
      >
        <template #title>
          <h2 id="wg-asig" class="text-base font-semibold text-fg">Asignaciones a obra</h2>
        </template>
      </DataTable>
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="wg-sens">
      <h2 id="wg-sens" class="text-base font-semibold text-fg">Datos sensibles</h2>
      <div v-if="!canReadSensitive" class="flex items-start gap-2 rounded-md border border-border bg-surface-2 px-3 py-2 text-sm text-fg-2">
        <EyeOff class="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p>La previsión de salud, datos bancarios y contacto de emergencia requieren el permiso «Ver datos sensibles».</p>
      </div>
      <template v-else>
        <div class="flex items-start gap-2 notice notice-warn" role="note">
          <ShieldAlert class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>Esta consulta queda registrada. Revisa estos datos solo si lo necesitas para una gestión laboral o preventiva (Ley 21.719).</p>
        </div>
        <p v-if="revealError" role="alert" class="text-sm text-bad">{{ revealError }}</p>
        <div v-if="!sensitive">
          <Button variant="outline" :disabled="revealing" @click="reveal" :pending="revealing">Ver datos sensibles</Button>
        </div>
        <template v-else>
          <KeyValueList v-if="sensitive.length" :items="sensitive" />
          <p v-else class="text-sm text-muted-foreground">El trabajador no tiene contrato con datos registrados.</p>
          <div>
            <Button variant="ghost" size="sm" @click="sensitive = null">
              <EyeOff aria-hidden="true" />
              Ocultar
            </Button>
          </div>
        </template>
      </template>
    </section>
  </div>
</template>
