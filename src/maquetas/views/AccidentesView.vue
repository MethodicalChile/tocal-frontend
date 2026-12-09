<script setup>
// Maqueta: accidentes e incidentes por mes y obra, con la tasa de accidentabilidad.
import { computed, h, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Plus, TriangleAlert } from '@lucide/vue';
import { num } from '@/lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import DataChart from '@/components/DataChart.vue';
import { obraColor } from '@/lib/palette';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import PageTabs from '@/modules/administration/components/PageTabs.vue';
import FormField from '@/modules/administration/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import MaquetaPill from '../components/MaquetaPill.vue';
import { TIPOS, GRAVEDAD } from '../data/accidentes';
import { OBRAS } from '../data/obras';
import { db, obraNombre, estadoEvento, obrasMaqueta, guardado, nuevoId, usuarioActual } from '../store';
import { tasasMes, totalTasas, mesAnterior, mesLabel, UMBRALES } from '../indicadores';
import { fechaHora } from '../fechas';

const router = useRouter();
const tab = ref('eventos');
const tabs = computed(() => [
  { value: 'eventos', label: 'Eventos', count: db.accidentes.length },
  { value: 'tasas', label: 'Tasas del mes' },
]);

const rows = computed(() => [...db.accidentes]
  .sort((a, b) => b.fechaHora.localeCompare(a.fechaHora))
  .map(e => ({ ...e, obra: obraNombre(e.obraId), tipoLabel: TIPOS[e.tipo].label, gravedadLabel: GRAVEDAD[e.gravedad].label, est: estadoEvento(e), estadoLabel: estadoEvento(e).label })));

const columns = [
  { accessorKey: 'folio', header: 'Folio', meta: { mono: true } },
  { accessorKey: 'fechaHora', header: 'Fecha', meta: { mono: true, csv: r => fechaHora(r.fechaHora) }, cell: ({ row }) => fechaHora(row.original.fechaHora) },
  { accessorKey: 'obra', header: 'Obra' },
  { accessorKey: 'tipoLabel', header: 'Tipo' },
  { accessorKey: 'gravedadLabel', header: 'Gravedad', cell: ({ row }) => h(StatusPill, GRAVEDAD[row.original.gravedad]) },
  // Sin licencia médica aún, los días perdidos no se conocen: "Por determinar", nunca 0.
  { accessorKey: 'diasPerdidos', header: 'Días perdidos', meta: { align: 'right', csv: r => (r.diasPerdidos == null ? 'Por determinar' : r.diasPerdidos) }, cell: ({ row }) => (row.original.diasPerdidos == null ? h('span', { class: 'text-muted-fg' }, 'Por determinar') : row.original.diasPerdidos) },
  { accessorKey: 'estadoLabel', header: 'Estado', cell: ({ row }) => h(StatusPill, row.original.est) },
];

const filters = computed(() => [
  { id: 'obra', label: 'Obra', options: obrasMaqueta().map(o => ({ value: o.nombre, label: o.nombre })) },
  { id: 'tipoLabel', label: 'Tipo', options: Object.values(TIPOS).map(t => ({ value: t.label, label: t.label })) },
  { id: 'gravedadLabel', label: 'Gravedad', options: Object.values(GRAVEDAD).map(g => ({ value: g.label, label: g.label })) },
]);

// ---- Tasas
const meses = computed(() => [...new Set(OBRAS.flatMap(o => Object.keys(o.dotacion)))].sort().reverse());

