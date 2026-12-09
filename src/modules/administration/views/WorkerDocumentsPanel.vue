<script setup>
// Documentos del trabajador: cumplimiento, carpeta de ingreso y requisitos. Cada uno abre un Sheet.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import ErrorState from '@/components/app/ErrorState.vue';
import NoAccess from '@/components/app/NoAccess.vue';
import { computed, h, onBeforeUnmount, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { Plus, Printer } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { downloadCsv, printTable } from '../components/download';
import { DOC_TONES, complianceLabel, docStatus, fmtDate, daysLabel } from '../components/workerFormat';
import FormField from '../components/FormField.vue';
import WorkerDocumentSheet from '../components/WorkerDocumentSheet.vue';
import DataTable from '@/components/app/DataTable.vue';
import MetricInline from '@/components/app/MetricInline.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { fechaHoy, percent, plural } from '@/lib/format';

const props = defineProps({
  empresaId: { type: String, required: true },
  trabajadorId: { type: String, required: true },
  assignments: { type: Array, default: () => [] },
  permissions: { type: Array, default: () => [] },
});
const has = p => props.permissions.includes(p);
const canRead = computed(() => has('documentos.ver'));
const canCreate = computed(() => has('documentos.crear'));
const canEdit = computed(() => has('documentos.editar'));
const canApprove = computed(() => has('documentos.aprobar') || has('documentos.editar'));
const canDownload = computed(() => has('documentos.descargar') || has('documentos.ver'));

const docs = ref([]);
const types = ref([]);
const compliance = ref(null);
const busy = ref(false);
const saving = ref(false);
const error = ref('');
const createOpen = ref(false);
const detailOpen = ref(false);
const selectedId = ref(null);
const emptyForm = () => ({ tipo_documento_id: '', obra_id: '', fecha_emision: '', fecha_vencimiento: '', observaciones: '' });
const form = ref(emptyForm());
let seq = 0;

const workerTypes = computed(() => types.value.filter(t => t.categoria === 'trabajador' && t.activo));
const selectedType = computed(() => workerTypes.value.find(t => t.id === form.value.tipo_documento_id));
const obras = computed(() => {
  const seen = new Set();
  return props.assignments.filter(a => {
    const id = String(a.obra_id || '');
    if (!id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
});
const typeName = id => types.value.find(t => t.id === id)?.nombre || 'Documento';
const obraName = id => obras.value.find(a => String(a.obra_id) === String(id))?.obra_nombre || id || 'General';
const docTitle = d => d.tipo_documento_nombre || typeName(d.tipo_documento_id);
const selected = computed(() => docs.value.find(d => d.id === selectedId.value) || null);

// Carpeta mínima de ingreso (anexo 1 S11 / DS 44): se busca por nombre del tipo documental.
const DAY1 = [
  ['2.1', 'Contrato o anexo firmado', /contrato|anexo/i],
  ['2.2', 'Descriptor de cargo', /descriptor|perfil|cargo/i],
  ['2.4', 'Inducción ODI / IRL (DS 44)', /odi|irl|inducci|hombre nuevo/i],
  ['2.7', 'Recepción RIOHS firmada', /riohs|reglamento interno/i],
  ['2.8', 'Entrega de EPP', /epp|protecci/i],
];
const day1 = computed(() => DAY1.map(([code, label, rx]) => {
  const doc = docs.value.find(d => rx.test(docTitle(d)));
  const type = workerTypes.value.find(t => rx.test(`${t.nombre} ${t.codigo}`));
  const state = doc && doc.estado === 'aprobado' && !doc.vencido ? 'ok' : doc ? 'review' : 'missing';
  return { code, label, state, typeId: type?.id || '' };
}));
const day1Ok = computed(() => day1.value.filter(x => x.state === 'ok').length);
const DAY1_PILL = { ok: ['Aprobado', 'ok'], review: ['En revisión', 'warn'], missing: ['Falta', 'bad'] };

const reqColumns = [
  { accessorKey: 'tipo_documento_nombre', header: 'Documento requerido', enableHiding: false },
  { id: 'ambito', accessorFn: r => r.obra_nombre || 'General / cargo', header: 'Ámbito' },
  { id: 'exigencia', accessorFn: r => (r.obligatorio ? 'Obligatorio' : 'Opcional'), header: 'Exigencia' },
  { id: 'estado', accessorFn: r => r.estado_label || complianceLabel(r.estado), header: 'Estado', cell: ({ row, getValue }) => h(StatusPill, { label: getValue(), tone: DOC_TONES[row.original.estado] || 'neutral' }) },
  {
    accessorKey: 'fecha_vencimiento',
    header: 'Vence',
    meta: { mono: true, csv: r => fmtDate(r.fecha_vencimiento) },
    cell: ({ row }) => h('span', [fmtDate(row.original.fecha_vencimiento), row.original.dias_restantes != null ? h('span', { class: 'ml-1.5 text-xs text-muted-foreground' }, daysLabel(row.original.dias_restantes)) : null]),
  },
];

const docColumns = [
  { id: 'documento', accessorFn: docTitle, header: 'Documento', enableHiding: false },
  { id: 'obra', accessorFn: d => d.obra_nombre || obraName(d.obra_id), header: 'Obra' },
  { accessorKey: 'fecha_emision', header: 'Emisión', meta: { mono: true, csv: d => fmtDate(d.fecha_emision) }, cell: ({ row }) => fmtDate(row.original.fecha_emision) },
  {
    accessorKey: 'fecha_vencimiento',
    header: 'Vence',
    meta: { mono: true, csv: d => fmtDate(d.fecha_vencimiento) },
    cell: ({ row }) => h('span', [fmtDate(row.original.fecha_vencimiento), row.original.dias_restantes != null ? h('span', { class: 'ml-1.5 text-xs text-muted-foreground' }, daysLabel(row.original.dias_restantes)) : null]),
  },
  { id: 'evidencia', accessorFn: d => (d.tiene_archivo ? `v${d.version_actual || 1}` : 'Sin archivo'), header: 'Evidencia', cell: ({ getValue }) => h('span', { class: getValue() === 'Sin archivo' ? 'text-muted-foreground' : 'font-mono' }, getValue()) },
  { id: 'estado', accessorFn: d => docStatus(d).label, header: 'Estado', cell: ({ row }) => { const s = docStatus(row.original); return h(StatusPill, { label: s.label, tone: DOC_TONES[s.key] || 'neutral' }); } },
];

async function load() {
  const current = ++seq;
  docs.value = []; types.value = []; compliance.value = null; error.value = '';
  if (!canRead.value || !props.empresaId || !props.trabajadorId) return;
  busy.value = true;
  try {
    const [documentos, tipos, cump] = await Promise.all([
      documentsApi.records(props.empresaId, props.trabajadorId),
      documentsApi.types(props.empresaId),
      documentsApi.compliance(props.empresaId, props.trabajadorId).catch(() => null),
    ]);
    if (current !== seq) return;
    docs.value = documentos;
    types.value = tipos;
    compliance.value = cump;
  } catch (e) {
    if (current === seq) error.value = e?.message || 'Error al consultar documentos.';
  } finally {
    if (current === seq) busy.value = false;
  }
}
watch(() => [props.empresaId, props.trabajadorId, canRead.value], load, { immediate: true });
onBeforeUnmount(() => { seq++; });

async function refreshSummary() {
  const [documentos, cump] = await Promise.all([
    documentsApi.records(props.empresaId, props.trabajadorId),
    documentsApi.compliance(props.empresaId, props.trabajadorId).catch(() => null),
  ]);
  docs.value = documentos;
  compliance.value = cump;
}

function addMonths(months) {
  const base = form.value.fecha_emision || new Date().toISOString().slice(0, 10);
  form.value.fecha_emision = base;
  const d = new Date(`${base}T12:00:00`);
  if (Number.isNaN(d.getTime())) return;
  d.setMonth(d.getMonth() + months);
  form.value.fecha_vencimiento = d.toISOString().slice(0, 10);
}
// Sugerencia de vigencia: 6 meses para antecedentes, 12 para el resto.
watch(() => form.value.tipo_documento_id, () => {
  const t = selectedType.value;
  if (!t?.requiere_vencimiento || form.value.fecha_vencimiento) return;
  addMonths((t.codigo || '').toLowerCase().includes('antecedentes') ? 6 : 12);
});

function openCreate(typeId = '') {
  form.value = { ...emptyForm(), tipo_documento_id: typeId };
  createOpen.value = true;
}
function openDoc(d) {
  selectedId.value = d.id;
  detailOpen.value = true;
}

async function create() {
  if (saving.value || !canCreate.value) return;
  const current = seq;
  error.value = '';
  if (!form.value.tipo_documento_id) { error.value = 'Selecciona un tipo documental.'; return; }
  if (selectedType.value?.requiere_vencimiento && !form.value.fecha_vencimiento) { error.value = 'Este tipo requiere vencimiento.'; return; }
  saving.value = true;
  try {
    await documentsApi.create(props.empresaId, props.trabajadorId, {
      tipo_documento_id: form.value.tipo_documento_id,
      obra_id: form.value.obra_id || null,
      fecha_emision: form.value.fecha_emision || null,
      fecha_vencimiento: form.value.fecha_vencimiento || null,
      observaciones: form.value.observaciones,
    });
    if (current !== seq) return;
    createOpen.value = false;
    await refreshSummary();
    toast.success('Documento registrado como pendiente. Adjunta la evidencia para aprobarlo.');
  } catch (e) {
    if (current === seq) error.value = e?.message || 'No se pudo registrar.';
  } finally {
    saving.value = false;
  }
}

function exportIndex() {
  downloadCsv(`documentos_trabajador_${props.trabajadorId}.csv`,
    ['Documento', 'Obra', 'Emisión', 'Vencimiento', 'Estado', 'Evidencia', 'Observaciones'],
    docs.value.map(d => [docTitle(d), obraName(d.obra_id), d.fecha_emision || '', d.fecha_vencimiento || 'Permanente', docStatus(d).label, d.tiene_archivo ? 'Sí' : 'No', d.observaciones || '']));
}
function printCover() {
  printTable({
    title: 'Índice de carpeta del trabajador',
    subtitle: `Cumplimiento ${percent(compliance.value?.porcentaje_cumplimiento)} · Carpeta de ingreso ${day1Ok.value} de 5 · ${fechaHoy()}`,
    columns: ['N.º', 'Documento', 'Obra', 'Emisión', 'Vencimiento', 'Estado'],
    rows: docs.value.map((d, i) => [i + 1, docTitle(d), obraName(d.obra_id), fmtDate(d.fecha_emision), fmtDate(d.fecha_vencimiento), docStatus(d).label]),
  });
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-8">
    <NoAccess v-if="!canRead" what="los documentos de este trabajador" permission="documentos.ver" permission-label="Ver documentos" />

    <template v-else>
      <ErrorState v-if="error" :message="error" @retry="load" />
      <TocalLoader v-if="busy" variante="bloque" texto="Cargando documentos del trabajador" />

      <section v-if="!busy && compliance" class="flex flex-col gap-4" aria-labelledby="wdp-cumplimiento">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 id="wdp-cumplimiento" class="text-base font-semibold text-fg">Cumplimiento documental</h3>
          <StatusPill
            :label="compliance.habilitado_documentalmente ? 'Documentación al día' : 'Con brechas'"
            :tone="compliance.habilitado_documentalmente ? 'ok' : 'warn'"
          />
        </div>
        <MetricInline label="Requisitos aprobados" :value="Number(compliance.porcentaje_cumplimiento ?? 0)" tone="neutral" class="max-w-md" />
        <p class="text-sm text-fg-2 tabular-nums">
          {{ plural(compliance.total_obligatorios || 0, 'obligatorio') }} · {{ plural(compliance.aprobados || 0, 'aprobado') }} ·
          {{ plural(compliance.pendientes || 0, 'pendiente') }} · {{ plural(compliance.rechazados || 0, 'rechazado') }} ·
          {{ plural(compliance.vencidos || 0, 'vencido') }} · {{ plural(compliance.faltantes || 0, 'faltante') }}
        </p>
        <ul v-if="compliance.por_obra?.length" class="flex flex-col text-sm">
          <li v-for="ob in compliance.por_obra" :key="ob.obra_id" class="flex justify-between gap-3 border-b border-border py-1.5">
            <span class="text-fg">{{ ob.obra_nombre }}</span>
            <span class="font-mono tabular-nums text-fg-2">{{ percent(ob.porcentaje_cumplimiento) }} · {{ ob.aprobados }}/{{ ob.total_obligatorios }}</span>
          </li>
        </ul>
      </section>

      <section v-if="!busy" class="flex flex-col gap-3" aria-labelledby="wdp-dia1">
        <div class="flex flex-col gap-1">
          <h3 id="wdp-dia1" class="text-base font-semibold text-fg">Carpeta mínima de ingreso</h3>
          <p class="text-sm text-muted-foreground">Cinco documentos que se exigen antes de entrar a obra (anexo 1 S11 / DS 44). {{ day1Ok }} de 5 aprobados.</p>
        </div>
        <ul class="flex flex-col">
          <li v-for="item in day1" :key="item.code" class="flex h-9 items-center justify-between gap-3 border-b border-border text-sm">
            <span class="flex min-w-0 items-center gap-2">
              <span class="w-8 shrink-0 font-mono text-xs text-muted-foreground">{{ item.code }}</span>
              <span class="truncate text-fg">{{ item.label }}</span>
            </span>
            <span class="flex items-center gap-2">
              <Button v-if="item.state === 'missing' && canCreate && item.typeId" variant="ghost" size="xs" @click="openCreate(item.typeId)">Registrar</Button>
              <StatusPill :label="DAY1_PILL[item.state][0]" :tone="DAY1_PILL[item.state][1]" />
            </span>
          </li>
        </ul>
      </section>

      <section v-if="!busy && compliance" class="flex flex-col gap-3" aria-labelledby="wdp-req">
        <h3 id="wdp-req" class="text-base font-semibold text-fg">Requisitos aplicables</h3>
        <DataTable
          :columns="reqColumns"
          :data="compliance.requisitos || []"
          :row-key="r => r.key || `${r.tipo_documento_id}-${r.obra_id || 'general'}`"
          :searchable="false"
          :column-toggle="false"
          density="compact"
          :export-filename="`requisitos_trabajador_${trabajadorId}`"
          caption="Requisitos aplicables al trabajador"
          empty-title="Sin requisitos para el cargo u obras actuales"
        />
      </section>

      <section v-if="!busy" class="flex flex-col gap-3" aria-labelledby="wdp-docs">
        <h3 id="wdp-docs" class="text-base font-semibold text-fg">Documentos registrados</h3>
        <DataTable
          :columns="docColumns"
          :data="docs"
          :exportable="false"
          :column-toggle="false"
          search-placeholder="Buscar documento"
          caption="Documentos del trabajador"
          empty-title="Sin documentos registrados"
          class="[&_tbody_tr]:cursor-pointer"
          @row-click="openDoc"
        >
          <template #toolbar>
            <Button variant="outline" size="sm" :disabled="!docs.length" @click="exportIndex">Exportar CSV</Button>
            <Button variant="outline" size="sm" @click="printCover">
              <Printer aria-hidden="true" />
              Imprimir PDF
            </Button>
            <Button v-if="canCreate" size="sm" :disabled="!workerTypes.length" @click="openCreate()">
              <Plus aria-hidden="true" />
              Registrar documento
            </Button>
          </template>
        </DataTable>
      </section>
    </template>

    <WorkerDocumentSheet
      v-model:open="detailOpen"
      :doc="selected"
      :empresa-id="empresaId"
      :trabajador-id="trabajadorId"
      :title="selected ? docTitle(selected) : 'Documento'"
      :obra-label="selected ? selected.obra_nombre || obraName(selected.obra_id) : ''"
      :can-edit="canEdit"
      :can-approve="canApprove"
      :can-download="canDownload"
      @changed="refreshSummary"
    />

    <Sheet v-model:open="createOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Registrar documento</SheetTitle>
          <SheetDescription>Queda pendiente hasta que se adjunte y apruebe la evidencia.</SheetDescription>
        </SheetHeader>
        <form id="wdp-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="create">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Tipo documental" for="wdp-tipo" required>
            <NativeSelect id="wdp-tipo" v-model="form.tipo_documento_id" required placeholder="Selecciona un tipo" :options="workerTypes.map(t => [t.id, t.nombre])" class="w-full" />
          </FormField>
          <FormField label="Obra" for="wdp-obra">
            <NativeSelect id="wdp-obra" v-model="form.obra_id" placeholder="General de la empresa" :options="obras.map(o => [o.obra_id, o.obra_nombre || o.obra_id])" class="w-full" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Emisión" for="wdp-emision">
              <Input id="wdp-emision" v-model="form.fecha_emision" type="date" />
            </FormField>
            <FormField label="Vencimiento" for="wdp-venc" :required="Boolean(selectedType?.requiere_vencimiento)">
              <Input id="wdp-venc" v-model="form.fecha_vencimiento" type="date" :required="Boolean(selectedType?.requiere_vencimiento)" />
            </FormField>
          </div>
          <div class="flex flex-wrap items-center gap-1">
            <span class="mr-1 text-xs text-muted-foreground">Vigencia</span>
            <Button v-for="[m, l] in [[6, '6 meses'], [12, '1 año'], [24, '2 años'], [36, '3 años']]" :key="m" type="button" variant="outline" size="xs" @click="addMonths(m)">{{ l }}</Button>
          </div>
          <FormField label="Observaciones" for="wdp-obs">
            <Textarea id="wdp-obs" v-model="form.observaciones" maxlength="2000" rows="3" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="createOpen = false">Cancelar</Button>
          <Button type="submit" form="wdp-form" :disabled="saving" :pending="saving">Registrar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
