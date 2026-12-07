<script setup>
// Trabajadores: lista, asignaciones, cargos, requisitos y reingreso.
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { useRouter } from 'vue-router';
import { guardarIngreso, registrarEvento } from '@/maquetas/flujos';
import { state } from '../../../lib/state';
import { workforceApi } from '../services/workforceApi';
import { authorizationApi } from '../services/authorizationApi';
import { documentsApi } from '../services/documentsApi';
import RequirementsMaintainer from './RequirementsMaintainer.vue';
import PageTabs from '../components/PageTabs.vue';
import WorkforceWorkersTab from '../components/WorkforceWorkersTab.vue';
import WorkforceRehireTab from '../components/WorkforceRehireTab.vue';
import AssignmentsTab from '../components/AssignmentsTab.vue';
import CargosTab from '../components/CargosTab.vue';
import WorkerFormSheet from '../components/WorkerFormSheet.vue';
import WorkforceBulkSheet from '../components/WorkforceBulkSheet.vue';
import WorkforceUserSheet from '../components/WorkforceUserSheet.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import NoAccess from '@/components/app/NoAccess.vue';
import { Ellipsis, Plus, Upload, UserPlus, Users } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { confirmar } from '@/lib/confirm';

const empresaId = computed(() => state.activeCompanyId);
const tab = ref('trabajadores');

const loading = ref(false);
const error = ref('');
const permissions = ref([]);
const globalPermissions = ref([]);
const obraPermissions = ref({});

const workers = ref([]);
const cargos = ref([]);
const members = ref([]);
const roles = ref([]);
const compliance = ref([]);
const accreditation = ref([]);
const expirations = ref([]);
const rehirePool = ref([]);
const rehireLoading = ref(false);
let rehireLoaded = false;

// Con permisos por obra, una acción en una obra exige el permiso global o el de esa obra.
const can = (permission, obraId = null) => {
  if (obraId && Object.keys(obraPermissions.value).length) {
    if (globalPermissions.value.includes(permission)) return true;
    const scoped = obraPermissions.value[String(obraId)];
    return Array.isArray(scoped) && scoped.includes(permission);
  }
  return permissions.value.includes(permission);
};
const canRead = computed(() => can('empleados.ver'));
const router = useRouter();
const canCreate = computed(() => can('empleados.crear'));
const canEdit = computed(() => can('empleados.editar'));
const canDeactivate = computed(() => can('empleados.desactivar'));
const canSensitive = computed(() => can('empleados.ver_sensibles'));
const canManageUsers = computed(() => can('usuarios.administrar') || can('roles.administrar') || can('empleados.crear'));
const obras = computed(() => state.obras || []);

const tabs = computed(() => [
  { value: 'trabajadores', label: 'Trabajadores', count: workers.value.length },
  { value: 'asignaciones', label: 'Asignaciones' },
  { value: 'cargos', label: 'Cargos', count: cargos.value.length },
  { value: 'requisitos', label: 'Requisitos por cargo' },
  { value: 'reingreso', label: 'Bolsa de reingreso' },
]);

const list = r => (Array.isArray(r) ? r : r?.results || []);
let sequence = 0;

async function loadPermissions(company) {
  if (state.permissionsCompanyId === company && state.permissions?.length) {
    permissions.value = state.permissions;
    globalPermissions.value = state.globalPermissions || state.permissions;
    obraPermissions.value = state.obraPermissions || {};
    return;
  }
  const info = await authorizationApi.myPermissions(company);
  permissions.value = info.permissions || [];
  globalPermissions.value = Array.isArray(info.global_permissions) ? info.global_permissions : permissions.value;
  obraPermissions.value = info.obra_permissions && typeof info.obra_permissions === 'object' ? info.obra_permissions : {};
}

async function loadWorkers() {
  workers.value = await workforceApi.trabajadores(empresaId.value);
}

// Indicadores de cumplimiento y contratos: si el backend no los entrega, la tabla muestra "Sin datos".
async function loadIndicators(company) {
  const [dash, accred, weekly] = await Promise.all([
    documentsApi.complianceDashboard(company).catch(() => null),
    documentsApi.clientAccreditation(company).catch(() => null),
    documentsApi.weeklyExpirations(company).catch(() => null),
  ]);
  if (company !== empresaId.value) return;
  compliance.value = list(dash?.trabajadores);
  accreditation.value = list(accred?.trabajadores);
  expirations.value = list(weekly?.vencimientos);
}

