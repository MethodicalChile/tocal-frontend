<script setup>
// Empresa y equipos: documentos de la empresa, equipos, inspecciones y subcontratistas.
import { HardHat } from '@lucide/vue';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, ref, watch } from 'vue';
import { state, can } from '../../../lib/state';
import { documentsApi } from '../services/documentsApi';
import { worksApi } from '../services/worksApi';
import PageTabs from '../components/PageTabs.vue';
import CompanyDocsTab from '../components/CompanyDocsTab.vue';
import EquipmentTab from '../components/EquipmentTab.vue';
import ChecklistsTab from '../components/ChecklistsTab.vue';
import SubcontractorsTab from '../components/SubcontractorsTab.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import { providePageActions } from '@/components/app/pageActions';
import EmptyState from '@/components/app/EmptyState.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import StackedBar from '@/components/app/StackedBar.vue';
import { num } from '@/lib/format';

const companyId = computed(() => state.activeCompanyId);
// La acción primaria de la pestaña activa se dibuja en la cabecera.
const actionsId = providePageActions('ee-acciones');
const canCreate = computed(() => can('documentos.crear'));
const canApprove = computed(() => can('documentos.aprobar') || can('documentos.editar'));
const canUpload = computed(() => can('documentos.subir') || can('documentos.crear'));

const tab = ref('empresa');
const loading = ref(false);
const error = ref('');

const obras = ref([]);
const docTypes = ref([]);
const companyDocs = ref([]);
const compliance = ref(null);
const equipment = ref([]);
const checklists = ref([]);
const mps = ref(null);
const loaded = new Set();

const companyTypes = computed(() => docTypes.value.filter(t => (t.categoria === 'empresa' || t.entidad === 'empresa') && t.activo !== false));
const equipmentTypes = computed(() => docTypes.value.filter(t => (t.categoria === 'equipo' || t.entidad === 'equipo') && t.activo !== false));

const tabs = computed(() => [
  { value: 'empresa', label: 'Documentos de empresa', count: companyDocs.value.length },
  { value: 'equipos', label: 'Equipos', count: equipment.value.length },
  { value: 'checklists', label: 'Inspecciones' },
  { value: 'auditoria_mps', label: 'Subcontratistas' },
]);

// Resumen dibujado: documentos de empresa por estado y equipos operativos (habilitados).
const DOC_ESTADOS = [
  { value: 'aprobado', label: 'Aprobados', color: 'var(--ok)', match: e => ['aprobado', 'vigente', 'al_dia'].includes(e) },
  { value: 'revision', label: 'En revisión', color: 'var(--warn)', match: e => ['pendiente', 'en_revision'].includes(e) },
  { value: 'vencido', label: 'Vencidos o rechazados', color: 'var(--bad)', match: e => ['vencido', 'rechazado'].includes(e) },
];
const docSegments = computed(() => {
  const docs = companyDocs.value || [];
  const seg = DOC_ESTADOS.map(e => ({ value: e.value, label: e.label, color: e.color, count: docs.filter(d => e.match(String(d.estado || ''))).length }));
  const otros = docs.length - seg.reduce((a, x) => a + x.count, 0);
  if (otros > 0) seg.push({ value: 'otro', label: 'Otros', color: 'var(--neutral-dot)', count: otros });
  return seg;
});
const docsAprobados = computed(() => docSegments.value[0]?.count || 0);
// En Inspecciones, el resumen cuenta conformes frente a no conformes.
const INSP_ESTADOS = [
  { value: 'conforme', label: 'Conformes', color: 'var(--d-prevencion)' },
  { value: 'no_conforme', label: 'No conformes', color: 'var(--bad)' },
];
const inspSegments = computed(() => {
  const list = checklists.value || [];
  const seg = INSP_ESTADOS.map(e => ({ ...e, count: list.filter(c => String(c.resultado_global || '') === e.value).length }));
  const otros = list.length - seg.reduce((a, x) => a + x.count, 0);
  if (otros > 0) seg.push({ value: 'otro', label: 'Sin resultado', color: 'var(--neutral-dot)', count: otros });
  return seg;
});
const resumenTab = computed(() => (tab.value === 'checklists' ? 'inspecciones' : ['empresa', 'equipos'].includes(tab.value) ? 'documentos' : ''));
const equiposHabilitados = computed(() => equipment.value.filter(e => ['operativo', 'habilitado', 'liberado'].includes(String(e.estado || ''))).length);

async function loadBase() {
  const id = companyId.value;
  error.value = '';
  loaded.clear();
  if (!id) return;
  loading.value = true;
  try {
    const [types, works, docs, comp, eq] = await Promise.all([
      documentsApi.types(id).catch(() => []),
      worksApi.list().catch(() => ({ results: [] })),
      documentsApi.companyDocuments(id),
      documentsApi.companyCompliance(id).catch(() => null),
      documentsApi.equipmentList(id).catch(() => []),
    ]);
    if (id !== companyId.value) return;
    docTypes.value = types;
    obras.value = works.results || [];
    companyDocs.value = docs;
    compliance.value = comp;
    equipment.value = eq;
    await ensureTab(tab.value);
  } catch (e) {
    error.value = e?.message || 'No fue posible cargar la información de la empresa.';
  } finally {
    loading.value = false;
  }
}

