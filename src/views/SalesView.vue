<script setup>
// Ventas: los cortes del Excel de gerencia con filtros cruzados y UF | $. Todo sale de GET /ventas (?anio=, ?rubro=).
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { vEntrada } from '@/lib/motionCore';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, h, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { useMediaQuery } from '@vueuse/core';
import { BookOpen, Download, FileSpreadsheet, Plus, Printer, TrendingUp } from '@lucide/vue';
import { api } from '../lib/api';
import { fechaHoy, num, percent, plural, rut as fmtRut } from '../lib/format';
import { state } from '../lib/state';
import { cn } from '@/lib/utils';
import { obraColor } from '@/lib/palette';
import { saldoPorFacturar } from '@/lib/obraFinanzas';
import { useHoy } from '@/lib/hoy';
import DataChart from '../components/DataChart.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import DataTable from '@/components/app/DataTable.vue';
import { Button } from '@/components/ui/button';
import SalesFilterBar from '@/components/sales/SalesFilterBar.vue';
import SalesKpis from '@/components/sales/SalesKpis.vue';
import SalesChart from '@/components/sales/SalesChart.vue';
import { annualOption, monthlyOption, rubroOption } from '@/components/sales/salesCharts';
import {
  MESES, annualSeries, downloadText, inRange, money, monthsWithData, parseAmount, parseCutoff,
  ratio, sectorTotals, sectorValue, timelineMonths, toCsv, unitLabel, variationText,
} from '@/components/sales/salesModel';

const route = useRoute();
const data = ref(null);
const loading = ref(true);
const error = ref('');

// Filtros del dashboard (los segmentadores del Excel).
const year = ref(null);
const rubros = ref([]);
const range = ref(null);
const currency = ref('uf');
const mirror = ref(false);
const monthlyMode = ref('mensual');
const narrow = useMediaQuery('(max-width: 639px)');
const rubroStacked = ref(narrow.value);
const canMirror = useMediaQuery('(min-width: 1440px)');
const mirrorOn = computed(() => mirror.value && canMirror.value);
const currencies = computed(() => (mirrorOn.value ? ['uf', 'clp'] : [currency.value]));
const mainCur = computed(() => (mirrorOn.value ? 'uf' : currency.value));

// El servidor filtra un rubro a la vez; con varios, anual y por rubro se arman con `sector` y el mensual queda con todos.
const serverRubro = computed(() => (rubros.value.length === 1 ? rubros.value[0] : ''));
const multiRubro = computed(() => rubros.value.length > 1);

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const params = new URLSearchParams({ ...(year.value ? { anio: year.value } : {}), ...(serverRubro.value ? { rubro: serverRubro.value } : {}) });
    const res = await api.get('/ventas?' + params.toString());
    data.value = res;
    if (!year.value && res?.year) year.value = Number(res.year);
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}
watch(() => [route.path, year.value, serverRubro.value], load, { immediate: true });
// El rango vive en la ventana de 3 años del año elegido: al cambiar de año, vuelve a todo.
watch(year, (now, before) => { if (before != null) range.value = null; });

const dataYear = computed(() => Number(data.value?.year) || null);
const loadingYear = computed(() => (loading.value && year.value !== dataYear.value ? year.value : null));
const ov = computed(() => data.value?.overview || {});
const rubroList = computed(() => data.value?.rubros || []);
const rubroName = computed(() => Object.fromEntries(rubroList.value));
const years = computed(() => data.value?.annual?.years?.length ? data.value.annual.years : data.value?.years || []);

// --- Línea de tiempo y mensual: termina en el último mes con datos.
const months = computed(() => {
  const all = timelineMonths(data.value?.monthly);
  let last = -1;
  all.forEach((m, i) => { if (m.uf != null || m.clp != null) last = i; });
  return last >= 0 ? all.slice(0, last + 1) : all;
});
const monthlySeries = computed(() => data.value?.monthly?.series || []);
const seriesOf = y => monthlySeries.value.find(s => Number(s.year) === y) || null;
const curSeries = computed(() => seriesOf(dataYear.value));
const cutMonths = computed(() => monthsWithData(curSeries.value?.uf || curSeries.value?.clp));
const cutoff = computed(() => parseCutoff(ov.value.cutoff));
const currentYear = computed(() => Number(data.value?.annual?.current) || dataYear.value);
// Año abierto: el del corte, si aún no termina diciembre.
const openYear = computed(() => dataYear.value === currentYear.value && cutoff.value && !(cutoff.value.month === 12 && cutoff.value.day === 31));
const cutoffShort = computed(() => (cutoff.value ? `${String(cutoff.value.day).padStart(2, '0')}-${String(cutoff.value.month).padStart(2, '0')}` : ''));
// El corte del año en curso se recuerda al mirar otros años: su barra sigue "parcial al 24-02".
const currentCutoff = ref('');
watch(data, () => { if (openYear.value) currentCutoff.value = cutoffShort.value; });
const partialLabel = computed(() => {
  if (dataYear.value === currentYear.value) return openYear.value ? `parcial al ${cutoffShort.value}` : '';
  return currentCutoff.value ? `parcial al ${currentCutoff.value}` : 'parcial';
});
const hasCurrency = cur => monthlySeries.value.some(s => Array.isArray(s[cur]));

