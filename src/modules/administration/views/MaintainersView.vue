<script setup>
// Ajustes: tipos documentales, requisitos por cargo, capacitaciones, EPP y alertas de vencimiento.
import { SlidersHorizontal } from '@lucide/vue';
import { computed, ref, watch } from 'vue';
import { DOMAINS } from '@/lib/palette';
import { toast } from 'vue-sonner';
import { state, can } from '../../../lib/state';
import { documentsApi } from '../services/documentsApi';
import { workforceApi } from '../services/workforceApi';
import { worksApi } from '../services/worksApi';
import RequirementsMaintainer from './RequirementsMaintainer.vue';
import PageTabs from '../components/PageTabs.vue';
import SettingsDocTypesTab from '../components/SettingsDocTypesTab.vue';
import SettingsTrainingTab from '../components/SettingsTrainingTab.vue';
import SettingsEppTab from '../components/SettingsEppTab.vue';
import SettingsAlertsTab from '../components/SettingsAlertsTab.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import { providePageActions } from '@/components/app/pageActions';
import EmptyState from '@/components/app/EmptyState.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import StackedBar from '@/components/app/StackedBar.vue';
import { Button } from '@/components/ui/button';

const companyId = computed(() => state.activeCompanyId);
// La acción primaria de la pestaña activa se dibuja en la cabecera.
const actionsId = providePageActions('aj-acciones');
const canCreate = computed(() => can('tipos_documentales.crear') || can('documentos.crear'));
const canEdit = computed(() => can('tipos_documentales.editar') || can('documentos.editar'));
const canConfigureAlerts = computed(() => can('alertas.configurar') || can('tipos_documentales.editar'));
const canViewAlerts = computed(() => can('alertas.ver') || can('documentos.ver'));

const tab = ref('tipos');
// Tipos documentales según a quién se piden (trabajador, empresa o equipo).
const CATEGORIAS = [
  { key: 'trabajador', label: 'Trabajador', domain: 'personas' },
  { key: 'empresa', label: 'Empresa', domain: 'finanzas' },
  { key: 'equipo', label: 'Equipo', domain: 'prevencion' },
];
const aplicaA = t => String(t.entidad || t.categoria || '').toLowerCase();
const categoriaSegments = computed(() => {
  const list = (types.value || []).filter(t => t.activo !== false);
  const segs = CATEGORIAS.map(c => ({ value: c.key, label: c.label, count: list.filter(t => aplicaA(t) === c.key).length, color: `var(${DOMAINS[c.domain].token})` }));
  const otros = list.filter(t => !CATEGORIAS.some(c => c.key === aplicaA(t))).length;
  if (otros) segs.push({ value: 'otros', label: 'Otros', count: otros, color: 'var(--border-strong)' });
  return segs;
});
const inactivos = computed(() => (types.value || []).filter(t => t.activo === false).length);

const tabs = computed(() => [
  { value: 'tipos', label: 'Tipos documentales', count: types.value.length },
  { value: 'requisitos', label: 'Requisitos por cargo' },
  { value: 'capacitaciones', label: 'Capacitaciones' },
  { value: 'epp', label: 'EPP' },
  ...(canViewAlerts.value ? [{ value: 'alertas', label: 'Alertas' }] : []),
]);

const loading = ref(false);
const saving = ref(false);
const error = ref('');
const formError = ref('');

const types = ref([]);
const trainingTypes = ref([]);
const trainingReqs = ref([]);
const eppCategories = ref([]);
const cargos = ref([]);
const obras = ref([]);
const alertConfig = ref({});
const alerts = ref([]);
const alertsSummary = ref({});
const loaded = new Set();

const list = r => (Array.isArray(r) ? r : r?.results || []);
let seq = 0;

async function loadTypes() {
  const id = companyId.value;
  const current = ++seq;
  types.value = [];
  error.value = '';
  if (!id) return;
  loading.value = true;
  try {
    const result = await documentsApi.types(id);
    if (current === seq) types.value = result;
  } catch (e) {
    if (current === seq) error.value = e?.message || 'No fue posible cargar los tipos documentales.';
  } finally {
    if (current === seq) loading.value = false;
  }
}

