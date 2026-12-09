<script setup>
// Usuarios con membresía en la empresa: alta de cuenta, alta por ID existente y activación.
import { h, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { Plus, UserPlus } from '@lucide/vue';
import FormField from './FormField.vue';
import WorkforceUserSheet from './WorkforceUserSheet.vue';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

defineProps({
  members: { type: Array, default: () => [] },
  roles: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  canManage: Boolean,
  working: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['create-user', 'add-member', 'toggle']);

const columns = [
  {
    id: 'nombre',
    accessorFn: m => (m.name && m.name !== m.username ? m.name : m.username),
    header: 'Nombre',
    enableHiding: false,
    cell: ({ row }) => h('span', { class: 'flex flex-col leading-tight' }, [
      h('span', { class: 'font-medium' }, row.original.name && row.original.name !== row.original.username ? row.original.name : row.original.username),
      h('span', { class: 'font-mono text-xs text-muted-foreground' }, row.original.username),
    ]),
  },
  { accessorKey: 'email', header: 'Correo', cell: ({ row }) => row.original.email || '—' },
  {
    id: 'ficha',
    accessorFn: m => m.trabajador_nombre || '',
    header: 'Ficha de trabajador',
    cell: ({ row }) => (row.original.trabajador_id
      ? h(RouterLink, { to: { name: 'trabajador-detalle', params: { trabajadorId: row.original.trabajador_id } }, class: 'hover:underline' }, () => row.original.trabajador_nombre || 'Ver ficha')
      : h('span', { class: 'text-muted-foreground' }, 'Sin ficha')),
  },
  {
    id: 'permisos',
    accessorFn: m => (m.permisos_efectivos || []).length,
    header: 'Permisos',
    meta: { align: 'right', csv: m => (m.permisos_efectivos || []).join(', ') },
    cell: ({ row }) => h('span', { title: (row.original.permisos_efectivos || []).join(', ') || 'Ninguno' }, String((row.original.permisos_efectivos || []).length)),
  },
  { id: 'estado', accessorFn: m => (m.activa ? 'Activa' : 'Inactiva'), header: 'Membresía', cell: ({ getValue }) => h(StatusPill, { label: getValue(), tone: getValue() === 'Activa' ? 'ok' : 'muted' }) },
  {
    id: 'acciones', header: '', enableSorting: false, enableHiding: false, meta: { export: false },
    cell: ({ row }) => h('div', { class: 'flex justify-end' }, h(Button, { size: 'xs', variant: 'ghost', onClick: () => emit('toggle', row.original) }, () => (row.original.activa ? 'Desactivar' : 'Activar'))),
  },
];

const userOpen = ref(false);
const addOpen = ref(false);
const memberId = ref('');
function submitUser(payload) {
  emit('create-user', payload, () => { userOpen.value = false; });
}
function submitAdd() {
  emit('add-member', memberId.value.trim(), () => { addOpen.value = false; memberId.value = ''; });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="members"
      :filters="[{ id: 'estado', label: 'Membresía', options: [{ label: 'Activa', value: 'Activa' }, { label: 'Inactiva', value: 'Inactiva' }] }]"
      search-placeholder="Buscar usuario"
      export-filename="usuarios_empresa"
      caption="Usuarios de la empresa"
      empty-title="Sin usuarios en la empresa"
    >
      <template v-if="canManage" #toolbar>
        <Button variant="outline" size="sm" @click="memberId = ''; addOpen = true">
          <Plus aria-hidden="true" />
          Agregar usuario existente
        </Button>
        <Button size="sm" @click="userOpen = true">
          <UserPlus aria-hidden="true" />
          Crear cuenta
        </Button>
      </template>
    </DataTable>

    <WorkforceUserSheet v-model:open="userOpen" :roles="roles" :obras="obras" :saving="working" :error="error" can-sensitive @submit="submitUser" />

    <Sheet v-model:open="addOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[420px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Agregar usuario existente</SheetTitle>
          <SheetDescription>Para una cuenta que ya existe en otra empresa del sistema.</SheetDescription>
        </SheetHeader>
        <form id="mem-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submitAdd">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="ID de usuario" for="mem-id" required>
            <Input id="mem-id" v-model="memberId" required inputmode="numeric" class="font-mono" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="addOpen = false">Cancelar</Button>
          <Button type="submit" form="mem-form" :disabled="working || !memberId.trim()">Agregar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
