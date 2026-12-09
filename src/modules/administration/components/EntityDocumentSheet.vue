<script setup>
// Detalle de un documento de empresa o de equipo: datos, archivos, carga de evidencia y revisión.
import { ref, watch } from 'vue';
import { Download, Upload } from '@lucide/vue';
import { fmtDate, fmtDateTime } from './workerFormat';
import { entityStatus } from './entityStatus';
import FormField from './FormField.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  doc: { type: Object, default: null },
  files: { type: Array, default: () => [] },
  history: { type: Array, default: () => [] },
  canUpload: Boolean,
  canApprove: Boolean,
  saving: Boolean,
});
const emit = defineEmits(['upload', 'review', 'download']);

const obs = ref('');
watch(() => props.doc, d => { obs.value = d?.observaciones || ''; }, { immediate: true });

const fileInput = ref(null);
function onFile(e) {
  const file = e.target?.files?.[0];
  if (file) emit('upload', file);
  if (e.target) e.target.value = '';
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[520px]">
      <SheetHeader class="border-b border-border">
        <SheetTitle>{{ doc?.tipo_documento_nombre || 'Documento' }}</SheetTitle>
        <SheetDescription class="flex items-center gap-2">
          <StatusPill v-if="doc" :label="entityStatus(doc.estado)[0]" :tone="entityStatus(doc.estado)[1]" />
          <span v-if="doc?.obra_nombre">{{ doc.obra_nombre }}</span>
        </SheetDescription>
      </SheetHeader>

      <div v-if="doc" class="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
        <KeyValueList
          :columns="1"
          :items="[
            { label: 'Emisión', value: doc.fecha_emision ? fmtDate(doc.fecha_emision) : '', mono: true },
            { label: 'Vencimiento', value: doc.fecha_vencimiento ? fmtDate(doc.fecha_vencimiento) : 'Permanente', mono: !!doc.fecha_vencimiento },
            { label: 'Observaciones', value: doc.observaciones },
          ]"
        />

        <section aria-labelledby="ed-archivos" class="flex flex-col gap-2">
          <div class="flex items-center justify-between">
            <h3 id="ed-archivos" class="text-sm font-semibold">Archivos</h3>
            <template v-if="canUpload">
              <input ref="fileInput" type="file" accept="application/pdf,image/*" class="sr-only" aria-label="Subir evidencia" @change="onFile" />
              <Button size="sm" variant="outline" :disabled="saving" @click="fileInput?.click()">
                <Upload aria-hidden="true" />
                Subir evidencia
              </Button>
            </template>
          </div>
          <ul v-if="files.length" class="flex flex-col divide-y divide-border rounded-md border border-border">
            <li v-for="f in files" :key="f.id" class="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span class="min-w-0 truncate">
                <span class="font-mono text-xs text-muted-foreground">v{{ f.version }}</span>
                {{ f.nombre_original }}
              </span>
              <Button size="xs" variant="ghost" @click="emit('download', f)">
                <Download aria-hidden="true" />
                Descargar
              </Button>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-foreground">Sin archivos cargados.</p>
        </section>

        <section v-if="canApprove" aria-labelledby="ed-revision" class="flex flex-col gap-3">
          <h3 id="ed-revision" class="text-sm font-semibold">Revisión</h3>
          <FormField label="Observación" for="ed-obs" hint="Obligatoria si rechazas el documento.">
            <Textarea id="ed-obs" v-model="obs" rows="3" maxlength="1000" />
          </FormField>
          <div class="flex flex-wrap gap-2">
            <Button size="sm" :disabled="saving" @click="emit('review', 'aprobado', obs)">Aprobar</Button>
            <Button size="sm" variant="outline" :disabled="saving || !obs.trim()" @click="emit('review', 'rechazado', obs)">Rechazar</Button>
            <Button size="sm" variant="ghost" :disabled="saving" @click="emit('review', 'en_revision', obs)">Volver a revisión</Button>
          </div>
        </section>

        <section v-if="history.length" aria-labelledby="ed-hist" class="flex flex-col gap-2">
          <h3 id="ed-hist" class="text-sm font-semibold">Historial de revisiones</h3>
          <ol class="flex flex-col gap-2 text-sm">
            <li v-for="(r, i) in history" :key="r.id || i" class="flex flex-col border-l-2 border-border pl-3">
              <span class="flex items-center gap-2">
                <StatusPill :label="entityStatus(r.estado_nuevo || r.estado)[0]" :tone="entityStatus(r.estado_nuevo || r.estado)[1]" />
                <span class="font-mono text-xs text-muted-foreground">{{ fmtDateTime(r.creado_en || r.fecha) }}</span>
              </span>
              <span v-if="r.observaciones || r.motivo_rechazo" class="text-fg-2">{{ r.observaciones || r.motivo_rechazo }}</span>
              <span v-if="r.revisor || r.usuario" class="text-xs text-muted-foreground">{{ r.revisor || r.usuario }}</span>
            </li>
          </ol>
        </section>
      </div>
    </SheetContent>
  </Sheet>
</template>