// Meses cerrados con datos: variación, promedio y proyección solo los usan a ellos.
const { hoy: today } = useHoy();
const closedLimit = computed(() => {
  const y = dataYear.value;
  if (!y) return 0;
  return y < today.getFullYear() ? 12 : y === today.getFullYear() ? today.getMonth() : 0;
});
const closedIdx = computed(() => {
  const vals = curSeries.value?.uf || curSeries.value?.clp || [];
  return Array.from({ length: closedLimit.value }, (_, m) => m).filter(m => vals[m] != null);
});
const closedText = computed(() => {
  const idx = closedIdx.value;
  if (!idx.length) return '';
  const contiguous = idx.every((m, i) => m === idx[0] + i);
  if (!contiguous) return 'meses cerrados';
  return idx.length === 1 ? MESES[idx[0]] : `${MESES[idx[0]]}–${MESES[idx.at(-1)]}`;
});
const sumAt = (values, idx) => (Array.isArray(values) ? idx.reduce((t, m) => t + (Number(values[m]) || 0), 0) : null);
// Libro desactualizado: el último documento es anterior al último mes cerrado del año en curso.
const staleBook = computed(() => {
  const c = cutoff.value;
  if (!c || !openYear.value) return false;
  const lastClosed = today.getMonth() - 1;
  return c.year < today.getFullYear() || (c.year === today.getFullYear() && lastClosed >= 0 && c.month - 1 < lastClosed);
});

// ---------------------------------------------------------------- KPI
const yearIdx = computed(() => years.value.indexOf(dataYear.value));
function facturado(cur) {
  const { values } = annualSeries(data.value, rubros.value, cur);
  if (values && yearIdx.value >= 0 && values[yearIdx.value] != null) return values[yearIdx.value];
  const s = curSeries.value?.[cur];
  return !rubros.value.length && Array.isArray(s) ? s.reduce((t, v) => t + (Number(v) || 0), 0) : null;
}
function previousCut(cur) {
  if (!multiRubro.value) {
    const fromApi = parseAmount(ov.value.previous?.[cur]);
    if (fromApi != null) return fromApi;
    const prev = seriesOf(dataYear.value - 1)?.[cur];
    return Array.isArray(prev) ? prev.slice(0, cutMonths.value).reduce((t, v) => t + (Number(v) || 0), 0) : null;
  }
  // Varios rubros: solo hay totales anuales por rubro; el corte sirve con el año cerrado.
  if (openYear.value) return null;
  const totals = sectorTotals(data.value?.sector, rubros.value, cur);
  const i = (data.value?.sector?.years || []).indexOf(dataYear.value - 1);
  return totals && i >= 0 ? totals[i] : null;
}
// Año en curso: todo sobre los meses cerrados con datos.
function openKpis(cur, alt, total, totalAlt, filtro) {
  const idx = closedIdx.value;
  const n = idx.length;
  const y = dataYear.value;
  const now = n && !multiRubro.value ? sumAt(curSeries.value?.[cur], idx) : null;
  const nowAlt = n && !multiRubro.value ? sumAt(curSeries.value?.[alt], idx) : null;
  const prevValues = seriesOf(y - 1)?.[cur];
  const prev = n && !multiRubro.value ? sumAt(prevValues, idx) : null;
  const avg = now != null && n ? now / n : null;
  const avgAlt = nowAlt != null && n ? nowAlt / n : null;
  const canProject = !staleBook.value && n >= 3 && avg != null;
  return [
    { key: 'facturado', label: `Facturado ${y ?? ''}`, value: total, alt: totalAlt, currency: cur, accent: true, hint: `Libro hasta el ${ov.value.cutoff}${filtro}` },
    {
      key: 'variacion',
      label: `Frente a ${y - 1}${closedText.value ? `, ${closedText.value}` : ''}`,
      kind: 'pct',
      value: ratio(now, prev),
      hint: multiRubro.value ? 'Sin corte mensual para varios tipos de obra' : prev != null && Number(prev) ? `${y - 1} ${closedText.value}: ${money(prev, cur)}` : n ? `Sin ventas en ${y - 1}` : 'Aún no hay meses cerrados',
    },
    { key: 'promedio', label: 'Promedio mensual', value: avg, alt: avgAlt, currency: cur, hint: n ? `${plural(n, 'mes cerrado', 'meses cerrados')} con datos` : 'Aún no hay meses cerrados' },
    {
      key: 'proyeccion',
      label: `Proyección ${y ?? ''}`,
      value: canProject ? avg * 12 : null,
      alt: canProject && avgAlt != null ? avgAlt * 12 : null,
      currency: cur,
      empty: staleBook.value ? 'Libro incompleto' : 'Sin base suficiente',
      hint: canProject ? `Promedio de ${plural(n, 'mes cerrado', 'meses cerrados')} por 12` : staleBook.value ? `El libro termina el ${ov.value.cutoff}` : 'Se proyecta desde 3 meses cerrados',
    },
  ];
}

const kpis = computed(() => {
  const cur = mainCur.value;
  const alt = cur === 'clp' ? 'uf' : 'clp';
  const total = facturado(cur);
  const totalAlt = facturado(alt);
  const filtro = rubros.value.length ? ` · ${rubros.value.length === 1 ? rubroName.value[rubros.value[0]] : `${rubros.value.length} tipos de obra`}` : '';
  if (openYear.value) return openKpis(cur, alt, total, totalAlt, filtro);
  const prev = previousCut(cur);
  const n = cutMonths.value || 12;
  const avg = total != null && n ? total / n : null;
  const avgAlt = totalAlt != null && n ? totalAlt / n : null;
  return [
    { key: 'facturado', label: `Facturado ${dataYear.value ?? ''}`, value: total, alt: totalAlt, currency: cur, accent: true, hint: (openYear.value ? `Corte al ${ov.value.cutoff}` : 'Año completo') + filtro },
    {
      key: 'variacion',
      label: `Frente a ${dataYear.value - 1} al mismo corte`,
      kind: 'pct',
      value: ratio(total, prev),
      hint: prev != null ? `${dataYear.value - 1}: ${money(prev, cur)}` : multiRubro.value ? 'Sin corte mensual para varios tipos de obra' : `Sin ventas en ${dataYear.value - 1}`,
    },
    { key: 'promedio', label: 'Promedio mensual', value: avg, alt: avgAlt, currency: cur, hint: n ? `${plural(n, 'mes', 'meses')} con datos` : '' },
    {
      key: 'proyeccion',
      label: `Proyección ${dataYear.value ?? ''}`,
      value: openYear.value && avg != null ? avg * 12 : null,
      alt: openYear.value && avgAlt != null ? avgAlt * 12 : null,
      currency: cur,
      empty: 'Año cerrado',
      hint: openYear.value ? 'Promedio mensual por 12 meses' : `El total de ${dataYear.value} es la cifra final`,
    },
  ];
});
const detalle = computed(() => [
  ov.value.documents != null ? `${plural(Number(ov.value.documents) || 0, 'documento')}${ov.value.documents_hint ? ` (${ov.value.documents_hint})` : ''}` : '',
  ov.value.clients_count != null ? plural(ov.value.clients_count, 'cliente') : '',
  ov.value.works_count != null ? plural(ov.value.works_count, 'obra') : '',
  ov.value.ticket ? `ticket medio ${ov.value.ticket}` : '',
].filter(Boolean).join(' · '));

