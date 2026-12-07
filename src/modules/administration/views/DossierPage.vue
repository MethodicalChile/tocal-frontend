<script setup>
// Dossier de fiscalización: FUF, índice DS 44, capacitación y citaciones a la mutualidad.
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, h, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { FolderCheck, Printer } from '@lucide/vue';
import { state, can } from '../../../lib/state';
import { documentsApi } from '../services/documentsApi';
import { worksApi } from '../services/worksApi';
import catalogoFallback from '../data/catalogoDs44Oficial.json';
import { entityStatus } from '../components/entityStatus';
import { fmtDate, daysLabel } from '../components/workerFormat';
import { printTable } from '../components/download';
import PageTabs from '../components/PageTabs.vue';
import TrainingPlanGrid from '../components/TrainingPlanGrid.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import DataTable from '@/components/app/DataTable.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import StackedBar from '@/components/app/StackedBar.vue';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { fechaHoy, num, percent } from '@/lib/format';

const companyId = computed(() => state.activeCompanyId);
const canEdit = computed(() => can('documentos.crear'));

const tab = ref('fuf');
const obraId = ref('');
const obras = ref([]);
const dossier = ref(null);
const gantt = ref(null);
const loading = ref(false);
const error = ref('');

const tabs = computed(() => [
  { value: 'fuf', label: 'Puntos FUF', count: chapters.value.length },
  { value: 'indice', label: 'Índice DS 44', count: catalog.value.length },
  { value: 'trazabilidad', label: 'Trazabilidad FUF' },
  { value: 'programa', label: 'Programa de capacitación' },
  { value: 'mutualidad', label: 'Citaciones a mutualidad', count: citations.value.length },
]);

const chapters = computed(() => dossier.value?.capitulos_fuf_ds44 || []);
const apiCatalog = computed(() => dossier.value?.catalogo_ds44_oficial || {});
const catalog = computed(() => (apiCatalog.value.documentos?.length ? apiCatalog.value.documentos : catalogoFallback.documentos || []));
const traceability = computed(() => {
  const list = apiCatalog.value.trazabilidad_fuf?.length ? apiCatalog.value.trazabilidad_fuf : catalogoFallback.fuf || catalogoFallback.trazabilidad_fuf || [];
  return list.map((f, i) => ({ ...f, _key: `${f.item_fuf}-${i}`, documentos: (f.codigos || []).join(', ') }));
});
const programs = computed(() => gantt.value?.programas || []);
const citations = computed(() => gantt.value?.citaciones_mutual || []);

// Cifras del encabezado dibujadas: un anillo por indicador (prevención, verde azulado).
const kpiCards = computed(() => {
  const k = dossier.value?.kpis;
  if (!k) return [];
  const cards = [];
  if (k.porcentaje_cumplimiento_empresa != null) cards.push({ key: 'empresa', label: 'Cumplimiento empresa', value: Number(k.porcentaje_cumplimiento_empresa), max: 100, text: percent(k.porcentaje_cumplimiento_empresa) });
  if (k.porcentaje_cumplimiento_trabajadores != null) cards.push({ key: 'trabajadores', label: 'Cumplimiento trabajadores', value: Number(k.porcentaje_cumplimiento_trabajadores), max: 100, text: percent(k.porcentaje_cumplimiento_trabajadores) });
  if (k.trabajadores_evaluados) cards.push({ key: 'habilitados', label: 'Trabajadores habilitados', value: Number(k.trabajadores_habilitados_prev ?? 0), max: Number(k.trabajadores_evaluados), text: `${num(k.trabajadores_habilitados_prev ?? 0)}/${num(k.trabajadores_evaluados)}` });
  if (k.equipos_activos) cards.push({ key: 'equipos', label: 'Equipos habilitados', value: Number(k.equipos_habilitados ?? 0), max: Number(k.equipos_activos), text: `${num(k.equipos_habilitados ?? 0)}/${num(k.equipos_activos)}` });
  return cards;
});

// Puntos FUF por estado: cumple, con observaciones, no cumple y pendiente.
const FUF_ESTADOS = [
  { value: 'ok', label: 'Cumple', color: 'var(--ok)' },
  { value: 'warn', label: 'Con observaciones', color: 'var(--warn)' },
  { value: 'bad', label: 'No cumple', color: 'var(--bad)' },
  { value: 'otro', label: 'Pendiente', color: 'var(--neutral-dot)' },
];
const fufSegments = computed(() => {
  const toneOf = c => { const t = entityStatus(c.estado)[1]; return ['ok', 'warn', 'bad'].includes(t) ? t : 'otro'; };
  return FUF_ESTADOS.map(e => ({ ...e, count: chapters.value.filter(c => toneOf(c) === e.value).length }));
});

