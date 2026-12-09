<script setup>
// Equipos y maquinaria: catálogo, alta y ficha con asignaciones y documentos.
import { computed, h, ref } from 'vue';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { entityStatus } from './entityStatus';
import EquipmentDetailSheet from './EquipmentDetailSheet.vue';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import PageAction from '@/components/app/PageAction.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  companyId: { type: String, required: true },
  equipment: { type: Array, default: () => [] },
  types: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  loading: Boolean,
  canCreate: Boolean,
  canUpload: Boolean,
  canApprove: Boolean,
});
const emit = defineEmits(['changed']);

const KINDS = ['Maquinaria', 'Vehículo', 'Herramienta mayor', 'Equipo de izaje', 'Instrumento de medición'];
const STATES = [['operativo', 'Operativo'], ['mantencion', 'En mantención'], ['fuera_servicio', 'Fuera de servicio']];

const columns = [
  { accessorKey: 'codigo', header: 'Código', meta: { mono: true } },
  { accessorKey: 'nombre', header: 'Equipo', enableHiding: false },
  { accessorKey: 'tipo_equipo', header: 'Tipo' },
  { id: 'marca', accessorFn: e => [e.marca, e.modelo].filter(Boolean).join(' '), header: 'Marca y modelo' },
  { accessorKey: 'patente_o_serie', header: 'Patente o serie', meta: { mono: true } },
  { id: 'estado', accessorFn: e => entityStatus(e.estado)[0], header: 'Estado', cell: ({ row }) => h(StatusPill, { label: entityStatus(row.original.estado)[0], tone: entityStatus(row.original.estado)[1] }) },
];
const filters = computed(() => [
  { id: 'tipo_equipo', label: 'Tipo', options: [...new Set(props.equipment.map(e => e.tipo_equipo).filter(Boolean))].map(v => ({ label: v, value: v })) },
  { id: 'estado', label: 'Estado', options: STATES.map(s => ({ label: s[1], value: s[1] })) },
]);

const active = ref(null);
const detailOpen = ref(false);
function show(eq) {
  active.value = eq;
  detailOpen.value = true;
}

const newOpen = ref(false);
const form = ref({});
const saving = ref(false);
const formError = ref('');
function openNew() {
  form.value = { codigo: '', nombre: '', tipo_equipo: KINDS[0], marca: '', modelo: '', patente_o_serie: '', estado: 'operativo' };
  formError.value = '';
  newOpen.value = true;
}
async function create() {
  saving.value = true;
  formError.value = '';
  try {
    const created = await documentsApi.createEquipment(props.companyId, { ...form.value, codigo: form.value.codigo.trim().toLowerCase(), nombre: form.value.nombre.trim() });
    newOpen.value = false;
    toast.success('Equipo registrado.');
    emit('changed');
    if (created?.id) show(created);
  } catch (e) {
    formError.value = e?.message || 'No fue posible registrar el equipo.';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="equipment"
      :filters="filters"
      :loading="loading"
      loading-text="Cargando equipos"
      search-placeholder="Buscar equipo, código o patente"
      export-filename="equipos"
      caption="Equipos y maquinaria"
      empty-title="Sin equipos registrados"
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="show"
    >
      <template v-if="canCreate" #toolbar>
        <PageAction>
          <Button @click="openNew">
            <Plus aria-hidden="true" />
            Registrar equipo
          </Button>
        </PageAction>
      </template>
    </DataTable>

    <EquipmentDetailSheet
      v-model:open="detailOpen"
      :company-id="companyId"
      :equipment="active"
      :types="types"
      :obras="obras"
      :can-create="canCreate"
      :can-upload="canUpload"
      :can-approve="canApprove"
    />

    <Sheet v-model:open="newOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Registrar equipo</SheetTitle>
          <SheetDescription>Después podrás asignarlo a una obra y cargar sus documentos.</SheetDescription>
        </SheetHeader>
        <form id="eq-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="create">
          <p v-if="formError" role="alert" class="notice notice-bad">{{ formError }}</p>
          <div class="grid grid-cols-[8rem_1fr] gap-3">
            <FormField label="Código" for="eq-codigo" required>
              <Input id="eq-codigo" v-model="form.codigo" required maxlength="40" class="font-mono" />
            </FormField>
            <FormField label="Nombre" for="eq-nombre" required>
              <Input id="eq-nombre" v-model="form.nombre" required maxlength="150" />
            </FormField>
          </div>
          <FormField label="Tipo" for="eq-tipo">
            <NativeSelect id="eq-tipo" v-model="form.tipo_equipo" :options="KINDS" class="w-full" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Marca" for="eq-marca">
              <Input id="eq-marca" v-model="form.marca" maxlength="80" />
            </FormField>
            <FormField label="Modelo" for="eq-modelo">
              <Input id="eq-modelo" v-model="form.modelo" maxlength="80" />
            </FormField>
          </div>
          <FormField label="Patente o número de serie" for="eq-serie">
            <Input id="eq-serie" v-model="form.patente_o_serie" maxlength="60" class="font-mono" />
          </FormField>
          <FormField label="Estado" for="eq-estado">
            <NativeSelect id="eq-estado" v-model="form.estado" :options="STATES" class="w-full" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="newOpen = false">Cancelar</Button>
          <Button type="submit" form="eq-form" :disabled="saving || !form.codigo || !form.nombre">Registrar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