// ---------------------------------------------------------------- 1. Comparativo mensual
const monthLabels = computed(() => (data.value?.monthly?.months || MESES).map(m => (narrow.value ? String(m).slice(0, 1).toUpperCase() : String(m).charAt(0).toUpperCase() + String(m).slice(1, 3))));
const rangeTotal = cur => months.value.reduce((t, m, i) => (!range.value || (i >= range.value[0] && i <= range.value[1]) ? t + (Number(m[cur]) || 0) : t), 0);
const rangeLabel = computed(() => {
  const list = months.value;
  if (!list.length) return '';
  const [a, b] = range.value || [0, list.length - 1];
  return a === b ? list[a]?.label : `${list[a]?.label} – ${list[b]?.label}`;
});
const monthlyBuild = cur => {
  const args = { series: monthlySeries.value, current: dataYear.value, currency: cur, mode: monthlyMode.value, months: months.value, range: range.value, labels: monthLabels.value };
  return ctx => monthlyOption(args, ctx);
};
const monthlyBuilds = computed(() => Object.fromEntries(currencies.value.map(cur => [cur, monthlyBuild(cur)])));
const monthlyLabel = cur => {
  const parts = [...monthlySeries.value].sort((a, b) => a.year - b.year).map(s => {
    const total = (s[cur] || []).reduce((t, v, m) => (inRange(months.value, range.value, s.year, m) ? t + (Number(v) || 0) : t), 0);
    return `${s.year} ${money(total, cur)}`;
  });
  return `Comparativo mensual por año en ${unitLabel(cur)}${range.value ? ' en el rango elegido' : ''}: ${parts.join(', ')}`;
};
// Mes clicado: el rango pasa a ese mes de ese año.
function onMonthSelect({ seriesName, dataIndex }) {
  const i = months.value.findIndex(m => m.year === Number(seriesName) && m.month === dataIndex);
  if (i >= 0) range.value = range.value && range.value[0] === i && range.value[1] === i ? null : [i, i];
}

// Tabla del comparativo (la tabla dinámica del Excel), con el rango aplicado.
const monthTable = ref(null);
const monthRows = computed(() => {
  const s = [...monthlySeries.value].sort((a, b) => a.year - b.year);
  const cur = mainCur.value;
  return (data.value?.monthly?.months || MESES).map((mes, m) => {
    const row = { id: m, mes: String(mes).charAt(0).toUpperCase() + String(mes).slice(1) };
    for (const x of s) row[`y${x.year}`] = inRange(months.value, range.value, x.year, m) ? x[cur]?.[m] ?? null : null;
    const now = row[`y${dataYear.value}`];
    const before = row[`y${dataYear.value - 1}`];
    row.var = now != null && Number(before) ? ratio(now, before) : null;
    return row;
  });
});
const monthColumns = computed(() => [
  { accessorKey: 'mes', header: 'Mes', enableSorting: false, enableHiding: false },
  ...[...monthlySeries.value].sort((a, b) => a.year - b.year).map(s => ({
    accessorKey: `y${s.year}`,
    header: String(s.year),
    enableSorting: false,
    meta: { align: 'right', label: String(s.year), csv: r => r[`y${s.year}`] },
    cell: ({ getValue }) => h('span', { class: cn('font-mono tabular-nums', s.year === dataYear.value ? 'font-medium text-fg' : 'text-fg-2') }, getValue() == null || !Number(getValue()) ? '—' : money(getValue(), mainCur.value)),
  })),
  {
    accessorKey: 'var',
    header: `Var. ${dataYear.value}`,
    enableSorting: false,
    meta: { align: 'right', csv: r => (r.var == null ? '' : variationText(r.var)) },
    cell: ({ getValue }) => h('span', { class: cn('tabular-nums', getValue() < 0 ? 'text-bad' : getValue() > 0 ? 'text-ok' : 'text-muted-fg') }, variationText(getValue())),
  },
]);
const monthFooter = computed(() => {
  const out = {};
  for (const s of monthlySeries.value) {
    const vals = monthRows.value.map(r => r[`y${s.year}`]).filter(v => v != null);
    out[`y${s.year}`] = vals.length ? money(vals.reduce((a, b) => a + Number(b), 0), mainCur.value) : '—';
  }
  return out;
});

// ---------------------------------------------------------------- 2. Ventas por año
const quartersFor = cur => (data.value?.quarters || []).map(q => ({
  label: q.label || `T${q.quarter}`,
  value: openYear.value && (q.quarter - 1) * 3 + 1 > cutMonths.value ? null : Number(q[cur] ?? null),
}));
const annualBuilds = computed(() => Object.fromEntries(currencies.value.map(cur => {
  const { years: ys, values } = annualSeries(data.value, rubros.value, cur);
  const altCur = cur === 'clp' ? 'uf' : 'clp';
  const other = annualSeries(data.value, rubros.value, altCur);
  const args = {
    years: ys,
    values: values || [],
    other: other.values ? { values: other.values, currency: altCur } : null,
    selected: year.value,
    current: currentYear.value,
    partialLabel: partialLabel.value,
    quarters: dataYear.value === currentYear.value ? quartersFor(cur) : [],
    currency: cur,
  };
  return [cur, { build: ctx => annualOption(args, ctx), values }];
})));
const annualLabel = cur => {
  const { years: ys, values } = annualSeries(data.value, rubros.value, cur);
  if (!values) return 'Ventas por año: sin datos en esta moneda';
  const i = ys.indexOf(year.value);
  return `Ventas por año en ${unitLabel(cur)}, ${ys[0]} a ${ys.at(-1)}. ${year.value}: ${money(values[i], cur)}`;
};
function onYearSelect({ name, dataIndex }) {
  const y = Number(name) || years.value[dataIndex];
  if (y && y !== year.value) year.value = y;
}

