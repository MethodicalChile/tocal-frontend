<script setup>
// Roles a la izquierda; matriz de permisos módulo × acción (Ver / Editar / Aprobar) a la derecha.
import { computed, ref, watch } from 'vue';
import { Plus } from '@lucide/vue';
import FormField from './FormField.vue';
import { roleSummary } from './roleSummary';
import EmptyState from '@/components/app/EmptyState.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { cn } from '@/lib/utils';
import { plural } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  roles: { type: Array, default: () => [] },
  permissions: { type: Array, default: () => [] },
  canManage: Boolean,
  working: Boolean,
});
const emit = defineEmits(['save-permissions', 'create-role']);

const selectedId = ref(props.roles[0]?.id ?? null);
const draft = ref([]);
const role = computed(() => props.roles.find(r => r.id === selectedId.value) || null);
const locked = computed(() => !props.canManage || Boolean(role.value?.protegido) || props.working);

function select(id) {
  selectedId.value = id;
  draft.value = [...(props.roles.find(r => r.id === id)?.permisos || [])];
}
watch(() => props.roles, list => {
  if (!list.some(r => r.id === selectedId.value)) selectedId.value = list[0]?.id ?? null;
  select(selectedId.value);
}, { immediate: true });

const dirty = computed(() => {
  const saved = new Set(role.value?.permisos || []);
  return draft.value.length !== saved.size || draft.value.some(p => !saved.has(p));
});

// Cada permiso cae en una columna según la acción de su código (modulo.accion).
const ACTIONS = [
  { key: 'ver', label: 'Ver', match: a => a.startsWith('ver') || a === 'descargar' },
  { key: 'editar', label: 'Editar', match: a => !a.startsWith('ver') && a !== 'descargar' && a !== 'aprobar' },
  { key: 'aprobar', label: 'Aprobar', match: a => a === 'aprobar' },
];
const MODULE_LABELS = {
  alertas: 'Alertas',
  auditoria: 'Auditoría',
  documentos: 'Documentos',
  empleados: 'Trabajadores',
  empresas: 'Empresa',
  informes: 'Informes',
  obras: 'Obras',
  roles: 'Roles',
  tipos_documentales: 'Tipos documentales',
  usuarios: 'Usuarios',
  ventas: 'Ventas',
};
const moduleLabel = m => MODULE_LABELS[m] || m.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());

const matrix = computed(() => {
  const byModule = {};
  for (const p of props.permissions) {
    const mod = p.modulo || String(p.codigo).split('.')[0];
    const action = String(p.codigo).split('.').slice(1).join('.');
    const col = ACTIONS.find(a => a.match(action))?.key || 'editar';
    ((byModule[mod] ||= { ver: [], editar: [], aprobar: [] })[col]).push(p);
  }
  return Object.entries(byModule)
    .sort(([a], [b]) => moduleLabel(a).localeCompare(moduleLabel(b), 'es'))
    .map(([mod, cols]) => ({ mod, label: moduleLabel(mod), cols }));
});

// Barra por rol: permisos de ver, editar y aprobar sobre el total que existe en el sistema.
const ACTION_COLORS = { ver: 'var(--sky)', editar: 'var(--naranjo)', aprobar: 'var(--ok)' };
function actionCounts(codes = []) {
  const out = { ver: 0, editar: 0, aprobar: 0 };
  for (const code of codes) {
    const action = String(code).split('.').slice(1).join('.');
    out[ACTIONS.find(a => a.match(action))?.key || 'editar'] += 1;
  }
  return out;
}
const totalPermisos = computed(() => Math.max(1, props.permissions.length));

function toggle(code, checked) {
  const set = new Set(draft.value);
  if (checked) set.add(code);
  else set.delete(code);
  draft.value = [...set];
}

// Crear rol
const createOpen = ref(false);
const form = ref({ codigo: '', nombre: '', descripcion: '' });
function openCreate() {
  form.value = { codigo: '', nombre: '', descripcion: '' };
  createOpen.value = true;
}
function submitCreate() {
  emit('create-role', { ...form.value }, () => { createOpen.value = false; });
}
</script>

