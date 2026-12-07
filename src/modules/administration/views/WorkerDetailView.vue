<script setup>
// Ficha del trabajador con pestañas General, Documentos, Capacitaciones, EPP, Ciclo laboral e Historial.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import ErrorState from '@/components/app/ErrorState.vue';
import NoAccess from '@/components/app/NoAccess.vue';
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, FileText } from '@lucide/vue';
import LaborDocumentDialog from '../components/LaborDocumentDialog.vue';
import DetailMenu from '@/components/app/DetailMenu.vue';
import { ingresoDe } from '@/maquetas/flujos';
import { usePageTitle } from '@/lib/pageTitle';
import { fecha, daysFrom } from '@/lib/format';
import { state } from '../../../lib/state';
import { authorizationApi } from '../services/authorizationApi';
import { workforceApi } from '../services/workforceApi';
import { worksApi } from '../services/worksApi';
import { documentsApi } from '../services/documentsApi';
import WorkerDocumentsPanel from './WorkerDocumentsPanel.vue';
import PageTabs from '../components/PageTabs.vue';
import WorkerGeneralTab from '../components/WorkerGeneralTab.vue';
import WorkerTrainingTab from '../components/WorkerTrainingTab.vue';
import WorkerEppTab from '../components/WorkerEppTab.vue';
import WorkerLaborCycleTab from '../components/WorkerLaborCycleTab.vue';
import WorkerHistoryTab from '../components/WorkerHistoryTab.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import PersonAvatar from '@/components/app/PersonAvatar.vue';
import { Button } from '@/components/ui/button';
import { rut as fmtRut, rutEnmascarado } from '@/lib/format';

const route = useRoute();
const empresaId = computed(() => state.activeCompanyId);
const trabajadorId = computed(() => String(route.params.trabajadorId || ''));

const record = ref(null);
const assignments = ref([]);
const permissions = ref([]);
const loading = ref(false);
const error = ref('');
const tab = ref('general');

const habilitacion = ref(null);
const trainings = ref([]);
const trainingTypes = ref([]);
const eppDeliveries = ref([]);
const eppCategories = ref([]);
const laborCycle = ref(null);
const cargos = ref([]);
const obras = ref([]);

const has = p => permissions.value.includes(p);
const canRead = computed(() => has('empleados.ver'));
const canReadSensitive = computed(() => has('empleados.ver_sensibles'));
const canManagePrev = computed(() => has('documentos.crear') || has('empleados.editar'));

const nombre = computed(() => (record.value ? [record.value.nombres, record.value.apellido_paterno, record.value.apellido_materno].filter(Boolean).join(' ') : 'Ficha del trabajador'));
const today = () => new Date().toISOString().slice(0, 10);
const actual = computed(() => {
  const vig = assignments.value.filter(a => a.fecha_inicio && a.fecha_inicio <= today() && (!a.fecha_fin || a.fecha_fin >= today()));
  return vig.sort((a, b) => String(b.fecha_inicio).localeCompare(String(a.fecha_inicio)))[0] || null;
});
const meta = computed(() => {
  const parts = [];
  if (record.value?.rut) parts.push(canReadSensitive.value ? fmtRut(record.value.rut) : rutEnmascarado(record.value.rut));
  parts.push(actual.value?.cargo_nombre || record.value?.cargo || 'Sin cargo vigente');
  parts.push(actual.value?.obra_nombre || 'Sin obra vigente');
  return parts;
});
const estado = computed(() => {
  if (record.value?.activo === false) return ['Inactivo', 'muted'];
  const h = habilitacion.value?.estado_habilitacion;
  if (!h) return ['Activo', 'neutral'];
  return h === 'habilitado' ? ['Habilitado', 'ok'] : ['No habilitado', 'bad'];
});

const tabs = computed(() => [
  { value: 'general', label: 'General' },
  { value: 'documentos', label: 'Documentos' },
  { value: 'capacitaciones', label: 'Capacitaciones', count: trainings.value.length },
  { value: 'epp', label: 'EPP', count: eppDeliveries.value.length },
  { value: 'ciclo', label: 'Ciclo laboral' },
  { value: 'historial', label: 'Historial' },
]);

let sequence = 0;