// ---------------------------------------------------------------- 3. Ventas por rubro
const sectorYears = computed(() => data.value?.sector?.years || []);
const rubroSeries = cur => rubroList.value
  .filter(([key]) => !rubros.value.length || rubros.value.includes(key))
  .map(([key, name]) => {
    const s = (data.value?.sector?.series || []).find(x => x.key === key);
    return { key, name, values: Array.isArray(s?.[cur]) ? s[cur].map(v => Number(v) || 0) : sectorYears.value.map(() => null) };
  })
  .filter(s => s.values.some(v => v != null));
const rubroBuilds = computed(() => Object.fromEntries(currencies.value.map(cur => {
  const args = { years: sectorYears.value, series: rubroSeries(cur), stacked: rubroStacked.value, selected: year.value, currency: cur };
  return [cur, ctx => rubroOption(args, ctx)];
})));
const rubroLabel = cur => `Ventas por tipo de obra y año en ${unitLabel(cur)}: ${rubroSeries(cur).map(s => s.name).join(', ')}`;
function toggleRubro(key) {
  const set = new Set(rubros.value);
  if (set.has(key)) set.delete(key); else set.add(key);
  rubros.value = set.size === rubroList.value.length ? [] : rubroList.value.map(([k]) => k).filter(k => set.has(k));
}
// Clic en una barra de rubro: filtra solo ese rubro (otro clic lo suelta).
function onRubroSelect({ seriesId }) {
  const key = String(seriesId || '').replace(/^r-/, '');
  if (!rubroName.value[key]) return;
  rubros.value = rubros.value.length === 1 && rubros.value[0] === key ? [] : [key];
}
// Participación del año elegido por rubro (todos los rubros; los no filtrados, atenuados).
const share = computed(() => {
  const cur = mainCur.value;
  const items = rubroList.value.map(([key, name]) => ({ key, name, value: sectorValue(data.value?.sector, key, dataYear.value, cur) }))
    .filter(x => x.value);
  const total = items.reduce((t, x) => t + x.value, 0);
  return items.sort((a, b) => b.value - a.value).map(x => ({ ...x, pct: total ? (x.value / total) * 100 : 0 }));
});
const shareMax = computed(() => Math.max(1, ...share.value.map(x => x.pct)));

// ---------------------------------------------------------------- Debajo: trimestres, clientes, obras, saldo
const amountOf = obj => (obj == null ? null : typeof obj === 'object' ? obj[mainCur.value] ?? null : String(obj));
const obraFicha = w => state.obras.find(o => String(o.id) === String(w.id) || o.nombre === w.name) || null;
const mandanteDe = w => obraFicha(w)?.mandante || w.mandante || w.client || '';

const clientColumns = computed(() => [
  {
    accessorKey: 'name',
    header: 'Cliente',
    cell: ({ row }) => h('span', { class: 'flex max-w-[18rem] flex-col leading-tight' }, [
      h('span', { class: 'line-clamp-2 whitespace-normal', title: row.original.name }, row.original.name),
      h('span', { class: 'font-mono text-xs text-muted-foreground' }, row.original.rut ? fmtRut(row.original.rut) : ''),
    ]),
  },
  { accessorKey: 'documents', header: 'Docs.', meta: { align: 'right' } },
  { id: 'monto', accessorFn: r => amountOf(r.amount), header: 'Neto', meta: { align: 'right' } },
  { accessorKey: 'pct', header: 'Part.', meta: { align: 'right' } },
]);
// Obras del libro enlazadas con el maestro de obras; las sin ficha son obras cerradas del histórico.
const workEstado = w => {
  const ficha = obraFicha(w);
  if (!ficha) return 'Obra cerrada';
  return ficha.activa === false ? 'Cerrada' : 'En curso';
};
const workColumns = computed(() => [
  {
    accessorKey: 'name',
    header: 'Obra',
    cell: ({ row }) => {
      const w = row.original;
      const ficha = obraFicha(w);
      return h('span', { class: 'flex min-w-0 flex-col leading-tight' }, [
        ficha
          ? h(RouterLink, { to: `/obras/${ficha.id}`, class: 'truncate font-medium text-fg underline-offset-2 hover:underline' }, () => ficha.nombre)
          : h('span', { class: 'truncate text-fg', title: w.name }, w.name),
        h('span', { class: 'truncate text-xs text-muted-fg', title: mandanteDe(w) }, [workEstado(w), mandanteDe(w) ? ` · ${mandanteDe(w)}` : '']),
      ]);
    },
  },
  { accessorKey: 'documents', header: 'Docs.', meta: { align: 'right' }, cell: ({ getValue }) => h('span', { class: 'tabular-nums' }, getValue()) },
  {
    id: 'monto',
    accessorFn: r => amountOf(r.amount),
    header: `Neto ${unitLabel(mainCur.value)}`,
    meta: { align: 'right' },
    cell: ({ getValue }) => h('span', { class: 'whitespace-nowrap font-medium text-fg tabular-nums' }, String(getValue() ?? '—').replace(/^UF\s/, '').replace(/^\$\s/, '$')),
  },
]);

