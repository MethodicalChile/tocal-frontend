<script setup>
// Resumen de obra: cabecera, plazos, presupuesto, seguridad, calidad, compromisos, fotos, personal y contrato.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { vEntrada } from '@/lib/motionCore';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { toast } from 'vue-sonner';
import { CircleAlert, TriangleAlert } from '@lucide/vue';
import { api } from '../lib/api';
import { can, state } from '../lib/state';
import { daysFrom, fecha, NNBSP, normalizeUnits, num, obraPath, percent, plural, uf } from '../lib/format';
import { rdiAbierta, rdiResumen as resumirRdi } from '../lib/rdi';
import { documentsApi } from '../modules/administration/services/documentsApi';
import KeyValueList from '@/components/app/KeyValueList.vue';
import NumText from '@/components/app/NumText.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import StackedBar from '@/components/app/StackedBar.vue';
import AnimatedNumber from '@/components/app/AnimatedNumber.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import RubroDot from '@/components/app/RubroDot.vue';
import { Button } from '@/components/ui/button';
import DataChart from '../components/DataChart.vue';
import { obraColor } from '../lib/palette';
import ObraSection from './obra/ObraSection.vue';
import VisitCommitments from './obra/VisitCommitments.vue';
import ObraPersonal from './obra/ObraPersonal.vue';
import ObraHoy from './obra/ObraHoy.vue';
import { adicionalesAbiertos, proximoEdp, saldoPorFacturar } from '../lib/obraFinanzas';
import { META_CHECKLIST } from '../lib/metas';
import { hoyIso } from '../lib/hoy';
import { SEMANAS_VENTANA, resumenAccidentes, diasPerdidosTexto, diasPerdidosPista } from '../lib/accidentesVentana';

const route = useRoute();
const obraId = computed(() => String(route.params.obraId || ''));
const empresaId = computed(() => state.activeCompanyId);

const data = ref(null);
const edp = ref(null);
const adicionales = ref(null);
const rdi = ref(null);
const accidents = ref(null);
const cumplimiento = ref(null);
const loading = ref(false);
const error = ref('');
const saving = ref(false);
let version = 0;

const optional = p => p.catch(() => null);

async function load() {
  const v = ++version;
  const id = obraId.value;
  data.value = edp.value = adicionales.value = rdi.value = accidents.value = cumplimiento.value = null;
  error.value = '';
  if (!id) return;
  loading.value = true;
  const base = `/obras/${encodeURIComponent(id)}`;
  try {
    const [resumen, e, a, r, acc, comp] = await Promise.all([
      api.get(`${base}/resumen`),
      optional(api.get(`${base}/registros/edp`)),
      optional(api.get(`${base}/registros/adicionales`)),
      optional(api.get(`${base}/registros/rdi`)),
      empresaId.value ? optional(documentsApi.accidentsDs67(empresaId.value, { obra_id: id })) : null,
      empresaId.value && can('documentos.ver') ? optional(documentsApi.complianceDashboard(empresaId.value, { obra_id: id })) : null,
    ]);
    if (v !== version) return;
    data.value = resumen;
    edp.value = e;
    adicionales.value = a;
    rdi.value = r;
    accidents.value = acc;
    cumplimiento.value = comp;
  } catch (err) {
    if (v === version) error.value = err.message || 'No fue posible cargar la obra.';
  } finally {
    if (v === version) loading.value = false;
  }
}

watch(() => [route.params.obraId, state.activeCompanyId], load, { immediate: true });

const obra = computed(() => data.value?.obra || state.obras.find(o => String(o.id) === obraId.value) || null);
const overview = computed(() => data.value?.overview || {});
const curve = computed(() => overview.value.curve_tabs?.[0]?.chart || null);

// Último punto con avance real informado y su programado.
const avance = computed(() => {
  const pts = curve.value?.points || [];
  for (let i = pts.length - 1; i >= 0; i--) {
    if (pts[i].real != null) return { real: Number(pts[i].real), programado: pts[i].programado == null ? null : Number(pts[i].programado), semana: pts[i].semana };
  }
  return null;
});