async function loadPrevention(company, worker, contratoId = null) {
  const [hab, trs, tTypes, epps, eCats, cycle] = await Promise.all([
    documentsApi.preventiveQualification(company, worker).catch(() => null),
    documentsApi.workerTrainings(company, worker).catch(() => []),
    documentsApi.trainingTypes(company).catch(() => []),
    documentsApi.workerEpp(company, worker).catch(() => []),
    documentsApi.eppCategories(company).catch(() => []),
    documentsApi.workerLaborCycle(company, worker, contratoId ? { contrato_id: contratoId } : {}).catch(() => null),
  ]);
  if (company !== empresaId.value || worker !== trabajadorId.value) return;
  habilitacion.value = hab;
  trainings.value = trs;
  trainingTypes.value = tTypes;
  eppDeliveries.value = epps;
  eppCategories.value = eCats;
  laborCycle.value = cycle;
}

async function loadCatalogs(company) {
  const [c, o] = await Promise.all([
    workforceApi.cargos(company).catch(() => []),
    worksApi.list().catch(() => ({ results: [] })),
  ]);
  cargos.value = Array.isArray(c) ? c : [];
  obras.value = Array.isArray(o?.results) ? o.results : Array.isArray(o) ? o : [];
}

async function load() {
  const current = ++sequence;
  record.value = null;
  assignments.value = [];
  permissions.value = [];
  laborCycle.value = null;
  habilitacion.value = null;
  error.value = '';
  if (!empresaId.value || !trabajadorId.value) return;
  loading.value = true;
  const company = empresaId.value;
  const worker = trabajadorId.value;
  try {
    const access = await authorizationApi.myPermissions(company);
    if (current !== sequence) return;
    permissions.value = Array.isArray(access.permissions) ? access.permissions : [];
    if (!canRead.value) return;
    const response = await workforceApi.detalleTrabajador(company, worker);
    if (current !== sequence) return;
    record.value = response.record || null;
    assignments.value = Array.isArray(response.asignaciones) ? response.asignaciones : [];
    if (!record.value) error.value = 'No se encontró la ficha solicitada.';
    else await Promise.all([loadPrevention(company, worker), loadCatalogs(company)]);
  } catch (e) {
    if (current === sequence) error.value = e?.message || 'No fue posible cargar la ficha del trabajador.';
  } finally {
    if (current === sequence) loading.value = false;
  }
}
watch(() => [empresaId.value, trabajadorId.value], load, { immediate: true });
onBeforeUnmount(() => { sequence++; });

const reloadPrevention = (contratoId = null) => loadPrevention(empresaId.value, trabajadorId.value, contratoId);

usePageTitle(() => (record.value ? [nombre.value, 'Trabajadores'] : null));
const rutVisible = computed(() => (canReadSensitive.value && record.value?.rut ? fmtRut(record.value.rut) : ''));
const fichaOpen = ref(false);
// Documentos entregados en el alta por pasos, con su vencimiento.
const ingreso = computed(() => ingresoDe(trabajadorId.value));
const venceTone = d => {
  const n = daysFrom(d);
  return n === null ? 'text-muted-fg' : n < 0 ? 'text-bad' : n <= 30 ? 'text-warn' : 'text-fg-2';
};
// Exportar: la ficha base sin el RUT si no hay permiso de datos sensibles.
const exportFicha = () => {
  const { rut, ...rest } = record.value || {};
  return { ...rest, ...(canReadSensitive.value ? { rut } : {}), asignaciones: assignments.value };
};
</script>

