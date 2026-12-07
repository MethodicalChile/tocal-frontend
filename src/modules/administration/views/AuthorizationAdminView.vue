<script setup>
// Accesos: roles y matriz de permisos, usuarios, asignaciones de rol, empresa y auditoría.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { computed, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { Download, KeyRound, Printer } from '@lucide/vue';
import { state, refreshSession, selectCompany } from '../../../lib/state';
import { authorizationApi as auth } from '../services/authorizationApi';
import { downloadCsv, printTable, today } from '../components/download';
import PageTabs from '../components/PageTabs.vue';
import AccessRolesPanel from '../components/AccessRolesPanel.vue';
import AccessMembersPanel from '../components/AccessMembersPanel.vue';
import AccessAssignmentsPanel from '../components/AccessAssignmentsPanel.vue';
import AccessCompanyPanel from '../components/AccessCompanyPanel.vue';
import AccessAuditPanel from '../components/AccessAuditPanel.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import { Button } from '@/components/ui/button';
import { confirmar } from '@/lib/confirm';

const companyId = computed(() => state.activeCompanyId);
const obras = computed(() => state.obras || []);
const tab = ref('roles');

const loading = ref(false);
const working = ref(false);
const error = ref('');
const actionError = ref('');
const allowed = ref(false);
const canManage = ref(false);
const canViewAudit = ref(false);
const canEditCompany = ref(false);

const company = ref(null);
const roles = ref([]);
const permissions = ref([]);
const members = ref([]);
const assignments = ref([]);
const auditLogs = ref([]);

const tabs = computed(() => [
  { value: 'roles', label: 'Roles y permisos', count: roles.value.length },
  ...(canManage.value ? [{ value: 'usuarios', label: 'Usuarios', count: members.value.length }, { value: 'asignaciones', label: 'Asignaciones', count: assignments.value.length }] : []),
  { value: 'empresa', label: 'Empresa' },
  ...(canViewAudit.value ? [{ value: 'auditoria', label: 'Auditoría' }] : []),
]);

let sequence = 0;
async function load() {
  const current = ++sequence;
  const id = companyId.value;
  error.value = '';
  if (!id) return;
  loading.value = true;
  try {
    const p = (await auth.myPermissions(id)).permissions || [];
    if (current !== sequence) return;
    allowed.value = ['roles.ver', 'roles.administrar', 'empresas.ver', 'auditoria.ver'].some(x => p.includes(x));
    canManage.value = p.includes('roles.administrar');
    canViewAudit.value = p.includes('auditoria.ver') || canManage.value;
    canEditCompany.value = p.includes('empresas.editar') || canManage.value;
    if (!allowed.value) return;
    const [comp, roleRes, permRes, memRes, asgRes, logRes] = await Promise.all([
      auth.getCompany(id).catch(() => null),
      auth.roles(id),
      auth.permissions(id),
      canManage.value ? auth.members(id) : Promise.resolve({ results: [] }),
      canManage.value ? auth.assignments(id) : Promise.resolve({ results: [] }),
      canViewAudit.value ? auth.auditLogs(id, { limit: 100 }).catch(() => ({ results: [] })) : Promise.resolve({ results: [] }),
    ]);
    if (current !== sequence) return;
    company.value = comp?.empresa || (comp?.id ? comp : null);
    roles.value = roleRes.results || [];
    permissions.value = permRes.results || [];
    members.value = memRes.results || [];
    assignments.value = asgRes.results || [];
    auditLogs.value = logRes.results || [];
  } catch (e) {
    if (current === sequence) error.value = e?.message || 'No fue posible cargar los accesos.';
  } finally {
    if (current === sequence) loading.value = false;
  }
}
watch(companyId, () => {
  roles.value = []; permissions.value = []; members.value = []; assignments.value = []; auditLogs.value = [];
  allowed.value = false; canManage.value = false;
  load();
}, { immediate: true });

// Ejecuta una operación, recarga y avisa. done() cierra el Sheet que la originó.
async function perform(work, successText, done) {
  working.value = true;
  actionError.value = '';
  try {
    await work();
    await load();
    toast.success(successText);
    done?.();
  } catch (e) {
    actionError.value = e?.message || 'No fue posible completar la operación.';
    toast.error(actionError.value);
  } finally {
    working.value = false;
  }
}

const savePermissions = (role, codes) => perform(() => auth.replaceRolePermissions(companyId.value, role.id, codes), `Permisos de ${role.nombre} actualizados.`);
const createRole = (data, done) => perform(() => auth.createRole(companyId.value, data), 'Rol creado.', done);
const createUser = (payload, done) => perform(() => auth.createUser(companyId.value, payload), `Cuenta creada para ${payload.email}.`, done);
const addMember = (userId, done) => perform(() => auth.addMember(companyId.value, userId), 'Usuario agregado a la empresa.', done);
const assign = (payload, done) => perform(() => auth.assignRole(companyId.value, payload), 'Rol asignado.', done);

