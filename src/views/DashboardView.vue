<script setup>
// Panel general: KPI, avance por obra, "Requiere tu atención", vencimientos, DS 44 y tabla de obras.
// Sale de /api/dashboard, las alertas documentales y el avance y EDP de cada obra.
import ErrorState from '@/components/app/ErrorState.vue';
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { vEntrada } from '@/lib/motionCore';
import { computed, ref, watch } from 'vue';
import { AlertTriangle, CalendarClock, Camera, ChevronDown, ClipboardCheck, FileClock, ListChecks, MessageSquareText, NotebookPen, Receipt, ShieldAlert, Siren, TrendingUp, Wallet } from '@lucide/vue';
import { api } from '../lib/api';
import { state, can } from '../lib/state';
import { num, obraPath, relativeDays, uf } from '../lib/format';
import { adicionalesAbiertos, proximoEdp, saldoPorFacturar } from '../lib/obraFinanzas';
import { obraColor } from '../lib/palette';
import { documentsApi } from '../modules/administration/services/documentsApi';
import PageHeader from '@/components/app/PageHeader.vue';
import KpiCard from '@/components/app/KpiCard.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import MetricInline from '@/components/app/MetricInline.vue';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import DataChart from '../components/DataChart.vue';
import AttentionInbox from './dashboard/AttentionInbox.vue';
import DueTimeline from './dashboard/DueTimeline.vue';
import ObrasTable from './dashboard/ObrasTable.vue';
import ObraAvanceCard from './dashboard/ObraAvanceCard.vue';
import { usePendientes, plazoTexto } from '../lib/pendientes';
import { TIPOS_PENDIENTE } from '../maquetas/flujos';
import { META_CHECKLIST } from '../lib/metas';

const data = ref(null);
const alerts = ref([]);
const avances = ref({});
const edps = ref({});
const adicionales = ref({});
const loading = ref(true);
const error = ref('');
const trendsOpen = ref(false);

const companyId = computed(() => state.activeCompanyId);

async function loadAlerts(id) {
  if (!id || !can('documentos.ver')) {
    alerts.value = [];
    return;
  }
  try {
    const resp = await documentsApi.alerts(id, { leida: false });
    alerts.value = resp?.results || [];
  } catch {
    alerts.value = [];
  }
}

// Avance y EDP por obra; una obra sin permiso o sin datos no aporta serie.
async function loadPerObra(ids, force) {
  const avance = {};
  const edp = {};
  const adic = {};
  await Promise.all(ids.map(async id => {
    const [a, e, ad] = await Promise.all([
      api.getCached(`/obras/${encodeURIComponent(id)}/avance`, 45000, { force }).catch(() => null),
      api.getCached(`/obras/${encodeURIComponent(id)}/registros/edp`, 45000, { force }).catch(() => null),
      api.getCached(`/obras/${encodeURIComponent(id)}/registros/adicionales`, 45000, { force }).catch(() => null),
    ]);
    if (a) avance[id] = a;
    if (e) edp[id] = e;
    if (ad) adic[id] = ad;
  }));
  avances.value = avance;
  edps.value = edp;
  adicionales.value = adic;
}

async function load(force = false) {
  loading.value = true;
  error.value = '';
  const id = companyId.value;
  try {
    const [dash] = await Promise.all([api.getCached('/dashboard', 45000, { force }), loadAlerts(id)]);
    if (id !== companyId.value) return;
    data.value = dash;
    const ids = [...new Set([...(dash?.cards || []).map(c => c.obra?.id), ...(dash?.mesa_control_lunes || []).map(r => r.obra_id)].filter(x => x != null).map(String))];
    await loadPerObra(ids, force);
  } catch (e) {
    error.value = e.message || 'No fue posible cargar el panel.';
  } finally {
    loading.value = false;
  }
}

watch(companyId, () => load(), { immediate: true });

const mesa = computed(() => data.value?.mesa_control_lunes || []);
const mesaById = computed(() => new Map(mesa.value.map(r => [String(r.obra_id), r])));
const sessionObra = id => state.obras.find(o => String(o.id) === String(id)) || null;

