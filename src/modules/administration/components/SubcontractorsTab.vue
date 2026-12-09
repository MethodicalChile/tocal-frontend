<script setup>
// Subcontratistas y certificados F30 / F30-1 por período, y matriz de documentos por trabajador (anexo 1 MPS).
import { computed, h, ref } from 'vue';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { entityStatus } from './entityStatus';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import PageAction from '@/components/app/PageAction.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { percent, rut as fmtRut } from '@/lib/format';

const props = defineProps({
  companyId: { type: String, required: true },
  data: { type: Object, default: null },
  obras: { type: Array, default: () => [] },
  loading: Boolean,
  canCreate: Boolean,
});
const emit = defineEmits(['changed']);

const subcontractors = computed(() => props.data?.subcontratistas || []);
const matrix = computed(() => props.data?.matriz_anexo1_trabajadores || []);

// Los certificados llegan como booleano o como estado de texto.
const cert = v => (v === true ? ['Vigente', 'ok'] : v === false ? ['Pendiente', 'bad'] : entityStatus(v));
const certCell = key => ({ row }) => h(StatusPill, { label: cert(row.original[key])[0], tone: cert(row.original[key])[1] });

const subColumns = [
  { accessorKey: 'razon_social', header: 'Empresa', enableHiding: false },
  { accessorKey: 'rut', header: 'RUT', meta: { mono: true }, cell: ({ row }) => fmtRut(row.original.rut) },
  { accessorKey: 'especialidad', header: 'Especialidad' },
  { accessorKey: 'obra_nombre', header: 'Obra' },
  { accessorKey: 'dotacion', header: 'Dotación', meta: { align: 'right' } },
  { accessorKey: 'periodo_certificacion', header: 'Período' },
  { id: 'f30', accessorFn: s => cert(s.f30_1_6)[0], header: 'F30', cell: certCell('f30_1_6') },
  { id: 'f301', accessorFn: s => cert(s.f30_1_1_7)[0], header: 'F30-1', cell: certCell('f30_1_1_7') },
  { accessorKey: 'folio_f30_1', header: 'Folio F30-1', meta: { mono: true }, cell: ({ row }) => row.original.folio_f30_1 || h('span', { class: 'text-muted-foreground' }, '—') },
  { id: 'pago', accessorFn: s => s.estado_pago_mandante || '', header: 'Pago', cell: ({ row }) => (row.original.estado_pago_mandante ? h(StatusPill, { label: row.original.estado_pago_mandante, tone: entityStatus(row.original.estado_pago_mandante)[1] }) : '—') },
];

const MATRIX_KEYS = [
  ['c_2_1_contrato', 'Contrato'],
  ['c_2_2_descriptor', 'Descriptor'],
  ['c_2_3_asistencia', 'Asistencia'],
  ['c_2_4_irl', 'ODI'],
  ['c_2_7_riohs', 'RIOHS'],
  ['c_2_8_epp', 'EPP'],
  ['c_2_14_examen', 'Examen'],
  ['c_2_16_licencia', 'Licencia'],
];
const matrixColumns = computed(() => [
  { accessorKey: 'nombre', header: 'Trabajador', enableHiding: false },
  { accessorKey: 'cargo', header: 'Cargo' },
  { accessorKey: 'obra', header: 'Obra' },
  ...MATRIX_KEYS.filter(([k]) => matrix.value.some(r => r[k] !== undefined)).map(([k, label]) => ({
    accessorKey: k,
    header: label,
    cell: ({ row }) => {
      const v = row.original[k];
      if (v === undefined || v === null || v === '') return h('span', { class: 'text-muted-foreground' }, '—');
      const ok = v === true || /^(ok|si|sí|vigente|aprobado|cumple)$/i.test(String(v));
      return h('span', { class: ok ? 'text-ok' : 'text-bad' }, ok ? 'Sí' : 'No');
    },
  })),
  { accessorKey: 'porcentaje_cumplimiento', header: 'Cumplimiento', meta: { align: 'right', csv: r => percent(r.porcentaje_cumplimiento) }, cell: ({ row }) => percent(row.original.porcentaje_cumplimiento ?? 0) },
]);