async function ensureTab(t, force = false) {
  const id = companyId.value;
  if (!id) return;
  if (t === 'checklists' && (force || !loaded.has(t))) {
    loaded.add(t);
    checklists.value = await documentsApi.checklists(id).catch(() => []);
  }
  if (t === 'auditoria_mps' && (force || !loaded.has(t))) {
    loaded.add(t);
    mps.value = await documentsApi.mpsAuditAndSubcontractors(id).catch(() => null);
  }
}
watch(tab, t => ensureTab(t));
watch(companyId, loadBase, { immediate: true });

async function reloadDocs() {
  const id = companyId.value;
  const [docs, comp] = await Promise.all([documentsApi.companyDocuments(id).catch(() => companyDocs.value), documentsApi.companyCompliance(id).catch(() => compliance.value)]);
  companyDocs.value = docs;
  compliance.value = comp;
}
async function reloadEquipment() {
  equipment.value = await documentsApi.equipmentList(companyId.value).catch(() => equipment.value);
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="prevencion" :icon="HardHat" title="Empresa y equipos" meta="Documentos de la empresa, maquinaria, inspecciones en obra y subcontratistas.">
      <template v-if="companyId" #actions>
        <div :id="actionsId" class="contents" />
      </template>
      <template v-if="companyId" #tabs>
        <PageTabs v-model="tab" :tabs="tabs" query label="Secciones de empresa y equipos" id-prefix="ee" />
      </template>
    </PageHeader>

    <EmptyState v-if="!companyId" title="Sin empresa activa" description="Elige una empresa autorizada en el selector superior." />
    <template v-else>
      <ErrorState v-if="error" :message="error" @retry="loadBase" />
      <section
        v-if="resumenTab === 'inspecciones' && checklists.length"
        aria-label="Resumen de inspecciones"
        class="dom-prevencion flex flex-col gap-2 rounded-lg border border-border bg-card p-4"
      >
        <div class="flex flex-wrap items-baseline gap-x-2">
          <h2 class="text-sm font-semibold text-fg">Inspecciones</h2>
          <span class="text-sm tabular-nums text-muted-fg">{{ num(inspSegments[0].count) }} conformes · {{ num(inspSegments[1].count) }} no conformes de {{ num(checklists.length) }}</span>
        </div>
        <StackedBar :segments="inspSegments" label="Inspecciones por resultado" />
      </section>
      <section
        v-else-if="resumenTab === 'documentos' && (companyDocs.length || equipment.length)"
        aria-label="Resumen de empresa y equipos"
        class="dom-prevencion grid gap-4 rounded-lg border border-border bg-card p-4 md:grid-cols-[1fr_auto] md:items-center md:gap-8"
      >
        <div v-if="companyDocs.length" class="flex min-w-0 flex-col gap-2">
          <div class="flex flex-wrap items-baseline gap-x-2">
            <h2 class="text-sm font-semibold text-fg">Documentos de empresa</h2>
            <span class="text-sm tabular-nums text-muted-fg">{{ num(docsAprobados) }} de {{ num(companyDocs.length) }} aprobados</span>
          </div>
          <StackedBar :segments="docSegments" label="Documentos de empresa por estado" />
        </div>
        <div v-if="equipment.length" class="flex items-center gap-3 md:border-l md:border-border md:pl-8">
          <ProgressRing :value="equiposHabilitados" :max="equipment.length" :size="48" :stroke="5" :show-value="false" color="var(--d-prevencion)" label="Equipos habilitados" />
          <div class="flex flex-col gap-0.5">
            <span class="text-xl font-semibold tabular-nums text-fg">{{ num(equiposHabilitados) }}/{{ num(equipment.length) }}</span>
            <span class="text-xs text-muted-fg">Equipos operativos</span>
          </div>
        </div>
      </section>
      <div :id="`ee-${tab}-panel`" role="tabpanel" :aria-labelledby="`ee-${tab}`" class="min-w-0">
        <CompanyDocsTab
          v-if="tab === 'empresa'"
          :company-id="companyId"
          :docs="companyDocs"
          :compliance="compliance"
          :types="companyTypes"
          :obras="obras"
          :loading="loading"
          :can-create="canCreate"
          :can-upload="canUpload"
          :can-approve="canApprove"
          @changed="reloadDocs"
        />
        <EquipmentTab
          v-else-if="tab === 'equipos'"
          :company-id="companyId"
          :equipment="equipment"
          :types="equipmentTypes"
          :obras="obras"
          :loading="loading"
          :can-create="canCreate"
          :can-upload="canUpload"
          :can-approve="canApprove"
          @changed="reloadEquipment"
        />
        <ChecklistsTab
          v-else-if="tab === 'checklists'"
          :company-id="companyId"
          :checklists="checklists"
          :obras="obras"
          :equipment="equipment"
          :loading="loading"
          :can-create="canCreate"
          @changed="ensureTab('checklists', true)"
        />
        <SubcontractorsTab
          v-else
          :company-id="companyId"
          :data="mps"
          :obras="obras"
          :loading="loading"
          :can-create="canCreate"
          @changed="ensureTab('auditoria_mps', true)"
        />
      </div>
    </template>
  </div>
</template>