// Trimestres frente a los del año anterior; el trimestre en curso se rotula "parcial".
const quarterChart = computed(() => {
  const cur = mainCur.value;
  const now = seriesOf(dataYear.value)?.[cur];
  const before = seriesOf(dataYear.value - 1)?.[cur];
  if (!Array.isArray(now)) return null;
  const sumQ = (vals, q) => {
    const slice = (vals || []).slice(q * 3, q * 3 + 3);
    return slice.some(v => v != null) ? slice.reduce((t, v) => t + (Number(v) || 0), 0) : null;
  };
  const last = monthsWithData(now) - 1;
  const labels = [0, 1, 2, 3].map(q => {
    const partial = openYear.value && last >= q * 3 && last < q * 3 + 2;
    return `T${q + 1}${partial ? ' parcial' : ''}`;
  });
  return {
    labels,
    unit: unitLabel(cur),
    series: [
      ...(Array.isArray(before) ? [{ name: String(dataYear.value - 1), color: 'var(--fin-anio-2)', values: [0, 1, 2, 3].map(q => sumQ(before, q)) }] : []),
      { name: String(dataYear.value), color: 'var(--naranjo)', values: [0, 1, 2, 3].map(q => sumQ(now, q)) },
    ],
  };
});
const quarterLabel = computed(() => {
  const c = quarterChart.value;
  if (!c) return '';
  return `Ventas por trimestre en ${unitLabel(mainCur.value)}: ${c.series.map(s => `${s.name} ${s.values.map((v, i) => `${c.labels[i]} ${money(v, mainCur.value)}`).join(', ')}`).join('; ')}`;
});
// Saldo por facturar (lib/obraFinanzas).
const backlog = computed(() => {
  const b = data.value?.backlog_comercial;
  if (!b) return null;
  const obras = (b.obras || []).map(r => {
    const s = saldoPorFacturar({ contrato: r.contrato_base_uf, cursado: r.cursado_edp_uf }, r.adicionales_aprobados_uf);
    return s ? { ...r, contrato_total_uf: s.total, saldo_por_facturar_uf: s.saldo, pct_facturado: s.pctCursado } : r;
  });
  return { ...b, obras };
});
// Cursado en EDP no es facturado: el libro importado llega hasta su corte.
const notaLibro = computed(() => (ov.value?.cutoff
  ? `Los EDP cursados después del ${ov.value.cutoff} aún no están en el libro de ventas importado: por eso no aparecen como facturados.`
  : 'Cursado en EDP no es lo mismo que facturado en el libro de ventas.'));
const backlogChart = computed(() => {
  const rows = backlog.value?.obras || [];
  if (!rows.length) return null;
  return {
    labels: rows.map(r => r.obra_nombre),
    unit: 'UF',
    stacked: true,
    horizontalNarrow: true,
    series: [
      { name: 'Cursado en EDP', values: rows.map(r => Number(r.cursado_edp_uf) || 0), colors: rows.map(r => obraColor(r.obra_id || r.obra_nombre)) },
      { name: 'Saldo por facturar', color: 'var(--chart-previo)', values: rows.map(r => Number(r.saldo_por_facturar_uf) || 0) },
    ],
  };
});
const backlogColumns = [
  { accessorKey: 'obra_nombre', header: 'Obra' },
  { accessorKey: 'mandante', header: 'Mandante', cell: ({ row }) => h('span', { class: 'text-fg-2' }, row.original.mandante || '—') },
  { accessorKey: 'contrato_base_uf', header: 'Contrato UF', meta: { align: 'right' }, cell: ({ getValue }) => num(getValue()) },
  { accessorKey: 'adicionales_aprobados_uf', header: 'Adicionales UF', meta: { align: 'right' }, cell: ({ getValue }) => num(getValue()) },
  { accessorKey: 'contrato_total_uf', header: 'Vigente UF', meta: { align: 'right' }, cell: ({ getValue }) => num(getValue()) },
  { accessorKey: 'cursado_edp_uf', header: 'EDP cursado UF', meta: { align: 'right' }, cell: ({ getValue }) => num(getValue()) },
  { accessorKey: 'saldo_por_facturar_uf', header: 'Por facturar UF', meta: { align: 'right' }, cell: ({ getValue }) => h('span', { class: 'font-medium text-fg' }, num(getValue())) },
  {
    accessorKey: 'pct_facturado',
    header: '% cursado',
    meta: { align: 'right' },
    cell: ({ getValue }) => h('span', { class: 'inline-flex items-center justify-end gap-2' }, [
      h('span', { class: 'hidden h-1.5 w-16 bg-[color-mix(in_srgb,var(--d-finanzas)_18%,transparent)] sm:block', 'aria-hidden': 'true' }, [h('span', { class: 'block h-full bg-[var(--d-finanzas)]', style: { width: `${Math.min(100, Number(getValue()) || 0)}%` } })]),
      percent(getValue(), 1),
    ]),
  },
];
const backlogFooter = computed(() => {
  const rows = backlog.value?.obras;
  if (!rows?.length) return null;
  const sum = key => rows.reduce((acc, r) => acc + Number(r[key] || 0), 0);
  const vigente = sum('contrato_total_uf');
  const cursado = sum('cursado_edp_uf');
  return {
    contrato_base_uf: num(sum('contrato_base_uf')),
    adicionales_aprobados_uf: num(sum('adicionales_aprobados_uf')),
    contrato_total_uf: num(vigente),
    cursado_edp_uf: num(cursado),
    saldo_por_facturar_uf: num(sum('saldo_por_facturar_uf')),
    pct_facturado: vigente ? percent((cursado / vigente) * 100, 1) : '—',
  };
});

// ---------------------------------------------------------------- Exportar e imprimir
const filtroTexto = computed(() => [
  `Año ${dataYear.value ?? ''}`,
  rubros.value.length ? rubros.value.map(k => rubroName.value[k]).join(', ') : 'Todos los tipos de obra',
  range.value ? `${months.value[range.value[0]]?.label} a ${months.value[range.value[1]]?.label}` : '',
  mirrorOn.value ? 'UF y $' : unitLabel(currency.value),
].filter(Boolean).join(' · '));