async function reload() {
  const current = ++sequence;
  const company = empresaId.value;
  error.value = '';
  workers.value = [];
  cargos.value = [];
  compliance.value = [];
  accreditation.value = [];
  expirations.value = [];
  rehirePool.value = [];
  rehireLoaded = false;
  if (!company) return;
  loading.value = true;
  try {
    await loadPermissions(company);
    if (current !== sequence || !canRead.value) return;
    const [w, c, m, r] = await Promise.all([
      workforceApi.trabajadores(company),
      workforceApi.cargos(company),
      authorizationApi.members(company).catch(() => ({ results: [] })),
      authorizationApi.roles(company).catch(() => ({ results: [] })),
    ]);
    if (current !== sequence) return;
    workers.value = w;
    cargos.value = c;
    members.value = list(m);
    roles.value = list(r);
    loadIndicators(company);
    if (tab.value === 'reingreso') loadRehire();
  } catch (e) {
    if (current === sequence) error.value = e?.message || 'No fue posible cargar los trabajadores.';
  } finally {
    if (current === sequence) loading.value = false;
  }
}
watch(empresaId, reload, { immediate: true });

async function loadRehire() {
  if (rehireLoaded || !empresaId.value) return;
  rehireLoaded = true;
  rehireLoading.value = true;
  try {
    const res = await documentsApi.trainingGanttAndMutual(empresaId.value);
    rehirePool.value = list(res?.bolsa_historica_desvinculados);
  } catch {
    rehirePool.value = [];
  } finally {
    rehireLoading.value = false;
  }
}
watch(tab, t => { if (t === 'reingreso') loadRehire(); });

// Ficha (crear, editar, recontratar)
const formOpen = ref(false);
const editing = ref(null);
const prefill = ref(null);
const saving = ref(false);
const formError = ref('');

function openForm(worker = null, seed = null) {
  editing.value = worker;
  prefill.value = seed;
  formError.value = '';
  formOpen.value = true;
}
// ⌘K "Nuevo trabajador".
if (router.currentRoute.value.query.nuevo && canCreate.value) {
  router.replace({ query: { ...router.currentRoute.value.query, nuevo: undefined } });
  openForm();
}
function rehire(person) {
  openForm(null, { nombres: person.nombres, apellido_paterno: person.apellido_paterno, apellido_materno: person.apellido_materno, rut: person.rut });
}

async function saveWorker(data, ingreso = null) {
  saving.value = true;
  formError.value = '';
  try {
    if (editing.value) {
      await workforceApi.updateTrabajador(empresaId.value, editing.value.id, data);
      formOpen.value = false;
      toast.success('Trabajador actualizado.');
    } else {
      const res = await workforceApi.createTrabajador(empresaId.value, data);
      const id = res?.id ?? res?.record?.id;
      const nombre = [data.nombres, data.apellido_paterno].filter(Boolean).join(' ');
      if (id != null && ingreso) guardarIngreso(id, ingreso);
      registrarEvento(`Ingreso de ${nombre} registrado`, { detalle: [ingreso?.cargo, ingreso?.obra].filter(Boolean).join(' · '), to: id != null ? `/administracion/trabajadores/${id}` : '', dominio: 'personas' });
      formOpen.value = false;
      toast.success('Trabajador registrado.', {
        description: ingreso?.documentos?.length ? `${ingreso.documentos.length} documentos de ingreso con su vencimiento.` : 'Completa sus documentos desde la ficha.',
        action: id != null ? { label: 'Ver ficha', onClick: () => router.push(`/administracion/trabajadores/${id}`) } : undefined,
      });
    }
    await loadWorkers();
  } catch (e) {
    formError.value = e?.message || 'No fue posible guardar la ficha.';
  } finally {
    saving.value = false;
  }
}

// Carga masiva
const bulkOpen = ref(false);
const bulkError = ref('');
async function saveBulk(payload) {
  saving.value = true;
  bulkError.value = '';
  try {
    const res = await workforceApi.bulkCreateTrabajadores(empresaId.value, payload);
    bulkOpen.value = false;
    await loadWorkers();
    const omitted = res.errores?.length ? ` Se omitieron ${res.errores.length} líneas.` : '';
    toast.success(`Carga lista: ${res.creados || 0} nuevos, ${res.actualizados || 0} actualizados y ${res.asignaciones_creadas || 0} asignados a obra.${omitted}`);
  } catch (e) {
    bulkError.value = e?.message || 'No fue posible cargar la nómina.';
  } finally {
    saving.value = false;
  }
}

// Cuenta web
const userOpen = ref(false);
const userError = ref('');
async function saveUser(payload) {
  saving.value = true;
  userError.value = '';
  try {
    await authorizationApi.createUser(empresaId.value, payload);
    userOpen.value = false;
    const [w, m] = await Promise.all([
      workforceApi.trabajadores(empresaId.value),
      authorizationApi.members(empresaId.value).catch(() => ({ results: [] })),
    ]);
    workers.value = w;
    members.value = list(m);
    toast.success(`Cuenta creada para ${payload.email}.`);
  } catch (e) {
    userError.value = e?.message || 'No fue posible crear la cuenta.';
  } finally {
    saving.value = false;
  }
}