// Mini timeline del plazo: inicio, hoy y término; la barra muestra el tiempo transcurrido.
const plazo = computed(() => {
  const o = obra.value;
  if (!o?.inicio_contrato || !o?.termino_contrato) return null;
  const ini = new Date(`${o.inicio_contrato}T12:00:00`).getTime();
  const fin = new Date(`${o.termino_contrato}T12:00:00`).getTime();
  if (!(fin > ini)) return null;
  const elapsed = Math.min(100, Math.max(0, ((Date.now() - ini) / (fin - ini)) * 100));
  return { elapsed, inicio: fecha(o.inicio_contrato), termino: fecha(o.termino_contrato) };
});
const gap = computed(() => (avance.value?.programado == null ? null : avance.value.real - avance.value.programado));
const headVars = computed(() => ({ '--obra-color': obraColor(obraId.value) }));

const diasRestantes = computed(() => daysFrom(obra.value?.termino_contrato));

// Presupuesto
const payments = computed(() => edp.value?.payments || null);
const adicionalesResumen = computed(() => {
  const list = adicionales.value?.results;
  if (!Array.isArray(list)) return null;
  const total = list.reduce((s, r) => s + Number(r.monto_uf || 0), 0);
  const aprobado = list.reduce((s, r) => s + Number(r.monto_aprobado_uf || 0), 0);
  return { count: list.length, total, aprobado };
});

// Seguridad: accidentes y días perdidos de las últimas 4 semanas (lib/accidentesVentana.js).
const accidentesMes = computed(() => {
  const list = accidents.value?.results;
  if (!Array.isArray(list)) return null;
  return resumenAccidentes(list, { hasta: hoyIso(), obraId: obraId.value });
});

// Calidad: RDI abiertas y vencidas (lib/rdi.js).
const rdiResumen = computed(() => resumirRdi(rdi.value?.results));

// Avisos: los de RDI se calculan desde el plazo de cada RDI abierta; el resto viene del resumen.
const rdiAlerts = computed(() => {
  const list = rdi.value?.results;
  if (!Array.isArray(list)) return [];
  return list
    .filter(r => rdiAbierta(r) && r.fecha_tope_respuesta)
    .map(r => ({ r, dias: daysFrom(r.fecha_tope_respuesta) }))
    .filter(({ dias }) => dias !== null && dias <= 2)
    .sort((a, b) => a.dias - b.dias)
    .map(({ r, dias }) => ({
      tone: dias < 0 ? 'bad' : 'warn',
      to: obraPath(obraId.value, 'rdi'),
      title: `RDI ${r.numero} sin respuesta`,
      text: `${r.materia}. ${dias < 0 ? `El plazo del ITO venció el ${fecha(r.fecha_tope_respuesta)}` : `El plazo del ITO vence el ${fecha(r.fecha_tope_respuesta)}`}.`,
    }));
});
const alerts = computed(() => [
  ...rdiAlerts.value,
  ...(overview.value.alerts || [])
    .filter(a => !(rdi.value && /^RDI\b/.test(a.title || '')))
    .map(a => ({ ...a, to: alertLink(a) })),
]);
// Alertas de documento del trabajador: "Ver" abre su ficha; sin trabajador, la sección de personal.
function alertLink(a) {
  if (a.to) return a.to;
  if (a.trabajador_id) return `/administracion/trabajadores/${encodeURIComponent(a.trabajador_id)}`;
  return { hash: '#personal-title' };
}

const plazos = computed(() => [
  {
    label: 'Días restantes',
    value: diasRestantes.value == null ? null : diasRestantes.value >= 0 ? `${num(diasRestantes.value)} días` : `Vencido hace ${num(-diasRestantes.value)} días`,
    hint: obra.value?.termino_contrato ? `Término ${fecha(obra.value.termino_contrato)}` : '',
    mono: true,
  },
  { label: 'Desviación', value: normalizeUnits(overview.value.delay) || null, hint: overview.value.delay_hint || '', mono: true },
]);