// CSV de lo filtrado: las tres tablas del Excel (mensual, anual y por rubro) en UF y $.
function exportCsv() {
  const rows = [['Ventas Tocal'], ['Filtros', filtroTexto.value], []];
  const s = [...monthlySeries.value].sort((a, b) => a.year - b.year);
  rows.push(['Comparativo mensual', ...s.flatMap(x => [`${x.year} UF`, `${x.year} $`])]);
  (data.value?.monthly?.months || MESES).forEach((mes, m) => {
    rows.push([mes, ...s.flatMap(x => (inRange(months.value, range.value, x.year, m) ? [x.uf?.[m] ?? null, x.clp?.[m] ?? null] : [null, null]))]);
  });
  rows.push([]);
  const uf = annualSeries(data.value, rubros.value, 'uf');
  const pesos = annualSeries(data.value, rubros.value, 'clp');
  rows.push(['Ventas por año', 'UF', '$']);
  uf.years.forEach((y, i) => rows.push([y, uf.values?.[i] ?? null, pesos.values?.[i] ?? null]));
  rows.push([]);
  const ru = rubroSeries('uf');
  const rc = rubroSeries('clp');
  rows.push(['Ventas por rubro', ...ru.flatMap(x => [`${x.name} UF`, `${x.name} $`])]);
  sectorYears.value.forEach((y, i) => rows.push([y, ...ru.flatMap((x, k) => [x.values[i], rc[k]?.values[i] ?? null])]));
  downloadText(toCsv(rows), `ventas_tocal_${dataYear.value}${rubros.value.length ? `_${rubros.value.join('-')}` : ''}.csv`);
}
function printDashboard() {
  window.print();
}
</script>

