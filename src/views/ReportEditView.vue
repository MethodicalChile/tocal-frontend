<script setup>
// Editor del informe semanal: secciones, comentarios, fotos y documento imprimible. "Emitir" lo cierra en la API.
// Endpoints: /informes/:pk, /informes/:pk/print y GET /registros/adicionales.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, nextTick, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import { ArrowLeft, Check, ExternalLink, Send, Printer } from '@lucide/vue';
import { api } from '../lib/api';
import { fecha, numeroAbbr, obraPath } from '../lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import PhotoThumb from '@/components/app/PhotoThumb.vue';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import EditorForm from '../components/EditorForm.vue';
import ReportPhotos from './reports/ReportPhotos.vue';
import ReportDocument from './reports/ReportDocument.vue';
import { reportSections } from './reports/reportSections';
import DetailMenu from '@/components/app/DetailMenu.vue';
import { Textarea } from '@/components/ui/textarea';
import { printElement } from '../lib/printDocument';
import { usePageTitle } from '../lib/pageTitle';
import { notasInforme, registrarEvento } from '@/maquetas/flujos';

const route = useRoute();
const router = useRouter();
const data = ref(null);
const error = ref('');
const saving = ref(false);
const tab = ref(route.query.tab === 'preview' ? 'preview' : 'contenido');
const confirm = ref(''); // 'emit' | 'delete'

const base = computed(() => `/obras/${route.params.obraId}/informes/${route.params.pk}`);
const printUrl = computed(() => `/api/obras/${encodeURIComponent(route.params.obraId)}/informes/${encodeURIComponent(route.params.pk)}/print`);
const report = computed(() => data.value?.report || null);
const emitted = computed(() => report.value?.estado === 'emitido');
const editable = computed(() => Boolean(data.value?.editable) && !emitted.value);
const adicionales = ref(null);
const notas = computed(() => notasInforme(`${route.params.obraId}:${route.params.pk}`));
const sections = computed(() => reportSections(data.value, { adicionales: adicionales.value, notas: notas.value }));
const docRef = ref(null);
usePageTitle(() => (report.value ? [numeroAbbr(report.value.titulo)] : null));

// Estado del flujo según la API. La visación por etapas define la acción principal.
const flowState = computed(() => (emitted.value ? 'emitido' : report.value?.estado || 'borrador'));
const withData = computed(() => sections.value.filter(s => s.ok).length);
// El título del informe usa "N.º" en todos lados (campo, encabezado y documento).
const schema = computed(() => {
  const sc = data.value?.schema;
  if (!sc?.fields) return sc;
  return { ...sc, fields: sc.fields.map(f => (f.name === 'titulo' && typeof f.value === 'string' ? { ...f, value: numeroAbbr(f.value) } : f)) };
});

const STEPS = [
  ['elaboracion', 'Elaboración en obra'],
  ['revision_tecnica', 'Revisión oficina técnica'],
  ['aprobacion_gerencia', 'Aprobación gerencia'],
];

// Primera etapa sin visar: es la acción principal de la pantalla. Emitir se habilita con las 3 visadas.
const nextStage = computed(() => {
  const v = data.value?.visacion;
  if (!v) return null;
  const step = STEPS.find(([key]) => v[key]?.estado !== 'aprobado');
  return step ? { key: step[0], label: step[1] } : null;
});
const visadas = computed(() => {
  const v = data.value?.visacion;
  return v ? STEPS.filter(([key]) => v[key]?.estado === 'aprobado').length : null;
});
const canEmit = computed(() => visadas.value === null || visadas.value === STEPS.length);
const visarPrincipal = computed(() => Boolean(data.value?.editable && !emitted.value && nextStage.value));

async function load() {
  error.value = '';
  try {
    const [inf, ad] = await Promise.all([
      api.get(base.value),
      api.get(`/obras/${route.params.obraId}/registros/adicionales`).catch(() => null),
    ]);
    data.value = inf;
    adicionales.value = ad?.results || null;
  } catch (e) {
    error.value = e.message || 'No fue posible cargar el informe.';
  }
}

// Descargar PDF: imprime el documento (el navegador ofrece "Guardar como PDF").
async function descargarPdf() {
  if (tab.value !== 'preview') {
    tab.value = 'preview';
    await nextTick();
  }
  printElement(docRef.value?.root, numeroAbbr(report.value?.titulo) || 'Informe semanal');
}

function abrirPdfServidor() {
  window.open(printUrl.value, '_blank', 'noopener');
}

const notaLabels = computed(() => sections.value.map(s => ({ id: s.id, n: s.n, title: s.title })));

watch(() => route.params.pk, load, { immediate: true });

async function save(values) {
  saving.value = true;
  try {
    await api.put(base.value, values);
    toast.success('Informe guardado');
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible guardar el informe.');
    if (e.details?.form) data.value = { ...data.value, schema: e.details.form };
  } finally {
    saving.value = false;
  }
}