<template>
  <div class="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
    <nav aria-label="Roles" class="flex flex-col gap-2">
      <div class="flex items-center justify-between">
        <h2 class="text-sm font-semibold">Roles</h2>
        <Button v-if="canManage" size="xs" variant="ghost" @click="openCreate">
          <Plus aria-hidden="true" />
          Crear rol
        </Button>
      </div>
      <ul class="flex flex-col">
        <li v-for="r in roles" :key="r.id">
          <button
            type="button"
            :aria-current="r.id === selectedId ? 'true' : undefined"
            :class="cn(
              'flex w-full flex-col items-start gap-0.5 rounded-md border-l-2 px-3 py-2 text-left transition-colors duration-100 outline-none focus-visible:ring-2 focus-visible:ring-ring',
              r.id === selectedId ? 'border-primary bg-surface-2 text-fg' : 'border-transparent text-fg-2 hover:bg-surface-2',
            )"
            @click="select(r.id)"
          >
            <span class="text-sm font-medium">{{ r.nombre }}</span>
            <span class="text-xs text-muted-foreground">
              {{ plural((r.permisos || []).length, 'permiso') }}
            </span>
            <span
              class="mt-1 flex h-1.5 w-full gap-px overflow-hidden rounded-xs bg-muted"
              role="img"
              :aria-label="`Ver ${actionCounts(r.permisos).ver}, editar ${actionCounts(r.permisos).editar}, aprobar ${actionCounts(r.permisos).aprobar}`"
            >
              <span
                v-for="a in ACTIONS"
                v-show="actionCounts(r.permisos)[a.key]"
                :key="a.key"
                class="h-full"
                :style="{ width: `${(actionCounts(r.permisos)[a.key] / totalPermisos) * 100}%`, backgroundColor: ACTION_COLORS[a.key] }"
              />
            </span>
          </button>
        </li>
      </ul>
      <p v-if="!roles.length" class="text-sm text-muted-foreground">Sin roles configurados.</p>
      <ul v-if="roles.length" class="flex flex-wrap gap-x-3 gap-y-1 px-3 text-xs text-muted-fg" aria-label="Leyenda de permisos">
        <li v-for="a in ACTIONS" :key="a.key" class="inline-flex items-center gap-1.5">
          <span class="size-2 rounded-xs" :style="{ backgroundColor: ACTION_COLORS[a.key] }" aria-hidden="true" />{{ a.label }}
        </li>
      </ul>
    </nav>

    <section v-if="role" aria-labelledby="matriz-titulo" class="flex min-w-0 flex-col gap-3">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="flex flex-col gap-1">
          <div class="flex items-center gap-2">
            <h2 id="matriz-titulo" class="text-base font-semibold">{{ role.nombre }}</h2>
            <StatusPill v-if="role.protegido" label="Protegido" tone="muted" />
          </div>
          <!-- Rol del sistema: su descripción se arma desde los permisos para que coincida con la matriz. -->
          <p v-if="role.protegido" class="max-w-prose text-sm text-muted-foreground">{{ roleSummary(role.permisos, moduleLabel) }}</p>
          <p v-else-if="role.descripcion" class="max-w-prose text-sm text-muted-foreground">{{ role.descripcion }}</p>
          <p v-if="role.protegido" class="text-xs text-muted-foreground">Este rol viene del sistema y sus permisos no se pueden cambiar.</p>
        </div>
        <div v-if="canManage && !role.protegido" class="flex gap-2">
          <Button variant="ghost" size="sm" :disabled="!dirty || working" @click="select(role.id)">Descartar</Button>
          <Button size="sm" :disabled="!dirty" :pending="working" @click="emit('save-permissions', role, draft)">
            Guardar permisos
          </Button>
        </div>
      </div>

      <!-- Móvil: un bloque por módulo con los grupos Ver, Editar y Aprobar uno debajo del otro. -->
      <ul class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card sm:hidden" :aria-label="`Permisos del rol ${role.nombre}`">
        <li v-for="row in matrix" :key="row.mod" class="flex flex-col gap-2 px-3 py-3">
          <h3 class="text-sm font-medium text-fg">{{ row.label }}</h3>
          <template v-for="a in ACTIONS" :key="a.key">
            <div v-if="row.cols[a.key].length" class="flex flex-col gap-1.5">
              <p class="text-xs font-medium text-muted-foreground">{{ a.label }}</p>
              <div v-for="p in row.cols[a.key]" :key="p.codigo" class="flex min-h-8 items-center gap-2">
                <Checkbox
                  :id="`perm-m-${p.codigo}`"
                  :model-value="draft.includes(p.codigo)"
                  :disabled="locked"
                  class="disabled:opacity-100"
                  @update:model-value="v => toggle(p.codigo, v === true)"
                />
                <Label :for="`perm-m-${p.codigo}`" :class="['text-sm font-normal peer-disabled:opacity-100', locked ? 'text-muted-fg' : 'text-fg-2']">{{ p.nombre || p.codigo }}</Label>
              </div>
            </div>
          </template>
        </li>
      </ul>

      <div class="hidden overflow-x-auto rounded-lg border border-border bg-card sm:block">
        <table class="w-full text-sm">
          <caption class="sr-only">Permisos del rol {{ role.nombre }} por módulo y acción</caption>
          <thead class="bg-surface-2 text-xs text-muted-foreground">
            <tr class="border-b border-border">
              <th scope="col" class="h-9 px-3 text-left font-medium">Módulo</th>
              <th v-for="a in ACTIONS" :key="a.key" scope="col" class="h-9 w-1/4 px-3 text-left font-medium">{{ a.label }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in matrix" :key="row.mod" class="border-b border-border last:border-0">
              <th scope="row" class="px-3 py-2 text-left align-top font-medium">{{ row.label }}</th>
              <td v-for="a in ACTIONS" :key="a.key" class="px-3 py-2 align-top">
                <div class="flex flex-col gap-1.5">
                  <div v-for="p in row.cols[a.key]" :key="p.codigo" class="flex items-center gap-2">
                    <Checkbox
                      :id="`perm-${p.codigo}`"
                      :model-value="draft.includes(p.codigo)"
                      :disabled="locked"
                      class="disabled:opacity-100"
                      @update:model-value="v => toggle(p.codigo, v === true)"
                    />
                    <Label :for="`perm-${p.codigo}`" :class="['text-xs font-normal peer-disabled:opacity-100', locked ? 'text-muted-fg' : 'text-fg-2']">{{ p.nombre || p.codigo }}</Label>
                  </div>
                  <span v-if="!row.cols[a.key].length" class="text-xs text-muted-foreground" aria-label="No aplica">—</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
    <EmptyState v-else title="Elige un rol" description="Selecciona un rol de la lista para ver y editar sus permisos." />

    <Sheet v-model:open="createOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Crear rol</SheetTitle>
          <SheetDescription>El rol se crea sin permisos. Después márcalos en la matriz.</SheetDescription>
        </SheetHeader>
        <form id="rol-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submitCreate">
          <FormField label="Código" for="rol-codigo" required hint="En minúsculas y sin espacios, por ejemplo jefe_terreno.">
            <Input id="rol-codigo" v-model.trim="form.codigo" required maxlength="80" pattern="[a-z0-9_]+" class="font-mono" />
          </FormField>
          <FormField label="Nombre" for="rol-nombre" required>
            <Input id="rol-nombre" v-model.trim="form.nombre" required maxlength="150" />
          </FormField>
          <FormField label="Descripción" for="rol-desc">
            <Textarea id="rol-desc" v-model="form.descripcion" rows="3" maxlength="500" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="createOpen = false">Cancelar</Button>
          <Button type="submit" form="rol-form" :disabled="working || !form.codigo || !form.nombre">Crear rol</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