const presupuesto = computed(() => [
  {
    label: 'EDP acumulado',
    value: payments.value ? uf(payments.value.cursado) : null,
    hint: saldo.value ? `${percent(saldo.value.pctCursado, 1)} cursado de ${uf(saldo.value.total)} vigentes` : overview.value.billing_hint || '',
    mono: true,
  },
  {
    label: 'Adicionales',
    value: adicionalesResumen.value ? uf(adicionalesResumen.value.total) : null,
    hint: adicionalesResumen.value ? `${adicionalesResumen.value.count} presentados · ${uf(adicionalesResumen.value.aprobado)} aprobados` : '',
    mono: true,
  },
  { label: 'Retenciones', value: payments.value ? uf(payments.value.retencion_uf) : null, mono: true },
]);

// Datos del bento. Presupuesto: contrato vigente partido en cursado y saldo, con la función de saldo común.
const presupuestoBar = computed(() => {
  const s = saldo.value;
  if (!s) return null;
  return [
    { value: 'cursado', label: 'Cursado', count: s.cursado, display: uf(s.cursado), color: obraColor(obraId.value) },
    { value: 'saldo', label: 'Saldo por facturar', count: s.saldo, display: uf(s.saldo), color: 'var(--border)' },
  ];
});
// Seguridad: anillo del checklist de la semana con la meta de 95 % marcada.
const checklistPct = computed(() => {
  const m = /(\d+(?:[.,]\d+)?)/.exec(String(overview.value.pdr_text || ''));
  return m ? Number(m[1].replace(',', '.')) : null;
});
// Calidad: RDI respondidas (verde), pendientes en plazo (gris) y vencidas (rojo), con la paleta de estados.
const rdiBar = computed(() => {
  const r = rdiResumen.value;
  if (!r?.total) return null;
  return [
    { value: 'respondidas', label: 'Respondidas', count: r.total - r.abiertas, color: 'var(--ok)' },
    { value: 'en_plazo', label: 'Pendientes en plazo', count: r.abiertas - r.vencidas, color: 'var(--neutral-dot)' },
    { value: 'vencidas', label: 'Vencidas', count: r.vencidas, color: 'var(--bad)' },
  ];
});

const seguridad = computed(() => [
  { label: 'Checklist de la semana', value: overview.value.pdr_text || null, hint: overview.value.pdr_hint || '', mono: true },
  { label: `Accidentes, últimas ${SEMANAS_VENTANA} semanas`, value: accidentesMes.value ? num(accidentesMes.value.count) : null, mono: true },
  {
    label: `Días perdidos, últimas ${SEMANAS_VENTANA} semanas`,
    value: accidentesMes.value ? diasPerdidosTexto(accidentesMes.value, num) : null,
    hint: diasPerdidosPista(accidentesMes.value, num),
    mono: true,
  },
]);

const calidad = computed(() => [
  { label: 'RDI abiertas', value: rdiResumen.value ? num(rdiResumen.value.abiertas) : null, hint: rdiResumen.value ? `De ${plural(rdiResumen.value.total, 'registrada', 'registradas')}` : '', mono: true },
  { label: 'RDI vencidas', value: rdiResumen.value ? num(rdiResumen.value.vencidas) : null, mono: true },
]);

// Datos del contrato desde la misma ficha que usa la cabecera; montos en mono y fechas dd-mm-aaaa.
const contrato = computed(() => {
  const o = obra.value;
  if (!o) return [];
  const dias = o.inicio_contrato && o.termino_contrato ? daysFrom(o.termino_contrato, new Date(`${o.inicio_contrato}T12:00:00`)) + 1 : null; // inclusivo
  const own = [
    { label: 'Monto contractual', value: o.monto_contractual_uf != null ? uf(o.monto_contractual_uf) : null, mono: true },
    { label: 'Anticipo', value: o.anticipo_uf != null ? uf(o.anticipo_uf) : null, mono: true },
    { label: 'Plazo', value: dias != null ? `${num(dias)} días corridos` : null, mono: true },
    { label: 'Mandante', value: o.mandante || null },
    { label: 'Razón social', value: o.razon_social || null },
    { label: 'Inicio', value: o.inicio_contrato ? fecha(o.inicio_contrato) : null, mono: true },
    { label: 'Término', value: o.termino_contrato ? fecha(o.termino_contrato) : null, mono: true },
    { label: 'Dirección', value: o.direccion || null },
  ];
  const taken = new Set(own.map(i => i.label));
  const extra = [...(overview.value.contract_facts || []), ...(overview.value.obra_facts || [])]
    .filter(([label]) => !taken.has(label))
    .map(([label, value]) => ({ label, value, mono: /\d/.test(String(value)) }));
  return [...own, ...extra].filter(i => i.value != null && i.value !== '');
});