const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;

// Persona de una alerta documental: "Examen de altura — Camila Fuentes" → Camila Fuentes.
function alertPerson(a) {
  if (a.trabajador_nombre) return a.trabajador_nombre;
  if (a.entidad_tipo !== 'trabajador') return '';
  const parts = String(a.titulo || '').split(/\s+[—-]\s+/);
  return parts.length > 1 ? parts.at(-1) : '';
}

// Ítems accionables; si un dato no viene, su fila no aparece.
const attention = computed(() => {
  const items = [];

  for (const r of data.value?.informes_por_emitir || []) {
    items.push({
      key: `inf-${r.obra_id}-${r.id ?? r.semana ?? ''}`,
      icon: CalendarClock,
      domain: 'avance',
      typeLabel: 'Informes',
      text: r.titulo || 'Informe semanal por emitir',
      obra: r.obra_nombre,
      when: relativeDays(r.fecha_corte),
      date: r.fecha_corte,
      to: r.id ? `${obraPath(r.obra_id, 'informes')}/${r.id}` : obraPath(r.obra_id, 'informes'),
    });
  }

  for (const a of alerts.value) {
    const days = Number(a.dias_restantes);
    if (!Number.isFinite(days) || days > 30) continue;
    const person = alertPerson(a);
    items.push({
      key: `doc-${a.id}`,
      icon: FileClock,
      domain: a.entidad_tipo === 'trabajador' ? 'personas' : 'prevencion',
      typeLabel: a.entidad_tipo === 'trabajador' ? 'Documentos de personas' : 'Equipos',
      text: person ? String(a.titulo || '').split(/\s+[—-]\s+/)[0] : a.titulo || 'Documento por vencer',
      person,
      cargo: a.cargo || '',
      obra: a.obra_nombre,
      when: days < 0 ? `venció ${relativeDays(a.fecha_vencimiento)}` : `vence ${relativeDays(a.fecha_vencimiento)}`,
      tone: days < 0 ? 'bad' : days <= 7 ? 'warn' : '',
      daysLate: days < 0 ? -days : 0,
      date: a.fecha_vencimiento,
      sort: days,
      to: a.trabajador_id ? `/administracion/trabajadores/${a.trabajador_id}` : '/administracion/empresa-equipos',
    });
  }

  for (const r of mesa.value) {
    const pend = Number(r.compromisos_pendientes || 0);
    if (pend > 0) {
      items.push({
        key: `comp-${r.obra_id}`,
        icon: CalendarClock,
        domain: 'gerencia',
        text: `${plural(pend, 'compromiso', 'compromisos')} de visita sin cerrar`,
        obra: r.obra_nombre,
        person: r.adm_contrato || '',
        cargo: r.adm_contrato ? 'Administrador de obra' : '',
        sort: 100,
        to: obraPath(r.obra_id),
      });
    }
    const rdi = Number(r.rdi_pendientes || 0);
    if (rdi > 0) {
      items.push({
        key: `rdi-${r.obra_id}`,
        icon: MessageSquareText,
        domain: 'calidad',
        text: `${plural(rdi, 'RDI', 'RDI')} sin respuesta del mandante`,
        obra: r.obra_nombre,
        sort: 101,
        to: obraPath(r.obra_id, 'rdi'),
      });
    }
    const fotos = Number(r.alertas_fotos_lunes || 0);
    if (fotos > 0) {
      items.push({
        key: `fot-${r.obra_id}`,
        icon: Camera,
        domain: 'prevencion',
        text: `${plural(fotos, 'foto marcada', 'fotos marcadas')} para revisar en terreno`,
        obra: r.obra_nombre,
        sort: 102,
        to: obraPath(r.obra_id, 'fotos'),
      });
    }
  }

  return items.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
});