<template>
  <div class="flex flex-col gap-6">
    <div>
      <Button as-child variant="ghost" size="sm" class="-ml-2">
        <RouterLink to="/administracion/trabajadores">
          <ArrowLeft aria-hidden="true" />
          Trabajadores
        </RouterLink>
      </Button>
    </div>

    <NoAccess
      v-if="!loading && permissions.length && !canRead"
      what="las fichas de trabajadores de esta empresa"
      permission="empleados.ver"
      permission-label="Ver trabajadores"
      class="rounded-lg border border-border bg-card"
    />
    <TocalLoader v-else-if="!record && (loading || error)" variante="pantalla" texto="Cargando ficha del trabajador" texto-error="No se pudo cargar la ficha del trabajador" :error="error" volver @reintentar="load" />
    <ErrorState v-else-if="error" :message="error" @retry="load" />

    <template v-if="record">
      <PageHeader :title="nombre" domain="personas">
        <template #leading>
          <PersonAvatar :name="nombre" :cargo="actual?.cargo_nombre || record.cargo || ''" :size="40" />
        </template>
        <template #status>
          <StatusPill :label="estado[0]" :tone="estado[1]" />
        </template>
        <template #meta>
          <span class="flex flex-wrap gap-x-2 gap-y-1">
            <template v-for="(part, i) in meta" :key="i">
              <span v-if="i" aria-hidden="true">·</span>
              <span :class="i === 0 && record.rut ? 'font-mono tabular-nums text-fg-2' : ''" :title="i === 0 && record.rut && !canReadSensitive ? 'RUT enmascarado: requiere el permiso Ver datos sensibles' : undefined">{{ part }}</span>
            </template>
          </span>
        </template>
        <template #actions>
          <Button variant="outline" :disabled="!laborCycle?.contrato" @click="fichaOpen = true">
            <FileText aria-hidden="true" />
            Ficha de ingreso
          </Button>
          <DetailMenu
            :label="nombre"
            :export-data="exportFicha"
            :export-name="`ficha-${trabajadorId}`"
            :print="() => (fichaOpen = true)"
          />
        </template>
        <template #tabs>
          <PageTabs v-model="tab" :tabs="tabs" query label="Secciones de la ficha" id-prefix="ficha" />
        </template>
      </PageHeader>

      <section v-if="ingreso" class="dom-personas flex flex-col gap-2 rounded-lg border border-border bg-card p-4" aria-labelledby="ingreso-title" data-testid="ingreso-docs">
        <h2 id="ingreso-title" class="text-sm font-semibold text-fg">
          Ingreso del {{ fecha(ingreso.fecha) }}<template v-if="ingreso.cargo"> · {{ ingreso.cargo }}</template><template v-if="ingreso.obra"> · {{ ingreso.obra }}</template>
        </h2>
        <ul v-if="ingreso.documentos?.length" class="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
          <li v-for="d in ingreso.documentos" :key="d.tipo" class="flex items-center justify-between gap-2">
            <span class="text-fg">{{ d.tipo }}</span>
            <span class="font-mono text-xs tabular-nums" :class="d.vence ? venceTone(d.vence) : 'text-muted-fg'">{{ d.vence ? `Vence ${fecha(d.vence)}` : 'No vence' }}</span>
          </li>
        </ul>
        <p v-else class="text-sm text-muted-fg">No entregó documentos en el alta. Súbelos en la pestaña Documentos.</p>
      </section>

      <LaborDocumentDialog v-model:open="fichaOpen" kind="ficha" :contrato="laborCycle?.contrato" :worker-name="nombre" :rut="rutVisible" />

      <div :id="`ficha-${tab}-panel`" role="tabpanel" :aria-labelledby="`ficha-${tab}`" class="min-w-0">
        <WorkerGeneralTab
          v-if="tab === 'general'"
          :record="record"
          :assignments="assignments"
          :habilitacion="habilitacion"
          :empresa-id="empresaId"
          :trabajador-id="trabajadorId"
          :can-read-sensitive="canReadSensitive"
        />
        <WorkerDocumentsPanel
          v-else-if="tab === 'documentos'"
          :empresa-id="empresaId"
          :trabajador-id="trabajadorId"
          :assignments="assignments"
          :permissions="permissions"
        />
        <WorkerTrainingTab
          v-else-if="tab === 'capacitaciones'"
          :trainings="trainings"
          :types="trainingTypes"
          :assignments="assignments"
          :empresa-id="empresaId"
          :trabajador-id="trabajadorId"
          :can-manage="canManagePrev"
          @changed="reloadPrevention()"
        />
        <WorkerEppTab
          v-else-if="tab === 'epp'"
          :deliveries="eppDeliveries"
          :categories="eppCategories"
          :contrato="laborCycle?.contrato || null"
          :worker-name="nombre"
          :empresa-id="empresaId"
          :trabajador-id="trabajadorId"
          :can-manage="canManagePrev"
          @changed="reloadPrevention()"
        />
        <WorkerLaborCycleTab
          v-else-if="tab === 'ciclo'"
          v-model:cycle="laborCycle"
          :empresa-id="empresaId"
          :trabajador-id="trabajadorId"
          :worker-name="nombre"
          :worker-rut="rutVisible"
          :cargos="cargos"
          :obras="obras"
          :can-manage="canManagePrev"
          @reload="reloadPrevention"
        />
        <WorkerHistoryTab
          v-else
          :empresa-id="empresaId"
          :trabajador-id="trabajadorId"
          :worker-name="nombre"
        />
      </div>
    </template>
  </div>
</template>