// Franja "Hoy en la obra", con las mismas respuestas del resto del resumen.
const adic = computed(() => (adicionales.value ? adicionalesAbiertos(adicionales.value) : null));
const saldo = computed(() => saldoPorFacturar(payments.value, adic.value?.aprobadosUf));
const proximo = computed(() => proximoEdp(edp.value, { realPct: avance.value?.real, adicionalesAprobadosUf: adic.value?.aprobadosUf }));
const dotacion = computed(() => {
  const weeks = overview.value.staffing_chart?.weeks || [];
  const last = weeks.at(-1);
  const total = data.value?.summary?.total_people ?? (last ? Number(last.tocal || 0) + Number(last.subcontrato || 0) : null);
  return { total, hint: overview.value.people_hint || '', semana: last?.numero, spark: weeks.map(w => Number(w.tocal || 0) + Number(w.subcontrato || 0)) };
});
const ESTADO_EDP = { en_revision: 'en revisión del ITO', en_aprobacion: 'presentado al ITO', presentado: 'presentado al ITO', borrador: 'en borrador' };
const hoyItems = computed(() => {
  const items = [];
  const px = proximo.value;
  if (px) {
    items.push({
      key: 'edp',
      label: `Próximo EDP · N.º ${px.numero}`,
      value: px.montoUf == null ? '—' : uf(px.montoUf),
      hint: px.estimado
        ? `Corte ${fecha(px.fecha)} · estimado por avance sin cursar`
        : `${px.periodo ? `${px.periodo.charAt(0).toUpperCase()}${px.periodo.slice(1)} · ` : ''}${ESTADO_EDP[px.estado] || 'por aprobar'}`,
      domain: 'finanzas',
      to: obraPath(obraId.value, 'edp'),
    });
  }
  if (saldo.value) {
    items.push({
      key: 'saldo',
      label: 'Saldo por facturar',
      value: uf(saldo.value.saldo),
      hint: `${percent(saldo.value.pctCursado, 1)} cursado de ${uf(saldo.value.total)}`,
      domain: 'finanzas',
      to: obraPath(obraId.value, 'edp'),
      bar: [
        { value: saldo.value.cursado, color: obraColor(obraId.value) },
        { value: saldo.value.saldo, color: 'var(--border)' },
      ],
      barLabel: `Cursado ${uf(saldo.value.cursado)} y saldo ${uf(saldo.value.saldo)}`,
    });
  }
  const r = rdiResumen.value;
  if (r) {
    items.push({
      key: 'rdi',
      label: 'RDI abiertas',
      value: num(r.abiertas),
      tone: r.vencidas ? 'bad' : '',
      hint: r.vencidas ? `${plural(r.vencidas, 'vencida', 'vencidas')} sin respuesta del ITO` : `De ${plural(r.total, 'registrada', 'registradas')}`,
      domain: 'calidad',
      to: obraPath(obraId.value, 'rdi'),
      bar: [
        { value: r.vencidas, color: 'var(--bad)' },
        { value: r.abiertas - r.vencidas, color: 'var(--neutral-dot)' },
        { value: r.total - r.abiertas, color: 'var(--ok)' },
      ],
      barLabel: `RDI vencidas ${r.vencidas}, en plazo ${r.abiertas - r.vencidas}, respondidas ${r.total - r.abiertas}`,
    });
  }
  if (adic.value) {
    items.push({
      key: 'adicionales',
      label: 'Adicionales por aprobar',
      value: num(adic.value.porAprobar),
      hint: adic.value.porAprobar ? `${uf(adic.value.porAprobarUf)} esperan al mandante` : `${plural(adic.value.total, 'presentado', 'presentados')}, todos resueltos`,
      domain: 'finanzas',
      to: obraPath(obraId.value, 'adicionales'),
      bar: [
        { value: adic.value.aprobadosUf, color: 'var(--ok)' },
        { value: adic.value.porAprobarUf, color: 'var(--warn)' },
      ],
      barLabel: `Adicionales aprobados ${uf(adic.value.aprobadosUf)} y por aprobar ${uf(adic.value.porAprobarUf)}`,
    });
  }
  const k = cumplimiento.value?.kpis;
  if (k) {
    const vencidos = Number(k.documentos_vencidos || 0);
    const faltantes = Number(k.documentos_faltantes || 0);
    const caps = Number(k.capacitaciones_pendientes || 0);
    items.push({
      key: 'prevencion',
      label: 'Pendientes de prevención',
      value: num(vencidos + faltantes + caps),
      tone: vencidos ? 'bad' : faltantes ? 'warn' : '',
      hint: `${plural(vencidos, 'documento vencido', 'documentos vencidos')} · ${num(faltantes)} faltantes · ${plural(caps, 'capacitación', 'capacitaciones')}`,
      domain: 'prevencion',
      to: obraPath(obraId.value, 'pdr'),
      bar: [
        { value: vencidos, color: 'var(--bad)' },
        { value: faltantes, color: 'var(--warn)' },
        { value: caps, color: 'var(--d-prevencion)' },
      ],
      barLabel: `Documentos vencidos ${vencidos}, faltantes ${faltantes}, capacitaciones pendientes ${caps}`,
    });
  }
  if (dotacion.value.total != null) {
    items.push({
      key: 'dotacion',
      label: 'Dotación según parte diario',
      value: plural(dotacion.value.total, 'persona', 'personas'),
      hint: [dotacion.value.semana ? `Semana ${dotacion.value.semana}` : '', dotacion.value.hint].filter(Boolean).join(' · '),
      domain: 'personas',
      // Los trabajadores Tocal de la dotación son las fichas asignadas a la obra.
      to: { path: '/administracion/trabajadores', query: { obra: obra.value?.nombre || '' } },
      spark: dotacion.value.spark,
      sparkLabel: 'Dotación de las últimas semanas',
    });
  }
  return items;
});

