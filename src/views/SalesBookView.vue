<script setup>
// Libro de ventas: las 14 columnas de la hoja BD. IVA, total y UF con las fórmulas del Excel. Notas de crédito en rojo con signo.
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, h, ref, watch } from 'vue';
import { RouterLink, useRouter } from 'vue-router';
import { BookOpen, ChevronLeft, ChevronRight, FileSpreadsheet, Plus, Printer, Search, TrendingUp, X } from '@lucide/vue';
import { api } from '../lib/api';
import { clp, fecha, num, plural, rut as fmtRut } from '../lib/format';
import { cn } from '@/lib/utils';
import PageHeader from '@/components/app/PageHeader.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import DataChart from '../components/DataChart.vue';
import { state } from '../lib/state';
import { obraColor } from '@/lib/palette';
import DataTable from '@/components/app/DataTable.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import DateInput from '@/components/app/DateInput.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { printLogoSvg, PRINT_LOGO_CSS } from '@/components/brand/printLogo';
import { renderInPdfViewer } from '@/lib/pdfViewer';

const router = useRouter();
const data = ref(null);
const query = ref('');
const year = ref('');
const kind = ref('');
const rubros = ref([]);
const desde = ref('');
const hasta = ref('');
const page = ref(1);
const error = ref('');
const loading = ref(false);

// Un tipo de obra lo filtra el servidor (?rubro=); varios, y el rango de fechas, se filtran aquí.
const serverRubro = computed(() => (rubros.value.length === 1 ? rubros.value[0] : ''));
const clientFilter = computed(() => rubros.value.length > 1 || Boolean(desde.value || hasta.value));
const hasFilters = computed(() => Boolean(query.value || year.value || kind.value || rubros.value.length || desde.value || hasta.value));
const kindLabels = computed(() => Object.fromEntries(data.value?.kinds || []));
const rubroList = computed(() => data.value?.rubros || []);
const rubroLabels = computed(() => Object.fromEntries(rubroList.value));
const rows = computed(() => (data.value?.results || []).filter(d => {
  if (rubros.value.length > 1 && !rubros.value.includes(d.rubro)) return false;
  if (desde.value && String(d.fecha) < desde.value) return false;
  if (hasta.value && String(d.fecha) > hasta.value) return false;
  return true;
}));
const pages = computed(() => Number(data.value?.pages || 1));
const yearList = computed(() => [...(data.value?.years || [])].map(Number).sort((a, b) => a - b));

const isExenta = doc => /exenta/.test(String(doc.tipo_documento || ''));
const isCredito = doc => /nota_credito|credito/.test(String(doc.tipo_documento || ''));
// Color estable de la obra: el documento trae el nombre; el id sale de las obras de la sesión.
const obraIdPorNombre = computed(() => new Map((state.obras || []).map(o => [o.nombre, o.id])));
const colorObra = nombre => (obraIdPorNombre.value.has(nombre) ? obraColor(obraIdPorNombre.value.get(nombre)) : obraColor(nombre || 'sin-obra'));

// Fórmulas de la hoja BD.
const iva = doc => (isExenta(doc) ? 0 : Math.round(Number(doc.afecto || 0) * 0.19));
const total = doc => Number(doc.afecto || 0) + iva(doc);
const afectoUf = doc => (doc.afecto_uf != null ? Number(doc.afecto_uf) : Number(doc.uf_dia) ? Number(doc.afecto || 0) / Number(doc.uf_dia) : null);
const ivaUf = doc => (afectoUf(doc) == null ? null : isExenta(doc) ? 0 : afectoUf(doc) * 0.19);
const totalUf = doc => (afectoUf(doc) == null ? null : afectoUf(doc) + ivaUf(doc));
const ufText = v => (v == null ? '—' : v < 0 ? `−${num(-v, 2)}` : num(v, 2));
const amount = (doc, text) => h('span', { class: cn('whitespace-nowrap font-mono tabular-nums', isCredito(doc) && 'text-bad') }, text);
const mono = text => h('span', { class: 'whitespace-nowrap font-mono tabular-nums' }, text);