async function toggleMember(m) {
  const verb = m.activa ? 'Desactivar' : 'Activar';
  const nombre = m.name || m.username;
  if (!(await confirmar({ titulo: `${verb} la membresía de ${nombre}`, descripcion: m.activa ? 'La cuenta deja de entrar a esta empresa. Se puede volver a activar.' : 'La cuenta vuelve a entrar con sus roles actuales.', accion: verb, peligro: m.activa }))) return;
  perform(() => auth.updateMember(companyId.value, m.id, { activa: !m.activa }), m.activa ? 'Membresía desactivada.' : 'Membresía activada.');
}
async function revoke(a) {
  if (!(await confirmar({ titulo: `Revocar el rol ${a.rolLabel}`, descripcion: `${a.usuario} pierde los permisos de este rol en la empresa.`, accion: 'Revocar rol' }))) return;
  perform(() => auth.revokeAssignment(companyId.value, a.id), 'Asignación revocada.');
}
const saveCompany = data => perform(async () => { await auth.updateCompany(companyId.value, data); await refreshSession(); }, 'Datos de la empresa actualizados.');

async function createCompany(data, done) {
  working.value = true;
  try {
    const res = await auth.createCompany(data);
    const created = res?.empresa || res;
    await refreshSession();
    if (created?.id) selectCompany(created.id);
    done?.();
    toast.success(`Empresa ${created?.nombre || ''} creada y seleccionada.`);
  } catch (e) {
    toast.error(e?.message || 'No fue posible crear la empresa.');
  } finally {
    working.value = false;
  }
}

// Matriz de accesos para respaldo: roles con sus permisos y asignaciones vigentes.
const userName = id => {
  const m = members.value.find(x => String(x.usuario_id) === String(id));
  return m ? m.name || m.email || m.username : `Usuario ${id}`;
};
const scope = a => (a.obra_id ? a.obra_nombre || obras.value.find(o => String(o.id) === String(a.obra_id))?.nombre || a.obra_id : 'Toda la empresa');
function exportMatrix() {
  downloadCsv(`matriz_accesos_${today()}.csv`, ['Tipo', 'Rol o usuario', 'Código o rol', 'Alcance', 'Permisos'], [
    ...roles.value.map(r => ['Rol', r.nombre, r.codigo, '', (r.permisos || []).join(', ')]),
    ...assignments.value.map(a => ['Asignación', userName(a.usuario_id), a.rol_nombre || a.rol, scope(a), '']),
  ]);
}
function printMatrix() {
  printTable({
    title: 'Matriz de roles y accesos',
    columns: ['Rol', 'Código', 'Permisos'],
    rows: roles.value.map(r => [r.nombre, r.codigo, (r.permisos || []).join(', ') || 'Sin permisos']),
  });
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="gerencia" :icon="KeyRound" :title="$route.meta.title" meta="Quién puede ver, editar y aprobar en cada módulo de la intranet.">
      <template v-if="allowed" #actions>
        <Button variant="outline" size="sm" :disabled="!roles.length" @click="printMatrix">
          <Printer aria-hidden="true" />
          Imprimir matriz
        </Button>
        <Button variant="outline" size="sm" :disabled="!roles.length" @click="exportMatrix">
          <Download aria-hidden="true" />
          Exportar CSV
        </Button>
      </template>
      <template v-if="allowed" #tabs>
        <PageTabs v-model="tab" :tabs="tabs" query label="Secciones de accesos" id-prefix="acc" />
      </template>
    </PageHeader>

    <EmptyState v-if="!companyId" title="Sin empresa activa" description="Elige una empresa autorizada en el selector superior." />
    <TocalLoader v-else-if="(loading || error) && !allowed" variante="pantalla" texto="Cargando accesos" texto-error="No se pudieron cargar los accesos" :error="error" volver @reintentar="load" />
    <p v-else-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
    <EmptyState v-else-if="!allowed" title="Sin acceso a esta sección" description="Tu rol no tiene permisos para consultar roles ni la auditoría de esta empresa." />

    <div v-else :id="`acc-${tab}-panel`" role="tabpanel" :aria-labelledby="`acc-${tab}`" class="min-w-0">
      <AccessRolesPanel
        v-if="tab === 'roles'"
        :roles="roles"
        :permissions="permissions"
        :can-manage="canManage"
        :working="working"
        @save-permissions="savePermissions"
        @create-role="createRole"
      />
      <AccessMembersPanel
        v-else-if="tab === 'usuarios'"
        :members="members"
        :roles="roles"
        :obras="obras"
        :can-manage="canManage"
        :working="working"
        :error="actionError"
        @create-user="createUser"
        @add-member="addMember"
        @toggle="toggleMember"
      />
      <AccessAssignmentsPanel
        v-else-if="tab === 'asignaciones'"
        :assignments="assignments"
        :members="members"
        :roles="roles"
        :obras="obras"
        :can-manage="canManage"
        :working="working"
        :error="actionError"
        @assign="assign"
        @revoke="revoke"
      />
      <AccessCompanyPanel
        v-else-if="tab === 'empresa'"
        :company="company"
        :obras-count="obras.length"
        :members-count="members.length"
        :can-edit="canEditCompany"
        :can-create="canEditCompany || canManage"
        :working="working"
        @save="saveCompany"
        @create="createCompany"
      />
      <AccessAuditPanel v-else :logs="auditLogs" :members="members" :loading="loading" />
    </div>
  </div>
</template>
