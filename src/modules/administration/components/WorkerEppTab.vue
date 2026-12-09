<script setup>
// EPP del trabajador: tallas registradas, entregas y registro de una entrega nueva.
import { h, ref } from 'vue';
import { toast } from 'vue-sonner';
import { Plus, Printer } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { fmtDate } from './workerFormat';
import { printTable } from './download';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  deliveries: { type: Array, default: () => [] },
  categories: { type: Array, default: () => [] },
  contrato: { type: Object, default: null },
  workerName: { type: String, default: '' },
  empresaId: { type: String, required: true },
  trabajadorId: { type: String, required: true },
  canManage: Boolean,
});
const emit = defineEmits(['changed']);

const elemento = e => e.categoria_epp_nombre || e.categoria_nombre || e.elemento || '—';
const columns = [
  { id: 'elemento', accessorFn: elemento, header: 'Elemento', enableHiding: false, cell: ({ row }) => h('span', { class: 'flex flex-col leading-tight' }, [h('span', elemento(row.original)), row.original.elemento && row.original.elemento !== elemento(row.original) ? h('span', { class: 'text-xs text-muted-foreground' }, row.original.elemento) : null]) },
  { id: 'talla', accessorFn: e => e.talla || e.talla_o_serie || '—', header: 'Talla' },
  { accessorKey: 'cantidad', header: 'Cant.', meta: { align: 'right' } },
  { accessorKey: 'fecha_entrega', header: 'Entrega', meta: { mono: true, csv: e => fmtDate(e.fecha_entrega) }, cell: ({ row }) => fmtDate(row.original.fecha_entrega) },
  { accessorKey: 'fecha_vencimiento', header: 'Reposición', meta: { mono: true, csv: e => fmtDate(e.fecha_vencimiento) }, cell: ({ row }) => fmtDate(row.original.fecha_vencimiento) },
  { id: 'firma', accessorFn: e => (e.firmado_recepcion ? 'Firmada' : 'Sin firma'), header: 'Recepción', cell: ({ row, getValue }) => h(StatusPill, { label: getValue(), tone: row.original.firmado_recepcion ? 'ok' : 'warn' }) },
];

const tallas = () => {
  const c = props.contrato || {};
  return [
    { label: 'Calzado', value: c.talla_calzado },
    { label: 'Camisa o geólogo', value: c.talla_camisa_geologo },
    { label: 'Pantalón', value: c.talla_pantalon },
    { label: 'Guantes', value: c.talla_guantes },
  ];
};

const today = () => new Date().toISOString().slice(0, 10);
const empty = () => ({ categoria_id: '', descripcion_elemento: '', talla: '', cantidad: 1, fecha_entrega: today(), firmado_recepcion: true });
const form = ref(empty());
const open = ref(false);
const saving = ref(false);
const error = ref('');

function openSheet() {
  form.value = empty();
  error.value = '';
  open.value = true;
}

async function submit() {
  if (saving.value || !form.value.categoria_id) return;
  saving.value = true;
  error.value = '';
  try {
    await documentsApi.createWorkerEpp(props.empresaId, props.trabajadorId, { ...form.value, cantidad: Number(form.value.cantidad) || 1 });
    open.value = false;
    emit('changed');
    toast.success('Entrega de EPP registrada.');
  } catch (e) {
    error.value = e?.message || 'No fue posible registrar la entrega.';
  } finally {
    saving.value = false;
  }
}

function printForm() {
  printTable({
    title: `Entrega de EPP · ${props.workerName}`,
    subtitle: 'Art. 68 Ley 16.744 · Art. 53 DS 594. Firma del trabajador al recibir.',
    columns: ['N.º', 'Elemento', 'Talla', 'Cant.', 'Entrega', 'Recepción'],
    rows: props.deliveries.map((e, i) => [i + 1, elemento(e), e.talla || '—', e.cantidad || 1, fmtDate(e.fecha_entrega), e.firmado_recepcion ? 'Firmada' : 'Pendiente']),
  });
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <section v-if="contrato" class="flex flex-col gap-3" aria-labelledby="we-tallas">
      <h2 id="we-tallas" class="text-base font-semibold text-fg">Tallas</h2>
      <KeyValueList :items="tallas()" />
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="we-entregas">
      <h2 id="we-entregas" class="text-base font-semibold text-fg">Entregas</h2>
      <DataTable
        :columns="columns"
        :data="deliveries"
        search-placeholder="Buscar elemento"
        :export-filename="`epp_${trabajadorId}`"
        caption="Entregas de EPP"
        empty-title="Sin entregas registradas"
      >
        <template #toolbar>
          <Button variant="outline" size="sm" :disabled="!deliveries.length" @click="printForm">
            <Printer aria-hidden="true" />
            Imprimir PDF
          </Button>
          <Button v-if="canManage" size="sm" @click="openSheet">
            <Plus aria-hidden="true" />
            Registrar entrega
          </Button>
        </template>
      </DataTable>
    </section>

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Registrar entrega de EPP</SheetTitle>
          <SheetDescription>La entrega es gratuita y queda con la firma de recepción.</SheetDescription>
        </SheetHeader>
        <form id="we-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submit">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Categoría" for="we-cat" required>
            <NativeSelect id="we-cat" v-model="form.categoria_id" required placeholder="Selecciona una categoría" :options="categories.map(c => [c.id, c.nombre])" class="w-full" />
          </FormField>
          <FormField label="Descripción" for="we-desc">
            <Input id="we-desc" v-model="form.descripcion_elemento" maxlength="160" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Talla" for="we-talla">
              <Input id="we-talla" v-model="form.talla" maxlength="20" />
            </FormField>
            <FormField label="Cantidad" for="we-cant">
              <Input id="we-cant" v-model="form.cantidad" type="number" min="1" inputmode="numeric" class="text-right font-mono tabular-nums" />
            </FormField>
          </div>
          <FormField label="Fecha de entrega" for="we-fecha" required>
            <Input id="we-fecha" v-model="form.fecha_entrega" type="date" required />
          </FormField>
          <div class="flex items-center gap-2">
            <Checkbox id="we-firma" v-model="form.firmado_recepcion" />
            <Label for="we-firma">Recepción firmada</Label>
          </div>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="open = false">Cancelar</Button>
          <Button type="submit" form="we-form" :disabled="saving || !form.categoria_id" :pending="saving">Registrar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