const columns = computed(() => [
  { accessorKey: 'rut_cliente', header: 'RUT cliente', meta: { mono: true }, cell: ({ row }) => mono(row.original.rut_cliente ? fmtRut(row.original.rut_cliente) : '—') },
  {
    accessorKey: 'razon_social',
    header: 'Razón social',
    cell: ({ row }) => h('span', { class: 'line-clamp-2 block min-w-44 max-w-64 whitespace-normal leading-tight', title: row.original.razon_social || '' }, row.original.razon_social || '—'),
  },
  {
    id: 'rubro',
    accessorFn: r => rubroLabels.value[r.rubro] || r.rubro,
    header: 'Tipo de obra',
    cell: ({ row, getValue }) => h('span', { class: 'inline-flex items-center gap-1.5 whitespace-nowrap' }, [
      h('span', { class: 'size-2.5 shrink-0 rounded-xs', style: { backgroundColor: `var(--rubro-${row.original.rubro || 'otros'})` }, 'aria-hidden': 'true' }),
      getValue() || '—',
    ]),
  },
  {
    accessorKey: 'obra',
    header: 'Obra',
    cell: ({ row }) => (row.original.obra
      ? h('span', { class: 'flex items-center gap-2 whitespace-nowrap', title: row.original.obra }, [
        h('span', { class: 'size-2 shrink-0 rounded-full', style: { backgroundColor: colorObra(row.original.obra) }, 'aria-hidden': 'true' }),
        row.original.obra,
      ])
      : '—'),
  },
  {
    id: 'tipo',
    accessorFn: r => kindLabels.value[r.tipo_documento] || r.tipo_documento,
    header: 'Tipo de documento',
    cell: ({ row, getValue }) => h(StatusPill, { label: getValue(), tone: isCredito(row.original) ? 'bad' : 'muted' }),
  },
  {
    accessorKey: 'numero',
    header: 'N.º',
    meta: { mono: true, align: 'right' },
    enableHiding: false,
    cell: ({ row }) => h(RouterLink, { to: `/ventas/documentos/${row.original.id}`, class: 'font-mono font-medium tabular-nums text-fg underline-offset-4 hover:underline', onClick: e => e.stopPropagation() }, () => row.original.numero),
  },
  { accessorKey: 'fecha', header: 'Fecha', meta: { mono: true, csv: r => fecha(r.fecha) }, cell: ({ row }) => mono(fecha(row.original.fecha)) },
  { accessorKey: 'afecto', header: 'Afecto', meta: { align: 'right', csv: r => r.afecto }, cell: ({ row }) => amount(row.original, clp(row.original.afecto)) },
  { id: 'iva', accessorFn: iva, header: 'IVA', meta: { align: 'right', csv: iva }, cell: ({ row, getValue }) => amount(row.original, clp(getValue())) },
  { id: 'total', accessorFn: total, header: 'Total', meta: { align: 'right', csv: total }, cell: ({ row, getValue }) => amount(row.original, clp(getValue())) },
  { accessorKey: 'uf_dia', header: 'UF del día', meta: { align: 'right' }, cell: ({ row }) => mono(num(row.original.uf_dia, 2)) },
  { id: 'afecto_uf', accessorFn: afectoUf, header: 'Afecto UF', meta: { align: 'right', csv: afectoUf }, cell: ({ row, getValue }) => amount(row.original, ufText(getValue())) },
  { id: 'iva_uf', accessorFn: ivaUf, header: 'IVA UF', meta: { align: 'right', csv: ivaUf }, cell: ({ row, getValue }) => amount(row.original, ufText(getValue())) },
  { id: 'total_uf', accessorFn: totalUf, header: 'Total UF', meta: { align: 'right', csv: totalUf }, cell: ({ row, getValue }) => amount(row.original, ufText(getValue())) },
]);