const open = ref(false);
const form = ref({});
const saving = ref(false);
const formError = ref('');
function openNew() {
  form.value = { rut: '', razon_social: '', especialidad: '', obra_nombre: props.obras[0]?.nombre || '', dotacion: 1, periodo_certificacion: new Date().toISOString().slice(0, 7), contrato_eecc_1_2: 'vigente', f30_1_6: 'vigente', f30_1_1_7: 'vigente', folio_f30_1: '' };
  formError.value = '';
  open.value = true;
}
async function save() {
  saving.value = true;
  formError.value = '';
  try {
    await documentsApi.saveSubcontractor(props.companyId, form.value);
    open.value = false;
    toast.success('Subcontratista registrado.');
    emit('changed');
  } catch (e) {
    formError.value = e?.message || 'No fue posible registrar el subcontratista.';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <section aria-labelledby="sc-titulo" class="flex flex-col gap-3">
      <h2 id="sc-titulo" class="text-base font-semibold">Subcontratistas y certificados F30</h2>
      <DataTable
        :columns="subColumns"
        :data="subcontractors"
        :loading="loading"
        loading-text="Cargando subcontratistas"
        search-placeholder="Buscar subcontratista"
        export-filename="subcontratistas_f30"
        caption="Subcontratistas"
        empty-title="Sin subcontratistas registrados"
      >
        <template v-if="canCreate" #toolbar>
          <PageAction>
            <Button @click="openNew">
              <Plus aria-hidden="true" />
              Registrar subcontratista
            </Button>
          </PageAction>
        </template>
      </DataTable>
    </section>

    <section aria-labelledby="mx-titulo" class="flex flex-col gap-3">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <div class="grid gap-0.5">
          <h2 id="mx-titulo" class="text-base font-semibold">Documentos por trabajador</h2>
          <p class="text-sm text-muted-foreground">Anexo 1 del mandante.</p>
        </div>
        <p v-if="data?.porcentaje_global_mps != null" class="text-sm tabular-nums text-muted-foreground">Cumplimiento global {{ percent(data.porcentaje_global_mps) }}</p>
      </div>
      <DataTable
        :columns="matrixColumns"
        :data="matrix"
        :loading="loading"
        loading-text="Cargando matriz de cumplimiento"
        row-key="trabajador_id"
        search-placeholder="Buscar trabajador"
        export-filename="anexo1_matriz_trabajadores"
        caption="Matriz de documentos por trabajador"
        empty-title="Sin trabajadores en la matriz"
      />
    </section>

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Registrar subcontratista</SheetTitle>
          <SheetDescription>Registra el estado de los certificados del período. El mandante libera el pago con el F30-1 al día.</SheetDescription>
        </SheetHeader>
        <form id="sc-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="save">
          <p v-if="formError" role="alert" class="notice notice-bad">{{ formError }}</p>
          <FormField label="Razón social" for="sc-rs" required>
            <Input id="sc-rs" v-model.trim="form.razon_social" required maxlength="200" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="RUT" for="sc-rut" required>
              <Input id="sc-rut" v-model.trim="form.rut" required maxlength="14" class="font-mono" />
            </FormField>
            <FormField label="Dotación" for="sc-dot">
              <Input id="sc-dot" v-model.number="form.dotacion" type="number" min="1" class="font-mono" />
            </FormField>
          </div>
          <FormField label="Especialidad" for="sc-esp" required>
            <Input id="sc-esp" v-model.trim="form.especialidad" required maxlength="150" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Obra" for="sc-obra">
              <NativeSelect id="sc-obra" v-model="form.obra_nombre" :options="obras.map(o => [o.nombre, o.nombre])" class="w-full" />
            </FormField>
            <FormField label="Período" for="sc-per">
              <Input id="sc-per" v-model="form.periodo_certificacion" type="month" />
            </FormField>
            <FormField label="Certificado F30" for="sc-f30">
              <NativeSelect id="sc-f30" v-model="form.f30_1_6" :options="[['vigente', 'Vigente sin multas'], ['observado', 'Observado'], ['pendiente', 'Pendiente']]" class="w-full" />
            </FormField>
            <FormField label="Certificado F30-1" for="sc-f301">
              <NativeSelect id="sc-f301" v-model="form.f30_1_1_7" :options="[['vigente', 'Cotizaciones al día'], ['pendiente', 'Pendiente del mes'], ['observado', 'Con deuda previsional']]" class="w-full" />
            </FormField>
          </div>
          <FormField label="Folio F30-1" for="sc-folio">
            <Input id="sc-folio" v-model.trim="form.folio_f30_1" maxlength="60" class="font-mono" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="open = false">Cancelar</Button>
          <Button type="submit" form="sc-form" :disabled="saving || !form.razon_social || !form.rut">Registrar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