async function load() {
  const id = companyId.value;
  error.value = '';
  if (!id) return;
  loading.value = true;
  try {
    const [d, g] = await Promise.all([
      documentsApi.dossierFufDs44(id, obraId.value || null),
      documentsApi.trainingGanttAndMutual(id).catch(() => null),
    ]);
    if (id !== companyId.value) return;
    dossier.value = d;
    gantt.value = g;
  } catch (e) {
    error.value = e?.message || 'No fue posible cargar el dossier.';
  } finally {
    loading.value = false;
  }
}
watch(companyId, async id => {
  dossier.value = null;
  gantt.value = null;
  obras.value = [];
  if (!id) return;
  obras.value = (await worksApi.list().catch(() => ({ results: [] }))).results || [];
  load();
}, { immediate: true });
watch(obraId, load);

const pill = v => h(StatusPill, { label: entityStatus(v)[0], tone: entityStatus(v)[1] });
const clip = (text, cls = 'max-w-sm') => h('span', { class: `block truncate text-fg-2 ${cls}`, title: text || '' }, text || '—');

const fufColumns = [
  { accessorKey: 'codigo', header: 'Punto', meta: { mono: true, code: true } },
  { accessorKey: 'titulo', header: 'Exigencia', enableHiding: false, cell: ({ row }) => h('span', { class: 'flex flex-col leading-tight' }, [h('span', row.original.titulo), row.original.descripcion ? h('span', { class: 'text-xs text-muted-foreground' }, row.original.descripcion) : null]) },
  { accessorKey: 'norma', header: 'Norma' },
  { accessorKey: 'evidencia', header: 'Evidencia', cell: ({ row }) => clip(row.original.evidencia) },
  { id: 'estado', accessorFn: c => entityStatus(c.estado)[0], header: 'Estado', cell: ({ row }) => pill(row.original.estado) },
];
const fufFilters = computed(() => [{ id: 'estado', label: 'Estado', options: [...new Set(chapters.value.map(c => entityStatus(c.estado)[0]))].map(v => ({ label: v, value: v })) }]);

const indexColumns = [
  { accessorKey: 'codigo', header: 'Código', meta: { mono: true, code: true } },
  { accessorKey: 'nombre', header: 'Documento', enableHiding: false },
  { accessorKey: 'tema', header: 'Tema' },
  { id: 'articulo', accessorFn: d => d.art_ds44 || d.norma || '', header: 'Art. DS 44' },
  { accessorKey: 'item_fuf', header: 'Ítem FUF', meta: { mono: true } },
  { id: 'contenido', accessorFn: d => d.contenido || d.evidencia_requerida || '', header: 'Contenido', cell: ({ getValue }) => clip(getValue()) },
];
const indexFilters = computed(() => [{ id: 'tema', label: 'Tema', options: [...new Set(catalog.value.map(d => d.tema).filter(Boolean))].sort().map(v => ({ label: v, value: v })) }]);

const traceColumns = [
  { accessorKey: 'item_fuf', header: 'Ítem', meta: { mono: true } },
  { accessorKey: 'bloque_fuf', header: 'Bloque' },
  { accessorKey: 'criterio', header: 'Criterio', enableHiding: false },
  { accessorKey: 'art_citados', header: 'Artículos' },
  { accessorKey: 'documentos', header: 'Documentos', meta: { mono: true, code: true }, cell: ({ row }) => clip(row.original.documentos, 'max-w-xs text-xs') },
];

const citationColumns = [
  { accessorKey: 'trabajador_nombre', header: 'Trabajador', enableHiding: false },
  { accessorKey: 'examen_o_documento', header: 'Examen o documento' },
  { accessorKey: 'obra_nombre', header: 'Obra' },
  { accessorKey: 'fecha_vencimiento', header: 'Vence', meta: { mono: true, csv: c => fmtDate(c.fecha_vencimiento) }, cell: ({ row }) => h('span', { class: 'flex flex-col leading-tight' }, [h('span', fmtDate(row.original.fecha_vencimiento)), h('span', { class: 'text-xs text-muted-foreground' }, daysLabel(row.original.dias_restantes))]) },
  { accessorKey: 'organismo_sugerido', header: 'Dónde' },
];

async function toggleMonth(codigo, mes) {
  if (!canEdit.value) return;
  try {
    await documentsApi.toggleTrainingGanttMonth(companyId.value, { codigo, mes });
    gantt.value = await documentsApi.trainingGanttAndMutual(companyId.value);
  } catch (e) {
    toast.error(e?.message || 'No fue posible actualizar el programa.');
  }
}