// Desactivar y reactivar en lote: la ficha y su historial se conservan.
async function changeMany(list, done, activate) {
  if (activate ? !canEdit.value : !canDeactivate.value) return;
  const verb = activate ? 'Reactivar' : 'Desactivar';
  if (!activate && !(await confirmar({ titulo: `${verb} ${list.length} trabajador${list.length === 1 ? '' : 'es'}`, descripcion: 'Sus fichas y su historial se conservan. Se pueden reactivar después.', accion: verb }))) return;
  const results = await Promise.allSettled(list.map(w => (activate
    ? workforceApi.updateTrabajador(empresaId.value, w.id, { activo: true })
    : workforceApi.deactivateTrabajador(empresaId.value, w.id))));
  const failed = results.filter(r => r.status === 'rejected').length;
  if (failed) toast.error(`No se pudo ${verb.toLowerCase()} a ${failed} de ${list.length}.`);
  else toast.success(`${list.length} trabajador${list.length === 1 ? '' : 'es'} ${activate ? 'reactivado' : 'desactivado'}${list.length === 1 ? '' : 's'}.`);
  done?.();
  await loadWorkers();
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader :title="$route.meta.title" domain="personas" :icon="Users" meta="Fichas, asignaciones por obra, cargos y requisitos documentales de la empresa.">
      <template v-if="empresaId && canRead && tab === 'trabajadores' && (canCreate || canManageUsers)" #actions>
        <DropdownMenu>
          <DropdownMenuTrigger as-child>
            <Button variant="outline" size="icon" aria-label="Más acciones de trabajadores">
              <Ellipsis aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-52">
            <DropdownMenuItem v-if="canCreate" @select="bulkError = ''; bulkOpen = true">
              <Upload aria-hidden="true" />
              Carga masiva
            </DropdownMenuItem>
            <DropdownMenuItem v-if="canManageUsers" @select="userError = ''; userOpen = true">
              <UserPlus aria-hidden="true" />
              Crear cuenta web
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button v-if="canCreate" @click="openForm()">
          <Plus aria-hidden="true" />
          Registrar trabajador
        </Button>
      </template>
      <template v-if="empresaId && canRead" #tabs>
        <PageTabs v-model="tab" :tabs="tabs" query label="Secciones de trabajadores" id-prefix="rrhh" />
      </template>
    </PageHeader>

    <EmptyState v-if="!empresaId" brand title="Sin empresa activa" description="Elige una empresa autorizada en el selector superior." />
    <p v-else-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
    <NoAccess v-else-if="!loading && !canRead" what="los trabajadores de esta empresa" permission="empleados.ver" permission-label="Ver trabajadores" />

    <div v-else :id="`rrhh-${tab}-panel`" role="tabpanel" :aria-labelledby="`rrhh-${tab}`" class="min-w-0">
      <WorkforceWorkersTab
        v-if="tab === 'trabajadores'"
        :workers="workers"
        :compliance="compliance"
        :accreditation="accreditation"
        :expirations="expirations"
        :loading="loading"
        :can-create="canCreate"
        :can-edit="canEdit"
        :can-deactivate="canDeactivate"
        :can-sensitive="canSensitive"
        :can-manage-users="canManageUsers"
        @create="openForm()"
        @edit="w => openForm(w)"
        @bulk="bulkError = ''; bulkOpen = true"
        @user="userError = ''; userOpen = true"
        @deactivate-many="(list, done) => changeMany(list, done, false)"
        @reactivate-many="(list, done) => changeMany(list, done, true)"
      />
      <AssignmentsTab
        v-else-if="tab === 'asignaciones'"
        :empresa-id="empresaId"
        :obras="obras"
        :workers="workers"
        :cargos="cargos"
        :can-edit-for="obraId => can('empleados.editar', obraId)"
      />
      <CargosTab
        v-else-if="tab === 'cargos'"
        v-model:cargos="cargos"
        :empresa-id="empresaId"
        :can-create="canCreate"
        :can-edit="canEdit"
      />
      <RequirementsMaintainer
        v-else-if="tab === 'requisitos'"
        :empresa-id="empresaId"
        :can-create="canCreate"
        :can-edit="canEdit"
      />
      <WorkforceRehireTab
        v-else
        :people="rehirePool"
        :loading="rehireLoading"
        :can-create="canCreate"
        :can-sensitive="canSensitive"
        @rehire="rehire"
      />
    </div>

    <WorkerFormSheet
      v-model:open="formOpen"
      :worker="editing"
      :prefill="prefill"
      :members="members"
      :obras="obras"
      :cargos="cargos"
      :can-sensitive="canSensitive"
      :saving="saving"
      :error="formError"
      @submit="saveWorker"
    />
    <WorkforceBulkSheet v-model:open="bulkOpen" :obras="obras" :cargos="cargos" :saving="saving" :error="bulkError" @submit="saveBulk" />
    <WorkforceUserSheet v-model:open="userOpen" :roles="roles" :obras="obras" :can-sensitive="canSensitive" :saving="saving" :error="userError" @submit="saveUser" />
  </div>
</template>