const gerencia = computed(() => data.value?.gerencia_terreno || null);
const fotosMarcadas = computed(() => gerencia.value?.alertas_fotos_terreno || []);

async function postResumen(payload, okMessage) {
  if (saving.value) return;
  saving.value = true;
  try {
    const res = await api.post(`/obras/${encodeURIComponent(obraId.value)}/resumen`, payload);
    if (res?.gerencia_terreno && data.value) data.value.gerencia_terreno = res.gerencia_terreno;
    if (okMessage) toast.success(okMessage);
  } catch (e) {
    toast.error(e.message || 'No fue posible guardar el cambio.');
  } finally {
    saving.value = false;
  }
}

const addCommitment = form => postResumen({ action: 'agregar_compromiso_visita', ...form }, 'Compromiso agregado');
const toggleCommitment = c => postResumen({ action: 'toggle_compromiso_visita', compromiso_id: c.id, resuelto: !c.resuelto });
const togglePhoto = a => postResumen({ action: 'resolver_alerta_foto', alerta_id: a.id, resuelta: !a.resuelta });
</script>

<template>
  <div class="flex flex-col gap-8">
    <ErrorState v-if="error && data" :message="error" @retry="load" />

    <!-- Cabecera: el nombre de la obra lo muestra el shell. Franja de 4px con el color de la obra. -->
    <section
      aria-label="Ficha de la obra"
      class="obra-head flex flex-col gap-4 rounded-lg border border-border bg-card p-4 lg:flex-row lg:items-center lg:justify-between"
      :style="headVars"
    >
      <div class="flex min-w-0 flex-1 flex-col gap-4">
        <dl class="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <div class="flex items-center gap-2">
            <dt class="sr-only">Estado</dt>
            <dd>
              <StatusPill :tone="obra?.activa === false ? 'neutral' : 'ok'" :label="obra?.activa === false ? 'Cerrada' : 'En ejecución'" />
            </dd>
          </div>
          <div class="flex items-center gap-1.5">
            <dt class="text-muted-fg">Mandante</dt>
            <dd class="text-fg">{{ obra?.mandante || '—' }}</dd>
          </div>
          <div class="flex items-center gap-1.5">
            <dt class="sr-only">Rubro</dt>
            <dd><RubroDot :obra="obra" /></dd>
          </div>
          <div v-if="obra?.direccion" class="flex min-w-0 items-center gap-1.5">
            <dt class="text-muted-fg">Ubicación</dt>
            <dd class="truncate text-fg">{{ obra.direccion }}</dd>
          </div>
        </dl>
        <div v-if="plazo" class="flex max-w-xl flex-col gap-1.5" data-testid="obra-timeline">
          <div class="relative h-2 rounded-full bg-muted" role="img" :aria-label="`Plazo transcurrido: ${percent(plazo.elapsed, 0)}`">
            <span class="obra-head__fill absolute inset-y-0 left-0 rounded-full" :style="{ width: `${plazo.elapsed}%` }" />
            <span class="absolute -top-1 h-4 w-0.5 bg-fg" :style="{ left: `calc(${plazo.elapsed}% - 1px)` }" aria-hidden="true" />
          </div>
          <div class="flex justify-between gap-3 text-xs text-muted-fg tabular-nums">
            <span>Inicio {{ plazo.inicio }}</span>
            <span class="font-medium text-fg">Hoy · {{ percent(plazo.elapsed, 0) }} del plazo</span>
            <span>Término {{ plazo.termino }}</span>
          </div>
        </div>
      </div>
      <div v-if="avance" class="dom-avance flex items-center gap-4">
        <ProgressRing :value="avance.real" :reference="avance.programado" :size="88" :stroke="10" :decimals="0" :label="`Avance real semana ${avance.semana}`" />
        <div class="flex flex-col gap-1">
          <p class="text-sm font-medium text-fg-2">Avance real · semana {{ avance.semana }}</p>
          <p class="text-2xl font-semibold leading-none text-fg tabular-nums">
            <AnimatedNumber v-if="typeof avance.real === 'number'" :value="avance.real" :decimals="1" :suffix="`${NNBSP}%`" />
            <template v-else>{{ percent(avance.real, 1) }}</template>
          </p>
          <p class="text-xs text-muted-fg tabular-nums">
            Programado {{ percent(avance.programado, 1) }}
            <template v-if="gap != null"> · <span :class="['font-medium', gap < 0 ? 'text-bad' : 'text-ok']">{{ gap > 0 ? '+' : gap < 0 ? '−' : '±' }}{{ num(Math.abs(gap), 1) }} pp</span></template>
          </p>
        </div>
      </div>
    </section>

    <TocalLoader v-if="!data && (loading || error)" variante="pantalla" texto="Cargando resumen de obra" texto-error="No se pudo cargar el resumen de la obra" :error="error" volver @reintentar="load" />

    <div v-else-if="data" v-entrada class="contents">
        <ObraHoy v-if="hoyItems.length" :items="hoyItems" />

        <!-- Un solo panel de alertas: filas con hairline e ícono de estado, sin fondo de color. -->
        <section v-if="alerts.length" aria-labelledby="atencion-title" class="flex flex-col gap-3">
          <h2 id="atencion-title" class="text-base font-semibold text-fg">Requiere atención</h2>
          <ul class="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            <li v-for="a in alerts" :key="a.title" class="flex items-start gap-2 px-3 py-2 text-sm">
              <CircleAlert v-if="a.tone === 'bad'" :size="16" class="mt-0.5 shrink-0 text-bad" aria-hidden="true" />
              <TriangleAlert v-else :size="16" class="mt-0.5 shrink-0 text-warn" aria-hidden="true" />
              <span class="sr-only">{{ a.tone === 'bad' ? 'Vencido:' : 'Aviso:' }}</span>
              <span class="min-w-0 flex-1">
                <span class="font-medium text-fg">{{ a.title }}.</span>{{ ' ' }}<span class="text-fg-2">{{ a.text }}</span>
              </span>
              <RouterLink
                v-if="a.to"
                :to="a.to"
                class="shrink-0 rounded-sm text-sm text-muted-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                :aria-label="`Ver ${a.title}`"
              >Ver</RouterLink>
            </li>
          </ul>
        </section>

        <div class="grid gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-2">
          <ObraSection title="Plazos" domain="avance" :to="obraPath(obraId, 'avance')">
            <DataChart v-if="curve?.points?.length" type="curve" :data="curve" :height="160" domain="avance" label="Curva S de la obra" />
            <p v-else class="text-sm text-muted-fg">Sin curva de avance registrada para esta obra.</p>
            <KeyValueList :items="plazos" :columns="1" />
          </ObraSection>
          <ObraSection title="Presupuesto" domain="finanzas" :to="obraPath(obraId, 'edp')">
            <StackedBar v-if="presupuestoBar" :segments="presupuestoBar" label="Contrato vigente (base más adicionales aprobados): cursado y saldo por facturar (UF)" />
            <KeyValueList :items="presupuesto" :columns="1" />
          </ObraSection>
          <ObraSection title="Seguridad" domain="prevencion" :to="obraPath(obraId, 'pdr')">
            <div v-if="checklistPct != null" class="flex items-center gap-4">
              <ProgressRing :value="checklistPct" :reference="META_CHECKLIST" :decimals="1" :size="72" :stroke="8" color="var(--d-prevencion)" label="Checklist DS 44 de la semana" />
              <div class="flex flex-col gap-0.5 text-sm">
                <span class="font-medium text-fg">Checklist de la semana</span>
                <span class="text-xs text-muted-fg">Meta {{ META_CHECKLIST }} % (marca sobre el anillo)</span>
                <span :class="['text-xs font-medium', checklistPct < META_CHECKLIST ? 'text-warn' : 'text-ok']">{{ checklistPct < META_CHECKLIST ? 'Bajo la meta' : 'En meta' }}</span>
              </div>
            </div>
            <KeyValueList :items="checklistPct != null ? seguridad.slice(1) : seguridad" :columns="1" />
          </ObraSection>
          <ObraSection title="Calidad" domain="calidad" :to="obraPath(obraId, 'rdi')">
            <StackedBar v-if="rdiBar" :segments="rdiBar" label="RDI por estado" />
            <KeyValueList :items="calidad" :columns="1" />
          </ObraSection>
        </div>

        <VisitCommitments
          v-if="gerencia"
          :visitas="gerencia.visitas_terreno"
          :saving="saving"
          @add="addCommitment"
          @toggle="toggleCommitment"
        />

        <section v-if="fotosMarcadas.length" aria-labelledby="fotos-marcadas-title" class="flex flex-col gap-3">
          <h2 id="fotos-marcadas-title" class="text-base font-semibold text-fg">Fotos marcadas para revisar en terreno</h2>
          <ul class="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            <li v-for="a in fotosMarcadas" :key="a.id" class="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
              <div class="min-w-0 flex-1">
                <p class="text-sm text-fg">{{ a.mensaje || a.observacion_gerencia }}</p>
                <p class="text-xs text-muted-fg">
                  {{ a.referencia_foto }}<template v-if="a.responsable"> · {{ a.responsable }}</template>
                </p>
              </div>
              <StatusPill :tone="a.resuelta ? 'ok' : 'warn'" :label="a.resuelta ? 'Revisada' : 'Pendiente'" />
              <Button
                size="xs"
                variant="ghost"
                :disabled="saving"
                :aria-label="`${a.resuelta ? 'Reabrir' : 'Marcar revisada'}: ${a.referencia_foto}`"
                @click="togglePhoto(a)"
              >
                {{ a.resuelta ? 'Reabrir' : 'Marcar revisada' }}
              </Button>
            </li>
          </ul>
        </section>

        <ObraPersonal :empresa-id="empresaId" :obra-id="obraId" />

        <section v-if="contrato.length" aria-labelledby="contrato-title" class="flex flex-col gap-3">
          <h2 id="contrato-title" class="text-base font-semibold text-fg">Datos del contrato</h2>
          <KeyValueList :items="contrato" />
        </section>
    </div>
  </div>
</template>

<style scoped>
/* Barra de plazo con el color de la obra; la cabecera es un tile neutro. */
.obra-head__fill {
  background: var(--obra-color);
}
</style>
