<script setup>
// Inspecciones y checklists de obra: historial y registro de una inspección nueva.
import { computed, h, ref } from 'vue';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { fmtDate } from './workerFormat';
import { entityStatus } from './entityStatus';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import PageAction from '@/components/app/PageAction.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  companyId: { type: String, required: true },
  checklists: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  equipment: { type: Array, default: () => [] },
  loading: Boolean,
  canCreate: Boolean,
});
const emit = defineEmits(['changed']);

const TEMPLATES = [
  'Check-list pre-operacional de maquinaria o vehículo',
  'Inspección de arnés y sistema de detención de caídas',
  'Inspección de herramientas eléctricas y tableros provisorios',
  'Inspección de excavaciones, taludes y entibaciones',
  'Inspección de extintores, orden y aseo',
];

const columns = [
  { accessorKey: 'fecha', header: 'Fecha', meta: { mono: true, csv: c => fmtDate(c.fecha) }, cell: ({ row }) => fmtDate(row.original.fecha) },
  { accessorKey: 'tipo_checklist', header: 'Inspección', enableHiding: false },
  { id: 'obra', accessorFn: c => c.obra_nombre || 'General', header: 'Obra' },
  { id: 'equipo', accessorFn: c => c.equipo_nombre || '', header: 'Equipo', cell: ({ getValue }) => getValue() || h('span', { class: 'text-muted-foreground' }, '—') },
  { accessorKey: 'inspector', header: 'Inspector' },
  { id: 'resultado', accessorFn: c => entityStatus(c.resultado_global)[0], header: 'Resultado', cell: ({ row }) => h(StatusPill, { label: entityStatus(row.original.resultado_global)[0], tone: entityStatus(row.original.resultado_global)[1] }) },
  { accessorKey: 'hallazgos', header: 'Hallazgos', cell: ({ row }) => h('span', { class: 'block max-w-xs truncate text-fg-2', title: row.original.hallazgos || '' }, row.original.hallazgos || '—') },
];
const filters = computed(() => [
  { id: 'resultado', label: 'Resultado', options: [{ label: 'Conforme', value: 'Conforme' }, { label: 'No conforme', value: 'No conforme' }] },
  { id: 'obra', label: 'Obra', options: [...new Set(props.checklists.map(c => c.obra_nombre || 'General'))].map(v => ({ label: v, value: v })) },
]);

const open = ref(false);
const form = ref({});
const saving = ref(false);
const formError = ref('');
function openNew() {
  form.value = { tipo_checklist: TEMPLATES[0], obra_id: '', equipo_id: '', fecha: new Date().toISOString().slice(0, 10), inspector: '', resultado_global: 'conforme', hallazgos: '', medidas_correctivas: '' };
  formError.value = '';
  open.value = true;
}
async function save() {
  saving.value = true;
  formError.value = '';
  try {
    await documentsApi.createChecklist(props.companyId, { ...form.value, obra_id: form.value.obra_id || null, equipo_id: form.value.equipo_id || null });
    open.value = false;
    toast.success('Inspección registrada.');
    emit('changed');
  } catch (e) {
    formError.value = e?.message || 'No fue posible registrar la inspección.';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="checklists"
      :filters="filters"
      :loading="loading"
      loading-text="Cargando checklists"
      search-placeholder="Buscar inspección"
      export-filename="inspecciones"
      caption="Inspecciones y checklists"
      empty-title="Sin inspecciones registradas"
    >
      <template v-if="canCreate" #toolbar>
        <PageAction>
          <Button @click="openNew">
            <Plus aria-hidden="true" />
            Registrar inspección
          </Button>
        </PageAction>
      </template>
    </DataTable>

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[520px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Registrar inspección</SheetTitle>
          <SheetDescription>Anota lo que se observó en terreno. Si hay hallazgos, indica la medida correctiva.</SheetDescription>
        </SheetHeader>
        <form id="ck-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="save">
          <p v-if="formError" role="alert" class="notice notice-bad">{{ formError }}</p>
          <FormField label="Tipo de inspección" for="ck-tipo" required>
            <NativeSelect id="ck-tipo" v-model="form.tipo_checklist" required :options="TEMPLATES" class="w-full" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Obra" for="ck-obra">
              <NativeSelect id="ck-obra" v-model="form.obra_id" placeholder="General" :options="obras.map(o => [o.id, o.nombre])" class="w-full" />
            </FormField>
            <FormField label="Equipo" for="ck-eq">
              <NativeSelect id="ck-eq" v-model="form.equipo_id" placeholder="Ninguno" :options="equipment.map(e => [e.id, e.nombre])" class="w-full" />
            </FormField>
            <FormField label="Fecha" for="ck-fecha" required>
              <Input id="ck-fecha" v-model="form.fecha" type="date" required />
            </FormField>
            <FormField label="Resultado" for="ck-res" required>
              <NativeSelect id="ck-res" v-model="form.resultado_global" :options="[['conforme', 'Conforme'], ['no_conforme', 'No conforme']]" class="w-full" />
            </FormField>
          </div>
          <FormField label="Inspector" for="ck-insp" required>
            <Input id="ck-insp" v-model="form.inspector" required maxlength="150" />
          </FormField>
          <FormField label="Hallazgos" for="ck-hall">
            <Textarea id="ck-hall" v-model="form.hallazgos" rows="3" maxlength="2000" />
          </FormField>
          <FormField label="Medidas correctivas" for="ck-med">
            <Textarea id="ck-med" v-model="form.medidas_correctivas" rows="3" maxlength="2000" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="open = false">Cancelar</Button>
          <Button type="submit" form="ck-form" :disabled="saving || !form.inspector">Registrar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
