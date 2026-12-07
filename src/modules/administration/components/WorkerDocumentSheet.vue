<script setup>
// Documento del trabajador: versiones, evidencia, aprobación y revisiones.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { Download, Upload } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { DOC_TONES, docStatus, fmtDate, fmtDateTime } from './workerFormat';
import FormField from './FormField.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { fileSize } from '@/lib/format';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  doc: { type: Object, default: null },
  empresaId: { type: String, required: true },
  trabajadorId: { type: String, required: true },
  title: { type: String, default: 'Documento' },
  obraLabel: { type: String, default: '' },
  canEdit: Boolean,
  canApprove: Boolean,
  canDownload: Boolean,
});
const emit = defineEmits(['changed']);

const files = ref([]);
const revisions = ref([]);
const loading = ref(false);
const working = ref(false);
const error = ref('');
const notes = ref('');
const reason = ref('');
let seq = 0;

async function loadFiles() {
  const current = ++seq;
  files.value = [];
  revisions.value = [];
  error.value = '';
  notes.value = '';
  reason.value = '';
  if (!props.doc) return;
  loading.value = true;
  try {
    const payload = await documentsApi.filesAndHistory(props.empresaId, props.trabajadorId, props.doc.id);
    if (current !== seq) return;
    files.value = payload.results || [];
    revisions.value = payload.revisiones || [];
  } catch (e) {
    if (current === seq) error.value = e?.message || 'No se pudieron cargar las versiones.';
  } finally {
    if (current === seq) loading.value = false;
  }
}
watch(() => [open.value, props.doc?.id], ([isOpen]) => { if (isOpen) loadFiles(); }, { immediate: true });

const status = computed(() => (props.doc ? docStatus(props.doc) : null));
const details = computed(() => {
  const d = props.doc;
  if (!d) return [];
  const dias = d.dias_restantes;
  return [
    { label: 'Obra', value: props.obraLabel },
    { label: 'Emisión', value: fmtDate(d.fecha_emision), mono: true },
    {
      label: 'Vencimiento',
      value: d.fecha_vencimiento ? fmtDate(d.fecha_vencimiento) : 'Sin vencimiento',
      hint: dias == null ? '' : dias < 0 ? `Vencido hace ${Math.abs(dias)} días` : `Vence en ${dias} días`,
      mono: Boolean(d.fecha_vencimiento),
    },
    { label: 'Evidencia', value: d.tiene_archivo ? `Versión ${d.version_actual || 1}` : 'Sin archivo' },
    {
      label: 'Aprobada',
      value: d.version_aprobada_numero ? `v${d.version_aprobada_numero}${d.revisado_por_nombre ? ` por ${d.revisado_por_nombre}` : ''}` : null,
      hint: d.revisado_en ? fmtDateTime(d.revisado_en) : '',
    },
    { label: 'Observaciones', value: d.observaciones || null },
  ];
});

const size = fileSize;

async function upload(event) {
  const input = event.target;
  const file = input.files?.[0];
  if (!file || !props.canEdit || working.value) return;
  if (file.size > 10 * 1024 * 1024 || !/\.(pdf|png|jpe?g)$/i.test(file.name)) {
    error.value = 'Selecciona un PDF, PNG o JPEG de máximo 10 MB.';
    input.value = '';
    return;
  }
  working.value = true;
  error.value = '';
  try {
    await documentsApi.upload(props.empresaId, props.trabajadorId, props.doc.id, file);
    await loadFiles();
    emit('changed');
    toast.success('Versión adjuntada. El documento quedó pendiente de revisión.');
  } catch (e) {
    error.value = e?.message || 'Falló la subida.';
  } finally {
    input.value = '';
    working.value = false;
  }
}

async function download(file) {
  if (!props.canDownload || working.value) return;
  working.value = true;
  error.value = '';
  try {
    await documentsApi.download(props.empresaId, props.trabajadorId, props.doc.id, file.id, file.nombre_original);
  } catch (e) {
    error.value = e?.message || 'No se pudo descargar.';
  } finally {
    working.value = false;
  }
}

