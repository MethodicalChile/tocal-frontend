<script setup>
// Maqueta: fiscalizaciones por organismo, con "Preparar carpeta".
import { computed, h, ref } from 'vue';
import { ClipboardCheck, FolderOutput } from '@lucide/vue';
import { fecha, plural } from '@/lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import StackedBar from '@/components/app/StackedBar.vue';
import TimelineStrip from '@/components/app/TimelineStrip.vue';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import MaquetaPill from '../components/MaquetaPill.vue';
import PrepararCarpetaDialog from '../components/PrepararCarpetaDialog.vue';
import { ORGANISMOS, RESULTADOS } from '../data/fiscalizaciones';
import { db, obraNombre, obrasMaqueta, diasHasta, registrarEntrega, hoyIso, guardado } from '../store';
import { MEDIDA_ESTADO } from '../status';

const rows = computed(() => [...db.fiscalizaciones]
  .sort((a, b) => b.fecha.localeCompare(a.fecha))
  .map(f => ({
    ...f,
    obra: obraNombre(f.obraId),
    resultadoLabel: RESULTADOS[f.resultado].label,
    abiertas: f.medidas.filter(m => m.estado !== 'cumplida').length,
    vencidas: f.medidas.filter(m => m.estado !== 'cumplida' && diasHasta(m.plazo) < 0).length,
  })));

// Resumen visual (verde azulado de prevención): resultados, línea de tiempo y medidas.
const RESULTADO_COLOR = {
  sin_observaciones: 'var(--d-prevencion)',
  con_observaciones: 'color-mix(in srgb, var(--d-prevencion) 40%, var(--card))',
  multa: 'var(--bad)',
  pendiente: 'var(--border-strong)',
};
const resultadoSegments = computed(() => ['sin_observaciones', 'con_observaciones', 'multa', 'pendiente'].map(k => ({
  value: k,
  label: RESULTADOS[k].label,
  count: rows.value.filter(r => r.resultado === k).length,
  color: RESULTADO_COLOR[k],
})));
const timelineItems = computed(() => rows.value.map(r => ({
  key: r.id,
  date: r.fecha,
  color: RESULTADO_COLOR[r.resultado],
  label: `${r.organismo}, ${r.obra}: ${RESULTADOS[r.resultado].label.toLowerCase()}`,
})));
const entregasPendientes = computed(() => rows.value.filter(r => !r.entrega));
const timelineMarks = computed(() => entregasPendientes.value.map(r => ({
  key: `e-${r.id}`,
  date: r.plazoEntrega,
  label: `Entrega ${fecha(r.plazoEntrega).slice(0, 5)}`,
  tone: diasHasta(r.plazoEntrega) < 0 ? 'bad' : 'warn',
})));
const medidas = computed(() => {
  const todas = rows.value.flatMap(r => r.medidas);
  const abiertas = todas.filter(m => m.estado !== 'cumplida');
  return { total: todas.length, abiertas: abiertas.length, vencidas: abiertas.filter(m => diasHasta(m.plazo) < 0).length };
});
const multas = computed(() => rows.value.filter(r => r.resultado === 'multa'));
const proximaEntrega = computed(() => entregasPendientes.value.map(r => r.plazoEntrega).sort()[0] || '');

function entregaCell(f) {
  if (f.entrega) return h('span', { class: 'font-mono tabular-nums' }, fecha(f.entrega.fecha));
  const d = diasHasta(f.plazoEntrega);
  return h(StatusPill, d < 0 ? { tone: 'bad', label: 'Entrega atrasada' } : { tone: 'warn', label: `Entregar al ${fecha(f.plazoEntrega)}` });
}