async function action(which, values = {}, message = 'Cambios guardados') {
  saving.value = true;
  try {
    if (which === 'delete') {
      await api.del(base.value);
      toast.success('Informe eliminado');
      router.push(obraPath(route.params.obraId, 'informes'));
      return;
    }
    await api.post(base.value, { action: which, ...values });
    toast.success(message);
    await load();
    if (which === 'emit') {
      registrarEvento(`${numeroAbbr(report.value?.titulo) || 'Informe'} emitido`, { detalle: data.value?.obra?.nombre || '', to: route.fullPath, dominio: 'avance' });
      tab.value = 'preview';
    }
  } catch (e) {
    toast.error(e.message || 'No fue posible completar la acción.');
  } finally {
    saving.value = false;
    confirm.value = '';
  }
}

const savePhoto = r => action('photo', { foto: r.photo.id, incluir: r.included, seccion: r.section, orden: r.order || 0 }, 'Fotografía guardada');

// Sección del documento a la que se saltó desde el índice (se marca en el índice).
const currentSection = ref('');
async function goTo(id) {
  currentSection.value = id;
  tab.value = 'preview';
  await nextTick();
  document.getElementById(`doc-${id}`)?.scrollIntoView({ block: 'start', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader :title="numeroAbbr(report?.titulo) || 'Informe semanal'" :meta="report ? `Corte al ${fecha(report.fecha_corte)}` : ''">
      <template v-if="report" #status>
        <StatusPill :status="flowState" />
      </template>
      <template #actions>
        <Button as-child variant="ghost">
          <RouterLink :to="obraPath(route.params.obraId, 'informes')">
            <ArrowLeft aria-hidden="true" />
            Informes
          </RouterLink>
        </Button>
        <Button variant="outline" :disabled="!data" @click="descargarPdf">
          <Printer aria-hidden="true" />
          Descargar PDF
        </Button>
        <Button
          v-if="visarPrincipal"
          :disabled="saving"
          @click="action('visar', { etapa: nextStage.key, estado: 'aprobado' }, 'Etapa visada')"
        >
          <Check aria-hidden="true" />
          Visar etapa
        </Button>
        <Button
          v-if="editable"
          :variant="canEmit ? 'default' : 'outline'"
          :disabled="saving || !canEmit"
          :aria-describedby="canEmit ? undefined : 'emitir-ayuda'"
          @click="confirm = 'emit'"
        >
          <Send aria-hidden="true" />
          Emitir
        </Button>
        <Button v-else-if="emitted && data?.editable" variant="outline" :disabled="saving" @click="action('reopen', {}, 'Informe reabierto en borrador')">
          Reabrir
        </Button>
        <DetailMenu
          v-if="report"
          :label="numeroAbbr(report.titulo) || 'Informe'"
          :archive-key="`informe:${route.params.obraId}:${route.params.pk}`"
          :export-data="() => ({ informe: report, secciones: sections.map(s => ({ titulo: s.title, cifras: s.items, comentario: s.nota })) })"
          :export-name="`informe-${route.params.pk}`"
          :print="descargarPdf"
          :extra="[{ label: 'PDF del servidor', icon: ExternalLink, action: abrirPdfServidor }]"
        />
      </template>
    </PageHeader>

    <ErrorState v-if="error && data" :message="error" @retry="load" />
    <TocalLoader v-else-if="!data" variante="pantalla" texto="Cargando informe semanal" texto-error="No se pudo cargar el informe semanal" :error="error" volver @reintentar="load" />

    <div v-if="data" class="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)]">
      <aside class="flex flex-col gap-6 lg:sticky lg:top-16 lg:self-start">
        <nav aria-labelledby="indice-title" class="flex flex-col gap-2">
          <div class="dom-avance flex items-center gap-3">
            <ProgressRing :value="withData" :max="sections.length || 1" :size="40" :stroke="5" :show-value="false" label="Secciones con datos" />
            <div class="flex flex-col">
              <h2 id="indice-title" class="text-sm font-semibold text-fg">Secciones</h2>
              <span class="text-xs tabular-nums text-muted-fg">{{ withData }}/{{ sections.length }} con datos</span>
            </div>
          </div>
          <!-- Progreso de 7 segmentos: uno por sección, lleno si tiene datos. -->
          <ol class="flex gap-0.5" aria-hidden="true">
            <li v-for="s in sections" :key="s.id" :class="['h-1.5 flex-1 rounded-xs', s.ok ? 'bg-[var(--d-avance)]' : 'bg-muted']" :title="`${s.n}. ${s.title}: ${s.ok ? 'con datos' : 'sin datos'}`" />
          </ol>
          <ol class="flex flex-col">
            <li v-for="s in sections" :key="s.id">
              <button
                type="button"
                :aria-current="tab === 'preview' && currentSection === s.id ? 'location' : undefined"
                :class="['flex h-9 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-fg transition-colors duration-100 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring', tab === 'preview' && currentSection === s.id ? 'bg-surface-2 font-medium' : '']"
                @click="goTo(s.id)"
              >
                <span class="w-4 font-mono text-xs tabular-nums text-muted-fg">{{ s.n }}</span>
                <span class="min-w-0 flex-1 truncate">{{ s.title }}</span>
                <span :class="['size-2 shrink-0 rounded-full', s.ok ? 'bg-[var(--d-avance)]' : 'border border-border-strong']" aria-hidden="true" />
                <span class="sr-only">{{ s.ok ? 'Con datos' : 'Sin datos' }}</span>
              </button>
            </li>
          </ol>
        </nav>

        <section v-if="data.visacion" aria-labelledby="visacion-title" class="flex flex-col gap-2 border-t border-border pt-4">
          <h2 id="visacion-title" class="text-sm font-semibold text-fg">
            Visación <span class="font-normal text-muted-fg">· {{ visadas }} de 3</span>
          </h2>
          <p v-if="editable && !canEmit" id="emitir-ayuda" class="text-xs text-muted-fg">El informe se emite con las 3 etapas visadas.</p>
          <ol class="flex flex-col gap-2">
            <li v-for="[key, label] in STEPS" :key="key" class="flex flex-col gap-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-sm text-fg">{{ label }}</span>
                <StatusPill :tone="data.visacion[key]?.estado === 'aprobado' ? 'ok' : 'warn'" :label="data.visacion[key]?.estado === 'aprobado' ? 'Visado' : 'Pendiente'" />
              </div>
              <span class="text-xs text-muted-fg">
                {{ data.visacion[key]?.responsable || '—' }}<template v-if="data.visacion[key]?.fecha"> · {{ fecha(data.visacion[key].fecha) }}</template>
              </span>
              <span v-if="visarPrincipal && nextStage?.key === key" class="text-xs text-fg-2">Etapa en curso</span>
            </li>
          </ol>
        </section>

        <Button v-if="data.editable" variant="ghost" size="sm" class="w-fit text-bad hover:text-bad" :disabled="saving" @click="confirm = 'delete'">
          Eliminar informe
        </Button>
      </aside>

      <Tabs v-model="tab" class="min-w-0">
        <TabsList>
          <TabsTrigger value="contenido">Contenido</TabsTrigger>
          <TabsTrigger value="preview">Documento</TabsTrigger>
        </TabsList>

        <TabsContent value="contenido" class="mt-4 flex flex-col gap-8">
          <section aria-labelledby="contenido-title" class="flex flex-col gap-3">
            <h2 id="contenido-title" class="text-base font-semibold text-fg">Texto del informe</h2>
            <EditorForm
              form-id="informe-form"
              :schema="schema"
              :disabled="!editable"
              :saving="saving"
              :submit-variant="visarPrincipal ? 'outline' : 'default'"
              @submit="save"
            />
          </section>
          <section aria-labelledby="notas-title" class="flex flex-col gap-3">
            <div class="flex flex-col gap-1">
              <h2 id="notas-title" class="text-base font-semibold text-fg">Comentario por sección</h2>
              <p class="text-sm text-muted-fg">Lo que escribas aquí aparece bajo cada sección del documento. Se guarda al escribir.</p>
            </div>
            <div class="grid gap-3 md:grid-cols-2">
              <div v-for="s in notaLabels" :key="s.id" class="grid gap-1.5">
                <label :for="`nota-${s.id}`" class="text-sm font-medium text-fg">{{ s.n }}. {{ s.title }}</label>
                <Textarea :id="`nota-${s.id}`" v-model="notas[s.id]" rows="2" :disabled="!editable" :placeholder="`Comentario sobre ${s.title}`" />
              </div>
            </div>
          </section>
          <ReportPhotos
            :rows="data.batch?.all || []"
            :editable="editable"
            :saving="saving"
            @save="savePhoto"
            @reset="action('reset_photos', {}, 'Selección restablecida')"
          />
        </TabsContent>

        <TabsContent value="preview" class="mt-4 flex flex-col gap-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="text-sm text-muted-fg">Así queda el informe impreso o en PDF.</p>
            <Button variant="outline" size="sm" @click="descargarPdf">
              <Printer aria-hidden="true" />
              Descargar PDF
            </Button>
          </div>
          <div class="overflow-x-auto rounded-lg bg-surface-2 p-4">
            <ReportDocument ref="docRef" :data="data" :sections="sections" :steps="STEPS" />
          </div>
        </TabsContent>
      </Tabs>
    </div>

    <Dialog :open="Boolean(confirm)" @update:open="v => { if (!v) confirm = ''; }">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{{ confirm === 'delete' ? 'Eliminar informe' : 'Emitir informe' }}</DialogTitle>
          <DialogDescription>
            <template v-if="confirm === 'delete'">El informe y su selección de fotos se eliminan. Esta acción no se puede deshacer.</template>
            <template v-else>Se genera el PDF y el informe queda cerrado para edición. {{ withData }} de {{ sections.length }} secciones tienen datos.</template>
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" @click="confirm = ''">Cancelar</Button>
          <Button
            :variant="confirm === 'delete' ? 'destructive' : 'default'"
            :disabled="saving"
            @click="confirm === 'delete' ? action('delete') : action('emit', {}, 'Informe emitido')"
          >
            {{ confirm === 'delete' ? 'Eliminar' : 'Emitir' }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