// Una fila por obra: tarjetas del panel cruzadas con la mesa de control.
const obraRows = computed(() => {
  const cards = data.value?.cards || [];
  const base = cards.length
    ? cards.map(c => ({ id: c.obra?.id, obra: c.obra, card: c }))
    : mesa.value.map(r => ({ id: r.obra_id, obra: { id: r.obra_id, nombre: r.obra_nombre }, card: null }));

  return base.filter(r => r.id != null).map(({ id, obra, card }) => {
    const m = mesaById.value.get(String(id));
    const full = { ...(sessionObra(id) || {}), ...(obra || {}) };
    const realFromCard = card?.state?.real != null ? Number(card.state.real) * 100 : null;
    const varFromCard = card?.state?.variacion != null ? Number(card.state.variacion) * 100 : null;
    const real = m?.avance_real_pct ?? realFromCard;
    const programado = m?.avance_prog_pct ?? (realFromCard != null && varFromCard != null ? realFromCard - varFromCard : null);
    return {
      id,
      nombre: full.nombre || m?.obra_nombre || String(id),
      obra: { ...full, mandante: full.mandante || m?.mandante },
      real: real == null ? null : Number(real),
      programado: programado == null ? null : Number(programado),
      checklist: m?.pdr_pct ?? card?.pdr ?? null,
      // Último período cursado (UF) informado por la mesa de control.
      edpUltimo: m?.edp_ultimo_uf ?? card?.edp_ultimo_uf ?? null,
      edpPeriodo: m?.edp_ultimo_periodo ?? card?.edp_ultimo_periodo ?? '',
      rdi: m?.rdi_pendientes ?? card?.pending ?? null,
      // Peso del promedio: monto contractual (UF) de la obra.
      monto: Number(m?.contrato_uf ?? full.monto_contractual_uf) || null,
      activa: full.activa !== false,
    };
  });
});

const activeRows = computed(() => obraRows.value.filter(r => r.activa));

// Curva S principal de una obra (la "general" o la primera).
function mainCurve(id) {
  const curves = avances.value[String(id)]?.curves || [];
  return curves.find(c => c.key === 'general') || curves[0] || null;
}

// Obras cerradas: no llevan tarjeta de avance; se nombran en una línea bajo las tarjetas.
const closedRows = computed(() => obraRows.value.filter(r => !r.activa));

// Avance real promedio por semana (últimas 8 con dato), alineado desde la semana de corte.
const avanceTrend = computed(() => {
  const lists = activeRows.value
    .map(r => (mainCurve(r.id)?.chart?.points || []).map(p => p.real).filter(v => v != null))
    .filter(l => l.length);
  if (!lists.length) return [];
  const len = Math.min(8, ...lists.map(l => l.length));
  return Array.from({ length: len }, (_, i) => {
    const vals = lists.map(l => l[l.length - len + i]);
    return vals.reduce((s, v) => s + Number(v), 0) / vals.length;
  });
});

// Avance real y programado de las obras en ejecución, ponderados por monto contractual.
function ponderado(key) {
  const rows = activeRows.value.filter(r => r.real != null && r.programado != null);
  if (!rows.length) return null;
  const pesos = rows.map(r => (r.monto && r.monto > 0 ? r.monto : 1));
  const total = pesos.reduce((s, w) => s + w, 0);
  return rows.reduce((s, r, i) => s + r[key] * pesos[i], 0) / total;
}
const avancePonderado = computed(() => {
  const v = ponderado('real');
  if (v != null) return v;
  return data.value?.average_progress != null ? Number(data.value.average_progress) * 100 : null;
});
const avanceProgramado = computed(() => ponderado('programado'));
const obrasEnEjecucion = computed(() => activeRows.value.filter(r => r.real != null).length);
const avanceDelta = computed(() => (avanceTrend.value.length >= 2 ? avanceTrend.value.at(-1) - avanceTrend.value.at(-2) : null));