async function review(next) {
  if (!props.canApprove || working.value) return;
  if (next === 'aprobado' && !props.doc.tiene_archivo && !files.value.length) {
    error.value = 'No se puede aprobar un documento sin archivo de evidencia.';
    return;
  }
  const motivo = reason.value.trim();
  if (next === 'rechazado' && !motivo) {
    error.value = 'Indica el motivo antes de rechazar.';
    return;
  }
  working.value = true;
  error.value = '';
  try {
    const payload = { estado: next, motivo_rechazo: next === 'rechazado' ? motivo : '', observaciones: notes.value.trim() || props.doc.observaciones || '' };
    if (files.value[0]?.id) payload.archivo_id = files.value[0].id;
    await documentsApi.review(props.empresaId, props.trabajadorId, props.doc.id, payload);
    await loadFiles();
    emit('changed');
    toast.success(next === 'aprobado' ? 'Documento aprobado con la versión vigente.' : 'Documento rechazado con observación.');
  } catch (e) {
    error.value = e?.message || 'No se pudo revisar.';
  } finally {
    working.value = false;
  }
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[520px]">
      <SheetHeader class="border-b border-border">
        <SheetTitle>{{ title }}</SheetTitle>
        <SheetDescription class="flex items-center gap-2">
          <StatusPill v-if="status" :label="status.label" :tone="DOC_TONES[status.key] || 'neutral'" />
        </SheetDescription>
      </SheetHeader>

      <div v-if="doc" class="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
        <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
        <p v-if="doc.motivo_rechazo" class="notice notice-bad">Motivo de rechazo: {{ doc.motivo_rechazo }}</p>

        <KeyValueList :items="details" :columns="1" />

        <section class="flex flex-col gap-2" aria-labelledby="wds-versiones">
          <div class="flex items-center justify-between gap-2">
            <h3 id="wds-versiones" class="text-sm font-semibold text-fg">Versiones</h3>
            <label v-if="canEdit" class="inline-flex">
              <span class="sr-only">{{ doc.tiene_archivo ? 'Subir nueva versión' : 'Adjuntar evidencia' }}</span>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" class="peer sr-only" :disabled="working" @change="upload" />
              <span class="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-md border border-input bg-background px-2.5 text-sm font-medium transition-colors duration-100 hover:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                <Upload class="size-4" aria-hidden="true" />
                {{ doc.tiene_archivo ? 'Nueva versión' : 'Adjuntar' }}
              </span>
            </label>
          </div>
          <TocalLoader v-if="loading" variante="bloque" texto="Cargando versiones" alto="120px" />
          <p v-else-if="!files.length" class="text-sm text-muted-foreground">Sin archivos. Adjunta una evidencia antes de aprobar.</p>
          <ul v-else class="flex flex-col">
            <li v-for="(file, idx) in files" :key="file.id" class="flex items-center justify-between gap-3 border-b border-border py-2 text-sm">
              <span class="flex min-w-0 flex-col">
                <span class="truncate text-fg">v{{ file.version }} · {{ file.nombre_original }}</span>
                <span class="text-xs text-muted-foreground">{{ idx === 0 ? 'Vigente' : 'Histórica' }} · {{ size(file.tamano_bytes) }} · {{ fmtDateTime(file.creado_en) }}</span>
              </span>
              <Button v-if="canDownload" variant="ghost" size="icon-sm" :disabled="working" :aria-label="`Descargar versión ${file.version}`" @click="download(file)">
                <Download aria-hidden="true" />
              </Button>
            </li>
          </ul>
        </section>

        <section v-if="canApprove && files.length" class="flex flex-col gap-3" aria-labelledby="wds-revision">
          <h3 id="wds-revision" class="text-sm font-semibold text-fg">Revisión</h3>
          <FormField label="Observación" for="wds-notes">
            <Input id="wds-notes" v-model="notes" maxlength="500" placeholder="Opcional" :disabled="working" />
          </FormField>
          <FormField label="Motivo de rechazo" for="wds-reason" hint="Obligatorio solo si rechazas.">
            <Input id="wds-reason" v-model="reason" maxlength="500" :disabled="working" />
          </FormField>
          <div class="flex gap-2">
            <Button :disabled="working || (doc.estado === 'aprobado' && !!doc.version_aprobada_id)" @click="review('aprobado')">Aprobar versión vigente</Button>
            <Button variant="outline" :disabled="working" @click="review('rechazado')">Rechazar</Button>
          </div>
        </section>

        <section v-if="revisions.length" class="flex flex-col gap-2" aria-labelledby="wds-historial">
          <h3 id="wds-historial" class="text-sm font-semibold text-fg">Historial</h3>
          <ol class="flex flex-col text-sm">
            <li v-for="rev in revisions" :key="rev.id" class="border-b border-border py-2">
              <span class="text-fg">{{ rev.estado }}</span>
              <span v-if="rev.version" class="text-muted-foreground"> · v{{ rev.version }}</span>
              <span class="text-muted-foreground"> · {{ rev.revisado_por_nombre || 'Sistema' }} · {{ fmtDateTime(rev.creado_en) }}</span>
              <span v-if="rev.observaciones" class="block text-xs text-fg-2">{{ rev.observaciones }}</span>
            </li>
          </ol>
        </section>
      </div>
    </SheetContent>
  </Sheet>
</template>
