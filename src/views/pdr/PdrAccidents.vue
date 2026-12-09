<script setup>
// Accidentes e incidentes de la obra (DIAT). La tabla no muestra RUT; la lesión queda solo en el registro.
import { computed, h, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { Plus } from '@lucide/vue';
import { fecha, num } from '@/lib/format';
import { documentsApi } from '@/modules/administration/services/documentsApi';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { db, esGrave } from '@/maquetas/store';

const props = defineProps({
  empresaId: { type: String, default: '' },
  obraId: { type: String, default: '' },
  editable: { type: Boolean, default: false },
});

const list = ref([]);
const loading = ref(false);
const open = ref(false);
const saving = ref(false);
const touched = ref(false);

const blank = () => ({
  fecha: new Date().toISOString().slice(0, 10),
  hora: '',
  trabajador_nombre: '',
  rut: '',
  cargo: '',
  jefe_directo: '',
  tipo_evento: 'Accidente CTP',
  circunstancia: '',
  parte_cuerpo: '',
  dias_perdidos: 0,
  folio_diat: '',
  medidas_correctivas: '',
});
const form = ref(blank());

async function load() {
  if (!props.empresaId || !props.obraId) return;
  loading.value = true;
  try {
    const res = await documentsApi.accidentsDs67(props.empresaId, { obra_id: props.obraId });
    list.value = res?.results || [];
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}
watch(() => [props.empresaId, props.obraId], load, { immediate: true });

const errors = computed(() => {
  if (!touched.value) return {};
  const e = {};
  if (!form.value.fecha) e.fecha = 'Indica la fecha del evento.';
  if (!form.value.trabajador_nombre.trim()) e.trabajador_nombre = 'Indica el nombre del trabajador.';
  if (Number(form.value.dias_perdidos) < 0) e.dias_perdidos = 'No puede ser negativo.';
  return e;
});

async function submit() {
  touched.value = true;
  if (Object.keys(errors.value).length) return;
  saving.value = true;
  try {
    await documentsApi.createAccidentDs67(props.empresaId, { ...form.value, obra_id: props.obraId });
    toast.success('Evento registrado');
    open.value = false;
    form.value = blank();
    touched.value = false;
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible registrar el evento.');
  } finally {
    saving.value = false;
  }
}

// La API de DS 67 no trae la gravedad: sale del registro del evento o del campo gravedad.
const grave = r => (r.gravedad ? ['grave', 'fatal'].includes(r.gravedad) : db.accidentes.some(ev => ev.folio === r.folio_evento && esGrave(ev)));

const columns = [
  { accessorKey: 'fecha', header: 'Fecha', meta: { mono: true, csv: r => fecha(r.fecha) }, cell: ({ row }) => fecha(row.original.fecha) },
  { accessorKey: 'folio_evento', header: 'Folio', meta: { mono: true }, cell: ({ row }) => row.original.folio_evento || '—' },
  { accessorKey: 'trabajador_nombre', header: 'Trabajador' },
  // Un accidente grave o fatal obliga a suspender la faena y avisar a la autoridad: se marca en la fila.
  {
    accessorKey: 'tipo_evento',
    header: 'Tipo',
    meta: { csv: r => (grave(r) ? `${r.tipo_evento}, grave` : r.tipo_evento) },
    cell: ({ row }) => h('span', { class: 'inline-flex items-center gap-2 whitespace-nowrap' }, [
      row.original.tipo_evento || '—',
      grave(row.original)
        ? h('span', { class: 'tag', 'data-grave': '' }, [h('span', { class: 'size-2 rounded-full bg-bad', 'aria-hidden': 'true' }), 'Grave'])
        : null,
    ]),
  },
  // Sin licencia médica aún, los días perdidos no se conocen: "Por determinar", nunca 0.
  { accessorKey: 'dias_perdidos', header: 'Días perdidos', meta: { align: 'right' }, cell: ({ row }) => (row.original.dias_perdidos == null ? 'Por determinar' : num(row.original.dias_perdidos)) },
  { accessorKey: 'folio_diat', header: 'Folio DIAT', meta: { mono: true }, cell: ({ row }) => row.original.folio_diat || 'Pendiente' },
  {
    accessorKey: 'estado_investigacion',
    header: 'Investigación',
    cell: ({ row }) => h(StatusPill, { status: row.original.estado_investigacion || 'Pendiente', tone: /cerrad/i.test(row.original.estado_investigacion || '') ? 'neutral' : 'warn' }),
  },
];

const FIELDS = [
  ['fecha', 'Fecha', 'date'],
  ['hora', 'Hora', 'time'],
  ['trabajador_nombre', 'Trabajador', 'text'],
  ['rut', 'RUT', 'text'],
  ['cargo', 'Cargo', 'text'],
  ['jefe_directo', 'Jefe directo', 'text'],
  ['tipo_evento', 'Tipo de evento', 'text'],
  ['circunstancia', 'Circunstancia', 'text'],
  ['parte_cuerpo', 'Parte del cuerpo', 'text'],
  ['dias_perdidos', 'Días perdidos', 'number'],
  ['folio_diat', 'Folio DIAT', 'text'],
];
</script>

<template>
  <section aria-labelledby="accidentes-title" class="flex flex-col gap-3">
    <DataTable
      :columns="columns"
      :data="list"
      :loading="loading"
      loading-text="Cargando accidentes"
      :searchable="list.length > 8"
      :page-size="10"
      export-filename="accidentes-obra"
      caption="Accidentes e incidentes de la obra"
      empty-title="Sin accidentes registrados"
    >
      <template #title>
        <h2 id="accidentes-title" class="text-base font-semibold text-fg">Accidentes e incidentes</h2>
      </template>
      <template v-if="editable && empresaId" #toolbar>
        <Button variant="outline" size="sm" @click="open = true">
          <Plus aria-hidden="true" />
          Registrar evento
        </Button>
      </template>
    </DataTable>

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Registrar evento</SheetTitle>
          <SheetDescription>Accidente o incidente en la obra. Los datos de salud se guardan solo en este registro.</SheetDescription>
        </SheetHeader>
        <form id="accidente-form" class="grid flex-1 content-start gap-3 overflow-y-auto p-4 sm:grid-cols-2" novalidate @submit.prevent="submit">
          <div v-for="[name, label, type] in FIELDS" :key="name" class="grid content-start gap-1.5">
            <Label :for="`acc-${name}`">{{ label }}</Label>
            <Input
              :id="`acc-${name}`"
              v-model="form[name]"
              :type="type"
              :aria-invalid="Boolean(errors[name]) || undefined"
            />
            <p v-if="errors[name]" class="text-xs text-bad">{{ errors[name] }}</p>
          </div>
          <div class="grid gap-1.5 sm:col-span-2">
            <Label for="acc-medidas">Medidas correctivas</Label>
            <Textarea id="acc-medidas" v-model="form.medidas_correctivas" rows="3" />
          </div>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" type="button" @click="open = false">Cancelar</Button>
          <Button type="submit" form="accidente-form" :disabled="saving" :pending="saving">Registrar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </section>
</template>