async function loadPrevention() {
  const id = companyId.value;
  if (!id) return;
  loading.value = true;
  try {
    const [tt, tr, epp, c, o] = await Promise.all([
      documentsApi.trainingTypes(id),
      documentsApi.trainingRequirements(id),
      documentsApi.eppCategories(id),
      workforceApi.cargos(id).catch(() => []),
      worksApi.listByCompany(id).catch(() => []),
    ]);
    if (id !== companyId.value) return;
    trainingTypes.value = tt;
    trainingReqs.value = tr;
    eppCategories.value = epp;
    cargos.value = list(c);
    obras.value = list(o);
    loaded.add('prevencion');
  } catch (e) {
    error.value = e?.message || 'No fue posible cargar los catálogos de prevención.';
  } finally {
    loading.value = false;
  }
}

async function loadAlerts(syncNow = false) {
  const id = companyId.value;
  if (!id || !canViewAlerts.value) return;
  loading.value = true;
  try {
    if (syncNow) await documentsApi.syncAlerts(id);
    const [cfg, res] = await Promise.all([documentsApi.alertsConfig(id), documentsApi.alerts(id)]);
    if (id !== companyId.value) return;
    alertConfig.value = cfg || {};
    alerts.value = res?.results || [];
    alertsSummary.value = res?.resumen || {};
    loaded.add('alertas');
    if (syncNow) toast.success('Vencimientos revisados.');
  } catch (e) {
    error.value = e?.message || 'No fue posible cargar las alertas.';
  } finally {
    loading.value = false;
  }
}

function ensureTab(t) {
  if ((t === 'capacitaciones' || t === 'epp') && !loaded.has('prevencion')) loadPrevention();
  if (t === 'alertas' && !loaded.has('alertas')) loadAlerts();
}
watch(tab, t => { error.value = ''; ensureTab(t); });
watch(companyId, () => {
  loaded.clear();
  loadTypes();
  ensureTab(tab.value);
}, { immediate: true });

// Ejecuta un guardado y cierra el Sheet si sale bien.
async function run(work, successText, reload, done) {
  saving.value = true;
  formError.value = '';
  try {
    await work();
    await reload();
    toast.success(successText);
    done?.();
  } catch (e) {
    formError.value = e?.message || 'No fue posible guardar.';
    toast.error(formError.value);
  } finally {
    saving.value = false;
  }
}

function saveType(editingId, f, done) {
  const id = companyId.value;
  const base = { nombre: f.nombre.trim(), descripcion: f.descripcion, requiere_vencimiento: f.requiere_vencimiento, activo: f.activo };
  run(
    () => (editingId
      ? documentsApi.updateType(id, editingId, base)
      : documentsApi.createType(id, { ...base, codigo: f.codigo.trim().toLowerCase(), categoria: f.categoria })),
    editingId ? 'Tipo documental actualizado.' : 'Tipo documental creado.',
    loadTypes,
    done,
  );
}
const toggleType = item => run(() => documentsApi.updateType(companyId.value, item.id, { activo: !item.activo }), item.activo ? 'Tipo desactivado.' : 'Tipo activado.', loadTypes);
const saveTrainingType = (data, done) => run(() => documentsApi.createTrainingType(companyId.value, data), 'Tipo de capacitación creado.', loadPrevention, done);
const saveTrainingReq = (data, done) => run(() => documentsApi.createTrainingRequirement(companyId.value, data), 'Requisito de capacitación creado.', loadPrevention, done);
const saveEpp = (data, done) => run(() => documentsApi.createEppCategory(companyId.value, data), 'Categoría de EPP creada.', loadPrevention, done);

