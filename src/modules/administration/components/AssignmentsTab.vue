<script setup>
// Asignaciones a una obra: historial, nueva asignación, cambio de cargo y término.
import { computed, h, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
import { workforceApi } from '../services/workforceApi';
import { fmtDate } from './workerFormat';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  empresaId: { type: String, required: true },
  obras: { type: Array, default: () => [] },
  workers: { type: Array, default: () => [] },
  cargos: { type: Array, default: () => [] },
  canEditFor: { type: Function, default: () => false },
});
const emit = defineEmits(['changed']);

const obraId = ref(props.obras[0]?.id || '');
const rows = ref([]);
const loading = ref(false);
const error = ref('');
const canEdit = computed(() => Boolean(obraId.value) && props.canEditFor(obraId.value));

async function load() {
  rows.value = [];
  if (!obraId.value) return;
  loading.value = true;
  error.value = '';
  try {
    rows.value = await workforceApi.asignaciones(props.empresaId, obraId.value);
  } catch (e) {
    error.value = e?.message || 'No fue posible cargar las asignaciones.';
  } finally {
    loading.value = false;
  }
}
watch(obraId, load, { immediate: true });
watch(() => props.obras, list => { if (!obraId.value && list[0]) obraId.value = list[0].id; });

const workerName = id => {
  const w = props.workers.find(x => String(x.id) === String(id));
  return w ? [w.nombres, w.apellido_paterno].filter(Boolean).join(' ') : `Trabajador ${id}`;
};
const cargoName = id => props.cargos.find(c => String(c.id) === String(id))?.nombre || `Cargo ${id}`;
const today = () => new Date().toISOString().slice(0, 10);

const columns = computed(() => [
  { id: 'trabajador', accessorFn: r => r.trabajador_nombre || workerName(r.trabajador_id), header: 'Trabajador', enableHiding: false },
  { id: 'cargo', accessorFn: r => r.cargo_nombre || cargoName(r.cargo_id), header: 'Cargo' },
  { accessorKey: 'fecha_inicio', header: 'Inicio', meta: { mono: true, csv: r => fmtDate(r.fecha_inicio) }, cell: ({ row }) => fmtDate(row.original.fecha_inicio) },
  { accessorKey: 'fecha_fin', header: 'Término', meta: { mono: true, csv: r => fmtDate(r.fecha_fin) }, cell: ({ row }) => fmtDate(row.original.fecha_fin) },
  { id: 'estado', accessorFn: r => (r.fecha_fin ? 'Terminada' : 'Vigente'), header: 'Estado', cell: ({ getValue }) => h(StatusPill, { label: getValue(), tone: getValue() === 'Vigente' ? 'ok' : 'muted' }) },
  ...(canEdit.value
    ? [{
        id: 'acciones', header: '', enableSorting: false, enableHiding: false, meta: { export: false },
        cell: ({ row }) => (row.original.fecha_fin ? null : h('div', { class: 'flex justify-end gap-1' }, [
          h(Button, { size: 'xs', variant: 'ghost', onClick: () => openChange(row.original) }, () => 'Cambiar cargo'),
          h(Button, { size: 'xs', variant: 'ghost', onClick: () => end(row.original) }, () => (confirmEnd.value === row.original.id ? 'Confirmar término' : 'Terminar')),
        ])),
      }]
    : []),
]);

// Nueva asignación
const newOpen = ref(false);
const form = ref({ trabajador_id: '', cargo_id: '', fecha_inicio: today(), observaciones: '' });
const saving = ref(false);
function openNew() {
  form.value = { trabajador_id: '', cargo_id: '', fecha_inicio: today(), observaciones: '' };
  error.value = '';
  newOpen.value = true;
}
async function saveNew() {
  saving.value = true;
  error.value = '';
  try {
    await workforceApi.createAsignacion(props.empresaId, obraId.value, { ...form.value, trabajador_id: String(form.value.trabajador_id), cargo_id: String(form.value.cargo_id) });
    newOpen.value = false;
    await load();
    emit('changed');
    toast.success('Asignación registrada.');
  } catch (e) {
    error.value = e?.message || 'No fue posible asignar.';
  } finally {
    saving.value = false;
  }
}