// ---- Tendencia mensual: eventos por obra (columnas apiladas) y accidentabilidad de la empresa.
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const tendencia = computed(() => {
  const ms = [...meses.value].reverse();
  const obras = OBRAS.filter(o => db.accidentes.some(e => e.obraId === o.id) || o.activa);
  return {
    labels: ms.map(m => `${MES_CORTO[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`),
    unit: '%',
    min: 0,
    leftName: 'Accidentabilidad %',
    rightName: 'Eventos',
    series: [
      { name: 'Accidentabilidad', color: 'var(--bad)', values: ms.map(m => { const t = totalTasas(tasasMes(m)).accidentabilidad; return t == null ? null : +t.toFixed(2); }) },
      ...obras.map(o => ({
        name: obraNombre(o.id),
        type: 'bar',
        axis: 1,
        stack: 'eventos',
        color: obraColor(o.id),
        values: ms.map(m => db.accidentes.filter(e => e.obraId === o.id && e.fechaHora.startsWith(m)).length),
      })),
    ],
  };
});
const mes = ref(mesAnterior());
const tasas = computed(() => tasasMes(mes.value).map(f => ({ ...f, obra: obraNombre(f.obraId) })));
const total = computed(() => totalTasas(tasas.value));
const dec = (v, d = 1) => (v == null ? '—' : num(v, d));
// Accidentabilidad por obra frente al umbral: la obra que lo supera va en rojo.
const tasasChart = computed(() => {
  const filas = tasas.value.filter(f => f.trabajadores);
  return {
    labels: filas.map(f => f.obra),
    values: filas.map(f => (f.accidentabilidad == null ? null : +f.accidentabilidad.toFixed(2))),
    colors: filas.map(f => obraColor(f.obraId)),
    threshold: UMBRALES.accidentabilidad,
    thresholdLabel: `Umbral ${num(UMBRALES.accidentabilidad, 1)} %`,
    unit: '%',
    decimals: 2,
    name: 'Accidentabilidad',
  };
});
const sobreUmbral = computed(() => tasas.value.filter(f => f.accidentabilidad != null && f.accidentabilidad > UMBRALES.accidentabilidad));

// Fórmulas de los índices (tooltip del encabezado y leyenda bajo la tabla).
const FORMULAS = {
  frecuencia: 'Índice de frecuencia = accidentes CTP × 1.000.000 / horas hombre trabajadas',
  gravedad: 'Índice de gravedad = días perdidos × 1.000.000 / horas hombre trabajadas',
  accidentabilidad: 'Tasa de accidentabilidad = accidentes CTP / dotación promedio × 100',
};
const tasaColumns = [
  { accessorKey: 'obra', header: 'Obra' },
  { accessorKey: 'trabajadores', header: 'Dotación promedio', meta: { align: 'right' } },
  { accessorKey: 'hh', header: 'Horas hombre', meta: { align: 'right' }, cell: ({ row }) => num(row.original.hh) },
  { accessorKey: 'eventos', header: 'Eventos', meta: { align: 'right' } },
  { accessorKey: 'ctp', header: 'Accidentes CTP', meta: { align: 'right' } },
  { accessorKey: 'dias', header: 'Días perdidos', meta: { align: 'right' } },
  { accessorKey: 'frecuencia', header: 'Frecuencia', meta: { align: 'right', tooltip: FORMULAS.frecuencia, csv: r => dec(r.frecuencia) }, cell: ({ row }) => dec(row.original.frecuencia) },
  { accessorKey: 'gravedad', header: 'Gravedad', meta: { align: 'right', tooltip: FORMULAS.gravedad, csv: r => dec(r.gravedad) }, cell: ({ row }) => dec(row.original.gravedad) },
  { accessorKey: 'accidentabilidad', header: 'Accidentabilidad %', meta: { align: 'right', tooltip: FORMULAS.accidentabilidad, csv: r => dec(r.accidentabilidad, 2) }, cell: ({ row }) => dec(row.original.accidentabilidad, 2) },
];

const footer = computed(() => ({
  trabajadores: num(total.value.trabajadores),
  hh: num(total.value.hh),
  eventos: total.value.eventos,
  ctp: total.value.ctp,
  dias: total.value.dias,
  frecuencia: dec(total.value.frecuencia),
  gravedad: dec(total.value.gravedad),
  accidentabilidad: dec(total.value.accidentabilidad, 2),
}));

