<script setup>
// Capacitaciones: tipos (con vigencia y horas) y requisitos por cargo y obra.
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

defineProps({
  types: { type: Array, default: () => [] },
  requirements: { type: Array, default: () => [] },
  cargos: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  loading: Boolean,
  saving: Boolean,
  canCreate: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['save-type', 'save-requirement']);

const pill = (ok, yes, no) => h(StatusPill, { label: ok ? yes : no, tone: ok ? 'ok' : 'muted' });

const typeColumns = [
  { accessorKey: 'nombre', header: 'Capacitación', enableHiding: false },
  { accessorKey: 'codigo', header: 'Código', meta: { mono: true, code: true } },
  { id: 'vigencia', accessorFn: t => t.vigencia_meses || 0, header: 'Vigencia', meta: { align: 'right', csv: t => (t.vigencia_meses ? `${t.vigencia_meses} meses` : 'Permanente') }, cell: ({ row }) => (row.original.vigencia_meses ? `${row.original.vigencia_meses} meses` : 'Permanente') },
  { id: 'horas', accessorFn: t => t.horas_duracion || 0, header: 'Horas', meta: { align: 'right' }, cell: ({ row }) => (row.original.horas_duracion ? String(row.original.horas_duracion) : '—') },
  { id: 'estado', accessorFn: t => (t.activo ? 'Activo' : 'Inactivo'), header: 'Estado', cell: ({ row }) => pill(row.original.activo, 'Activo', 'Inactivo') },
];
const reqColumns = [
  { id: 'capacitacion', accessorFn: r => r.tipo_capacitacion_nombre || '', header: 'Capacitación', enableHiding: false },
  { id: 'cargo', accessorFn: r => r.cargo_nombre || 'Todos los cargos', header: 'Cargo' },
  { id: 'obra', accessorFn: r => r.obra_nombre || 'Todas las obras', header: 'Obra' },
  { id: 'obligatorio', accessorFn: r => (r.obligatorio ? 'Obligatoria' : 'Opcional'), header: 'Exigencia', cell: ({ row }) => pill(row.original.obligatorio, 'Obligatoria', 'Opcional') },
];

const typeOpen = ref(false);
const typeForm = ref({});
function openType() {
  typeForm.value = { codigo: '', nombre: '', descripcion: '', vigencia_meses: '', horas_duracion: 1, activo: true };
  typeOpen.value = true;
}
function submitType() {
  const f = typeForm.value;
  emit('save-type', {
    codigo: f.codigo.trim().toLowerCase(),
    nombre: f.nombre.trim(),
    descripcion: f.descripcion,
    vigencia_meses: f.vigencia_meses ? Number(f.vigencia_meses) : null,
    horas_duracion: Number(f.horas_duracion) || 1,
    activo: f.activo,
  }, () => { typeOpen.value = false; });
}

const reqOpen = ref(false);
const reqForm = ref({});
function openReq() {
  reqForm.value = { tipo_capacitacion_id: '', cargo_id: '', obra_id: '', obligatorio: true, activo: true };
  reqOpen.value = true;
}
function submitReq() {
  const f = reqForm.value;
  emit('save-requirement', { ...f, cargo_id: f.cargo_id || null, obra_id: f.obra_id || null }, () => { reqOpen.value = false; });
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <section aria-labelledby="cap-tipos" class="flex flex-col gap-3">
      <h2 id="cap-tipos" class="text-base font-semibold">Tipos de capacitación</h2>
      <DataTable
        :columns="typeColumns"
        :data="types"
        :loading="loading"
        loading-text="Cargando tipos de capacitación"
        search-placeholder="Buscar capacitación"
        export-filename="tipos_capacitacion"
        caption="Tipos de capacitación"
        empty-title="Sin tipos de capacitación"
      >
        <template v-if="canCreate" #toolbar>
          <PageAction>
            <Button @click="openType">
              <Plus aria-hidden="true" />
              Crear tipo
            </Button>
          </PageAction>
        </template>
      </DataTable>
    </section>

    <section aria-labelledby="cap-req" class="flex flex-col gap-3">
      <h2 id="cap-req" class="text-base font-semibold">Requisitos por cargo y obra</h2>
      <DataTable
        :columns="reqColumns"
        :data="requirements"
        :loading="loading"
        loading-text="Cargando requisitos de capacitación"
        search-placeholder="Buscar requisito"
        export-filename="requisitos_capacitacion"
        caption="Requisitos de capacitación"
        empty-title="Sin requisitos de capacitación"
      >
        <template v-if="canCreate" #toolbar>
          <Button size="sm" variant="outline" :disabled="!types.length" @click="openReq">
            <Plus aria-hidden="true" />
            Crear requisito
          </Button>
        </template>
      </DataTable>
    </section>

    <Sheet v-model:open="typeOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Crear tipo de capacitación</SheetTitle>
          <SheetDescription>Sin vigencia, la capacitación no vence.</SheetDescription>
        </SheetHeader>
        <form id="ct-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submitType">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Código" for="ct-codigo" required>
            <Input id="ct-codigo" v-model="typeForm.codigo" required maxlength="80" class="font-mono" />
          </FormField>
          <FormField label="Nombre" for="ct-nombre" required>
            <Input id="ct-nombre" v-model="typeForm.nombre" required maxlength="200" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Vigencia (meses)" for="ct-vig">
              <Input id="ct-vig" v-model="typeForm.vigencia_meses" type="number" min="1" class="font-mono" />
            </FormField>
            <FormField label="Duración (horas)" for="ct-horas">
              <Input id="ct-horas" v-model="typeForm.horas_duracion" type="number" min="1" class="font-mono" />
            </FormField>
          </div>
          <FormField label="Descripción" for="ct-desc">
            <Textarea id="ct-desc" v-model="typeForm.descripcion" rows="3" maxlength="1000" />
          </FormField>
          <div class="flex items-center gap-2">
            <Checkbox id="ct-activo" v-model="typeForm.activo" />
            <Label for="ct-activo">Activo</Label>
          </div>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="typeOpen = false">Cancelar</Button>
          <Button type="submit" form="ct-form" :disabled="saving || !typeForm.codigo || !typeForm.nombre">Crear</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>

    <Sheet v-model:open="reqOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Crear requisito de capacitación</SheetTitle>
          <SheetDescription>Sin cargo aplica a todos; sin obra, a todas las obras.</SheetDescription>
        </SheetHeader>
        <form id="cr-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submitReq">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Capacitación" for="cr-tipo" required>
            <NativeSelect id="cr-tipo" v-model="reqForm.tipo_capacitacion_id" required placeholder="Selecciona" :options="types.filter(t => t.activo !== false).map(t => [t.id, t.nombre])" class="w-full" />
          </FormField>
          <FormField label="Cargo" for="cr-cargo">
            <NativeSelect id="cr-cargo" v-model="reqForm.cargo_id" placeholder="Todos los cargos" :options="cargos.map(c => [c.id, c.nombre])" class="w-full" />
          </FormField>
          <FormField label="Obra" for="cr-obra">
            <NativeSelect id="cr-obra" v-model="reqForm.obra_id" placeholder="Todas las obras" :options="obras.map(o => [o.id, o.nombre])" class="w-full" />
          </FormField>
          <div class="flex items-center gap-2">
            <Checkbox id="cr-oblig" v-model="reqForm.obligatorio" />
            <Label for="cr-oblig">Obligatoria</Label>
          </div>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="reqOpen = false">Cancelar</Button>
          <Button type="submit" form="cr-form" :disabled="saving || !reqForm.tipo_capacitacion_id">Crear</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