const columns = [
  { accessorKey: 'fecha', header: 'Fecha', meta: { mono: true, csv: r => fecha(r.fecha) }, cell: ({ row }) => fecha(row.original.fecha) },
  { accessorKey: 'organismo', header: 'Organismo', cell: ({ row }) => h('span', { title: ORGANISMOS[row.original.organismo] }, row.original.organismo) },
  { accessorKey: 'obra', header: 'Obra' },
  { id: 'puntos', accessorFn: r => r.puntos.join(', '), header: 'Puntos FUF', cell: ({ getValue }) => h('span', { class: 'tabular-nums' }, getValue()) },
  { id: 'entrega', accessorFn: r => r.entrega?.fecha || '', header: 'Entrega', cell: ({ row }) => entregaCell(row.original) },
  { accessorKey: 'resultadoLabel', header: 'Resultado', cell: ({ row }) => h(StatusPill, RESULTADOS[row.original.resultado]) },
  {
    id: 'medidas',
    accessorFn: r => r.abiertas,
    header: 'Medidas abiertas',
    meta: { align: 'right' },
    cell: ({ row }) => {
      const r = row.original;
      if (!r.medidas.length) return h('span', { class: 'text-muted-fg' }, '—');
      return h('span', { class: r.vencidas ? 'text-bad' : '' }, `${r.abiertas} de ${r.medidas.length}${r.vencidas ? ` · ${plural(r.vencidas, 'vencida')}` : ''}`);
    },
  },
];

const filters = computed(() => [
  { id: 'organismo', label: 'Organismo', options: Object.keys(ORGANISMOS).map(k => ({ value: k, label: ORGANISMOS[k] })) },
  { id: 'obra', label: 'Obra', options: obrasMaqueta().map(o => ({ value: o.nombre, label: o.nombre })) },
  { id: 'resultadoLabel', label: 'Resultado', options: Object.values(RESULTADOS).map(r => ({ value: r.label, label: r.label })) },
]);

const carpetaOpen = ref(false);
const carpetaObra = ref('');
const carpetaPuntos = ref([]);
function prepararCarpeta(f = null) {
  carpetaObra.value = f?.obraId || '';
  carpetaPuntos.value = f ? [...f.puntos] : [];
  carpetaOpen.value = true;
}

const sheetOpen = ref(false);
const selectedId = ref('');
const sel = computed(() => db.fiscalizaciones.find(f => f.id === selectedId.value) || null);
function abrir(f) {
  selectedId.value = f.id;
  sheetOpen.value = true;
}
const selItems = computed(() => sel.value ? [
  { label: 'Organismo', value: ORGANISMOS[sel.value.organismo] },
  { label: 'Obra', value: obraNombre(sel.value.obraId) },
  { label: 'Motivo', value: sel.value.motivo },
  { label: 'Fiscalizador', value: sel.value.fiscalizador },
  { label: 'Puntos FUF', value: sel.value.puntos.join(', '), mono: true },
  { label: 'Entrega', value: sel.value.entrega ? `${fecha(sel.value.entrega.fecha)} · ${sel.value.entrega.medio}` : `Pendiente, plazo ${fecha(sel.value.plazoEntrega)}` },
] : []);