const sumBy = fn => rows.value.reduce((t, d) => t + (Number(fn(d)) || 0), 0);
const footer = computed(() => {
  const t = data.value?.totals;
  if (!t) return null;
  // Con filtros locales o en una sola página, el pie suma las filas visibles; si no, lo informa la API.
  const local = clientFilter.value || pages.value <= 1;
  return {
    afecto: clp(local ? sumBy(d => d.afecto) : t.clp),
    iva: local ? clp(sumBy(iva)) : null,
    total: local ? clp(sumBy(total)) : null,
    afecto_uf: ufText(local ? sumBy(afectoUf) : t.uf),
    iva_uf: local ? ufText(sumBy(ivaUf)) : null,
    total_uf: local ? ufText(sumBy(totalUf)) : null,
  };
});
// Afecto por mes apilado por obra, con los documentos del filtro (las notas de crédito restan).
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const currency = ref('clp');
const porMes = computed(() => {
  const docs = rows.value.filter(d => d.fecha);
  if (!docs.length) return null;
  const meses = [...new Set(docs.map(d => String(d.fecha).slice(0, 7)))].sort();
  const obras = [...new Set(docs.map(d => d.obra || 'Sin obra'))];
  return {
    labels: meses.map(m => `${MES[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`),
    unit: currency.value === 'clp' ? '$' : 'UF',
    stacked: true,
    series: obras.map(o => ({
      name: o,
      color: colorObra(o === 'Sin obra' ? '' : o),
      values: meses.map(m => +docs.filter(d => (d.obra || 'Sin obra') === o && String(d.fecha).startsWith(m)).reduce((a, d) => a + Number((currency.value === 'clp' ? d.afecto : afectoUf(d)) || 0), 0).toFixed(currency.value === 'clp' ? 0 : 2)),
    })),
  };
});

// Móvil: cliente como título, tipo arriba a la derecha y fecha, N.º, afecto y total.
const mobilePriority = { title: 'razon_social', status: 'tipo', fields: ['fecha', 'numero', 'afecto', 'total'] };
// UF del día, IVA UF y total UF parten ocultas para que el libro quepa a 1440 px.
const hiddenColumns = ['uf_dia', 'iva_uf', 'total_uf'];
const footerLabel = computed(() => `Total del filtro · ${plural(clientFilter.value ? rows.value.length : data.value?.count || 0, 'documento')}`);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const params = new URLSearchParams({ q: query.value, anio: year.value, tipo: kind.value, rubro: serverRubro.value, page: page.value });
    data.value = await api.get('/ventas/documentos?' + params.toString());
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}
watch([year, kind, serverRubro], () => { page.value = 1; });
watch([year, kind, serverRubro, page], load, { immediate: true });

function search() {
  page.value = 1;
  load();
}
function clearFilters() {
  query.value = year.value = kind.value = desde.value = hasta.value = '';
  rubros.value = [];
  page.value = 1;
  load();
}
function toggleRubro(key) {
  const set = new Set(rubros.value);
  if (set.has(key)) set.delete(key); else set.add(key);
  rubros.value = set.size === rubroList.value.length ? [] : rubroList.value.map(([k]) => k).filter(k => set.has(k));
}
const chip = active => cn(
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-sm tabular-nums transition-colors duration-100',
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
  active ? 'border-fg bg-fg font-medium text-surface' : 'border-border bg-card text-fg-2 hover:border-border-strong hover:text-fg',
);