// Cambio de cargo
const changeOpen = ref(false);
const changing = ref(null);
const change = ref({ cargo_id: '', fecha_cambio: today() });
function openChange(r) {
  changing.value = r;
  change.value = { cargo_id: String(r.cargo_id), fecha_cambio: today() };
  error.value = '';
  changeOpen.value = true;
}
async function saveChange() {
  saving.value = true;
  error.value = '';
  try {
    await workforceApi.updateAsignacion(props.empresaId, obraId.value, changing.value.id, { cargo_id: String(change.value.cargo_id), fecha_cambio: change.value.fecha_cambio });
    changeOpen.value = false;
    await load();
    toast.success('Cambio de cargo registrado. Se conserva el historial.');
  } catch (e) {
    error.value = e?.message || 'No fue posible cambiar el cargo.';
  } finally {
    saving.value = false;
  }
}

// Término (dos clics para confirmar)
const confirmEnd = ref(null);
async function end(r) {
  if (confirmEnd.value !== r.id) { confirmEnd.value = r.id; return; }
  confirmEnd.value = null;
  try {
    await workforceApi.updateAsignacion(props.empresaId, obraId.value, r.id, { fecha_fin: today() });
    await load();
    emit('changed');
    toast.success('Asignación terminada con fecha de hoy.');
  } catch (e) {
    error.value = e?.message || 'No fue posible terminar la asignación.';
  }
}

const activeCargos = computed(() => props.cargos.filter(c => c.activo !== false).map(c => [String(c.id), c.nombre]));
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-end gap-3">
      <div class="flex flex-col gap-1.5">
        <Label for="as-obra" class="text-xs text-muted-foreground">Obra</Label>
        <NativeSelect id="as-obra" v-model="obraId" placeholder="Selecciona una obra" :options="obras.map(o => [o.id, o.nombre])" class="w-64 max-w-full" />
      </div>
    </div>
    <p v-if="!obras.length" class="text-sm text-muted-foreground">No tienes obras asignadas en tu sesión.</p>
    <p v-if="error && !newOpen && !changeOpen" role="alert" class="notice notice-bad">{{ error }}</p>

    <DataTable
      v-if="obraId"
      :columns="columns"
      :data="rows"
      :loading="loading"
      loading-text="Cargando asignaciones"
      :filters="[{ id: 'estado', label: 'Estado', options: [{ label: 'Vigente', value: 'Vigente' }, { label: 'Terminada', value: 'Terminada' }] }]"
      search-placeholder="Buscar trabajador"
      :export-filename="`asignaciones_${obraId}`"
      caption="Asignaciones de la obra"
      empty-title="Sin asignaciones en esta obra"
    >
      <template v-if="canEdit" #toolbar>
        <Button size="sm" @click="openNew">
          <Plus aria-hidden="true" />
          Asignar trabajador
        </Button>
      </template>
    </DataTable>

    <Sheet v-model:open="newOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Asignar trabajador</SheetTitle>
          <SheetDescription>{{ obras.find(o => o.id === obraId)?.nombre }}</SheetDescription>
        </SheetHeader>
        <form id="as-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="saveNew">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Trabajador" for="as-trab" required>
            <NativeSelect id="as-trab" v-model="form.trabajador_id" required placeholder="Selecciona" :options="workers.filter(w => w.activo !== false).map(w => [String(w.id), workerName(w.id)])" class="w-full" />
          </FormField>
          <FormField label="Cargo" for="as-cargo" required>
            <NativeSelect id="as-cargo" v-model="form.cargo_id" required placeholder="Selecciona" :options="activeCargos" class="w-full" />
          </FormField>
          <FormField label="Inicio" for="as-inicio" required>
            <Input id="as-inicio" v-model="form.fecha_inicio" type="date" required />
          </FormField>
          <FormField label="Observaciones" for="as-obs">
            <Textarea id="as-obs" v-model="form.observaciones" rows="3" maxlength="500" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="newOpen = false">Cancelar</Button>
          <Button type="submit" form="as-form" :disabled="saving || !form.trabajador_id || !form.cargo_id" :pending="saving">Asignar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>

    <Sheet v-model:open="changeOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Cambiar cargo</SheetTitle>
          <SheetDescription>{{ changing ? changing.trabajador_nombre || workerName(changing.trabajador_id) : '' }}</SheetDescription>
        </SheetHeader>
        <form id="as-change" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="saveChange">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Nuevo cargo" for="as-c-cargo" required>
            <NativeSelect id="as-c-cargo" v-model="change.cargo_id" required :options="activeCargos" class="w-full" />
          </FormField>
          <FormField label="Fecha del cambio" for="as-c-fecha" required>
            <Input id="as-c-fecha" v-model="change.fecha_cambio" type="date" required />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="changeOpen = false">Cancelar</Button>
          <Button type="submit" form="as-change" :disabled="saving" :pending="saving">Guardar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
