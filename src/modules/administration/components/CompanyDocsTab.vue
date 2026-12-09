<script setup>
// Documentos de la empresa (F30, mutualidad, pólizas, etc.): lista, alta y detalle con revisión.
import { computed, h, ref } from 'vue';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { fmtDate } from './workerFormat';
import { entityStatus } from './entityStatus';
import EntityDocumentSheet from './EntityDocumentSheet.vue';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import PageAction from '@/components/app/PageAction.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  companyId: { type: String, required: true },
  docs: { type: Array, default: () => [] },
  compliance: { type: Object, default: null },
  types: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  loading: Boolean,
  canCreate: Boolean,
  canUpload: Boolean,
  canApprove: Boolean,
});
const emit = defineEmits(['changed']);

// El resumen por estado (barra apilada) lo dibuja CompanyEquipmentPage sobre las pestañas.
const columns = [
  { id: 'tipo', accessorFn: d => d.tipo_documento_nombre || '', header: 'Documento', enableHiding: false },
  { id: 'obra', accessorFn: d => d.obra_nombre || 'Toda la empresa', header: 'Alcance' },
  { accessorKey: 'fecha_emision', header: 'Emisión', meta: { mono: true, csv: d => fmtDate(d.fecha_emision) }, cell: ({ row }) => fmtDate(row.original.fecha_emision) },
  { accessorKey: 'fecha_vencimiento', header: 'Vence', meta: { mono: true, csv: d => fmtDate(d.fecha_vencimiento) }, cell: ({ row }) => (row.original.fecha_vencimiento ? fmtDate(row.original.fecha_vencimiento) : h('span', { class: 'text-muted-foreground' }, 'Permanente')) },
  { id: 'evidencia', accessorFn: d => (d.tiene_evidencia ? `${d.total_archivos || 1} archivo${(d.total_archivos || 1) === 1 ? '' : 's'}` : 'Sin archivo'), header: 'Evidencia', cell: ({ getValue }) => h('span', { class: getValue() === 'Sin archivo' ? 'text-muted-foreground' : '' }, getValue()) },
  { id: 'estado', accessorFn: d => entityStatus(d.estado)[0], header: 'Estado', cell: ({ row }) => h(StatusPill, { label: entityStatus(row.original.estado)[0], tone: entityStatus(row.original.estado)[1] }) },
];
const filters = computed(() => [
  { id: 'estado', label: 'Estado', options: [...new Set(props.docs.map(d => entityStatus(d.estado)[0]))].map(v => ({ label: v, value: v })) },
  { id: 'obra', label: 'Alcance', options: [...new Set(props.docs.map(d => d.obra_nombre || 'Toda la empresa'))].map(v => ({ label: v, value: v })) },
]);

const saving = ref(false);

// Alta
const newOpen = ref(false);
const form = ref({});
const formError = ref('');
function openNew() {
  form.value = { tipo_documento_id: '', obra_id: '', fecha_emision: '', fecha_vencimiento: '', observaciones: '' };
  formError.value = '';
  newOpen.value = true;
}
async function create() {
  saving.value = true;
  formError.value = '';
  try {
    const f = form.value;
    await documentsApi.createCompanyDocument(props.companyId, { ...f, obra_id: f.obra_id || null, fecha_emision: f.fecha_emision || null, fecha_vencimiento: f.fecha_vencimiento || null });
    newOpen.value = false;
    toast.success('Documento registrado.');
    emit('changed');
  } catch (e) {
    formError.value = e?.message || 'No fue posible registrar el documento.';
  } finally {
    saving.value = false;
  }
}

// Detalle
const detailOpen = ref(false);
const active = ref(null);
const files = ref([]);
const history = ref([]);
async function show(doc) {
  active.value = doc;
  files.value = [];
  history.value = [];
  detailOpen.value = true;
  try {
    const r = await documentsApi.companyDocumentFiles(props.companyId, doc.id);
    files.value = r.results || [];
    history.value = r.revisiones || [];
  } catch (e) {
    toast.error(e?.message || 'No fue posible leer los archivos.');
  }
}
async function upload(file) {
  saving.value = true;
  try {
    await documentsApi.uploadCompanyDocument(props.companyId, active.value.id, file);
    toast.success('Evidencia cargada.');
    emit('changed');
    await show(active.value);
  } catch (e) {
    toast.error(e?.message || 'No fue posible subir el archivo.');
  } finally {
    saving.value = false;
  }
}
async function review(estado, obs) {
  const value = estado === 'en_revision' ? 'pendiente' : estado;
  saving.value = true;
  try {
    await documentsApi.reviewCompanyDocument(props.companyId, active.value.id, { estado: value, observaciones: obs, motivo_rechazo: value === 'rechazado' ? obs : '' });
    toast.success(`Documento marcado como ${entityStatus(value)[0].toLowerCase()}.`);
    active.value = { ...active.value, estado: value, observaciones: obs };
    emit('changed');
    await show(active.value);
  } catch (e) {
    toast.error(e?.message || 'No fue posible guardar la revisión.');
  } finally {
    saving.value = false;
  }
}
const download = f => documentsApi.downloadCompanyDocument(props.companyId, active.value.id, f.id, f.nombre_original).catch(e => toast.error(e?.message || 'No fue posible descargar.'));
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="docs"
      :filters="filters"
      :loading="loading"
      loading-text="Cargando documentos de la empresa"
      search-placeholder="Buscar documento"
      export-filename="documentos_empresa"
      caption="Documentos de la empresa"
      empty-title="Sin documentos de empresa"
      empty-description="Registra el primer documento, por ejemplo el certificado F30-1 del mes."
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="show"
    >
      <template v-if="canCreate" #toolbar>
        <PageAction>
          <Button @click="openNew">
            <Plus aria-hidden="true" />
            Registrar documento
          </Button>
        </PageAction>
      </template>
    </DataTable>

    <EntityDocumentSheet
      v-model:open="detailOpen"
      :doc="active"
      :files="files"
      :history="history"
      :can-upload="canUpload"
      :can-approve="canApprove"
      :saving="saving"
      @upload="upload"
      @review="review"
      @download="download"
    />

    <Sheet v-model:open="newOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Registrar documento de empresa</SheetTitle>
          <SheetDescription>Después de registrarlo, abre el documento para subir el archivo.</SheetDescription>
        </SheetHeader>
        <form id="cd-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="create">
          <p v-if="formError" role="alert" class="notice notice-bad">{{ formError }}</p>
          <FormField label="Tipo de documento" for="cd-tipo" required>
            <NativeSelect id="cd-tipo" v-model="form.tipo_documento_id" required placeholder="Selecciona" :options="types.map(t => [t.id, t.nombre])" class="w-full" />
          </FormField>
          <FormField label="Obra" for="cd-obra">
            <NativeSelect id="cd-obra" v-model="form.obra_id" placeholder="Toda la empresa" :options="obras.map(o => [o.id, o.nombre])" class="w-full" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Emisión" for="cd-emi">
              <Input id="cd-emi" v-model="form.fecha_emision" type="date" />
            </FormField>
            <FormField label="Vencimiento" for="cd-ven">
              <Input id="cd-ven" v-model="form.fecha_vencimiento" type="date" />
            </FormField>
          </div>
          <FormField label="Observaciones" for="cd-obs">
            <Textarea id="cd-obs" v-model="form.observaciones" rows="3" maxlength="1000" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="newOpen = false">Cancelar</Button>
          <Button type="submit" form="cd-form" :disabled="saving || !form.tipo_documento_id">Registrar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