async function saveAlertConfig(data) {
  saving.value = true;
  try {
    alertConfig.value = await documentsApi.updateAlertsConfig(companyId.value, data);
    await loadAlerts(true);
  } catch (e) {
    toast.error(e?.message || 'No fue posible guardar la configuración.');
  } finally {
    saving.value = false;
  }
}
async function markAlert(a) {
  saving.value = true;
  try {
    await documentsApi.markAlert(companyId.value, a.id, !a.leida);
    await loadAlerts();
  } catch (e) {
    toast.error(e?.message || 'No fue posible actualizar la alerta.');
  } finally {
    saving.value = false;
  }
}

async function seed() {
  saving.value = true;
  try {
    const r = await documentsApi.seedTocalCatalogs(companyId.value);
    await loadTypes();
    if (loaded.has('prevencion')) await loadPrevention();
    toast.success(`Catálogos base cargados: ${r.tipos_documentales_creados || 0} tipos documentales, ${r.requisitos_documentales_creados || 0} requisitos, ${r.tipos_capacitacion_creados || 0} capacitaciones y ${r.categorias_epp_creadas || 0} categorías de EPP nuevas.`);
  } catch (e) {
    toast.error(e?.message || 'No fue posible cargar los catálogos base.');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="gerencia" :icon="SlidersHorizontal" :title="$route.meta.title" meta="Catálogos documentales, de capacitación y de EPP, y avisos de vencimiento.">
      <template v-if="companyId" #actions>
        <Button v-if="canCreate" variant="outline" :disabled="saving" @click="seed">Cargar catálogos base</Button>
        <div :id="actionsId" class="contents" />
      </template>
      <template v-if="companyId" #tabs>
        <PageTabs v-model="tab" :tabs="tabs" query label="Secciones de ajustes" id-prefix="aj" />
      </template>
    </PageHeader>

    <EmptyState v-if="!companyId" title="Sin empresa activa" description="Elige una empresa autorizada en el selector superior." />
    <template v-else>
      <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
      <ChartCard
        v-if="tab === 'tipos' && types.length"
        title="Tipos documentales por a quién se piden"
        unit="tipos activos"
        :description="`Misma columna «Aplica a» de la tabla. Trabajador en el color de personas, empresa en el de finanzas y equipo en el de prevención.${inactivos ? ` ${inactivos} inactivos quedan fuera del conteo.` : ''}`"
      >
        <StackedBar thick :segments="categoriaSegments" label="Tipos documentales activos por a quién se piden" />
      </ChartCard>
      <div :id="`aj-${tab}-panel`" role="tabpanel" :aria-labelledby="`aj-${tab}`" class="min-w-0">
        <SettingsDocTypesTab
          v-if="tab === 'tipos'"
          :items="types"
          :loading="loading"
          :saving="saving"
          :can-create="canCreate"
          :can-edit="canEdit"
          :error="formError"
          @save="saveType"
          @toggle="toggleType"
        />
        <RequirementsMaintainer v-else-if="tab === 'requisitos'" :empresa-id="companyId" :can-create="canCreate" :can-edit="canEdit" />
        <SettingsTrainingTab
          v-else-if="tab === 'capacitaciones'"
          :types="trainingTypes"
          :requirements="trainingReqs"
          :cargos="cargos"
          :obras="obras"
          :loading="loading"
          :saving="saving"
          :can-create="canCreate"
          :error="formError"
          @save-type="saveTrainingType"
          @save-requirement="saveTrainingReq"
        />
        <SettingsEppTab
          v-else-if="tab === 'epp'"
          :items="eppCategories"
          :loading="loading"
          :saving="saving"
          :can-create="canCreate"
          :error="formError"
          @save="saveEpp"
        />
        <SettingsAlertsTab
          v-else
          :config="alertConfig"
          :alerts="alerts"
          :summary="alertsSummary"
          :loading="loading"
          :saving="saving"
          :can-configure="canConfigureAlerts"
          @save="saveAlertConfig"
          @sync="loadAlerts(true)"
          @mark="markAlert"
        />
      </div>
    </template>
  </div>
</template>