// EDP por mes (suma de todas las obras), a partir de la fecha de cada estado de pago.
const edpMonthly = computed(() => {
  const byMonth = new Map();
  for (const resp of Object.values(edps.value)) {
    for (const r of resp?.results || []) {
      const key = String(r.fecha || '').slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(key)) continue;
      byMonth.set(key, (byMonth.get(key) || 0) + (Number(r.monto_uf) || 0));
    }
  }
  return [...byMonth.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-8);
});
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const edpMes = computed(() => {
  if (edpMonthly.value.length) {
    const [key, value] = edpMonthly.value.at(-1);
    return { value, label: `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}` };
  }
  const rows = mesa.value.filter(r => r.edp_ultimo_uf != null);
  if (!rows.length) return { value: null, label: '' };
  return { value: rows.reduce((s, r) => s + Number(r.edp_ultimo_uf), 0), label: String(rows[0].edp_ultimo_periodo || '').toLowerCase() };
});
// Saldo por facturar de las obras en ejecución (lib/obraFinanzas).
const saldos = computed(() => activeRows.value
  .map(r => {
    const resp = edps.value[String(r.id)];
    const s = saldoPorFacturar(resp?.payments, adicionalesAbiertos(adicionales.value[String(r.id)]).aprobadosUf);
    return s ? { ...s, id: r.id, nombre: r.nombre } : null;
  })
  .filter(Boolean));
const saldoTotal = computed(() => (saldos.value.length ? saldos.value.reduce((t, s) => t + s.saldo, 0) : null));
// EDP abiertos (en revisión del ITO o presentados): el próximo dinero a cobrar.
const edpsAbiertos = computed(() => activeRows.value
  .map(r => ({ r, px: proximoEdp(edps.value[String(r.id)], { realPct: r.real }) }))
  .filter(({ px }) => px && !px.estimado));
const edpAbiertoHint = computed(() => {
  if (!edpsAbiertos.value.length) return '';
  const total = edpsAbiertos.value.reduce((t, { px }) => t + px.montoUf, 0);
  const quien = edpsAbiertos.value.length === 1 ? ` de ${edpsAbiertos.value[0].r.nombre}` : '';
  return `${uf(total)}${quien} en revisión del ITO`;
});

const edpDelta = computed(() => (edpMonthly.value.length >= 2 ? edpMonthly.value.at(-1)[1] - edpMonthly.value.at(-2)[1] : null));

// Avance va siempre en azul; el rojo queda para lo vencido.
const avanceBajoPrograma = computed(() => {
  if (avancePonderado.value == null || avanceProgramado.value == null) return '';
  const d = avancePonderado.value - avanceProgramado.value;
  const obras = plural(obrasEnEjecucion.value, 'obra en ejecución', 'obras en ejecución');
  if (Math.abs(d) < 0.05) return `${obras} · en línea con lo programado`;
  return `${obras} · ${num(Math.abs(d), 1)} pp ${d < 0 ? 'bajo' : 'sobre'} lo programado`;
});

// Pendientes desde lib/pendientes, la misma fuente de "Mis pendientes" y el sidebar.
const { todos: pendientes, vencidos } = usePendientes();
const venceHoy = computed(() => pendientes.value.filter(p => p.dias === 0).length);
const ICONO_PENDIENTE = { acuerdo: NotebookPen, compromiso: ListChecks, denuncia: Siren, medida: ShieldAlert, hallazgo: ClipboardCheck, edp: Receipt, documento: FileClock };
const pluralDias = (n, w) => `${num(n)} ${n === 1 ? w : `${w}s`}`;
const pendienteItem = p => ({
  key: p.id,
  icon: ICONO_PENDIENTE[p.tipo] || CalendarClock,
  domain: TIPOS_PENDIENTE[p.tipo]?.dominio || '',
  typeLabel: TIPOS_PENDIENTE[p.tipo]?.label || '',
  text: p.titulo,
  person: p.responsable || '',
  obra: p.obra,
  when: plazoTexto(p, pluralDias),
  tone: p.dias !== null && p.dias < 0 ? 'bad' : p.dias === 0 ? 'warn' : '',
  daysLate: p.dias !== null && p.dias < 0 ? -p.dias : 0,
  dueToday: p.dias === 0,
  priority: Boolean(p.prioritario),
  date: p.plazo,
  to: p.to,
});
// Los 8 más urgentes; el resto queda en "Ver todos (N)".
const INBOX_MAX = 8;
const inbox = computed(() => pendientes.value.slice(0, INBOX_MAX).map(pendienteItem));
// Franja de vencimientos: pendientes con plazo y vencimientos del panel que no estén en la bandeja.
const dueItems = computed(() => {
  const own = pendientes.value.filter(p => p.plazo).map(pendienteItem);
  const keys = new Set(own.map(i => i.key));
  return [...own, ...attention.value.filter(i => i.date && !keys.has(i.key))];
});