<template>
  <div class="sales-dashboard flex flex-col gap-6">
    <PageHeader title="Ventas Tocal" domain="finanzas" :icon="TrendingUp" meta="Facturación neta del libro de ventas, en UF del día de cada documento y en pesos. Las notas de crédito restan.">
      <template #actions>
        <div class="flex flex-wrap items-center gap-2 print:hidden">
          <Button variant="ghost" size="sm" :disabled="!data" @click="exportCsv">
            <Download aria-hidden="true" />
            Descargar CSV
          </Button>
          <Button variant="ghost" size="sm" :disabled="!data" @click="printDashboard">
            <Printer aria-hidden="true" />
            Imprimir PDF
          </Button>
          <Button as-child variant="outline" size="sm">
            <RouterLink to="/ventas/libro">
              <BookOpen aria-hidden="true" />
              Libro de ventas
            </RouterLink>
          </Button>
          <Button as-child variant="outline" size="sm">
            <RouterLink to="/ventas/importar">
              <FileSpreadsheet aria-hidden="true" />
              Importar planilla
            </RouterLink>
          </Button>
          <Button as-child size="sm">
            <RouterLink to="/ventas/documentos/nuevo">
              <Plus aria-hidden="true" />
              Registrar documento
            </RouterLink>
          </Button>
        </div>
      </template>
    </PageHeader>

    <p class="hidden text-sm text-fg-2 print:block">{{ filtroTexto }} · Impreso el {{ fechaHoy() }}</p>

    <SalesFilterBar
      v-if="data"
      v-model:year="year"
      v-model:rubros="rubros"
      v-model:range="range"
      v-model:currency="currency"
      v-model:mirror="mirror"
      class="-mt-2"
      :years="years"
      :rubro-list="rubroList"
      :months="months"
      :current="dataYear"
      :loading-year="loadingYear"
      :can-mirror="canMirror"
    />

    <ErrorState v-if="error && data" :message="error" @retry="load" />
    <TocalLoader v-else-if="!data && (loading || error)" variante="pantalla" texto="Cargando ventas" texto-error="No se pudieron cargar las ventas" :error="error" volver @reintentar="load" />

    <div v-if="data" v-entrada class="contents">
        <section aria-labelledby="ventas-resumen" class="flex flex-col gap-2" :aria-busy="loading || undefined">
          <h2 id="ventas-resumen" class="sr-only">Resumen del año</h2>
          <p
            v-if="staleBook"
            role="status"
            class="flex flex-wrap items-center gap-x-3 gap-y-1 notice notice-warn"
            data-testid="ventas-libro-desactualizado"
          >
            <span class="font-medium">Libro importado hasta {{ ov.cutoff }}</span>
            <span class="text-fg-2">La variación y el promedio usan solo los meses cerrados con datos; la proyección queda pendiente hasta importar el resto del año.</span>
            <RouterLink to="/ventas/importar" class="font-medium text-naranjo-text underline-offset-2 hover:underline print:hidden">Importar planilla</RouterLink>
          </p>
          <SalesKpis :items="kpis" />
          <p v-if="detalle" class="text-xs text-muted-fg tabular-nums">{{ detalle }}</p>
        </section>

        <!-- 1. Comparativo mensual por año (UF / $ del Excel) -->
        <section aria-labelledby="ventas-mensual" class="flex flex-col gap-3">
          <div class="flex flex-wrap items-end justify-between gap-2">
            <div class="flex min-w-0 flex-col gap-1">
              <h2 id="ventas-mensual" class="text-base font-semibold text-fg">Comparativo mensual por año</h2>
              <p class="text-sm text-muted-foreground">
                {{ dataYear }} en naranjo; {{ dataYear - 1 }} y {{ dataYear - 2 }} en tonos de finanzas. Clic en una barra para ver solo ese mes.
                <template v-if="multiRubro">Con varios tipos de obra, el mensual muestra todos: el servidor filtra uno a la vez.</template>
              </p>
            </div>
            <div role="group" aria-label="Vista del comparativo" class="inline-flex h-8 rounded-md border border-input bg-card p-0.5 print:hidden">
              <button
                v-for="[key, label] in [['mensual', 'Mensual'], ['acumulado', 'Acumulado']]"
                :key="key"
                type="button"
                :aria-pressed="monthlyMode === key"
                :class="cn('h-7 rounded-sm px-3 text-sm transition-colors duration-100', monthlyMode === key ? 'bg-muted font-medium text-fg' : 'text-muted-fg hover:text-fg')"
                @click="monthlyMode = key"
              >
                {{ label }}
              </button>
            </div>
          </div>
          <div :class="cn('grid gap-4', mirrorOn && 'grid-cols-2')">
            <ChartCard v-for="cur in currencies" :key="cur" :title="unitLabel(cur)" :unit="monthlyMode === 'acumulado' ? 'acumulado' : 'por mes'" domain="finanzas" :empty="!hasCurrency(cur)" empty-text="El servidor no entregó esta serie en esta moneda.">
              <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2" aria-hidden="true">
                <li v-for="s in [...monthlySeries].sort((a, b) => a.year - b.year)" :key="s.year" class="inline-flex items-center gap-1.5 tabular-nums">
                  <span :class="['size-2.5 rounded-xs', s.year === dataYear ? 'bg-naranjo' : s.year === dataYear - 1 ? 'bg-[var(--fin-anio-1)]' : 'bg-[var(--fin-anio-2)]']" />
                  {{ s.year }}
                </li>
              </ul>
              <SalesChart :build="monthlyBuilds[cur]" :height="300" :narrow-height="260" :label="monthlyLabel(cur)" data-testid="ventas-chart-mensual" @select="onMonthSelect" />
            </ChartCard>
          </div>
          <details class="group rounded-lg border border-border bg-card">
            <summary class="flex h-10 cursor-pointer items-center justify-between gap-2 px-4 text-sm font-medium text-fg">
              Tabla del comparativo mensual
              <span class="text-xs font-normal text-muted-fg tabular-nums">Total {{ rangeLabel }}: {{ money(rangeTotal(mainCur), mainCur) }}</span>
            </summary>
            <div class="border-t border-border p-3">
              <DataTable
                ref="monthTable"
                :columns="monthColumns"
                :data="monthRows"
                :footer="monthFooter"
                footer-label="Total"
                :searchable="false"
                :column-toggle="false"
                :exportable="false"
                mobile-table
                :page-size="12"
                density="compact"
                :export-filename="`ventas_mensuales_${dataYear}`"
                caption="Comparativo mensual por año"
                empty-title="Sin ventas registradas en el período"
              />
            </div>
          </details>
        </section>

        <!-- 2. Ventas por año (VENTAS UF / VENTAS $ del Excel) -->
        <section aria-labelledby="ventas-anual" class="flex flex-col gap-3">
          <div class="flex min-w-0 flex-col gap-1">
            <h2 id="ventas-anual" class="text-base font-semibold text-fg">Ventas por año</h2>
            <p class="text-sm text-muted-foreground">
              {{ years[0] }} a {{ years.at(-1) }}. El año elegido va en naranjo<template v-if="partialLabel">; el rayado marca {{ currentYear }}, {{ partialLabel }}</template>. Clic en un año para verlo.
            </p>
          </div>
          <div :class="cn('grid gap-4', mirrorOn && 'grid-cols-2')">
            <ChartCard v-for="cur in currencies" :key="cur" :title="`Ventas ${unitLabel(cur)}`" :unit="rubros.length ? 'tipos de obra filtrados' : ''" domain="finanzas" :empty="!annualBuilds[cur]?.values" empty-text="El servidor no entregó esta serie en esta moneda.">
              <SalesChart :build="annualBuilds[cur].build" :height="260" :narrow-height="240" :label="annualLabel(cur)" data-testid="ventas-chart-anual" @select="onYearSelect" />
            </ChartCard>
          </div>
        </section>

        <!-- 3. Ventas por rubro (VENTAS X RUBRO UF / $ del Excel) -->
        <section aria-labelledby="ventas-rubro" class="flex flex-col gap-3">
          <div class="flex flex-wrap items-end justify-between gap-2">
            <div class="flex min-w-0 flex-col gap-1">
              <h2 id="ventas-rubro" class="text-base font-semibold text-fg">Ventas por tipo de obra</h2>
              <p class="text-sm text-muted-foreground">Cada tipo de obra con su color. Clic en la leyenda o en una barra para filtrar.</p>
            </div>
            <div role="group" aria-label="Forma de las barras" class="inline-flex h-8 rounded-md border border-input bg-card p-0.5 print:hidden">
              <button
                v-for="[key, label] in [[false, 'Agrupadas'], [true, 'Apiladas']]"
                :key="label"
                type="button"
                :aria-pressed="rubroStacked === key"
                :class="cn('h-7 rounded-sm px-3 text-sm transition-colors duration-100', rubroStacked === key ? 'bg-muted font-medium text-fg' : 'text-muted-fg hover:text-fg')"
                @click="rubroStacked = key"
              >
                {{ label }}
              </button>
            </div>
          </div>
          <ul class="flex flex-wrap gap-1.5" aria-label="Leyenda: filtra por tipo de obra" data-testid="ventas-leyenda-rubro">
            <li v-for="[key, name] in rubroList" :key="key">
              <button
                type="button"
                :aria-pressed="rubros.includes(key)"
                :class="cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-sm px-2 text-xs transition-[color,opacity,background-color] duration-100 hover:bg-muted',
                  rubros.length && !rubros.includes(key) ? 'text-muted-fg opacity-60' : 'text-fg',
                )"
                @click="toggleRubro(key)"
              >
                <span class="size-2.5 rounded-xs" :style="{ backgroundColor: `var(--rubro-${key})` }" aria-hidden="true" />
                {{ name }}
              </button>
            </li>
          </ul>
          <div :class="cn('grid gap-4', mirrorOn ? 'grid-cols-2' : 'lg:grid-cols-12')">
            <ChartCard
              v-for="cur in currencies"
              :key="cur"
              :class="mirrorOn ? '' : 'lg:col-span-8'"
              :title="`Ventas por tipo de obra ${unitLabel(cur)}`"
              :unit="rubroStacked ? 'apiladas' : 'agrupadas'"
              domain="finanzas"
              :empty="!sectorYears.length"
            >
              <SalesChart :build="rubroBuilds[cur]" :height="300" :narrow-height="280" :label="rubroLabel(cur)" data-testid="ventas-chart-rubro" @select="onRubroSelect" />
            </ChartCard>
            <ChartCard :class="mirrorOn ? 'col-span-2' : 'lg:col-span-4'" :title="`Participación ${dataYear}`" :unit="unitLabel(mainCur)" domain="finanzas" :empty="!share.length" :empty-text="`Sin ventas registradas en ${dataYear}.`">
              <ul class="flex flex-col" data-testid="ventas-participacion">
                <li v-for="s in share" :key="s.key">
                  <button
                    type="button"
                    :aria-pressed="rubros.includes(s.key)"
                    :class="cn(
                      'grid w-full grid-cols-[minmax(6rem,8rem)_1fr_auto] items-center gap-3 border-b border-border py-2 text-left text-sm transition-opacity duration-100 last:border-b-0 hover:bg-muted/60',
                      rubros.length && !rubros.includes(s.key) && 'opacity-50',
                    )"
                    @click="toggleRubro(s.key)"
                  >
                    <span class="flex items-center gap-2 truncate text-fg">
                      <span class="size-2.5 shrink-0 rounded-xs" :style="{ backgroundColor: `var(--rubro-${s.key})` }" aria-hidden="true" />
                      {{ s.name }}
                    </span>
                    <span class="h-2 rounded-xs bg-muted" aria-hidden="true">
                      <span class="share-bar block h-full rounded-xs" :style="{ width: `${(s.pct / shareMax) * 100}%`, backgroundColor: `var(--rubro-${s.key})` }" />
                    </span>
                    <span class="flex flex-col items-end leading-tight tabular-nums">
                      <span class="font-medium text-fg">{{ percent(s.pct, 1) }}</span>
                      <span class="text-xs text-muted-fg">{{ money(s.value, mainCur) }}</span>
                    </span>
                  </button>
                </li>
              </ul>
            </ChartCard>
          </div>
        </section>

        <div v-if="quarterChart || backlogChart" class="dom-finanzas grid gap-4 lg:grid-cols-12">
          <ChartCard v-if="quarterChart" class="lg:col-span-6" :title="`Por trimestre ${dataYear}`" :unit="unitLabel(mainCur)" domain="finanzas" :description="`Cada trimestre frente al mismo de ${dataYear - 1}, en gris.`">
            <DataChart type="bars" :data="quarterChart" :height="240" domain="finanzas" chart-id="ventas-trimestres" :label="quarterLabel" />
          </ChartCard>
          <ChartCard v-if="backlogChart" class="lg:col-span-6" title="Contrato por obra" unit="UF" domain="finanzas" :description="`Cursado en estados de pago con el color de cada obra; en gris, el saldo por facturar. ${notaLibro}`">
            <DataChart type="bars" :data="backlogChart" :height="240" :narrow-height="Math.max(200, backlogChart.labels.length * 56 + 48)" domain="finanzas" label="Contrato cursado y saldo por facturar por obra" />
          </ChartCard>
        </div>

        <div class="grid gap-8 xl:grid-cols-2">
          <section aria-labelledby="ventas-clientes" class="flex min-w-0 flex-col gap-3">
            <DataTable
              :columns="clientColumns"
              :data="ov.clients || []"
              :row-key="r => r.rut + r.name"
              :searchable="false"
              :column-toggle="false"
              :export-filename="`clientes_${dataYear}`"
              caption="Principales clientes"
              :empty-title="`Sin ventas registradas en ${dataYear}`"
            >
              <template #title>
                <h2 id="ventas-clientes" class="text-base font-semibold text-fg">Principales clientes {{ dataYear }}</h2>
                <p class="text-sm text-muted-foreground">Agrupados por RUT: las variantes de razón social cuentan como un cliente.</p>
              </template>
            </DataTable>
            <p v-if="ov.more_clients" class="text-xs text-muted-foreground">Y {{ ov.more_clients }} clientes más en el libro de ventas.</p>
          </section>
          <section aria-labelledby="ventas-obras" class="flex min-w-0 flex-col gap-3">
            <DataTable
              :columns="workColumns"
              :data="ov.works || []"
              :row-key="r => r.name + r.client"
              :searchable="false"
              :column-toggle="false"
              :export-filename="`obras_facturadas_${dataYear}`"
              caption="Obras facturadas"
              :empty-title="`Sin obras facturadas en ${dataYear}`"
            >
              <template #title>
                <h2 id="ventas-obras" class="text-base font-semibold text-fg">Obras facturadas {{ dataYear }}</h2>
              </template>
            </DataTable>
            <p v-if="ov.more_works" class="text-xs text-muted-foreground">Y {{ ov.more_works }} obras más en el libro de ventas.</p>
          </section>
        </div>

        <section v-if="backlog?.obras?.length" aria-labelledby="ventas-backlog" class="flex flex-col gap-3">
          <DataTable
            :columns="backlogColumns"
            :data="backlog.obras"
            row-key="obra_id"
            :footer="backlogFooter"
            footer-label="Total"
            :searchable="false"
            export-filename="saldo_por_facturar"
            caption="Saldo por facturar por obra"
          >
            <template #title>
              <h2 id="ventas-backlog" class="text-base font-semibold text-fg">Saldo por facturar por obra</h2>
              <p class="text-sm text-muted-foreground">Contrato vigente (base más adicionales aprobados) frente a lo cursado en estados de pago. {{ notaLibro }}</p>
            </template>
          </DataTable>
        </section>
    </div>
  </div>
</template>

<style scoped>
.share-bar {
  transition: width 220ms cubic-bezier(.2, 0, 0, 1);
}
@media (prefers-reduced-motion: reduce) {
  .share-bar {
    transition: none;
  }
}
@media print {
  .sales-dashboard :deep(.chart-card) {
    break-inside: avoid;
  }
}
</style>