function printBook() {
  if (!rows.value.length) return;
  const esc = s => String(s ?? '—').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const body = rows.value.map(d => `<tr${isCredito(d) ? ' class="nc"' : ''}><td>${esc(d.rut_cliente)}</td><td>${esc(d.razon_social)}</td><td>${esc(rubroLabels.value[d.rubro] || d.rubro)}</td><td>${esc(d.obra)}</td><td>${esc(kindLabels.value[d.tipo_documento] || d.tipo_documento)}</td><td class="r">${esc(d.numero)}</td><td>${fecha(d.fecha)}</td><td class="r">${clp(d.afecto)}</td><td class="r">${clp(iva(d))}</td><td class="r">${clp(total(d))}</td><td class="r">${ufText(afectoUf(d))}</td><td class="r">${ufText(totalUf(d))}</td></tr>`).join('');
  const win = window.open('', '_blank', 'width=1050,height=860');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Libro de ventas</title>
<style>@page{size:A4 landscape;margin:12mm}body{font-family:Arial,sans-serif;color:#1a1a1a;margin:20px;font-size:10px}h1{font-size:15px;margin:0 0 4px}p{color:#3a3936}table{width:100%;border-collapse:collapse}th,td{border:1px solid #8a877f;padding:4px 6px;text-align:left}th{background:#f3f1ec}.r{text-align:right;font-variant-numeric:tabular-nums}.nc td{color:#b03232}${PRINT_LOGO_CSS}\x3c/style>\x3c/head><body>
${printLogoSvg()}
<h1>Ventas Tocal · Libro de ventas ${esc(year.value || 'histórico')}</h1>
<p>${num(rows.value.length)} documentos · Afecto UF ${ufText(sumBy(afectoUf))} (${clp(sumBy(d => d.afecto))}) · Página ${page.value} de ${pages.value}</p>
<table><thead><tr><th>RUT cliente</th><th>Razón social</th><th>Tipo de obra</th><th>Obra</th><th>Tipo de documento</th><th class="r">N.º</th><th>Fecha</th><th class="r">Afecto</th><th class="r">IVA</th><th class="r">Total</th><th class="r">Afecto UF</th><th class="r">Total UF</th></tr></thead><tbody>${body}</tbody></table>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Libro de ventas" domain="finanzas" :icon="BookOpen" meta="La hoja BD de la planilla de ventas de gerencia: facturas afectas, exentas y notas de crédito, en pesos y en UF del día.">
      <template #actions>
        <Button as-child variant="ghost">
          <RouterLink to="/ventas">
            <TrendingUp aria-hidden="true" />
            Ventas Tocal
          </RouterLink>
        </Button>
        <Button as-child variant="outline">
          <RouterLink to="/ventas/importar">
            <FileSpreadsheet aria-hidden="true" />
            Importar planilla
          </RouterLink>
        </Button>
        <Button as-child>
          <RouterLink to="/ventas/documentos/nuevo">
            <Plus aria-hidden="true" />
            Registrar documento
          </RouterLink>
        </Button>
      </template>
    </PageHeader>

    <ErrorState v-if="error" :message="error" @retry="load" />

    <section aria-label="Filtros del libro" class="flex flex-col gap-3 border-b border-border pb-4">
      <div class="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div class="flex min-w-0 flex-col gap-1.5">
          <span id="libro-anio" class="text-xs font-medium text-muted-fg">Año</span>
          <div role="group" aria-labelledby="libro-anio" class="flex flex-wrap gap-1" data-testid="libro-anios">
            <button type="button" :class="chip(!year)" :aria-pressed="!year" @click="year = ''">Todos</button>
            <button v-for="y in yearList" :key="y" type="button" :class="chip(String(y) === year)" :aria-pressed="String(y) === year" @click="year = String(y)">
              {{ y }}
            </button>
          </div>
        </div>
        <div class="flex min-w-0 flex-col gap-1.5">
          <span id="libro-rubro" class="text-xs font-medium text-muted-fg">Tipo de obra</span>
          <div role="group" aria-labelledby="libro-rubro" class="flex flex-wrap gap-1" data-testid="libro-rubros">
            <button type="button" :class="chip(!rubros.length)" :aria-pressed="!rubros.length" @click="rubros = []">Todos</button>
            <button v-for="[key, name] in rubroList" :key="key" type="button" :class="chip(rubros.includes(key))" :aria-pressed="rubros.includes(key)" @click="toggleRubro(key)">
              <span class="size-2.5 shrink-0 rounded-xs" :style="{ backgroundColor: `var(--rubro-${key})` }" aria-hidden="true" />
              {{ name }}
            </button>
          </div>
        </div>
      </div>
      <form class="flex flex-wrap items-end gap-2" role="search" @submit.prevent="search">
        <div class="flex w-full flex-col gap-1.5 sm:w-72">
          <Label for="libro-q" class="text-xs text-muted-foreground">Cliente, RUT, N.º u obra</Label>
          <div class="relative">
            <Search class="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input id="libro-q" v-model="query" type="search" class="bg-card pl-8" placeholder="Buscar en el libro" />
          </div>
        </div>
        <div class="flex flex-col gap-1.5">
          <Label for="libro-tipo" class="text-xs text-muted-foreground">Tipo de documento</Label>
          <NativeSelect id="libro-tipo" v-model="kind" placeholder="Todos" :options="data?.kinds || []" />
        </div>
        <div class="flex flex-col gap-1.5">
          <Label for="libro-desde" class="text-xs text-muted-foreground">Desde</Label>
          <DateInput id="libro-desde" v-model="desde" class="w-40" />
        </div>
        <div class="flex flex-col gap-1.5">
          <Label for="libro-hasta" class="text-xs text-muted-foreground">Hasta</Label>
          <DateInput id="libro-hasta" v-model="hasta" class="w-40" />
        </div>
        <Button type="submit" variant="outline">Buscar</Button>
        <Button v-if="hasFilters" type="button" variant="ghost" @click="clearFilters">
          <X aria-hidden="true" />
          Limpiar
        </Button>
      </form>
    </section>

    <ChartCard
      v-if="porMes"
      title="Afecto por mes y obra"
      :unit="currency === 'clp' ? '$' : 'UF'"
      domain="finanzas"
      :description="`Documentos del filtro${pages > 1 ? ' en esta página' : ''}, cada obra con su color. Las notas de crédito restan.`"
    >
      <template #actions>
        <div role="group" aria-label="Moneda del gráfico" class="inline-flex h-8 rounded-md border border-input bg-card p-0.5">
          <button
            v-for="[key, label] in [['uf', 'UF'], ['clp', '$']]"
            :key="key"
            type="button"
            :aria-pressed="currency === key"
            :class="['rounded-sm px-3 text-sm transition-colors duration-100', currency === key ? 'bg-muted font-medium text-fg' : 'text-muted-foreground hover:text-fg']"
            @click="currency = key"
          >
            {{ label }}
          </button>
        </div>
      </template>
      <DataChart type="bars" :data="porMes" :height="200" :narrow-height="260" domain="finanzas" :label="`Afecto en ${currency === 'clp' ? 'pesos' : 'UF'} por mes, apilado por obra`" />
    </ChartCard>

    <DataTable
      :columns="columns"
      :data="rows"
      :loading="loading"
      loading-text="Cargando libro de ventas"
      :searchable="false"
      :page-size="500"
      :footer="footer"
      :footer-label="footerLabel"
      :mobile-priority="mobilePriority"
      :hidden-columns="hiddenColumns"
      :export-filename="`libro_ventas_${year || 'historico'}_p${page}`"
      caption="Libro de ventas"
      :empty-title="hasFilters ? 'Ningún documento coincide con los filtros' : 'Sin documentos registrados'"
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="d => router.push(`/ventas/documentos/${d.id}`)"
    >
      <template #toolbar>
        <Button variant="outline" size="sm" :disabled="!rows.length" @click="printBook">
          <Printer aria-hidden="true" />
          Imprimir PDF
        </Button>
      </template>
      <template #empty-actions>
        <Button as-child variant="outline" size="sm">
          <RouterLink to="/ventas/documentos/nuevo">Registrar documento</RouterLink>
        </Button>
      </template>
    </DataTable>

    <div v-if="pages > 1" class="flex items-center justify-end gap-1 text-sm text-muted-foreground">
      <Button variant="outline" size="icon-sm" aria-label="Página anterior" :disabled="page <= 1" @click="page--">
        <ChevronLeft aria-hidden="true" />
      </Button>
      <span class="px-2 tabular-nums">{{ data?.page || page }} / {{ pages }}</span>
      <Button variant="outline" size="icon-sm" aria-label="Página siguiente" :disabled="page >= pages" @click="page++">
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  </div>
</template>