function printFuf() {
  const obra = obras.value.find(o => String(o.id) === String(obraId.value))?.nombre || 'Todas las obras';
  printTable({
    title: 'Dossier de fiscalización FUF / DS 44',
    subtitle: `${obra} · Emitido el ${fechaHoy()}`,
    columns: ['Punto', 'Exigencia', 'Norma', 'Evidencia', 'Estado'],
    rows: chapters.value.map(c => [c.codigo, c.titulo, c.norma, c.evidencia, entityStatus(c.estado)[0]]),
    landscape: true,
  });
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="prevencion" :icon="FolderCheck" :title="$route.meta.title" meta="Lo que pide el formulario único de fiscalización y dónde está la evidencia.">
      <template v-if="companyId" #actions>
        <Label for="ds-obra" class="sr-only">Obra</Label>
        <NativeSelect id="ds-obra" v-model="obraId" placeholder="Todas las obras" :options="obras.map(o => [o.id, o.nombre])" class="w-56" />
        <Button variant="outline" size="sm" :disabled="!chapters.length" @click="printFuf">
          <Printer aria-hidden="true" />
          Imprimir dossier
        </Button>
      </template>
      <template v-if="companyId" #tabs>
        <PageTabs v-model="tab" :tabs="tabs" query label="Secciones del dossier" id-prefix="ds" />
      </template>
    </PageHeader>

    <EmptyState v-if="!companyId" title="Sin empresa activa" description="Elige una empresa autorizada en el selector superior." />
    <template v-else>
      <ErrorState v-if="error" :message="error" @retry="load" />
      <section v-if="kpiCards.length" aria-label="Resumen del expediente" class="dom-prevencion flex flex-col gap-4">
        <ul class="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <li v-for="k in kpiCards" :key="k.key" class="flex items-center gap-3 rounded-lg border border-border bg-card p-4">
            <ProgressRing :value="k.value" :max="k.max" :size="48" :stroke="5" :show-value="false" color="var(--d-prevencion)" :label="k.label" />
            <div class="flex min-w-0 flex-col gap-0.5">
              <span class="text-xl font-semibold tabular-nums text-fg">{{ k.text }}</span>
              <span class="text-xs text-muted-fg">{{ k.label }}</span>
            </div>
          </li>
        </ul>
        <StackedBar v-if="chapters.length" :segments="fufSegments" label="Puntos FUF por estado" />
      </section>
      <div :id="`ds-${tab}-panel`" role="tabpanel" :aria-labelledby="`ds-${tab}`" class="min-w-0">
        <DataTable
          v-if="tab === 'fuf'"
          :columns="fufColumns"
          :data="chapters"
          :filters="fufFilters"
          :loading="loading"
          loading-text="Cargando expediente DS 44"
          row-key="codigo"
          search-placeholder="Buscar punto o norma"
          export-filename="dossier_fuf"
          caption="Puntos del formulario único de fiscalización"
          empty-title="Sin puntos FUF evaluados"
        />
        <DataTable
          v-else-if="tab === 'indice'"
          :columns="indexColumns"
          :data="catalog"
          :filters="indexFilters"
          row-key="codigo"
          search-placeholder="Buscar documento, código o ítem"
          export-filename="indice_ds44"
          caption="Índice documental DS 44"
          empty-title="Sin documentos en el índice"
        />
        <DataTable
          v-else-if="tab === 'trazabilidad'"
          :columns="traceColumns"
          :data="traceability"
          row-key="_key"
          search-placeholder="Buscar criterio o código"
          export-filename="trazabilidad_fuf"
          caption="Trazabilidad de ítems FUF a documentos"
          empty-title="Sin trazabilidad cargada"
        />
        <template v-else-if="tab === 'programa'">
          <div v-if="programs.length" class="flex flex-col gap-3">
            <p class="text-sm text-muted-foreground">
              <template v-if="gantt?.porcentaje_cumplimiento_gantt != null">Ejecución {{ gantt.anio }}: <span class="font-mono tabular-nums">{{ percent(gantt.porcentaje_cumplimiento_gantt) }}</span>.</template>
              <template v-if="canEdit"> Marca un mes programado cuando la actividad se haya hecho.</template>
            </p>
            <TrainingPlanGrid :programs="programs" :can-edit="canEdit" @toggle="toggleMonth" />
          </div>
          <EmptyState v-else title="Sin programa de capacitación" description="El programa anual aparece cuando prevención lo carga." />
        </template>
        <DataTable
          v-else
          :columns="citationColumns"
          :data="citations"
          :loading="loading"
          loading-text="Cargando citaciones"
          row-key="documento_id"
          search-placeholder="Buscar trabajador"
          export-filename="citaciones_mutualidad"
          caption="Exámenes por vencer que requieren citación"
          empty-title="Sin citaciones pendientes"
          empty-description="Ningún examen vence en los próximos 60 días."
        />
      </div>
    </template>
  </div>
</template>
