<script setup>
// Maqueta: visitas a terreno con sus compromisos.
import { computed, h, ref } from 'vue';
import { useRoute } from 'vue-router';
import { MapPin, Plus } from '@lucide/vue';
import { fecha, plural } from '@/lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import StackedBar from '@/components/app/StackedBar.vue';
import TimelineStrip from '@/components/app/TimelineStrip.vue';
import FormField from '@/modules/administration/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import MaquetaPill from '../components/MaquetaPill.vue';
import CompromisoSheet from '../components/CompromisoSheet.vue';
import { db, estadoCompromiso, crearVisita, agregarCompromiso, hoyIso, diasHasta } from '../store';
import { addDays } from '../data/ds44';

const route = useRoute();
const obraId = computed(() => String(route.params.obraId));

const visitas = computed(() => db.visitas
  .filter(v => v.obraId === obraId.value)
  .sort((a, b) => b.fecha.localeCompare(a.fecha))
  .map(v => {
    const compromisos = db.compromisos.filter(c => c.visitaId === v.id);
    return {
      ...v,
      compromisos,
      abiertos: compromisos.filter(c => c.estado !== 'cerrado').length,
      atrasados: compromisos.filter(c => estadoCompromiso(c).key === 'atrasado').length,
    };
  }));

const totales = computed(() => {
  const all = visitas.value.flatMap(v => v.compromisos);
  return {
    total: all.length,
    abiertos: all.filter(c => c.estado !== 'cerrado').length,
    atrasados: all.filter(c => estadoCompromiso(c).key === 'atrasado').length,
  };
});

// Visitas en el tiempo (color del peor compromiso) y compromisos por estado.
const COLOR = {
  atrasado: 'var(--bad)',
  abierto: 'var(--warn)',
  respondido: 'color-mix(in srgb, var(--d-prevencion) 40%, var(--card))',
  cerrado: 'var(--d-prevencion)',
  programada: 'var(--border-strong)',
};
function estadoVisita(v) {
  const keys = v.compromisos.map(c => estadoCompromiso(c).key);
  if (!keys.length) return v.programada ? 'programada' : 'cerrado';
  return ['atrasado', 'abierto', 'respondido', 'cerrado'].find(k => keys.includes(k));
}
const ESTADO_VISITA = { atrasado: 'con compromisos atrasados', abierto: 'con compromisos abiertos', respondido: 'con compromisos por cerrar', cerrado: 'todo cerrado', programada: 'programada' };
const timelineItems = computed(() => visitas.value.map(v => ({
  key: v.id,
  date: v.fecha,
  color: COLOR[estadoVisita(v)],
  label: `visita ${ESTADO_VISITA[estadoVisita(v)]}`,
})));
const compromisoSegments = computed(() => {
  const all = visitas.value.flatMap(v => v.compromisos).map(c => estadoCompromiso(c).key);
  return [
    { value: 'atrasado', label: 'Atrasados', count: all.filter(k => k === 'atrasado').length, color: COLOR.atrasado },
    { value: 'abierto', label: 'Abiertos', count: all.filter(k => k === 'abierto').length, color: COLOR.abierto },
    { value: 'respondido', label: 'Respondidos', count: all.filter(k => k === 'respondido').length, color: COLOR.respondido },
    { value: 'cerrado', label: 'Cerrados', count: all.filter(k => k === 'cerrado').length, color: COLOR.cerrado },
  ];
});
// Visitas programadas sin compromisos: una fila compacta en vez de una tabla vacía.
const conTabla = computed(() => visitas.value.filter(v => v.compromisos.length || !v.programada));
const programadas = computed(() => visitas.value.filter(v => !v.compromisos.length && v.programada));

const sheetOpen = ref(false);
const selectedId = ref('');
function abrir(c) {
  selectedId.value = c.id;
  sheetOpen.value = true;
}

// Anchos comunes (table-fixed): las tablas apiladas, una por visita, alinean sus columnas.
const columns = [
  { accessorKey: 'item', header: 'Ítem', cell: ({ row }) => h('span', { class: 'block truncate', title: row.original.item }, row.original.item) },
  { accessorKey: 'responsable', header: 'Responsable', meta: { class: 'w-40' }, cell: ({ row }) => h('span', { class: 'block truncate' }, row.original.responsable || '—') },
  { accessorKey: 'plazo', header: 'Plazo', meta: { mono: true, class: 'w-30' }, cell: ({ row }) => fecha(row.original.plazo) },
  { id: 'evidencia', accessorFn: r => r.evidencia.length, header: 'Evidencia', meta: { align: 'right', class: 'w-24' } },
  { id: 'estado', accessorFn: r => estadoCompromiso(r).label, header: 'Estado', meta: { class: 'w-30' }, cell: ({ row }) => h(StatusPill, estadoCompromiso(row.original)) },
  {
    id: 'abrir',
    header: () => h('span', { class: 'sr-only' }, 'Acciones'),
    enableSorting: false,
    meta: { class: 'w-28 text-right' },
    cell: ({ row }) => h(Button, { variant: 'ghost', size: 'xs', onClick: e => { e.stopPropagation(); abrir(row.original); } }, () => 'Ver detalle'),
  },
];

// ---- Nueva visita y nuevo compromiso
const visitaOpen = ref(false);
const visitaFecha = ref('');
function abrirVisita() {
  visitaFecha.value = addDays(hoyIso(), 7);
  visitaOpen.value = true;
}
function guardarVisita() {
  if (!visitaFecha.value) return;
  crearVisita(obraId.value, visitaFecha.value);
  visitaOpen.value = false;
}