// ---- Registrar evento
const nuevoOpen = ref(false);
const form = ref({});
const touched = ref(false);
const errores = computed(() => ({
  descripcion: touched.value && !form.value.descripcion?.trim() ? 'Describe qué pasó.' : '',
  fecha: touched.value && !form.value.fecha ? 'Indica fecha y hora.' : '',
}));
function abrirNuevo() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  form.value = {
    obraId: OBRAS[0].id, tipo: 'ctp', gravedad: 'leve', lugar: '', descripcion: '',
    fecha: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`,
  };
  touched.value = false;
  nuevoOpen.value = true;
}
// ⌘K "Registrar accidente".
if (router.currentRoute.value.query.nuevo) {
  router.replace({ query: {} });
  abrirNuevo();
}
function registrar() {
  touched.value = true;
  if (Object.values(errores.value).some(Boolean)) return;
  const n = db.accidentes.length + 5;
  const id = nuevoId('ev');
  db.accidentes.push({
    id,
    folio: `EV-2026-${String(n).padStart(3, '0')}`,
    fechaHora: new Date(form.value.fecha).toISOString(),
    obraId: form.value.obraId,
    tipo: form.value.tipo,
    gravedad: form.value.tipo === 'incidente' ? 'sin_lesion' : form.value.gravedad,
    diasPerdidos: form.value.tipo === 'incidente' ? 0 : null,
    lugar: form.value.lugar,
    descripcion: form.value.descripcion.trim(),
    reportadoPor: usuarioActual(),
    trabajador: null,
    salud: null,
    pasos: { alerta: null, autoridad: null, denuncia: null, investigacion: null, medidas: [], cierre: null },
  });
  guardado('Evento reportado. Sigue con la alerta a gerencia.');
  nuevoOpen.value = false;
  router.push(`/prevencion/accidentes/${id}`);
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="prevencion" :icon="TriangleAlert" title="Accidentes e incidentes" :meta="`${rows.length} eventos registrados en 2026`">
      <template #status><MaquetaPill /></template>
      <template #actions>
        <Button @click="abrirNuevo">
          <Plus aria-hidden="true" />
          Reportar evento
        </Button>
      </template>
      <template #tabs>
        <PageTabs v-model="tab" :tabs="tabs" query label="Secciones de accidentes" id-prefix="acc" />
      </template>
    </PageHeader>

    <section v-if="tab === 'eventos'" id="acc-eventos-panel" role="tabpanel" aria-labelledby="acc-eventos" class="flex flex-col gap-4">
      <ChartCard
        title="Eventos y accidentabilidad por mes"
        domain="prevencion"
        description="Columnas: eventos del mes por obra, cada una con su color. Línea roja: accidentes CTP sobre la dotación promedio de la empresa."
        :empty="!tendencia.labels.length"
      >
        <DataChart type="trend" :data="tendencia" :height="240" :narrow-height="300" domain="prevencion" label="Eventos por mes y obra, con la tasa de accidentabilidad mensual" />
      </ChartCard>
      <DataTable
        :columns="columns"
        :data="rows"
        :filters="filters"
        search-placeholder="Buscar evento"
        export-filename="accidentes-incidentes"
        caption="Accidentes e incidentes"
        empty-title="Sin eventos"
        class="[&_tbody_tr]:cursor-pointer"
        @row-click="r => router.push(`/prevencion/accidentes/${r.id}`)"
      />
    </section>

    <section v-else id="acc-tasas-panel" role="tabpanel" aria-labelledby="acc-tasas" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <FormField label="Mes" for="tasas-mes">
          <NativeSelect id="tasas-mes" v-model="mes" :options="meses.map(m => [m, mesLabel(m)])" class="w-48" />
        </FormField>
        <p class="max-w-prose text-sm text-muted-fg">Calculadas con la dotación y las horas hombre de ejemplo de cada obra.</p>
      </div>
      <ChartCard
        title="Accidentabilidad por obra"
        unit="%"
        domain="prevencion"
        :description="sobreUmbral.length ? `${sobreUmbral.map(f => f.obra).join(' y ')} ${sobreUmbral.length === 1 ? 'supera' : 'superan'} el umbral de ${num(UMBRALES.accidentabilidad, 1)} % en ${mesLabel(mes).toLowerCase()}.` : `Todas las obras bajo el umbral de ${num(UMBRALES.accidentabilidad, 1)} % en ${mesLabel(mes).toLowerCase()}.`"
        :empty="!tasasChart.labels.length"
      >
        <DataChart type="hbars" :data="tasasChart" :height="Math.max(120, tasasChart.labels.length * 44 + 40)" domain="prevencion" :label="`Accidentabilidad por obra en ${mesLabel(mes)}, con el umbral`" />
      </ChartCard>
      <DataTable
        :columns="tasaColumns"
        :data="tasas"
        row-key="obraId"
        :searchable="false"
        :column-toggle="false"
        :footer="footer"
        footer-label="Empresa"
        :export-filename="`tasas-${mes}`"
        :caption="`Tasas de ${mesLabel(mes)} por obra`"
      />
      <dl class="grid gap-2 text-sm sm:grid-cols-3">
        <div class="flex flex-col gap-0.5">
          <dt class="text-xs font-medium text-muted-fg">Frecuencia</dt>
          <dd class="text-fg-2">Accidentes CTP × 1.000.000 / HH trabajadas</dd>
        </div>
        <div class="flex flex-col gap-0.5">
          <dt class="text-xs font-medium text-muted-fg">Gravedad</dt>
          <dd class="text-fg-2">Días perdidos × 1.000.000 / HH trabajadas</dd>
        </div>
        <div class="flex flex-col gap-0.5">
          <dt class="text-xs font-medium text-muted-fg">Accidentabilidad</dt>
          <dd class="text-fg-2">Accidentes CTP / dotación promedio × 100</dd>
        </div>
      </dl>
      <p class="text-xs text-muted-fg">Los accidentes de trayecto, los STP y los incidentes no entran en las tasas. Criterio a validar con el jefe de prevención.</p>
    </section>

    <Dialog v-model:open="nuevoOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Reportar evento</DialogTitle>
          <DialogDescription>Los datos de salud de la persona afectada se registran después, con permiso.</DialogDescription>
        </DialogHeader>
        <form id="evento-form" class="flex flex-col gap-4" novalidate @submit.prevent="registrar">
          <div class="grid gap-3 sm:grid-cols-2">
            <FormField label="Obra" for="ev-obra">
              <NativeSelect id="ev-obra" v-model="form.obraId" :options="obrasMaqueta().map(o => [o.id, o.nombre])" class="w-full" />
            </FormField>
            <FormField label="Fecha y hora" for="ev-fecha" required :error="errores.fecha">
              <Input id="ev-fecha" v-model="form.fecha" type="datetime-local" />
            </FormField>
            <FormField label="Tipo" for="ev-tipo">
              <NativeSelect id="ev-tipo" v-model="form.tipo" :options="Object.entries(TIPOS).map(([k, t]) => [k, t.largo])" class="w-full" />
            </FormField>
            <FormField label="Gravedad" for="ev-grav">
              <NativeSelect id="ev-grav" v-model="form.gravedad" :disabled="form.tipo === 'incidente'" :options="Object.entries(GRAVEDAD).filter(([k]) => k !== 'sin_lesion').map(([k, g]) => [k, g.label])" class="w-full" />
            </FormField>
          </div>
          <FormField label="Lugar" for="ev-lugar">
            <Input id="ev-lugar" v-model="form.lugar" />
          </FormField>
          <FormField label="Qué pasó" for="ev-desc" required :error="errores.descripcion">
            <Textarea id="ev-desc" v-model="form.descripcion" rows="3" />
          </FormField>
        </form>
        <DialogFooter>
          <Button variant="ghost" @click="nuevoOpen = false">Cancelar</Button>
          <Button type="submit" form="evento-form">Reportar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
