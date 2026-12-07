<script setup>
// Tipos documentales: lista y edición en Sheet. El código y la categoría no cambian después de crear.
import { h, ref } from 'vue';
import { Plus } from '@lucide/vue';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import PageAction from '@/components/app/PageAction.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  items: { type: Array, default: () => [] },
  loading: Boolean,
  saving: Boolean,
  canCreate: Boolean,
  canEdit: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['save', 'toggle']);

const CATEGORIES = [['trabajador', 'Trabajador'], ['empresa', 'Empresa'], ['equipo', 'Equipo']];
// Etiquetas legibles para todas las categorías que puede devolver la API (nunca el slug crudo).
const CATEGORY_LABELS = {
  ...Object.fromEntries(CATEGORIES),
  laboral: 'Laboral',
  prevencion: 'Prevención',
  salud: 'Salud',
  habilitacion: 'Habilitación',
  capacitacion: 'Capacitación',
};
const categoryLabel = c => {
  if (!c) return '—';
  const key = String(c).toLowerCase();
  if (CATEGORY_LABELS[key]) return CATEGORY_LABELS[key];
  const s = String(c).replaceAll('_', ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const columns = [
  { accessorKey: 'nombre', header: 'Nombre', enableHiding: false },
  { accessorKey: 'codigo', header: 'Código', meta: { mono: true, code: true } },
  // Aplica a: trabajador, empresa o equipo. Tema: categoría que informa la API.
  { id: 'aplica', accessorFn: t => categoryLabel(t.entidad || t.categoria), header: 'Aplica a' },
  { id: 'categoria', accessorFn: t => (t.entidad && t.categoria && t.categoria !== t.entidad ? categoryLabel(t.categoria) : '—'), header: 'Tema' },
  { id: 'vencimiento', accessorFn: t => (t.requiere_vencimiento ? 'Con vencimiento' : 'Permanente'), header: 'Vigencia' },
  { id: 'estado', accessorFn: t => (t.activo ? 'Activo' : 'Inactivo'), header: 'Estado', cell: ({ getValue }) => h(StatusPill, { label: getValue(), tone: getValue() === 'Activo' ? 'ok' : 'muted' }) },
  {
    id: 'acciones', header: '', enableSorting: false, enableHiding: false, meta: { export: false },
    cell: ({ row }) => (props.canEdit
      ? h('div', { class: 'flex justify-end', onClick: e => e.stopPropagation() }, h(Button, { size: 'xs', variant: 'ghost', onClick: () => emit('toggle', row.original) }, () => (row.original.activo ? 'Desactivar' : 'Activar')))
      : null),
  },
];

const open = ref(false);
const editingId = ref(null);
const blank = () => ({ codigo: '', nombre: '', categoria: 'trabajador', descripcion: '', requiere_vencimiento: false, activo: true });
const form = ref(blank());

function openSheet(item = null) {
  if (item ? !props.canEdit : !props.canCreate) return;
  editingId.value = item?.id ?? null;
  form.value = item
    ? { codigo: item.codigo, nombre: item.nombre, categoria: item.categoria, descripcion: item.descripcion || '', requiere_vencimiento: Boolean(item.requiere_vencimiento), activo: Boolean(item.activo) }
    : blank();
  open.value = true;
}
function submit() {
  emit('save', editingId.value, { ...form.value }, () => { open.value = false; });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="items"
      :loading="loading"
      loading-text="Cargando tipos documentales"
      :filters="[
        { id: 'aplica', label: 'Aplica a', options: [...new Set(items.map(t => categoryLabel(t.entidad || t.categoria)))].sort().map(v => ({ label: v, value: v })) },
        { id: 'estado', label: 'Estado', options: [{ label: 'Activo', value: 'Activo' }, { label: 'Inactivo', value: 'Inactivo' }] },
      ]"
      search-placeholder="Buscar por nombre o código"
      export-filename="tipos_documentales"
      caption="Tipos documentales"
      empty-title="Sin tipos documentales"
      empty-description="Carga los catálogos base o crea el primer tipo."
      :class="canEdit && '[&_tbody_tr]:cursor-pointer'"
      @row-click="openSheet"
    >
      <template v-if="canCreate" #toolbar>
        <PageAction>
          <Button @click="openSheet()">
            <Plus aria-hidden="true" />
            Crear tipo
          </Button>
        </PageAction>
      </template>
    </DataTable>

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>{{ editingId ? 'Editar tipo documental' : 'Crear tipo documental' }}</SheetTitle>
          <SheetDescription>Define qué documento se pide y si tiene fecha de vencimiento.</SheetDescription>
        </SheetHeader>
        <form id="td-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submit">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Código" for="td-codigo" required :hint="editingId ? 'El código no se puede cambiar.' : 'En minúsculas, por ejemplo examen_altura.'">
            <Input id="td-codigo" v-model.trim="form.codigo" required maxlength="80" class="font-mono" :disabled="!!editingId" />
          </FormField>
          <FormField label="Nombre" for="td-nombre" required>
            <Input id="td-nombre" v-model="form.nombre" required maxlength="200" />
          </FormField>
          <FormField label="Categoría" for="td-cat">
            <NativeSelect id="td-cat" v-model="form.categoria" :options="CATEGORIES" :disabled="!!editingId" class="w-full" />
          </FormField>
          <FormField label="Descripción" for="td-desc">
            <Textarea id="td-desc" v-model="form.descripcion" rows="3" maxlength="1000" />
          </FormField>
          <div class="flex items-center gap-2">
            <Checkbox id="td-venc" v-model="form.requiere_vencimiento" />
            <Label for="td-venc">Requiere fecha de vencimiento</Label>
          </div>
          <div class="flex items-center gap-2">
            <Checkbox id="td-activo" v-model="form.activo" />
            <Label for="td-activo">Activo</Label>
          </div>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="open = false">Cancelar</Button>
          <Button type="submit" form="td-form" :disabled="saving || !form.codigo || !form.nombre" :pending="saving">Guardar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
