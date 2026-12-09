<script setup>
// Ficha de un equipo: datos, cumplimiento, asignaciones a obras y documentos con revisión.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { fmtDate } from './workerFormat';
import { entityStatus } from './entityStatus';
import EntityDocumentSheet from './EntityDocumentSheet.vue';
import FormField from './FormField.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { percent } from '@/lib/format';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  companyId: { type: String, required: true },
  equipment: { type: Object, default: null },
  types: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  canCreate: Boolean,
  canUpload: Boolean,
  canApprove: Boolean,
});

const assignments = ref([]);
const docs = ref([]);
const compliance = ref(null);
const saving = ref(false);
// Ficha que se abre sin datos: TocalLoader en variante bloque hasta que llegan.
const cargando = ref(false);

async function load() {
  const eq = props.equipment;
  if (!eq) return;
  const [a, d, c] = await Promise.all([
    documentsApi.equipmentAssignments(props.companyId, eq.id).catch(() => []),
    documentsApi.equipmentDocuments(props.companyId, eq.id).catch(() => []),
    documentsApi.equipmentCompliance(props.companyId, eq.id).catch(() => null),
  ]);
  if (eq !== props.equipment) return;
  assignments.value = a;
  docs.value = d;
  compliance.value = c;
}
watch(() => [props.equipment, open.value], ([eq, isOpen]) => {
  if (!isOpen || !eq) return;
  assignments.value = [];
  docs.value = [];
  compliance.value = null;
  assignOpen.value = false;
  docOpen.value = false;
  cargando.value = true;
  load().finally(() => { cargando.value = false; });
});

// Asignar a obra
const assignOpen = ref(false);
const assignForm = ref({});
function startAssign() {
  assignForm.value = { obra_id: '', responsable: '', fecha_inicio: new Date().toISOString().slice(0, 10), fecha_fin: '', observaciones: '' };
  assignOpen.value = true;
}
async function saveAssign() {
  saving.value = true;
  try {
    await documentsApi.createEquipmentAssignment(props.companyId, props.equipment.id, { ...assignForm.value, fecha_fin: assignForm.value.fecha_fin || null });
    assignOpen.value = false;
    toast.success('Asignación registrada.');
    await load();
  } catch (e) {
    toast.error(e?.message || 'No fue posible asignar el equipo.');
  } finally {
    saving.value = false;
  }
}

// Registrar documento
const docOpen = ref(false);
const docForm = ref({});
function startDoc() {
  docForm.value = { tipo_documento_id: '', fecha_emision: '', fecha_vencimiento: '', observaciones: '' };
  docOpen.value = true;
}
async function saveDoc() {
  saving.value = true;
  try {
    const f = docForm.value;
    await documentsApi.createEquipmentDocument(props.companyId, props.equipment.id, { ...f, fecha_emision: f.fecha_emision || null, fecha_vencimiento: f.fecha_vencimiento || null });
    docOpen.value = false;
    toast.success('Documento registrado.');
    await load();
  } catch (e) {
    toast.error(e?.message || 'No fue posible registrar el documento.');
  } finally {
    saving.value = false;
  }
}