// Cumplimiento DS 44 por obra (checklist de la semana).
const ds44 = computed(() => obraRows.value.filter(r => r.checklist != null));
const ds44Promedio = computed(() => (ds44.value.length ? ds44.value.reduce((s, r) => s + Number(r.checklist), 0) / ds44.value.length : null));

const salesSpark = computed(() => (data.value?.sales && data.value?.sales_spark?.values?.length ? data.value.sales_spark : null));
const staffing = computed(() => (data.value?.staffing_chart?.weeks?.length ? data.value.staffing_chart : null));
const hasTrends = computed(() => Boolean(salesSpark.value || staffing.value));
</script>

<template>
  <div class="flex flex-col gap-8">
    <PageHeader title="Panel general" domain="marca">
      <template v-if="data?.year" #meta>
        <span>
          {{ plural(activeRows.length, 'obra en ejecución', 'obras en ejecución') }}<template v-if="data.staff != null"> · dotación {{ plural(data.staff, 'persona', 'personas') }}</template> · {{ data.year }}
        </span>
        <span v-if="obraRows.length" class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span
            v-for="r in obraRows"
            :key="r.id"
            class="inline-flex items-center gap-1.5 text-xs text-fg-2"
          >
            <span class="size-2 rounded-full" :class="!r.activa && 'opacity-40'" :style="{ backgroundColor: obraColor(r.id) }" aria-hidden="true" />
            {{ r.nombre }}
          </span>
        </span>
      </template>
    </PageHeader>

    <!-- Sin datos todavía: un solo loader para todo el panel, en el alto del contenido. -->
    <TocalLoader v-if="!data && (loading || error)" variante="pantalla" texto="Cargando panel general" texto-error="No se pudo cargar el panel general" :error="error" @reintentar="load(true)" />
    <div v-else v-entrada class="contents">
      <ErrorState v-if="error" :message="error" @retry="load(true)" />

      <!-- Fila 1: KPI como tiles (1 px de gap sobre el hairline). 2×2 en móvil. -->
      <section aria-label="Indicadores principales" class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border xl:grid-cols-4">
        <KpiCard
          :loading="loading"
          label="Avance ponderado"
          :value="avancePonderado"
          :decimals="1"
          unit="%"
          domain="avance"
          :icon="TrendingUp"
          :delta="avanceDelta"
          delta-suffix="pp"
          delta-label="frente a la semana anterior"
          :spark="avanceTrend"
          spark-label="Avance real promedio de las últimas 8 semanas"
          :hint="avanceBajoPrograma || (avanceDelta == null ? (data?.progress_delta || '') : '')"
        />
        <KpiCard
          :loading="loading"
          :label="edpMes.label ? `EDP de ${edpMes.label}` : 'EDP del mes'"
          :value="edpMes.value"
          prefix="UF"
          domain="finanzas"
          :icon="Receipt"
          :delta="edpDelta"
          delta-label="frente al mes anterior"
          :spark="edpMonthly.map(([, v]) => v)"
          spark-type="bar"
          spark-label="Estados de pago cursados por mes, últimos 8 meses"
          :hint="edpAbiertoHint"
        />
        <KpiCard
          :loading="loading"
          label="Saldo por facturar"
          :value="saldoTotal"
          prefix="UF"
          domain="finanzas"
          :icon="Wallet"
          :hint="saldos.length ? 'Contrato más adicionales, menos lo cursado en EDP' : ''"
        >
          <template #figure="{ paso }">
            <!-- Barra apilada con la parte de cada obra en el saldo. -->
            <span v-if="saldos.length" class="flex w-full flex-col gap-3" data-testid="saldo-por-obra">
              <span class="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
                <span
                  v-for="(s, i) in saldos"
                  :key="s.id"
                  class="kpi-fig-celda h-full"
                  :style="{ flexGrow: Math.max(s.saldo, 0), flexBasis: 0, backgroundColor: obraColor(s.id), ...paso(i, saldos.length) }"
                />
              </span>
              <span class="flex flex-col gap-1 text-xs">
                <span v-for="s in saldos" :key="s.id" class="flex min-w-0 items-center gap-2">
                  <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(s.id) }" aria-hidden="true" />
                  <span class="truncate text-fg-2">{{ s.nombre }}</span>
                  <span class="ml-auto shrink-0 tabular-nums text-fg">{{ num(s.saldo) }}</span>
                  <span class="w-9 shrink-0 text-right tabular-nums text-muted-fg">{{ saldoTotal > 0 ? `${num((Math.max(s.saldo, 0) / saldoTotal) * 100)} %` : '' }}</span>
                </span>
              </span>
            </span>
          </template>
        </KpiCard>
        <KpiCard
          :loading="loading"
          label="Pendientes vencidos"
          :value="loading && !data ? null : vencidos.length"
          domain="gerencia"
          :icon="AlertTriangle"
          :off-target="vencidos.length > 0"
          :hint="`de ${plural(pendientes.length, 'pendiente', 'pendientes')} en total`"
        >
          <template #figure="{ paso }">
            <!-- Una celda por pendiente, a todo el ancho: vencidos en rojo, los de hoy en amarillo. -->
            <span v-if="pendientes.length" class="flex w-full flex-col gap-3">
              <span class="flex h-8 w-full gap-0.5" aria-hidden="true">
                <span
                  v-for="(p, i) in pendientes"
                  :key="p.id"
                  class="kpi-fig-celda h-full flex-1 rounded-xs"
                  :class="p.dias !== null && p.dias < 0 ? 'bg-sev-bad' : p.dias === 0 ? 'bg-sev-warn' : 'bg-muted'"
                  :style="paso(i, pendientes.length)"
                />
              </span>
              <span class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-fg">
                <span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-xs bg-sev-bad" aria-hidden="true" />{{ plural(vencidos.length, 'vencido', 'vencidos') }}</span>
                <span v-if="venceHoy" class="inline-flex items-center gap-1.5"><span class="size-2 rounded-xs bg-sev-warn" aria-hidden="true" />{{ num(venceHoy) }} vence{{ venceHoy === 1 ? '' : 'n' }} hoy</span>
                <span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-xs bg-muted" aria-hidden="true" />{{ num(pendientes.length - vencidos.length - venceHoy) }} al día</span>
              </span>
            </span>
          </template>
        </KpiCard>
      </section>

      <!-- Fila 2: avance por obra (2/3) y "Requiere tu atención" (1/3). -->
      <section class="grid gap-4 lg:grid-cols-12">
        <!-- Una sola caja con una fila por obra (se adapta a su propio ancho con @container). -->
        <section aria-labelledby="avance-obras-title" class="@container flex min-w-0 flex-col rounded-lg border border-border bg-card lg:col-span-8">
          <header class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-5 py-4">
            <h2 id="avance-obras-title" class="text-sm font-semibold text-fg">
              Avance por obra <span class="font-normal text-muted-fg">% de avance físico</span>
            </h2>
            <p class="flex items-center gap-3 text-xs text-muted-fg" aria-hidden="true">
              <span class="inline-flex items-center gap-1.5"><span class="h-0.5 w-3 rounded-full bg-fg-2" />Real</span>
              <span class="inline-flex items-center gap-1.5"><span class="w-3 border-t border-dashed border-muted-fg" />Programado</span>
            </p>
          </header>
          <TocalLoader v-if="loading && !activeRows.length" variante="bloque" texto="Cargando avance" alto="200px" />
          <ul v-else-if="activeRows.length" class="flex flex-1 flex-col divide-y divide-border">
            <li v-for="r in activeRows" :key="r.id" class="flex flex-1 flex-col justify-center">
              <ObraAvanceCard :row="r" :curve="mainCurve(r.id)" />
            </li>
          </ul>
          <p v-else class="flex-1 p-5 text-sm text-muted-fg">No hay obras en ejecución.</p>
          <p v-if="closedRows.length" class="truncate border-t border-border px-5 py-3 text-xs text-muted-fg">
            Cerradas: {{ closedRows.map(r => `${r.nombre} (${r.real != null ? `${num(r.real, 0)} %` : 'sin dato'})`).join(', ') }}
          </p>
        </section>

        <!-- La bandeja ocupa el alto de la fila (mín. 26rem) y se desplaza adentro. -->
        <div class="relative min-w-0 lg:col-span-4 lg:min-h-[26rem]">
          <AttentionInbox class="lg:absolute lg:inset-0" :items="inbox" :total="pendientes.length" :vencidos="vencidos.length" :hoy="venceHoy" :loading="loading" />
        </div>
      </section>

      <!-- Fila 3: vencimientos (1/2) y cumplimiento DS 44 por obra con la meta (1/2). -->
      <section class="grid gap-4 lg:grid-cols-2">
        <DueTimeline :items="dueItems" />

        <ChartCard
          title="Cumplimiento DS 44"
          unit="checklist semanal"
          domain="prevencion"
          :empty="!loading && !ds44.length"
          empty-text="Sin checklist DS 44 registrado."
        >
          <div class="flex flex-col gap-4">
            <div class="dom-prevencion flex items-center gap-4">
              <ProgressRing :value="ds44Promedio" :decimals="1" :size="64" :stroke="6" label="Cumplimiento DS 44 promedio" />
              <p class="text-sm text-fg-2">
                Promedio de {{ plural(ds44.length, 'obra', 'obras') }}.
                <span class="block text-xs text-muted-fg">Meta: {{ META_CHECKLIST }} % o más (línea vertical en cada barra).</span>
              </p>
            </div>
            <ul class="flex flex-col gap-3 border-t border-border pt-4">
              <li v-for="r in ds44" :key="r.id" class="flex items-end gap-3">
                <span class="mb-0.5 size-2 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(r.id) }" aria-hidden="true" />
                <MetricInline
                  class="min-w-0 flex-1"
                  :label="r.nombre"
                  :value="Number(r.checklist)"
                  :decimals="1"
                  :reference="META_CHECKLIST"
                  reference-label="Meta"
                  :color="obraColor(r.id)"
                />
                <span v-if="r.checklist < META_CHECKLIST" class="sr-only">{{ r.nombre }} bajo la meta</span>
              </li>
            </ul>
          </div>
        </ChartCard>
      </section>

      <!-- Fila 4: tabla de obras. -->
      <section aria-labelledby="obras-title" class="flex flex-col gap-4">
        <h2 id="obras-title" class="text-xl font-normal text-fg">Obras</h2>
        <ObrasTable :rows="obraRows" :loading="loading" title="Detalle por obra" heading="h3" />
      </section>

      <Collapsible v-if="hasTrends" v-model:open="trendsOpen" class="flex flex-col gap-3 border-t border-border pt-4">
        <CollapsibleTrigger
          class="group inline-flex w-fit items-center gap-2 rounded-md text-base font-semibold text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronDown :size="16" class="text-muted-fg transition-transform duration-160 group-data-[state=closed]:-rotate-90" aria-hidden="true" />
          Tendencias
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div v-if="trendsOpen" class="grid gap-4 lg:grid-cols-2">
            <ChartCard v-if="salesSpark" :title="`Ventas ${data.year}`" unit="UF" domain="finanzas" :description="data.sales_note || 'Facturación neta mensual (UF)'">
              <DataChart type="spark" :data="salesSpark" :height="160" domain="finanzas" />
            </ChartCard>
            <ChartCard v-if="staffing" title="Dotación por semana" unit="personas" domain="personas">
              <DataChart type="staff" :data="staffing" :height="160" domain="personas" />
            </ChartCard>
          </div>
        </CollapsibleContent>
      </Collapsible>
    </div>
  </div>
</template>
