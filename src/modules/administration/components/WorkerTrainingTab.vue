<script setup>
// Capacitaciones del trabajador e ingreso "hombre nuevo".
import { computed, h, ref } from 'vue';
import { toast } from 'vue-sonner';
import { Plus, UserPlus } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { fmtDate } from './workerFormat';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  trainings: { type: Array, default: () => [] },
  types: { type: Array, default: () => [] },
  assignments: { type: Array, default: () => [] },
  empresaId: { type: String, required: true },
  trabajadorId: { type: String, required: true },
  canManage: Boolean,
});
const emit = defineEmits(['changed']);

const TONES = { vigente: 'ok', aprobada: 'ok', por_vencer: 'warn', vencida: 'bad', observada: 'bad', reprobada: 'bad' };
const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '—');

const columns = [
  { accessorKey: 'tipo_capacitacion_nombre', header: 'Capacitación', enableHiding: false },
  { accessorKey: 'fecha_realizacion', header: 'Realizada', meta: { mono: true, csv: t => fmtDate(t.fecha_realizacion) }, cell: ({ row }) => fmtDate(row.original.fecha_realizacion) },
  { accessorKey: 'fecha_vencimiento', header: 'Vence', meta: { mono: true, csv: t => fmtDate(t.fecha_vencimiento) }, cell: ({ row }) => fmtDate(row.original.fecha_vencimiento) },
  { accessorKey: 'relator', header: 'Relator', cell: ({ row }) => row.original.relator || '—' },
  { accessorKey: 'calificacion', header: 'Resultado', cell: ({ row }) => row.original.calificacion ?? '—' },
  { id: 'estado', accessorFn: t => cap(t.estado), header: 'Estado', cell: ({ row, getValue }) => h(StatusPill, { label: getValue(), tone: TONES[row.original.estado] || 'neutral' }) },
];

const obras = computed(() => {
  const seen = new Set();
  return props.assignments.filter(a => a.obra_id && !seen.has(a.obra_id) && seen.add(a.obra_id));
});
const today = () => new Date().toISOString().slice(0, 10);
const empty = () => ({ tipo_capacitacion_id: '', obra_id: '', fecha_realizacion: today(), relator: '', calificacion: '', aprobado: true, firmado_asistencia: true, observaciones: '' });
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
  if (saving.value || !form.value.tipo_capacitacion_id) return;
  saving.value = true;
  error.value = '';
  try {
    await documentsApi.createWorkerTraining(props.empresaId, props.trabajadorId, {
      ...form.value,
      obra_id: form.value.obra_id || null,
      calificacion: form.value.calificacion === '' ? null : Number(form.value.calificacion),
      estado: form.value.aprobado ? 'vigente' : 'observada',
    });
    open.value = false;
    emit('changed');
    toast.success('Capacitación registrada.');
  } catch (e) {
    error.value = e?.message || 'No fue posible registrar la capacitación.';
  } finally {
    saving.value = false;
  }
}

const registering = ref(false);
async function hombreNuevo() {
  if (registering.value) return;
  registering.value = true;
  try {
    const activa = props.assignments.find(a => !a.fecha_fin || a.fecha_fin >= today());
    const res = await documentsApi.registerHombreNuevo(props.empresaId, props.trabajadorId, { obra_id: activa?.obra_id || null, fecha_ingreso: today() });
    emit('changed');
    toast.success(`Ingreso registrado: ${res?.documentos_inicializados || 0} documentos base, ${res?.induccion_registrada || 0} inducción y ${res?.epp_entregados || 0} EPP.`);
  } catch (e) {
    toast.error(e?.message || 'No fue posible registrar el ingreso.');
  } finally {
    registering.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="trainings"
      search-placeholder="Buscar capacitación"
      :export-filename="`capacitaciones_${trabajadorId}`"
      caption="Capacitaciones del trabajador"
      empty-title="Sin capacitaciones registradas"
    >
      <template v-if="canManage" #toolbar>
        <Button variant="outline" size="sm" :disabled="registering" @click="hombreNuevo">
          <UserPlus aria-hidden="true" />
          Registrar ingreso hombre nuevo
        </Button>
        <Button size="sm" @click="openSheet">
          <Plus aria-hidden="true" />
          Registrar capacitación
        </Button>
      </template>
    </DataTable>

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Registrar capacitación</SheetTitle>
          <SheetDescription>Inducción, charla o curso realizado por el trabajador.</SheetDescription>
        </SheetHeader>
        <form id="wt-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submit">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Tipo" for="wt-tipo" required>
            <NativeSelect id="wt-tipo" v-model="form.tipo_capacitacion_id" required placeholder="Selecciona un tipo" :options="types.map(t => [t.id, t.nombre])" class="w-full" />
          </FormField>
          <FormField label="Obra" for="wt-obra">
            <NativeSelect id="wt-obra" v-model="form.obra_id" placeholder="General" :options="obras.map(o => [o.obra_id, o.obra_nombre || o.obra_id])" class="w-full" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Fecha" for="wt-fecha" required>
              <Input id="wt-fecha" v-model="form.fecha_realizacion" type="date" required />
            </FormField>
            <FormField label="Nota (%)" for="wt-nota">
              <Input id="wt-nota" v-model="form.calificacion" type="number" min="0" max="100" inputmode="numeric" class="text-right font-mono tabular-nums" />
            </FormField>
          </div>
          <FormField label="Relator" for="wt-relator">
            <Input id="wt-relator" v-model="form.relator" maxlength="120" />
          </FormField>
          <div class="flex flex-col gap-2">
            <div class="flex items-center gap-2">
              <Checkbox id="wt-aprob" v-model="form.aprobado" />
              <Label for="wt-aprob">Aprobada</Label>
            </div>
            <div class="flex items-center gap-2">
              <Checkbox id="wt-firma" v-model="form.firmado_asistencia" />
              <Label for="wt-firma">Asistencia firmada</Label>
            </div>
          </div>
          <FormField label="Observaciones" for="wt-obs">
            <Textarea id="wt-obs" v-model="form.observaciones" rows="3" maxlength="1000" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="open = false">Cancelar</Button>
          <Button type="submit" form="wt-form" :disabled="saving || !form.tipo_capacitacion_id" :pending="saving">Registrar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
