<script setup>
// Categorías de EPP: catálogo usado para registrar entregas y reposiciones.
import { h, ref } from 'vue';
import { Plus } from '@lucide/vue';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import PageAction from '@/components/app/PageAction.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

defineProps({
  items: { type: Array, default: () => [] },
  loading: Boolean,
  saving: Boolean,
  canCreate: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['save']);

const columns = [
  { accessorKey: 'nombre', header: 'Categoría', enableHiding: false },
  { accessorKey: 'codigo', header: 'Código', meta: { mono: true, code: true } },
  { id: 'vida', accessorFn: c => c.vida_util_dias || 0, header: 'Vida útil', meta: { align: 'right', csv: c => (c.vida_util_dias ? `${c.vida_util_dias} días` : 'Según desgaste') }, cell: ({ row }) => (row.original.vida_util_dias ? `${row.original.vida_util_dias} días` : 'Según desgaste') },
  { accessorKey: 'descripcion', header: 'Descripción', cell: ({ row }) => h('span', { class: 'block max-w-md truncate text-fg-2', title: row.original.descripcion || '' }, row.original.descripcion || '—') },
  { id: 'estado', accessorFn: c => (c.activo ? 'Activo' : 'Inactivo'), header: 'Estado', cell: ({ getValue }) => h(StatusPill, { label: getValue(), tone: getValue() === 'Activo' ? 'ok' : 'muted' }) },
];

const open = ref(false);
const form = ref({});
function openSheet() {
  form.value = { codigo: '', nombre: '', descripcion: '', vida_util_dias: '', activo: true };
  open.value = true;
}
function submit() {
  const f = form.value;
  emit('save', {
    codigo: f.codigo.trim().toLowerCase(),
    nombre: f.nombre.trim(),
    descripcion: f.descripcion,
    vida_util_dias: f.vida_util_dias ? Number(f.vida_util_dias) : null,
    activo: f.activo,
  }, () => { open.value = false; });
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="items"
      :loading="loading"
      loading-text="Cargando categorías de EPP"
      search-placeholder="Buscar EPP"
      export-filename="categorias_epp"
      caption="Categorías de EPP"
      empty-title="Sin categorías de EPP"
      empty-description="Carga los catálogos base o crea la primera categoría."
    >
      <template v-if="canCreate" #toolbar>
        <PageAction>
          <Button @click="openSheet">
            <Plus aria-hidden="true" />
            Crear categoría
          </Button>
        </PageAction>
      </template>
    </DataTable>

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Crear categoría de EPP</SheetTitle>
          <SheetDescription>La vida útil sirve para avisar la reposición.</SheetDescription>
        </SheetHeader>
        <form id="epp-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submit">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Código" for="epp-codigo" required>
            <Input id="epp-codigo" v-model="form.codigo" required maxlength="80" class="font-mono" />
          </FormField>
          <FormField label="Nombre" for="epp-nombre" required>
            <Input id="epp-nombre" v-model="form.nombre" required maxlength="200" />
          </FormField>
          <FormField label="Vida útil (días)" for="epp-vida">
            <Input id="epp-vida" v-model="form.vida_util_dias" type="number" min="1" class="font-mono" />
          </FormField>
          <FormField label="Descripción" for="epp-desc" hint="Por ejemplo, la norma de certificación.">
            <Textarea id="epp-desc" v-model="form.descripcion" rows="3" maxlength="1000" />
          </FormField>
          <div class="flex items-center gap-2">
            <Checkbox id="epp-activo" v-model="form.activo" />
            <Label for="epp-activo">Activo</Label>
          </div>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="open = false">Cancelar</Button>
          <Button type="submit" form="epp-form" :disabled="saving || !form.codigo || !form.nombre">Crear</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
