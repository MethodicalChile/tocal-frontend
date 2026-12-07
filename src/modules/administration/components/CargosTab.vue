<script setup>
// Catálogo de cargos de la empresa: lista, creación/edición en Sheet y carga del catálogo Tocal.
import { h, ref } from 'vue';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
import { workforceApi } from '../services/workforceApi';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const cargos = defineModel('cargos', { type: Array, default: () => [] });
const props = defineProps({
  empresaId: { type: String, required: true },
  canCreate: Boolean,
  canEdit: Boolean,
});

const open = ref(false);
const editingId = ref(null);
const form = ref({ codigo: '', nombre: '', descripcion: '', activo: true });
const saving = ref(false);
const error = ref('');

const columns = [
  { accessorKey: 'codigo', header: 'Código', meta: { mono: true }, cell: ({ row }) => row.original.codigo || '—' },
  { accessorKey: 'nombre', header: 'Cargo', enableHiding: false },
  { accessorKey: 'descripcion', header: 'Descripción', cell: ({ row }) => h('span', { class: 'block max-w-md truncate text-fg-2', title: row.original.descripcion || '' }, row.original.descripcion || '—') },
  { id: 'estado', accessorFn: c => (c.activo ? 'Activo' : 'Inactivo'), header: 'Estado', cell: ({ row }) => h(StatusPill, { label: row.original.activo ? 'Activo' : 'Inactivo', tone: row.original.activo ? 'ok' : 'muted' }) },
];

function openSheet(c = null) {
  if (c && !props.canEdit) return;
  if (!c && !props.canCreate) return;
  editingId.value = c?.id ?? null;
  form.value = c ? { codigo: c.codigo || '', nombre: c.nombre || '', descripcion: c.descripcion || '', activo: Boolean(c.activo) } : { codigo: '', nombre: '', descripcion: '', activo: true };
  error.value = '';
  open.value = true;
}

async function save() {
  saving.value = true;
  error.value = '';
  try {
    if (editingId.value) await workforceApi.updateCargo(props.empresaId, editingId.value, form.value);
    else await workforceApi.createCargo(props.empresaId, form.value);
    cargos.value = await workforceApi.cargos(props.empresaId);
    open.value = false;
    toast.success(editingId.value ? 'Cargo actualizado.' : 'Cargo registrado.');
  } catch (e) {
    error.value = e?.message || 'No fue posible guardar el cargo.';
  } finally {
    saving.value = false;
  }
}

const seeding = ref(false);
async function seed() {
  seeding.value = true;
  try {
    const res = await workforceApi.seedTocalCargos(props.empresaId);
    cargos.value = res.results || (await workforceApi.cargos(props.empresaId));
    toast.success(`Catálogo Tocal cargado: ${res.creados || 0} nuevos y ${res.actualizados || 0} actualizados.`);
  } catch (e) {
    toast.error(e?.message || 'No fue posible cargar el catálogo.');
  } finally {
    seeding.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="cargos"
      :filters="[{ id: 'estado', label: 'Estado', options: [{ label: 'Activo', value: 'Activo' }, { label: 'Inactivo', value: 'Inactivo' }] }]"
      search-placeholder="Buscar cargo"
      export-filename="cargos"
      caption="Cargos de la empresa"
      empty-title="Sin cargos registrados"
      :class="canEdit && '[&_tbody_tr]:cursor-pointer'"
      @row-click="c => openSheet(c)"
    >
      <template v-if="canCreate" #toolbar>
        <Button variant="outline" size="sm" :disabled="seeding" @click="seed">Cargar catálogo Tocal</Button>
        <Button size="sm" @click="openSheet()">
          <Plus aria-hidden="true" />
          Crear cargo
        </Button>
      </template>
    </DataTable>

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>{{ editingId ? 'Editar cargo' : 'Crear cargo' }}</SheetTitle>
          <SheetDescription>Los requisitos documentales se definen por cargo en la pestaña Requisitos.</SheetDescription>
        </SheetHeader>
        <form id="cg-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="save">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Código" for="cg-codigo">
            <Input id="cg-codigo" v-model="form.codigo" maxlength="40" class="font-mono" />
          </FormField>
          <FormField label="Nombre" for="cg-nombre" required>
            <Input id="cg-nombre" v-model="form.nombre" required maxlength="120" />
          </FormField>
          <FormField label="Descripción" for="cg-desc">
            <Textarea id="cg-desc" v-model="form.descripcion" rows="4" maxlength="1000" />
          </FormField>
          <div class="flex items-center gap-2">
            <Checkbox id="cg-activo" v-model="form.activo" />
            <Label for="cg-activo">Activo</Label>
          </div>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="open = false">Cancelar</Button>
          <Button type="submit" form="cg-form" :disabled="saving || !form.nombre" :pending="saving">Guardar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
