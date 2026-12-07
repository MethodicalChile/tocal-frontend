<script setup>
// Asignaciones de rol por usuario, con alcance de empresa completa u obra.
import { computed, h, ref } from 'vue';
import { Plus } from '@lucide/vue';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  assignments: { type: Array, default: () => [] },
  members: { type: Array, default: () => [] },
  roles: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  canManage: Boolean,
  working: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['assign', 'revoke']);

const memberLabel = m => (m ? (m.name && m.name !== m.username ? m.name : m.email || m.username) : '');
const userName = id => memberLabel(props.members.find(m => String(m.usuario_id) === String(id))) || `Usuario ${id}`;
const obraName = (id, fallback) => (id ? fallback || props.obras.find(o => String(o.id) === String(id))?.nombre || `Obra ${id}` : 'Toda la empresa');

const rows = computed(() => props.assignments.map(a => ({
  ...a,
  usuario: userName(a.usuario_id),
  rolLabel: a.rol_nombre || a.rol,
  alcance: obraName(a.obra_id, a.obra_nombre),
})));

const columns = computed(() => [
  { accessorKey: 'usuario', header: 'Usuario', enableHiding: false },
  { accessorKey: 'rolLabel', header: 'Rol' },
  { accessorKey: 'alcance', header: 'Alcance' },
  ...(props.canManage
    ? [{
        id: 'acciones', header: '', enableSorting: false, enableHiding: false, meta: { export: false },
        cell: ({ row }) => h('div', { class: 'flex justify-end' }, h(Button, { size: 'xs', variant: 'ghost', onClick: () => emit('revoke', row.original) }, () => 'Revocar')),
      }]
    : []),
]);

const filters = computed(() => [
  { id: 'rolLabel', label: 'Rol', options: [...new Set(rows.value.map(r => r.rolLabel))].sort().map(v => ({ label: v, value: v })) },
  { id: 'alcance', label: 'Alcance', options: [...new Set(rows.value.map(r => r.alcance))].sort().map(v => ({ label: v, value: v })) },
]);

const open = ref(false);
const form = ref({ usuario_id: '', rol_id: '', obra_id: '' });
function openNew() {
  form.value = { usuario_id: '', rol_id: '', obra_id: '' };
  open.value = true;
}
function submit() {
  const payload = { usuario_id: form.value.usuario_id, rol_id: form.value.rol_id };
  if (String(form.value.obra_id).trim()) payload.obra_id = String(form.value.obra_id).trim();
  emit('assign', payload, () => { open.value = false; });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="rows"
      :filters="filters"
      search-placeholder="Buscar usuario o rol"
      export-filename="asignaciones_roles"
      caption="Asignaciones de rol"
      empty-title="Sin asignaciones de rol"
    >
      <template v-if="canManage" #toolbar>
        <Button size="sm" @click="openNew">
          <Plus aria-hidden="true" />
          Asignar rol
        </Button>
      </template>
    </DataTable>

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[420px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Asignar rol</SheetTitle>
          <SheetDescription>Sin obra, el rol aplica a toda la empresa.</SheetDescription>
        </SheetHeader>
        <form id="asr-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submit">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Usuario" for="asr-user" required>
            <NativeSelect id="asr-user" v-model="form.usuario_id" required placeholder="Selecciona" :options="members.map(m => [String(m.usuario_id), memberLabel(m)])" class="w-full" />
          </FormField>
          <FormField label="Rol" for="asr-rol" required>
            <NativeSelect id="asr-rol" v-model="form.rol_id" required placeholder="Selecciona" :options="roles.map(r => [String(r.id), r.nombre])" class="w-full" />
          </FormField>
          <FormField label="Obra" for="asr-obra">
            <NativeSelect id="asr-obra" v-model="form.obra_id" placeholder="Toda la empresa" :options="obras.map(o => [String(o.id), o.nombre])" class="w-full" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="open = false">Cancelar</Button>
          <Button type="submit" form="asr-form" :disabled="working || !form.usuario_id || !form.rol_id">Asignar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
