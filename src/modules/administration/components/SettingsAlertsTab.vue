<script setup>
// Alertas de vencimiento: tres umbrales de aviso y la lista de alertas activas.
import { computed, h, ref, watch } from 'vue';
import { RefreshCw } from '@lucide/vue';
import { fmtDate, daysLabel } from './workerFormat';
import FormField from './FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const props = defineProps({
  config: { type: Object, default: () => ({}) },
  alerts: { type: Array, default: () => [] },
  summary: { type: Object, default: () => ({}) },
  loading: Boolean,
  saving: Boolean,
  canConfigure: Boolean,
});
const emit = defineEmits(['save', 'sync', 'mark']);

const form = ref({ u1: 30, u2: 15, u3: 7, notificar_vencidos: true, activo: true });
watch(() => props.config, cfg => {
  const d = Array.isArray(cfg?.dias_anticipacion) ? cfg.dias_anticipacion : [cfg?.dias_aviso_previo || 30, 15, cfg?.dias_aviso_critico || 7];
  form.value = { u1: d[0] || 30, u2: d[1] || 15, u3: d[2] || 7, notificar_vencidos: cfg?.notificar_vencidos !== false, activo: cfg?.activo !== false };
}, { immediate: true });

function submit() {
  const dias = [form.value.u1, form.value.u2, form.value.u3].map(Number).filter(n => n >= 1 && n <= 365);
  emit('save', { dias_anticipacion: dias, notificar_vencidos: form.value.notificar_vencidos, activo: form.value.activo });
}

const level = a => (a.nivel === 'vencido' ? ['Vencido', 'bad'] : ['Por vencer', 'warn']);
const columns = computed(() => [
  { accessorKey: 'titulo', header: 'Documento', enableHiding: false, meta: { class: 'max-w-0 w-full' }, cell: ({ row }) => h('span', { class: 'block truncate', title: row.original.mensaje || row.original.titulo }, row.original.titulo) },
  { id: 'nivel', accessorFn: a => level(a)[0], header: 'Nivel', cell: ({ row }) => h(StatusPill, { label: level(row.original)[0], tone: level(row.original)[1] }) },
  { id: 'obra', accessorFn: a => a.obra_nombre || 'General', header: 'Obra' },
  {
    accessorKey: 'fecha_vencimiento',
    header: 'Vence',
    meta: { mono: true, csv: a => fmtDate(a.fecha_vencimiento) },
    // Fecha y días en una sola línea: la fila mantiene 36px.
    cell: ({ row }) => h('span', { class: 'whitespace-nowrap' }, [
      fmtDate(row.original.fecha_vencimiento),
      daysLabel(row.original.dias_restantes) && h('span', { class: 'font-sans text-muted-foreground' }, ` · ${daysLabel(row.original.dias_restantes)}`),
    ]),
  },
  { id: 'lectura', accessorFn: a => (a.leida ? 'Revisada' : 'Pendiente'), header: 'Lectura' },
  {
    id: 'acciones', header: '', enableSorting: false, enableHiding: false, meta: { export: false },
    cell: ({ row }) => h('div', { class: 'flex justify-end' }, h(Button, { size: 'xs', variant: 'ghost', disabled: props.saving, onClick: () => emit('mark', row.original) }, () => (row.original.leida ? 'Marcar pendiente' : 'Marcar revisada'))),
  },
]);
</script>

<template>
  <!-- Formulario arriba y tabla a todo el ancho: la tabla no se desborda en 1440px. -->
  <div class="flex flex-col gap-8">
    <section aria-labelledby="al-config" class="flex max-w-md flex-col gap-4">
      <div class="flex flex-col gap-1">
        <h2 id="al-config" class="text-base font-semibold">Avisos de vencimiento</h2>
        <p class="text-sm text-muted-foreground">Días antes del vencimiento en que se genera cada aviso.</p>
      </div>
      <form class="flex flex-col gap-4" @submit.prevent="submit">
        <div class="grid grid-cols-3 gap-2">
          <FormField label="Primer aviso" for="al-u1">
            <Input id="al-u1" v-model="form.u1" type="number" min="1" max="365" class="font-mono" :disabled="!canConfigure" />
          </FormField>
          <FormField label="Segundo" for="al-u2">
            <Input id="al-u2" v-model="form.u2" type="number" min="1" max="365" class="font-mono" :disabled="!canConfigure" />
          </FormField>
          <FormField label="Crítico" for="al-u3">
            <Input id="al-u3" v-model="form.u3" type="number" min="1" max="365" class="font-mono" :disabled="!canConfigure" />
          </FormField>
        </div>
        <div class="flex items-center gap-2">
          <Checkbox id="al-venc" v-model="form.notificar_vencidos" :disabled="!canConfigure" />
          <Label for="al-venc">Avisar también los documentos vencidos</Label>
        </div>
        <div class="flex items-center gap-2">
          <Checkbox id="al-act" v-model="form.activo" :disabled="!canConfigure" />
          <Label for="al-act">Alertas activas</Label>
        </div>
        <div v-if="canConfigure">
          <Button type="submit" :disabled="saving" :pending="saving">Guardar y sincronizar</Button>
        </div>
      </form>
    </section>

    <section aria-labelledby="al-lista" class="flex min-w-0 flex-col gap-3">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="al-lista" class="text-base font-semibold">Alertas activas</h2>
        <p class="text-sm tabular-nums text-muted-foreground">
          {{ alerts.length }} en total · {{ alerts.filter(a => !a.leida).length }} sin revisar
        </p>
      </div>
      <DataTable
        :columns="columns"
        :data="alerts"
        :loading="loading"
        loading-text="Cargando alertas"
        :filters="[
          { id: 'nivel', label: 'Nivel', options: [{ label: 'Vencido', value: 'Vencido' }, { label: 'Por vencer', value: 'Por vencer' }] },
          { id: 'lectura', label: 'Lectura', options: [{ label: 'Pendiente', value: 'Pendiente' }, { label: 'Revisada', value: 'Revisada' }] },
        ]"
        search-placeholder="Buscar alerta"
        export-filename="alertas_vencimiento"
        caption="Alertas de vencimiento"
        empty-title="Sin alertas activas"
        empty-description="No hay documentos por vencer dentro de los umbrales configurados."
      >
        <template #toolbar>
          <Button variant="outline" size="sm" :disabled="loading" @click="emit('sync')">
            <RefreshCw aria-hidden="true" />
            Detectar vencimientos
          </Button>
        </template>
      </DataTable>
    </section>
  </div>
</template>