// Detalle de documento
const detailOpen = ref(false);
const activeDoc = ref(null);
const files = ref([]);
async function showDoc(doc) {
  activeDoc.value = doc;
  files.value = [];
  detailOpen.value = true;
  try {
    files.value = (await documentsApi.equipmentDocumentFiles(props.companyId, props.equipment.id, doc.id)).results || [];
  } catch (e) {
    toast.error(e?.message || 'No fue posible leer los archivos.');
  }
}
async function upload(file) {
  saving.value = true;
  try {
    await documentsApi.uploadEquipmentDocument(props.companyId, props.equipment.id, activeDoc.value.id, file);
    toast.success('Evidencia cargada.');
    await load();
    await showDoc(docs.value.find(d => d.id === activeDoc.value.id) || activeDoc.value);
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
    await documentsApi.reviewEquipmentDocument(props.companyId, props.equipment.id, activeDoc.value.id, { estado: value, observaciones: obs, motivo_rechazo: value === 'rechazado' ? obs : '' });
    toast.success(`Documento marcado como ${entityStatus(value)[0].toLowerCase()}.`);
    await load();
    activeDoc.value = docs.value.find(d => d.id === activeDoc.value.id) || { ...activeDoc.value, estado: value };
  } catch (e) {
    toast.error(e?.message || 'No fue posible guardar la revisión.');
  } finally {
    saving.value = false;
  }
}
const download = f => documentsApi.downloadEquipmentDocument(props.companyId, props.equipment.id, activeDoc.value.id, f.id, f.nombre_original).catch(e => toast.error(e?.message || 'No fue posible descargar.'));
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[560px]">
      <SheetHeader class="border-b border-border">
        <SheetTitle>{{ equipment?.nombre }}</SheetTitle>
        <SheetDescription class="flex items-center gap-2">
          <span class="font-mono">{{ equipment?.codigo }}</span>
          <StatusPill v-if="compliance?.estado_global" :label="entityStatus(compliance.estado_global)[0]" :tone="entityStatus(compliance.estado_global)[1]" />
        </SheetDescription>
      </SheetHeader>

      <TocalLoader v-if="equipment && cargando" variante="bloque" texto="Cargando ficha del equipo" class="flex-1" />
      <div v-else-if="equipment" class="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
        <KeyValueList
          :columns="1"
          :items="[
            { label: 'Tipo', value: equipment.tipo_equipo },
            { label: 'Marca y modelo', value: [equipment.marca, equipment.modelo].filter(Boolean).join(' ') },
            { label: 'Patente o serie', value: equipment.patente_o_serie, mono: true },
            { label: 'Estado', value: entityStatus(equipment.estado)[0] },
            { label: 'Cumplimiento documental', value: compliance?.porcentaje_cumplimiento != null ? percent(compliance.porcentaje_cumplimiento) : '', mono: true },
          ]"
        />

        <section aria-labelledby="eq-asig" class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <h3 id="eq-asig" class="text-sm font-semibold">Asignaciones a obras</h3>
            <Button v-if="canCreate && !assignOpen" size="xs" variant="ghost" @click="startAssign">
              <Plus aria-hidden="true" />
              Asignar a obra
            </Button>
          </div>
          <form v-if="assignOpen" class="flex flex-col gap-3 rounded-md border border-border p-3" @submit.prevent="saveAssign">
            <FormField label="Obra" for="eq-a-obra" required>
              <NativeSelect id="eq-a-obra" v-model="assignForm.obra_id" required placeholder="Selecciona" :options="obras.map(o => [o.id, o.nombre])" class="w-full" />
            </FormField>
            <FormField label="Responsable u operador" for="eq-a-resp">
              <Input id="eq-a-resp" v-model="assignForm.responsable" maxlength="150" />
            </FormField>
            <div class="grid grid-cols-2 gap-3">
              <FormField label="Desde" for="eq-a-ini" required>
                <Input id="eq-a-ini" v-model="assignForm.fecha_inicio" type="date" required />
              </FormField>
              <FormField label="Hasta" for="eq-a-fin">
                <Input id="eq-a-fin" v-model="assignForm.fecha_fin" type="date" />
              </FormField>
            </div>
            <div class="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" @click="assignOpen = false">Cancelar</Button>
              <Button type="submit" size="sm" :disabled="saving || !assignForm.obra_id">Asignar</Button>
            </div>
          </form>
          <ul v-if="assignments.length" class="flex flex-col divide-y divide-border rounded-md border border-border text-sm">
            <li v-for="a in assignments" :key="a.id" class="flex items-center justify-between gap-3 px-3 py-2">
              <span class="flex min-w-0 flex-col">
                <span class="truncate">{{ a.obra_nombre }}</span>
                <span class="text-xs text-muted-foreground">{{ a.responsable || 'Sin responsable' }}</span>
              </span>
              <span class="shrink-0 font-mono text-xs tabular-nums text-fg-2">{{ fmtDate(a.fecha_inicio) }} – {{ a.fecha_fin ? fmtDate(a.fecha_fin) : 'hoy' }}</span>
            </li>
          </ul>
          <p v-else-if="!assignOpen" class="text-sm text-muted-foreground">Sin asignaciones registradas.</p>
        </section>

        <section aria-labelledby="eq-docs" class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <h3 id="eq-docs" class="text-sm font-semibold">Documentos</h3>
            <Button v-if="canCreate && !docOpen" size="xs" variant="ghost" @click="startDoc">
              <Plus aria-hidden="true" />
              Registrar documento
            </Button>
          </div>
          <form v-if="docOpen" class="flex flex-col gap-3 rounded-md border border-border p-3" @submit.prevent="saveDoc">
            <FormField label="Tipo de documento" for="eq-d-tipo" required>
              <NativeSelect id="eq-d-tipo" v-model="docForm.tipo_documento_id" required placeholder="Selecciona" :options="types.map(t => [t.id, t.nombre])" class="w-full" />
            </FormField>
            <div class="grid grid-cols-2 gap-3">
              <FormField label="Emisión" for="eq-d-emi">
                <Input id="eq-d-emi" v-model="docForm.fecha_emision" type="date" />
              </FormField>
              <FormField label="Vencimiento" for="eq-d-ven">
                <Input id="eq-d-ven" v-model="docForm.fecha_vencimiento" type="date" />
              </FormField>
            </div>
            <div class="flex justify-end gap-2">
              <Button type="button" size="sm" variant="ghost" @click="docOpen = false">Cancelar</Button>
              <Button type="submit" size="sm" :disabled="saving || !docForm.tipo_documento_id">Registrar</Button>
            </div>
          </form>
          <ul v-if="docs.length" class="flex flex-col divide-y divide-border rounded-md border border-border text-sm">
            <li v-for="d in docs" :key="d.id">
              <button type="button" class="flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors duration-100 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" @click="showDoc(d)">
                <span class="flex min-w-0 flex-col">
                  <span class="truncate">{{ d.tipo_documento_nombre }}</span>
                  <span class="font-mono text-xs tabular-nums text-muted-foreground">{{ d.fecha_vencimiento ? `vence ${fmtDate(d.fecha_vencimiento)}` : 'Permanente' }}</span>
                </span>
                <StatusPill :label="entityStatus(d.estado)[0]" :tone="entityStatus(d.estado)[1]" />
              </button>
            </li>
          </ul>
          <p v-else-if="!docOpen" class="text-sm text-muted-foreground">Sin documentos registrados.</p>
        </section>
      </div>
    </SheetContent>
  </Sheet>

  <EntityDocumentSheet
    v-model:open="detailOpen"
    :doc="activeDoc"
    :files="files"
    :can-upload="canUpload"
    :can-approve="canApprove"
    :saving="saving"
    @upload="upload"
    @review="review"
    @download="download"
  />
</template>
