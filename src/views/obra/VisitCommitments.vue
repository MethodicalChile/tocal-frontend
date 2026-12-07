<script setup>
// Compromisos de visita. POST /resumen { action: agregar_compromiso_visita | toggle_compromiso_visita }.
import { computed, h, ref } from 'vue';
import { Plus } from '@lucide/vue';
import { daysFrom, fecha } from '@/lib/format';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const props = defineProps({
  visitas: { type: Object, default: null },
  saving: { type: Boolean, default: false },
  editable: { type: Boolean, default: true },
});
const emit = defineEmits(['add', 'toggle']);

const inAWeek = () => {
  const d = new Date(Date.now() + 7 * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const form = ref({ item: '', responsable: '', plazo: inAWeek() });
const touched = ref(false);
const itemError = computed(() => (touched.value && !form.value.item.trim() ? 'Describe el compromiso.' : ''));

const rows = computed(() => props.visitas?.compromisos || []);

function status(c) {
  if (c.resuelto) return { label: 'Cerrado', tone: 'ok' };
  // Respondido por la obra y a la espera del cierre del gerente (mismo ciclo que Compromisos).
  if (c.respondido) return { label: 'Respondido', tone: 'neutral' };
  const d = daysFrom(c.plazo);
  if (d !== null && d < 0) return { label: 'Atrasado', tone: 'bad' };
  return { label: 'Pendiente', tone: 'warn' };
}

const columns = [
  { accessorKey: 'item', header: 'Ítem', cell: ({ row }) => h('span', { class: 'line-clamp-2 min-w-48 whitespace-normal' }, row.original.item) },
  { accessorKey: 'responsable', header: 'Responsable', cell: ({ row }) => row.original.responsable || '—' },
  { accessorKey: 'plazo', header: 'Plazo', meta: { mono: true, csv: r => fecha(r.plazo) }, cell: ({ row }) => fecha(row.original.plazo) },
  {
    id: 'estado',
    accessorFn: r => status(r).label,
    header: 'Estado',
    cell: ({ row }) => h(StatusPill, status(row.original)),
  },
  // El estado se cambia con una acción neutra; el pill ya informa si está cerrado.
  ...(props.editable
    ? [{
        id: 'acciones',
        header: () => h('span', { class: 'sr-only' }, 'Acciones'),
        enableSorting: false,
        enableHiding: false,
        meta: { export: false, label: 'Acciones', mobile: false },
        cell: ({ row }) => h('div', { class: 'flex justify-end' }, h(Button, {
          size: 'xs',
          variant: 'ghost',
          disabled: props.saving,
          'aria-label': `${row.original.resuelto ? 'Reabrir' : 'Cerrar'} compromiso: ${row.original.item}`,
          onClick: e => { e.stopPropagation(); emit('toggle', row.original); },
        }, () => (row.original.resuelto ? 'Reabrir' : 'Cerrar'))),
      }]
    : []),
];

function submit() {
  touched.value = true;
  if (!form.value.item.trim()) return;
  emit('add', { ...form.value, origen: 'Visita gerencia terreno' });
  form.value = { item: '', responsable: '', plazo: inAWeek() };
  touched.value = false;
}
</script>

<template>
  <section aria-labelledby="compromisos-title" class="flex flex-col gap-3">


    <DataTable
      :columns="columns"
      :data="rows"
      :searchable="rows.length > 8"
      :column-toggle="false"
      export-filename="compromisos-visita"
      caption="Compromisos de visita a terreno"
      animate-rows
      empty-title="Sin compromisos registrados"
      empty-description="Agrega los acuerdos de la próxima visita a terreno."
    >
      <template #title>
        <h2 id="compromisos-title" class="text-base font-semibold text-fg">Compromisos de visita</h2>
        <p v-if="visitas?.glosa_ejecutiva" class="text-sm text-muted-fg">{{ visitas.glosa_ejecutiva }}</p>
      </template>
    </DataTable>

    <form
      v-if="editable"
      class="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_10rem_auto] sm:items-end"
      novalidate
      @submit.prevent="submit"
    >
      <div class="grid gap-1.5">
        <Label for="comp-item">Nuevo compromiso</Label>
        <Input
          id="comp-item"
          v-model="form.item"
          placeholder="Qué se acordó en la visita"
          :aria-invalid="Boolean(itemError) || undefined"
          aria-describedby="comp-item-error"
        />
        <p id="comp-item-error" class="min-h-0 text-xs text-bad" aria-live="polite">{{ itemError }}</p>
      </div>
      <div class="grid gap-1.5">
        <Label for="comp-resp">Responsable</Label>
        <Input id="comp-resp" v-model="form.responsable" placeholder="Quién lo cumple" />
        <span class="min-h-0" />
      </div>
      <div class="grid gap-1.5">
        <Label for="comp-plazo">Plazo</Label>
        <Input id="comp-plazo" v-model="form.plazo" type="date" />
        <span class="min-h-0" />
      </div>
      <div class="grid gap-1.5">
        <Button type="submit" variant="outline" :disabled="saving">
          <Plus aria-hidden="true" />
          Agregar
        </Button>
        <span class="min-h-0" />
      </div>
    </form>
  </section>
</template>