function toggleMedida(m) {
  m.estado = m.estado === 'cumplida' ? 'pendiente' : 'cumplida';
  guardado(m.estado === 'cumplida' ? 'Medida marcada como cumplida.' : 'Medida reabierta.');
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="prevencion" :icon="ClipboardCheck" title="Fiscalizaciones" :meta="`${rows.length} fiscalizaciones · ${rows.filter(r => !r.entrega).length} con entrega pendiente`">
      <template #status><MaquetaPill /></template>
      <template #actions>
        <Button @click="prepararCarpeta()">
          <FolderOutput aria-hidden="true" />
          Preparar carpeta
        </Button>
      </template>
    </PageHeader>

    <section aria-label="Resumen de fiscalizaciones" class="dom-prevencion grid gap-4 lg:grid-cols-12">
      <ChartCard class="lg:col-span-8" title="Fiscalizaciones en el tiempo" domain="prevencion" description="Cada punto es una fiscalización, con el color de su resultado. La marca muestra el plazo de la próxima entrega.">
        <TimelineStrip :items="timelineItems" :marks="timelineMarks" :today="hoyIso()" label="Fiscalizaciones por fecha" />
        <StackedBar thick :segments="resultadoSegments" label="Fiscalizaciones por resultado" />
      </ChartCard>
      <article class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 lg:col-span-4" aria-label="Medidas y multas">
        <div class="flex flex-col gap-1">
          <h2 class="text-sm font-medium text-fg-2">Medidas abiertas</h2>
          <p class="text-3xl font-semibold leading-none tabular-nums" :class="medidas.vencidas ? 'text-bad' : 'text-fg'">
            {{ medidas.abiertas }} <span class="text-base font-medium text-muted-fg">de {{ medidas.total }}</span>
          </p>
          <p v-if="medidas.vencidas" class="text-sm font-medium text-bad">{{ plural(medidas.vencidas, 'vencida', 'vencidas') }}</p>
          <p v-else class="text-sm text-muted-fg">Ninguna vencida</p>
        </div>
        <div class="flex flex-col gap-1 border-t border-border pt-3">
          <h2 class="text-sm font-medium text-fg-2">Multas</h2>
          <p v-if="multas.length" class="text-sm font-medium text-bad">
            {{ plural(multas.length, 'multa', 'multas') }} · {{ multas.map(m => `${m.organismo} ${fecha(m.fecha)}`).join(', ') }}
          </p>
          <p v-else class="text-sm text-muted-fg">Sin multas en el periodo</p>
        </div>
        <p v-if="proximaEntrega" class="border-t border-border pt-3 text-sm text-fg-2">
          Próxima entrega: <span class="font-mono tabular-nums" :class="diasHasta(proximaEntrega) < 0 ? 'text-bad' : 'text-fg'">{{ fecha(proximaEntrega) }}</span>
        </p>
      </article>
    </section>

    <DataTable
      :columns="columns"
      :data="rows"
      :filters="filters"
      search-placeholder="Buscar fiscalización"
      export-filename="fiscalizaciones"
      caption="Fiscalizaciones por organismo"
      empty-title="Sin fiscalizaciones"
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="abrir"
    />

    <Sheet v-model:open="sheetOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[520px]">
        <template v-if="sel">
          <SheetHeader class="border-b border-border">
            <SheetTitle>{{ sel.organismo }} · {{ fecha(sel.fecha) }}</SheetTitle>
            <SheetDescription class="flex items-center gap-2">
              <StatusPill v-bind="RESULTADOS[sel.resultado]" />
              <span>Maqueta · datos de ejemplo</span>
            </SheetDescription>
          </SheetHeader>
          <div class="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
            <KeyValueList :items="selItems" :columns="1" />
            <section aria-labelledby="fm-title" class="flex flex-col gap-2">
              <h3 id="fm-title" class="text-sm font-semibold text-fg">Medidas ordenadas</h3>
              <ul v-if="sel.medidas.length" class="flex flex-col divide-y divide-border rounded-md border border-border">
                <li v-for="m in sel.medidas" :key="m.id" class="flex flex-wrap items-center gap-3 px-3 py-2">
                  <div class="flex min-w-0 flex-1 flex-col">
                    <span class="text-sm text-fg">{{ m.medida }}</span>
                    <span class="text-xs text-muted-fg">{{ m.responsable }} · {{ fecha(m.plazo) }}</span>
                  </div>
                  <StatusPill v-bind="m.estado !== 'cumplida' && diasHasta(m.plazo) < 0 ? { tone: 'bad', label: 'Vencida' } : MEDIDA_ESTADO[m.estado]" />
                  <Button variant="ghost" size="xs" @click="toggleMedida(m)">{{ m.estado === 'cumplida' ? 'Reabrir' : 'Marcar cumplida' }}</Button>
                </li>
              </ul>
              <p v-else class="text-sm text-muted-fg">El organismo no ordenó medidas.</p>
            </section>
          </div>
          <SheetFooter class="flex-row flex-wrap justify-end gap-2 border-t border-border">
            <Button v-if="!sel.entrega" variant="outline" @click="registrarEntrega(sel, hoyIso(), 'En terreno')">Registrar entrega</Button>
            <Button @click="sheetOpen = false; prepararCarpeta(sel)">
              <FolderOutput aria-hidden="true" />
              Preparar carpeta
            </Button>
          </SheetFooter>
        </template>
      </SheetContent>
    </Sheet>

    <PrepararCarpetaDialog v-model:open="carpetaOpen" :obra-id="carpetaObra" :puntos="carpetaPuntos" />
  </div>
</template>