const compOpen = ref(false);
const compVisita = ref(null);
const compForm = ref({});
const compTouched = ref(false);
function abrirCompromiso(v) {
  compVisita.value = db.visitas.find(x => x.id === v.id);
  compForm.value = { item: '', responsable: '', plazo: addDays(v.fecha > hoyIso() ? v.fecha : hoyIso(), 7) };
  compTouched.value = false;
  compOpen.value = true;
}
function guardarCompromiso() {
  compTouched.value = true;
  if (!compForm.value.item.trim()) return;
  agregarCompromiso(compVisita.value, { ...compForm.value, item: compForm.value.item.trim() });
  compOpen.value = false;
}

const visitaMeta = v => {
  if (v.programada && diasHasta(v.fecha) >= 0) return `Programada · ${v.gerente}`;
  return `${v.gerente} · ${plural(v.compromisos.length, 'compromiso')} · ${plural(v.abiertos, 'abierto')}`;
};
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="prevencion" :icon="MapPin" title="Visitas a terreno" :meta="`${plural(visitas.length, 'visita')} · ${plural(totales.abiertos, 'compromiso abierto', 'compromisos abiertos')} · ${plural(totales.atrasados, 'atrasado')}`">
      <template #status><MaquetaPill /></template>
      <template #actions>
        <Button @click="abrirVisita">
          <Plus aria-hidden="true" />
          Nueva visita
        </Button>
      </template>
    </PageHeader>

    <section v-if="visitas.length" aria-label="Resumen de visitas" class="dom-prevencion grid gap-4 lg:grid-cols-12">
      <ChartCard class="lg:col-span-7" title="Visitas en el tiempo" domain="prevencion" description="Cada punto es una visita, con el color del estado de sus compromisos. Gris: programada.">
        <TimelineStrip :items="timelineItems" :today="hoyIso()" label="Visitas a terreno por fecha" />
      </ChartCard>
      <ChartCard class="lg:col-span-5" title="Compromisos por estado" unit="compromisos" domain="prevencion">
        <StackedBar thick :segments="compromisoSegments" label="Compromisos de visita por estado" />
      </ChartCard>
    </section>

    <ul v-if="programadas.length" class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card" aria-label="Visitas programadas">
      <li v-for="v in programadas" :key="v.id" class="flex min-h-9 flex-wrap items-center justify-between gap-2 px-4 py-2">
        <p class="text-sm text-fg">
          <span class="font-medium">Visita del {{ fecha(v.fecha) }}</span>
          <span class="text-muted-fg"> · programada · {{ v.gerente }} · sin compromisos aún</span>
        </p>
        <Button variant="ghost" size="xs" @click="abrirCompromiso(v)">
          <Plus aria-hidden="true" />
          Compromiso
        </Button>
      </li>
    </ul>

    <section v-for="v in conTabla" :key="v.id" :aria-labelledby="`visita-${v.id}`" class="flex flex-col gap-2">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex flex-col">
          <h3 :id="`visita-${v.id}`" class="text-base font-semibold text-fg">Visita del {{ fecha(v.fecha) }}</h3>
          <p class="text-sm text-muted-fg">{{ visitaMeta(v) }}</p>
        </div>
        <Button variant="outline" size="sm" @click="abrirCompromiso(v)">
          <Plus aria-hidden="true" />
          Compromiso
        </Button>
      </div>
      <p v-if="v.resumen" class="max-w-prose text-sm text-fg-2">{{ v.resumen }}</p>
      <DataTable
        :columns="columns"
        :data="v.compromisos"
        :searchable="false"
        :column-toggle="false"
        :exportable="false"
        :caption="`Compromisos de la visita del ${fecha(v.fecha)}`"
        table-class="table-fixed"
        animate-rows
        empty-title="Sin compromisos"
        empty-description="Los temas enviados a terreno desde la minuta aparecen aquí."
        class="[&_tbody_tr]:cursor-pointer"
        @row-click="abrir"
      />
    </section>

    <EmptyState v-if="!visitas.length" title="Sin visitas registradas" description="Programa la próxima visita de gerencia a la obra." class="rounded-lg border border-border bg-card">
      <Button variant="outline" size="sm" @click="abrirVisita">Programar visita</Button>
    </EmptyState>

    <CompromisoSheet v-model:open="sheetOpen" :compromiso-id="selectedId" />

    <Dialog v-model:open="visitaOpen">
      <DialogContent class="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Nueva visita</DialogTitle>
          <DialogDescription>Los compromisos se agregan a la visita una vez creada.</DialogDescription>
        </DialogHeader>
        <form id="visita-form" class="flex flex-col gap-4" @submit.prevent="guardarVisita">
          <FormField label="Fecha" for="visita-fecha" required>
            <Input id="visita-fecha" v-model="visitaFecha" type="date" required />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="ghost" @click="visitaOpen = false">Cancelar</Button>
          <Button type="submit" form="visita-form">Crear visita</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog v-model:open="compOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nuevo compromiso</DialogTitle>
          <DialogDescription v-if="compVisita">Visita del {{ fecha(compVisita.fecha) }}</DialogDescription>
        </DialogHeader>
        <form id="comp-form" class="flex flex-col gap-4" novalidate @submit.prevent="guardarCompromiso">
          <FormField label="Ítem" for="comp-item" required :error="compTouched && !compForm.item?.trim() ? 'Describe el compromiso.' : ''">
            <Input id="comp-item" v-model="compForm.item" placeholder="Qué se acordó en la visita" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Responsable" for="comp-resp">
              <Input id="comp-resp" v-model="compForm.responsable" />
            </FormField>
            <FormField label="Plazo" for="comp-plazo">
              <Input id="comp-plazo" v-model="compForm.plazo" type="date" />
            </FormField>
          </div>
        </form>
        <DialogFooter>
          <Button variant="ghost" @click="compOpen = false">Cancelar</Button>
          <Button type="submit" form="comp-form">Agregar compromiso</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
