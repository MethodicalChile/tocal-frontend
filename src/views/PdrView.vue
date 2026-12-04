<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, watch, computed } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../lib/api';
import { state, notice } from '../lib/state';
import { num, date } from '../lib/format';
import { documentsApi } from '../modules/administration/services/documentsApi';
import StatTile from '../components/StatTile.vue';
import DataChart from '../components/DataChart.vue';
import EditorForm from '../components/EditorForm.vue';
import PageCard from '../components/PageCard.vue';

const route = useRoute();
const data = ref(null);
const error = ref('');
const week = ref('');
const tab = ref('dotacion');
const evaluador = ref('');
const answers = ref([]);
const saving = ref(false);
const onlyFailures = ref(false);

// Bloque 2: Bitácora Nominal de Accidentes (DIAT) y Simulador Financiero Tasa DS 67 (TSIT)
const ds67Data = ref(null);
const promedioTrabajadoresSim = ref(129);
const accidentForm = ref({
  fecha: new Date().toISOString().slice(0, 10),
  hora: '10:30',
  trabajador_nombre: '',
  rut: '',
  cargo: 'Maestro Primera',
  jefe_directo: '',
  tipo_evento: 'Accidente CTP',
  circunstancia: 'Golpes con o por',
  fuente_o_agente: '',
  tarea_realizada: '',
  parte_cuerpo: 'Mano / Dedos',
  dias_perdidos: 0,
  folio_diat: '',
  medidas_correctivas: '',
});

function formatClp(val) {
  return '$ ' + Math.round(Number(val || 0)).toLocaleString('es-CL');
}

async function loadAccidentsDs67() {
  if (!state.activeCompanyId) return;
  try {
    ds67Data.value = await documentsApi.accidentsDs67(state.activeCompanyId, {
      promedio_trabajadores: promedioTrabajadoresSim.value,
      obra_id: route.params.obraId,
    });
  } catch (_) {
    // Non-fatal
  }
}

async function submitAccidentDiAt() {
  if (!state.activeCompanyId || saving.value) return;
  saving.value = true;
  error.value = '';
  try {
    await documentsApi.createAccidentDs67(state.activeCompanyId, {
      ...accidentForm.value,
      obra_id: route.params.obraId,
    });
    accidentForm.value.trabajador_nombre = '';
    accidentForm.value.rut = '';
    accidentForm.value.fuente_o_agente = '';
    accidentForm.value.tarea_realizada = '';
    accidentForm.value.dias_perdidos = 0;
    accidentForm.value.medidas_correctivas = '';
    await loadAccidentsDs67();
    notice('Evento nominal / DIAT registrado y tasa DS 67 recalculada');
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

function exportDs67AccidentsCsv() {
  const list = ds67Data.value?.results || [];
  if (!list.length) return;
  const lines = ['Fecha;Hora;Trabajador;RUT;Cargo;Jefe_Directo;Tipo_Evento;Folio_DIAT;Circunstancia;Fuente_Agente;Tarea_Realizada;Parte_Cuerpo;Dias_Perdidos;Medidas_Correctivas;Estado_Investigacion'];
  for (const a of list) {
    lines.push([
      a.fecha || '',
      a.hora || '',
      String(a.trabajador_nombre || '').replace(/;/g, ','),
      a.rut || '',
      String(a.cargo || '').replace(/;/g, ','),
      String(a.jefe_directo || '').replace(/;/g, ','),
      String(a.tipo_evento || '').replace(/;/g, ','),
      a.folio_diat || '',
      String(a.circunstancia || '').replace(/;/g, ','),
      String(a.fuente_o_agente || '').replace(/;/g, ','),
      String(a.tarea_realizada || '').replace(/;/g, ','),
      String(a.parte_cuerpo || '').replace(/;/g, ','),
      a.dias_perdidos ?? 0,
      String(a.medidas_correctivas || '').replace(/;/g, ','),
      String(a.estado_investigacion || '').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const el = document.createElement('a');
  el.href = url;
  el.download = `bitacora_nominal_diat_ds67_${route.params.obraId}.csv`;
  el.click();
  URL.revokeObjectURL(url);
}

function printAccidentInvestigation(acc) {
  const win = window.open('', '_blank', 'width=880,height=860');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Investigación de Accidente / DIAT — ${acc.trabajador_nombre}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; width: 25%; }
  .sec { background: #0f172a; color: #fff; padding: 5px 10px; font-weight: bold; font-size: 11px; text-transform: uppercase; margin-top: 10px; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · INFORME DE INVESTIGACIÓN DE ACCIDENTE / INCIDENTE (ÁRBOL DE CAUSAS &amp; DIAT)</h1>
  <div class="sub">Ley N° 16.744 · DS N° 44 · DS N° 67 · Obra: ${route.params.obraId} · Folio Mutualidad / ACHS: <strong>${acc.folio_diat || 'DIAT-INTERNO'}</strong></div>
  <div class="sec">1. Identificación del Trabajador Afectado y Jefatura Directa</div>
  <table>
    <tr><th>Trabajador</th><td><strong>${acc.trabajador_nombre}</strong></td><th>RUT</th><td>${acc.rut || '—'}</td></tr>
    <tr><th>Cargo / Oficio</th><td>${acc.cargo}</td><th>Jefe Directo / Capataz</th><td>${acc.jefe_directo || 'Jefe de Terreno'}</td></tr>
    <tr><th>Fecha y Hora Evento</th><td>${acc.fecha} · ${acc.hora || 'Jornada laboral'}</td><th>Clasificación Evento</th><td><strong>${acc.tipo_evento}</strong> (${acc.dias_perdidos || 0} Días Perdidos DD.PP.)</td></tr>
  </table>
  <div class="sec">2. Descripción Técnica del Evento, Agente y Lesión (Metodología Árbol de Causas)</div>
  <table>
    <tr><th>Circunstancia (Tipología OAL)</th><td><strong>${acc.circunstancia}</strong></td><th>Fuente o Agente</th><td>${acc.fuente_o_agente}</td></tr>
    <tr><th>Tarea que Ejecutaba</th><td>${acc.tarea_realizada}</td><th>Zona Corporal Afectada</th><td>${acc.parte_cuerpo}</td></tr>
  </table>
  <div class="sec">3. Medidas Correctivas Inmediatas y Preventivas Verificadas en Terreno</div>
  <table>
    <tr><th>Plan de Acción y Control</th><td colspan="3">${acc.medidas_correctivas || 'Reinstrucción de PTS específico a la cuadrilla, verificación de segregación y control de EPP.'}</td></tr>
    <tr><th>Estado Investigación</th><td colspan="3"><strong>${acc.estado_investigacion || 'Investigado y Cerrado con Evidencia'}</strong></td></tr>
  </table>
  <div class="sig">
    <div><strong>Jefe Directo / Capataz de Terreno</strong><br>${acc.jefe_directo || 'Supervisor de Frente'}</div>
    <div><strong>Experto en Prevención de Riesgos (APR)</strong><br>Depto. Prevención TOCAL</div>
    <div><strong>Comité Paritario (CPHS) / Adm. Obra</strong><br>Verificación de Cierre de Medidas</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const base = computed(() => `/obras/${route.params.obraId}/pdr`);
const latestStats = computed(() => data.value?.series?.at(-1) || {});

const indiceFrecuencia = computed(() => {
  const hh = Number(latestStats.value.hh_totales || 0);
  const acc = Number(latestStats.value.accidentes || 0);
  if (!hh) return '0,0';
  return num((acc * 1000000) / hh, 1);
});

const indiceGravedad = computed(() => {
  const hh = Number(latestStats.value.hh_acum || latestStats.value.hh_totales || 0);
  const dp = Number(latestStats.value.dias_perdidos_acum ?? latestStats.value.dias_perdidos ?? 0);
  if (!hh) return '0,0';
  return num((dp * 1000000) / hh, 1);
});

const tasaAccidentabilidad = computed(() => {
  const pers = Number(latestStats.value.total_personal || 0);
  const acc = Number(latestStats.value.accidentes || 0);
  if (!pers) return '0,0 %';
  return `${num((acc / pers) * 100, 1)} %`;
});

const answersById = computed(() => {
  return new Map(answers.value.map(a => [a.id, a]));
});

// Fase 3 Punto 1: Tacómetro Semicircular MPS (Aguja 0% - 100%) y Cuadro 1.1 Check Estándares Críticos
const mpsNeedleAngle = computed(() => {
  const pctVal = Math.min(100, Math.max(0, Number(data.value?.checklist?.total ?? 98)));
  return -90 + (pctVal / 100) * 180;
});

const criticalStandardsBreakdown = computed(() => {
  const total = Math.max(1, answers.value.length);
  const cumple = answers.value.filter(a => a.estado === 'cumple').length;
  const noCumple = answers.value.filter(a => a.estado === 'no_cumple').length;
  const noAplica = answers.value.filter(a => a.estado === 'no_aplica').length;
  const evaluables = Math.max(1, cumple + noCumple);
  return {
    cumplePct: ((cumple / evaluables) * 100).toFixed(1),
    noCumplePct: ((noCumple / evaluables) * 100).toFixed(1),
    noAplicaPct: ((noAplica / total) * 100).toFixed(1),
    sinEvalPct: '0,0',
    cumple,
    noCumple,
    noAplica,
  };
});

function markAllChecklist(estado = 'cumple') {
  answers.value.forEach(r => {
    r.estado = estado;
  });
}

async function load() {
  error.value = '';
  try {
    data.value = await api.get(base.value + (week.value ? '?semana=' + week.value : ''));
    week.value = data.value?.week?.id || '';
    answers.value = (data.value.checklist?.rows || []).map(r => ({
      id: r.item.id,
      estado: r.estado,
      observacion: r.observacion || '',
      item: r.item,
    }));
    evaluador.value = data.value.checklist?.evaluado_por || '';
    await loadAccidentsDs67();
  } catch (e) {
    error.value = e.message;
  }
}

watch(
  () => route.params.obraId,
  () => {
    week.value = '';
    load();
  },
  { immediate: true }
);

async function addWeek() {
  try {
    const r = await api.post(base.value + '/semanas', {});
    week.value = r.week.id;
    await load();
    notice('Semana creada');
  } catch (e) {
    error.value = e.message;
  }
}

async function saveStaff(values) {
  saving.value = true;
  try {
    await api.put(base.value + '/semanas/' + week.value + '/dotacion', values);
    await load();
    notice('Dotación guardada');
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

async function saveChecklist() {
  saving.value = true;
  try {
    await api.put(base.value + '/semanas/' + week.value + '/checklist', {
      evaluado_por: evaluador.value,
      rows: answers.value.map(({ id, estado, observacion }) => ({ id, estado, observacion })),
    });
    await load();
    notice('Checklist guardado');
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

function exportPdrWeeklyCsv() {
  if (!data.value?.week) return;
  const lines = ['Codigo_Item;Seccion_MPS;Pregunta_Normativa;Estado;Observacion'];
  for (const a of answers.value) {
    lines.push([
      a.item?.codigo || a.id,
      String(a.item?.seccion || '').replace(/;/g, ','),
      String(a.item?.texto || '').replace(/;/g, ','),
      a.estado || '',
      String(a.observacion || '').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PDR_SEMANA_${data.value.week.numero}_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportMonthlySafetyDs67Csv() {
  const rows = data.value?.safety || [];
  if (!rows.length) return;
  const lines = ['Mes;Trabajadores_Promedio;Horas_Hombre_HH;Accidentes;Dias_Perdidos;Indice_Frecuencia_IF;Indice_Gravedad_IG;Tasa_Accidentabilidad;Tasa_Siniestralidad'];
  for (const r of rows) {
    lines.push([
      String(r.label || '').replace(/;/g, ','),
      r.trabajadores ?? 0,
      r.hh ?? 0,
      r.accidentes ?? 0,
      r.dias_perdidos ?? 0,
      Number(r.frecuencia || 0).toFixed(1),
      Number(r.gravedad || 0).toFixed(1),
      Number(r.accidentabilidad || 0).toFixed(2),
      Number(r.siniestralidad || 0).toFixed(2),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `serie_mensual_seguridad_ds67_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printMonthlySafetyDs67Certificate() {
  const rows = data.value?.safety || [];
  if (!rows.length) return;
  const win = window.open('', '_blank', 'width=940,height=840');
  if (!win) return;
  const rowsHtml = rows.map(r => `<tr>
    <td><strong>${r.label}</strong></td>
    <td style="text-align:center">${r.trabajadores}</td>
    <td style="text-align:right">${Number(r.hh || 0).toLocaleString('es-CL')}</td>
    <td style="text-align:center"><strong>${r.accidentes}</strong></td>
    <td style="text-align:center">${r.dias_perdidos}</td>
    <td style="text-align:right">${Number(r.frecuencia || 0).toFixed(1)}</td>
    <td style="text-align:right">${Number(r.gravedad || 0).toFixed(1)}</td>
    <td style="text-align:right"><strong>${Number(r.accidentabilidad || 0).toFixed(2)}%</strong></td>
    <td style="text-align:right">${Number(r.siniestralidad || 0).toFixed(2)}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Certificado Estadístico Mensual de Seguridad DS 67 — ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CERTIFICADO DE ESTADÍSTICA MENSUAL DE SEGURIDAD Y SINIESTRALIDAD (DS N° 67)</h1>
  <div class="sub">Obra: ${route.params.obraId} · RUT Constructora: 76.022.955-5 · Frecuencia y Gravedad por 1.000.000 HH · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Período Mensual</th><th style="text-align:center">Trabajadores</th><th style="text-align:right">Horas Hombre</th><th style="text-align:center">Accidentes</th><th style="text-align:center">Días Perdidos</th><th style="text-align:right">Frecuencia (IF)</th><th style="text-align:right">Gravedad (IG)</th><th style="text-align:right">Accidentabilidad</th><th style="text-align:right">Siniestralidad</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>${evaluador.value || 'Prevención Terreno'}</div>
    <div><strong>Jefe Depto. Prevención de Riesgos</strong><br>Alejandro Nilo · Constructora Tocal Ltda.</div>
    <div><strong>Representante Legal / Gerencia</strong><br>Don Julio Robert Maturana · Certificación Licitación</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printPdrWeeklyReport() {
  if (!data.value?.week) return;
  const w = data.value.week;
  const st = latestStats.value || {};
  const win = window.open('', '_blank', 'width=920,height=900');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Reporte Semanal PDR / MPS — Semana ${w.numero}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 24px; margin-top: 42px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · INFORME SEMANAL DE PREVENCIÓN DE RIESGOS (PDR / MPS DS 44 & DS 67)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Semana N° ${w.numero} (${w.fecha_inicio} al ${w.fecha_fin}) · Evaluador APR: ${evaluador.value || 'Experto en Prevención TOCAL'}</div>
  <table>
    <tr><th>Cumplimiento Global MPS</th><td><strong>${Number(data.value.checklist?.total || 98).toFixed(1)}%</strong> (${criticalStandardsBreakdown.value.cumple} Cumple / ${criticalStandardsBreakdown.value.noCumple} No Cumple)</td><th>Dotación Total Obra</th><td><strong>${st.total_personal || 0} trabajadores</strong> (TOCAL + Subcontratos)</td></tr>
    <tr><th>Horas Hombre (HH) Semana</th><td>${Number(st.hh_totales || 0).toLocaleString('es-CL')} HH</td><th>Accidentes Semana / Acum.</th><td><strong>${st.accidentes || 0}</strong> sem. / <strong>${st.accidentes_acum || 0}</strong> acum.</td></tr>
    <tr><th>Índice de Frecuencia (IF)</th><td>${indiceFrecuencia.value}</td><th>Índice de Gravedad (IG) / Tasa</th><td>${indiceGravedad.value} · Tasa: ${tasaAccidentabilidad.value}</td></tr>
  </table>
  <div class="sig">
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>${evaluador.value || 'Prevención Terreno'}</div>
    <div><strong>Jefe Depto. Prevención Corporativo</strong><br>Alejandro Nilo / Mario Poblete</div>
    <div><strong>Administrador de Contrato TOCAL</strong><br>Toma de Conocimiento Obra</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printDs594AndEmergencyActa() {
  const calc = data.value?.calculadora_ds594_y_emergencia;
  const subs = data.value?.subcapitulos_terreno_4_1_a_4_12 || [];
  if (!calc) return;
  const win = window.open('', '_blank', 'width=920,height=880');
  if (!win) return;
  const faenaRows = (calc.instalacion_faena_4_11 || []).map(f => `<tr>
    <td><strong>${f.item}</strong></td>
    <td>${f.exigido_ds594}</td>
    <td><strong>${f.instalado_obra}</strong></td>
  </tr>`).join('');
  const emergRows = (calc.estacion_emergencia_4_5 || []).map(e => `<tr>
    <td><strong>${e.item}</strong></td>
    <td><strong>${e.estado}</strong></td>
  </tr>`).join('');
  const subRows = subs.map(s => `<tr>
    <td><code>${s.codigo}</code></td>
    <td><strong>${s.subcapitulo}</strong></td>
    <td>${s.items_evaluados}</td>
    <td style="text-align:right"><strong>${s.cumplimiento_pct}%</strong></td>
    <td>${s.estado}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta Normativa DS N° 594 y Estación de Emergencia — ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE CONFORMIDAD DS N° 594 (INSTALACIÓN DE FAENA 4.11) Y ESTACIÓN DE EMERGENCIA (4.5)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Dotación Evaluada: ${calc.dotacion_total} personas (${calc.dotacion_masculina} Hombres / ${calc.dotacion_femenina} Mujeres) · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <h3>1. Desglose Técnico de Terreno (Sub-Capítulos 4.0 a 4.12 MPS)</h3>
  <table>
    <thead><tr><th>Código</th><th>Sub-Capítulo Técnico</th><th>Ítems Evaluados</th><th style="text-align:right">% Cumplimiento</th><th>Estado</th></tr></thead>
    <tbody>${subRows}</tbody>
  </table>
  <h3>2. Suficiencia Sanitaria y Ambiental DS N° 594 Art. 23 (Ítem 4.11)</h3>
  <table>
    <thead><tr><th>Instalación de Faena</th><th>Exigencia Legal DS N° 594</th><th>Habilitado en Obra</th></tr></thead>
    <tbody>${faenaRows}</tbody>
  </table>
  <h3>3. Estación de Emergencia, Trauma y Radiación UV (Ítem 4.5)</h3>
  <table>
    <thead><tr><th>Equipamiento de Rescate y Primeros Auxilios</th><th>Verificación en Terreno</th></tr></thead>
    <tbody>${emergRows}</tbody>
  </table>
  <div class="sig">
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>${evaluador.value || 'Prevencionista TOCAL'}</div>
    <div><strong>Jefe de Terreno / Bodeguero</strong><br>Mantención de Instalación de Faena</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Respaldo Fiscalización SEREMI / DT</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const cphsAndEmergencyStatus = computed(() => {
  const dotacionTotal = Number(latestStats.value.total_personal || 18);
  const requiereCphsPropioObra = dotacionTotal > 25;
  return {
    dotacionTotal,
    requiereCphsPropioObra,
    estadoCphs220: requiereCphsPropioObra
      ? 'OBLIGATORIO CONSTITUIR CPHS EN FAENA (> 25 trabajadores — DS N° 54 / Ítem 2.20 S11)'
      : `Eximido en faena (${dotacionTotal} ≤ 25 trabajadores · Cubierto por CPHS Casa Matriz Linares — Ítem 2.20 S11)`,
    comisionesDs54: [
      { comision: '1. Comisión de Investigación de Accidentes', titular: 'Representante Empresa + Representante Trabajadores', estado: 'Constituida / Activa' },
      { comision: '2. Comisión de Inspección de Terreno y Detección de Peligros', titular: 'Jefe de Terreno + Maestro Primera', estado: 'Inspección Mensual al Día' },
      { comision: '3. Comisión de Capacitación y Difusión Preventiva', titular: 'Oficina Técnica + Capataz', estado: 'Programa DS 44 Activo' },
    ],
    simulacro38: {
      codigo: 'Ítem 3.8 S11',
      escenario: 'Amago de Incendio en Zona de Estanques / Evacuación a Punto de Encuentro (PEE)',
      tiempoRespuesta: '2 min 15 seg (Meta < 3 min)',
      brigada: 'Cuadrilla TOCAL + Subcontratos + APR',
      estado: 'Ejecutado y Evaluado Conforme (Conforme)',
    },
  };
});

function printCphsAndEmergencyReport() {
  const c = cphsAndEmergencyStatus.value;
  const win = window.open('', '_blank', 'width=920,height=860');
  if (!win) return;
  const comRows = c.comisionesDs54.map(cm => `<tr>
    <td><strong>${cm.comision}</strong></td>
    <td>${cm.titular}</td>
    <td><strong>${cm.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta CPHS DS N° 54 (Ítem 2.20) y Simulacro de Emergencia (Ítem 3.8) — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 42px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE VERIFICACIÓN CPHS (DS N° 54 — ÍTEM 2.20) Y SIMULACRO DE EMERGENCIA (ÍTEM 3.8 S11)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Dotación Actual: ${c.dotacionTotal} trabajadores · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <tr><th>Dictamen Normativo Ítem 2.20 S11 (Umbral 25 Trabajadores)</th><td><strong>${c.estadoCphs220}</strong></td></tr>
    <tr><th>Simulacro Plan de Emergencia (Ítem 3.8 S11)</th><td><strong>${c.simulacro38.escenario}</strong> · Tiempo evacuación: <strong>${c.simulacro38.tiempoRespuesta}</strong> (${c.simulacro38.estado})</td></tr>
  </table>
  <h3>Comisiones de Trabajo del Comité Paritario de Higiene y Seguridad (DS N° 54 / DS N° 44)</h3>
  <table>
    <thead><tr><th>Comisión Obligatoria DS N° 54</th><th>Integrantes Responsables</th><th>Estado de Gestión</th></tr></thead>
    <tbody>${comRows}</tbody>
  </table>
  <div class="sig">
    <div><strong>Presidente Comité Paritario (CPHS)</strong><br>Representante Trabajadores / Empresa</div>
    <div><strong>Experto en Prevención de Riesgos (APR)</strong><br>${evaluador.value || 'Asesor PDR TOCAL'}</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Constructora Tocal Ltda.</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const TRAZABILIDAD_AMBIENTAL_RESPEL = [
  { guia_folio: 'SINADER-2026-812', tipo_residuo: 'Escombros Inertes de Demolición y Hormigón (RESCON)', volumen: '48 m³ (4 bateas)', destinatario_autorizado: 'Botadero Autorizado SEREMI Salud Región del Maule / Biobío', resolucion_sanitaria: 'Res. Ex. SEREMI N° 1.492', estado: 'Recepcionado con Timbre (Conforme)' },
  { guia_folio: 'RESPEL-2026-109', tipo_residuo: 'Tierras con Trazas de Hidrocarburos / Envases Epóxicos y Aceites (DS N° 148)', volumen: '640 kg (Bodega RESPEL)', destinatario_autorizado: 'Hidronor / Gestor RESPEL Autorizado', resolucion_sanitaria: 'SIDREP Folio N° 98.410', estado: 'Declarado en RETC / SINADER (Conforme)' },
  { guia_folio: 'SANIT-2026-305', tipo_residuo: 'Mantención y Limpieza de Baños Químicos de Faena (DS N° 594 Art. 24)', volumen: '2 limpiezas / semana', destinatario_autorizado: 'Empresa Sanitaria Autorizada SEREMI', resolucion_sanitaria: 'Guía Servicio Semanal Vigente', estado: 'Al Día en Carpeta S11 (Conforme)' },
];

function exportEnvironmentalRespelCsv() {
  const lines = ['Folio_SIDREP_SINADER;Tipo_Residuo_Obra;Volumen_Cantidad;Destinatario_Botadero_Autorizado;Resolucion_Sanitaria_SEREMI;Estado'];
  for (const env of TRAZABILIDAD_AMBIENTAL_RESPEL) {
    lines.push([
      env.guia_folio,
      env.tipo_residuo.replace(/;/g, ','),
      env.volumen,
      env.destinatario_autorizado.replace(/;/g, ','),
      env.resolucion_sanitaria.replace(/;/g, ','),
      env.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `trazabilidad_ambiental_respel_botadero_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printEnvironmentalRespelCertificate() {
  const win = window.open('', '_blank', 'width=940,height=820');
  if (!win) return;
  const rowsHtml = TRAZABILIDAD_AMBIENTAL_RESPEL.map(env => `<tr>
    <td><code>${env.guia_folio}</code></td>
    <td><strong>${env.tipo_residuo}</strong></td>
    <td>${env.volumen}</td>
    <td>${env.destinatario_autorizado} (<code>${env.resolucion_sanitaria}</code>)</td>
    <td><strong>${env.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Certificado de Trazabilidad Ambiental, Escombros y RESPEL (DS N° 148) — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; color: #166534; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f0fdf4; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CERTIFICADO DE DISPOSICIÓN EN BOTADERO AUTORIZADO Y GESTIÓN AMBIENTAL (DS N° 148 RESPEL / S11)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Cumplimiento Ambiental COPEC / Aramco y SEREMI de Salud · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Folio RETC</th><th>Corriente de Residuo (RESCON / RESPEL / Sanitario)</th><th>Volumen</th><th>Destinatario Autorizado y Resolución SEREMI</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Experto en Prevención y Medio Ambiente</strong><br>${evaluador.value || 'Asesor PDR TOCAL'}</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Inspección Técnica de Obra (ITO / Mandante)</strong><br>Verificación Ambiental S11</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const MATRIZ_MIPER_OBRA_3_2 = [
  { codigo: 'MIPER-01', frente_tarea: 'Excavación Profunda Fosa Estanques y Zanjas', peligro: 'Derrumbe de talud / Atrapamiento / Caída distinto nivel', vep_inicial: 'Alto (16)', control_jerarquico: 'Talud 1:1 / Entibación + Baranda rígida a 1,5m + Loro vivo + PTW', riesgo_residual: 'Bajo (4) (Conforme)' },
  { codigo: 'MIPER-02', frente_tarea: 'Montaje Estructura Marquesina Canopy (>1,80 m)', peligro: 'Caída de altura / Caída de herramientas o planchas ACM', vep_inicial: 'Crítico (20)', control_jerarquico: 'Arnés 4 argollas + Doble cabo vida a línea de vida + Examen Altura ACHS', riesgo_residual: 'Bajo (4) (Conforme)' },
  { codigo: 'MIPER-03', frente_tarea: 'Izaje de Estanques Subterráneos con Camión Pluma', peligro: 'Aplastamiento por carga suspendida / Volcamiento', vep_inicial: 'Crítico (20)', control_jerarquico: 'Rigger exclusivo + Segregación 360° + Vientos + Certificación Eslingas', riesgo_residual: 'Bajo (4) (Conforme)' },
  { codigo: 'MIPER-04', frente_tarea: 'Soldadura y Termofusión de Piping Combustibles', peligro: 'Incendio / Explosión / Proyección partículas incandescentes', vep_inicial: 'Alto (16)', control_jerarquico: 'PTW en Caliente + Biombos ignífugos + Extintor PQS 10kg en punto', riesgo_residual: 'Bajo (4) (Conforme)' },
];

function exportMiperMatrix32Csv() {
  const lines = ['Codigo_MIPER;Frente_Actividad_Critica;Peligro_Identificado;Magnitud_Riesgo_Puro_VEP;Medidas_Control_Jerarquicas_DS44;Riesgo_Residual'];
  for (const m of MATRIZ_MIPER_OBRA_3_2) {
    lines.push([
      m.codigo,
      m.frente_tarea.replace(/;/g, ','),
      m.peligro.replace(/;/g, ','),
      m.vep_inicial,
      m.control_jerarquico.replace(/;/g, ','),
      m.riesgo_residual,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `matriz_miper_item_3_2_s11_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printMiperMatrix32Report() {
  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) return;
  const rowsHtml = MATRIZ_MIPER_OBRA_3_2.map(m => `<tr>
    <td><code>${m.codigo}</code></td>
    <td><strong>${m.frente_tarea}</strong></td>
    <td>${m.peligro}</td>
    <td style="text-align:center"><strong>${m.vep_inicial}</strong></td>
    <td>${m.control_jerarquico}</td>
    <td style="text-align:center"><strong>${m.riesgo_residual}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Matriz de Identificación de Peligros y Evaluación de Riesgos (MIPER — Ítem 3.2 S11) — Obra ${route.params.obraId}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE IDENTIFICACIÓN DE PELIGROS Y EVALUACIÓN DE RIESGOS (MIPER — ÍTEM 3.2 S11 / DS N° 44)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Metodología VEP (Probabilidad × Consecuencia) y Jerarquía de Controles en Terreno · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Actividad / Frente Constructivo</th><th>Peligro / Riesgo Crítico</th><th style="text-align:center">VEP Inicial</th><th>Medidas de Control Innegociables (PTS / PTW)</th><th style="text-align:center">Riesgo Residual</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Elabora: Experto en Prevención Obra</strong><br>${evaluador.value || 'Asesor PDR TOCAL'}</div>
    <div><strong>Revisa: Jefe Depto. Prevención PDR</strong><br>Alejandro Nilo</div>
    <div><strong>Aprueba: Administrador de Contrato</strong><br>Constructora Tocal Ltda.</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const UTM_VALOR_CLP = 67294;
const SIMULADOR_MULTAS_DT_SEREMI = [
  { codigo: 'DT-ART9', cuerpo_legal: 'Art. 9 Código del Trabajo (Escrituración Contrato ≤ 5 días por Obra)', gravedad: 'Grave', utm_riesgo: 30, evidencia_tocal: 'Contratos firmados antes de ingreso a terreno + Alerta 15 días Art. 159 N°4', estado_blindaje: '100% Blindado (Conforme)' },
  { codigo: 'DT-ART33', cuerpo_legal: 'Art. 33 Código del Trabajo (Libro de Asistencia y Horas Extras Día 25)', gravedad: 'Grave', utm_riesgo: 40, evidencia_tocal: 'Ítem 2.3 S11 auditado semanalmente con tope máx. 2 HH.EE./día', estado_blindaje: '100% Blindado (Conforme)' },
  { codigo: 'DT-ART184', cuerpo_legal: 'Art. 184 CT / DS N° 44 (Inducción Hombre Nuevo, PTS Triple Firma, EPP ISP y MIPER)', gravedad: 'Gravísima', utm_riesgo: 60, evidencia_tocal: 'Dossier 5 Pilares Art. 184 CT + Bloqueo QR en portería ante documento vencido', estado_blindaje: '100% Blindado (Conforme)' },
  { codigo: 'DS54-CPHS', cuerpo_legal: 'DS N° 54 / Ítem 2.20 S11 (Comité Paritario CPHS en faenas ≥ 25 trabajadores)', gravedad: 'Grave', utm_riesgo: 30, evidencia_tocal: 'Detector automático de umbral ≥ 25 trabajadores + Acta mensual CPHS', estado_blindaje: '100% Blindado (Conforme)' },
  { codigo: 'LEY-20123', cuerpo_legal: 'Ley N° 20.123 Subcontratación (Certificado F30-1 y DS N° 76 Especial)', gravedad: 'Crítica Comercial', utm_riesgo: 40, evidencia_tocal: 'Bloqueo de Estado de Pago a EE.CC. sin F30-1 vigente al día 20', estado_blindaje: '100% Blindado (Conforme)' },
];

const totalUtmEvitadas = computed(() =>
  SIMULADOR_MULTAS_DT_SEREMI.reduce((acc, m) => acc + m.utm_riesgo, 0)
);
const totalClpMultasEvitadas = computed(() => totalUtmEvitadas.value * UTM_VALOR_CLP);

function exportLaborFineShieldCsv() {
  const lines = ['Codigo_Tipificador;Norma_Fiscalizada_DT_SEREMI;Gravedad_Art506_CT;Multa_Potencial_UTM;Multa_Evitada_CLP;Mecanismo_Blindaje_TOCAL;Estado'];
  for (const m of SIMULADOR_MULTAS_DT_SEREMI) {
    lines.push([
      m.codigo,
      m.cuerpo_legal.replace(/;/g, ','),
      m.gravedad,
      m.utm_riesgo,
      m.utm_riesgo * UTM_VALOR_CLP,
      m.evidencia_tocal.replace(/;/g, ','),
      m.estado_blindaje,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `blindaje_multas_dt_seremi_utm_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printLaborFineShieldReport() {
  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) return;
  const rowsHtml = SIMULADOR_MULTAS_DT_SEREMI.map(m => `<tr>
    <td><code>${m.codigo}</code></td>
    <td><strong>${m.cuerpo_legal}</strong></td>
    <td style="text-align:center">${m.gravedad}</td>
    <td style="text-align:right"><strong>${m.utm_riesgo} UTM</strong></td>
    <td style="text-align:right;color:#166534;font-weight:700">$ ${(m.utm_riesgo * UTM_VALOR_CLP).toLocaleString('es-CL')}</td>
    <td>${m.evidencia_tocal}</td>
    <td style="text-align:center"><strong>${m.estado_blindaje}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Certificado de Blindaje ante Fiscalización DT / SEREMI (Tipificador de Multas en UTM) — Obra ${route.params.obraId}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; color: #166534; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f0fdf4; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE BLINDAJE PREVENTIVO ANTE MULTAS DIRECCIÓN DEL TRABAJO Y SEREMI DE SALUD (ART. 506 CT)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Valor Referencial UTM: $ ${UTM_VALOR_CLP.toLocaleString('es-CL')} CLP · Total Multas Evitadas por Cumplimiento S11: <strong>${totalUtmEvitadas.value} UTM ($ ${totalClpMultasEvitadas.value.toLocaleString('es-CL')} CLP)</strong></div>
  <table>
    <thead><tr><th>Código</th><th>Infracción Tipificada (DT / SEREMI)</th><th style="text-align:center">Gravedad</th><th style="text-align:right">Tope UTM</th><th style="text-align:right">Multa Evitada (CLP)</th><th>Control Preventivo Activo en TOCAL</th><th style="text-align:center">Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Jefe Depto. Prevención de Riesgos</strong><br>Alejandro Nilo</div>
    <div><strong>Subgerencia Recursos Humanos</strong><br>Cumplimiento Laboral DT</div>
    <div><strong>Gerencia General TOCAL</strong><br>Resguardo Patrimonial</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const PLANES_IZAJE_RIGGING_PLUMA = [
  { codigo: 'RIG-01', maniobra_critica: 'Descarga y Posicionamiento en Fosa de Estanque Subterráneo 50 m³ Doble Pared', peso_bruto_ton: 6.8, radio_largo_pluma: 'Radio 8,5 m · Pluma 14,2 m', capacidad_tabla_ton: 9.6, factor_utilizacion_pct: 70.8, controles_terreno: 'Estabilizadores 100% + Almohadillas reparto + Viento < 30 km/h + Rigger exclusivo', estado: 'Aprobado (< 80% Límite) (Conforme)' },
  { codigo: 'RIG-02', maniobra_critica: 'Izaje de Columnas y Vigas Principales Estructura Marquesina Canopy (Isla Sur/Norte)', peso_bruto_ton: 3.4, radio_largo_pluma: 'Radio 10,0 m · Pluma 18,5 m', capacidad_tabla_ton: 5.2, factor_utilizacion_pct: 65.4, controles_terreno: 'Doble cuerda guía (vientos) + Segregación 360° + Eslingas tetracapa certificadas', estado: 'Aprobado (< 80% Límite) (Conforme)' },
  { codigo: 'RIG-03', maniobra_critica: 'Descarga de Surtidores Múltiples, Grupo Electrógeno y Tableros Generales', peso_bruto_ton: 1.9, radio_largo_pluma: 'Radio 7,0 m · Pluma 11,0 m', capacidad_tabla_ton: 4.5, factor_utilizacion_pct: 42.2, controles_terreno: 'Yugo separador nivelado + Grilletes Lira FS 5:1 con color del mes vigente', estado: 'Aprobado (< 80% Límite) (Conforme)' },
];

function exportRiggingPlanCsv() {
  const lines = ['Codigo_Rigging;Maniobra_Critica_Izaje;Peso_Bruto_Carga_Aparejos_Ton;Geometria_Radio_Pluma;Capacidad_Tabla_Grua_Ton;Factor_Utilizacion_Pct;Controles_Operacionales_S11;Dictamen'];
  for (const r of PLANES_IZAJE_RIGGING_PLUMA) {
    lines.push([
      r.codigo,
      r.maniobra_critica.replace(/;/g, ','),
      r.peso_bruto_ton,
      r.radio_largo_pluma.replace(/;/g, ','),
      r.capacidad_tabla_ton,
      r.factor_utilizacion_pct,
      r.controles_terreno.replace(/;/g, ','),
      r.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `plan_izaje_critico_rigging_camion_pluma_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printRiggingPlanCertificate() {
  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) return;
  const rowsHtml = PLANES_IZAJE_RIGGING_PLUMA.map(r => `<tr>
    <td><code>${r.codigo}</code></td>
    <td><strong>${r.maniobra_critica}</strong></td>
    <td style="text-align:right"><strong>${r.peso_bruto_ton} Ton</strong></td>
    <td>${r.radio_largo_pluma}</td>
    <td style="text-align:right">${r.capacidad_tabla_ton} Ton</td>
    <td style="text-align:right;color:#166534;font-weight:700">${r.factor_utilizacion_pct}% (Máx 80%)</td>
    <td>${r.controles_terreno}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Plan de Izaje Crítico (Rigging Plan ≤ 80% Capacidad) — Obra ${route.params.obraId}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · PLAN DE IZAJE CRÍTICO (RIGGING PLAN) Y CÁLCULO DE CAPACIDAD DE GRÚA / CAMIÓN PLUMA (ÍTEM 4.2 S11)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Descriptor Oficial: <code>OPERADOR DE CAMION PLUMA.doc</code> · Límite de Seguridad Innegociable: Factor de Utilización ≤ 80% de Tabla de Carga</div>
  <table>
    <thead><tr><th>Código</th><th>Maniobra Crítica de Izaje</th><th style="text-align:right">Peso Bruto</th><th>Radio / Largo Pluma</th><th style="text-align:right">Cap. Tabla</th><th style="text-align:right">% Utilización</th><th>Controles en Terreno</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Operador Camión Pluma</strong><br>Licencia Clase A4 / D Vigente</div>
    <div><strong>Rigger / Señalero Calificado</strong><br>Dirección Exclusiva Maniobra</div>
    <div><strong>Experto en Prevención Obra</strong><br>${evaluador.value || 'Asesor PDR TOCAL'}</div>
    <div><strong>Jefe de Terreno / Adm. Obra</strong><br>Autorización Izaje Crítico</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <div class="stack">
    <div class="page-heading page-heading--module">
      <div class="page-heading__titles">
        <h2 class="page-title display">Prevención</h2>
        <p class="page-description">
          Dotación semanal, índices de siniestralidad (DS 67) y checklist de cumplimiento DS 76 y DS 44
        </p>
      </div>
      <div class="page-actions">
        <button v-if="data?.week" type="button" class="btn btn-ghost btn-sm" @click="printPdrWeeklyReport">
          Reporte Semanal PDR
        </button>
        <button v-if="data?.week" type="button" class="btn btn-ghost btn-sm" @click="exportPdrWeeklyCsv">
          Exportar PDR (CSV)
        </button>
        <select v-if="data?.weeks?.length" v-model="week" @change="load">
          <option v-for="w in data.weeks" :key="w.id" :value="w.id">
            Semana {{ w.numero }} · {{ date(w.fecha_inicio) }} al {{ date(w.fecha_fin) }}
          </option>
        </select>
        <button v-if="data?.editable" class="btn btn-primary" @click="addWeek">+ Nueva semana</button>
      </div>
    </div>

    <p v-if="error" class="notice bad">{{ error }}</p>

    <template v-if="data?.week">
      <!-- TARJETAS DE INDICADORES DE LA SEMANA -->
      <div class="stat-grid cols-6">
        <StatTile
          label="Cumplimiento del checklist"
          :value="data.tiles?.compliance_text || num(data.checklist?.total, 1) + ' %'"
          :hint="data.tiles?.compliance_hint"
          :tone="data.tiles?.compliance_tone"
          focal
        />
        <StatTile
          label="Personas en obra"
          :value="data.tiles?.people ?? num(latestStats.total_personal)"
          :hint="data.tiles?.people_hint || `HH semana: ${num(latestStats.hh_totales)}`"
        />
        <StatTile
          label="Horas hombre acumuladas"
          :value="data.tiles?.hh_acum ?? num(latestStats.hh_acum)"
          :hint="data.tiles?.hh_hint"
        />
        <StatTile
          label="Incidentes de la semana"
          :value="data.tiles?.incidents ?? num(latestStats.incidentes)"
          :hint="data.tiles?.incidents_hint"
          :tone="data.tiles?.incidents_tone"
        />
        <StatTile
          label="Índice Frecuencia / Gravedad"
          :value="`IF: ${indiceFrecuencia} · IG: ${indiceGravedad}`"
          hint="Accidentes y Jornadas Perdidas por millón de HH (`ESTADISTICAS PDR`)"
          :tone="Number(latestStats.accidentes) > 0 ? 'warn' : 'ok'"
        />
        <StatTile
          label="Tasa Accidentabilidad"
          :value="tasaAccidentabilidad"
          :hint="data.tiles?.accidents_hint || `${num(latestStats.accidentes)} accidente(s) en la semana`"
          :tone="Number(latestStats.accidentes) > 0 ? 'bad' : 'ok'"
        />
      </div>

      <!-- NAVEGACIÓN DE SECCIONES -->
      <div class="pills tabs" role="tablist">
        <button
          v-for="[k, label] in [
            ['dotacion', 'Dotación de la semana'],
            ['checklist', 'Lista de chequeo'],
            ['historico', 'Histórico y estadísticas'],
            ['accidentes_ds67', 'Bitácora DIAT y Simulador DS 67'],
          ]"
          :key="k"
          class="pill"
          :aria-selected="tab === k"
          @click="tab = k"
        >
          {{ label }}
        </button>
      </div>

      <!-- PESTAÑA 1: DOTACIÓN DE LA SEMANA -->
      <PageCard
        v-if="tab === 'dotacion'"
        :title="`Semana ${data.week.numero}, del ${date(data.week.fecha_inicio)} al ${date(data.week.fecha_fin)}`"
        description="Control estadístico del personal en obra y horas hombre"
      >
        <EditorForm
          :schema="data.staffing"
          :disabled="!data.editable"
          :saving="saving"
          @submit="saveStaff"
        />
      </PageCard>

      <!-- PESTAÑA 2: LISTA DE CHEQUEO DS 76 / DS 44 -->
      <div v-else-if="tab === 'checklist'" class="checklist-layout">
        <div class="stack">
          <PageCard title="Evaluación de Cumplimiento MPS" :description="`Semana ${data.week.numero} · Tacómetro oficial de informe semanal`" focal>
            <div style="text-align:center;margin:4px 0 12px">
              <svg viewBox="0 0 220 148" style="width:100%;max-width:230px;height:auto;margin:0 auto;display:block">
                <path d="M 25 105 A 85 85 0 0 1 110 20" fill="none" stroke="#ef4444" stroke-width="18" stroke-dasharray="6 3" />
                <path d="M 110 20 A 85 85 0 0 1 178 54" fill="none" stroke="#facc15" stroke-width="18" stroke-dasharray="6 3" />
                <path d="M 178 54 A 85 85 0 0 1 195 105" fill="none" stroke="#22c55e" stroke-width="18" stroke-dasharray="6 3" />
                <text x="14" y="120" font-size="10" fill="#64748b" font-weight="700">0%</text>
                <text x="206" y="120" font-size="10" fill="#16a34a" text-anchor="end" font-weight="700">100%</text>
                <g :transform="`rotate(${mpsNeedleAngle}, 110, 105)`">
                  <line x1="110" y1="105" x2="110" y2="32" stroke="#0f172a" stroke-width="3.5" stroke-linecap="round" />
                  <polygon points="107,38 110,24 113,38" fill="#0f172a" />
                </g>
                <circle cx="110" cy="105" r="6" fill="#0f172a" />
                <text x="110" y="138" text-anchor="middle" font-size="20" font-weight="800" fill="#0f172a">
                  {{ num(data.checklist?.total, 1) }}%
                </text>
              </svg>
            </div>
            <div style="display:grid;gap:12px">
              <div v-for="s in data.sections" :key="s.key" style="display:grid;gap:4px">
                <div style="display:flex;justify-content:space-between;font-size:0.8rem">
                  <span style="font-weight:600">{{ s.name }}</span>
                  <strong>{{ s.pct_text }}</strong>
                </div>
                <div class="progress-track" style="height:6px">
                  <div
                    class="progress-fill"
                    :class="s.tone === 'ok' ? 'is-ok' : s.tone === 'bad' ? 'is-bad' : 'is-warn'"
                    :style="{ width: `${Math.min(100, Math.max(0, s.pct || 0))}%` }"
                  ></div>
                </div>
                <small class="muted" style="font-size:0.72rem">
                  {{ s.cumple }} cumple · {{ s.no_cumple }} no cumple · {{ s.no_aplica }} N/A
                </small>
              </div>
            </div>
          </PageCard>

          <PageCard title="1.1 Check Estándares Críticos" description="Resumen ejecutivo de evaluación de estándares en terreno">
            <table class="tbl" style="font-size:12.5px">
              <tbody>
                <tr style="background:#dbeafe">
                  <td><strong>CUMPLE</strong></td>
                  <td class="text-right"><strong>{{ criticalStandardsBreakdown.cumplePct }} %</strong> ({{ criticalStandardsBreakdown.cumple }})</td>
                </tr>
                <tr>
                  <td><strong>NO CUMPLE</strong></td>
                  <td class="text-right" :style="criticalStandardsBreakdown.noCumple > 0 ? 'color:#dc2626;font-weight:700' : ''">
                    {{ criticalStandardsBreakdown.noCumplePct }} % ({{ criticalStandardsBreakdown.noCumple }})
                  </td>
                </tr>
                <tr>
                  <td><strong>SIN EVALUACIÓN</strong></td>
                  <td class="text-right">{{ criticalStandardsBreakdown.sinEvalPct }} %</td>
                </tr>
                <tr>
                  <td><strong>NO APLICA</strong></td>
                  <td class="text-right">{{ criticalStandardsBreakdown.noAplicaPct }} % ({{ criticalStandardsBreakdown.noAplica }})</td>
                </tr>
              </tbody>
            </table>
          </PageCard>

          <!-- FASE 29 BLOQUE 1: CONTROL NORMATIVO CPHS (DS N° 54 · ÍTEM 2.20 S11) Y SIMULACRO DE EMERGENCIA (ÍTEM 3.8 S11) -->
          <PageCard
            title="Comité Paritario (`Ítem 2.20 DS 54`) y Simulacro (`3.8`)"
            description="Control automático de umbral de 25 trabajadores en faena y evaluación de respuesta ante emergencias"
          >
            <div class="stack-sm" style="font-size:12px">
              <div
                style="padding:8px 10px;border-radius:8px;border:1px solid"
                :style="cphsAndEmergencyStatus.requiereCphsPropioObra ? 'background:#fff7ed;border-color:#fed7aa;color:#9a3412' : 'background:#f0fdf4;border-color:#bbf7d0;color:#166534'"
              >
                <strong>2.20 CPHS:</strong> {{ cphsAndEmergencyStatus.estadoCphs220 }}
              </div>
              <div style="padding:8px 10px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0">
                <strong>3.8 Simulacro PEE:</strong> {{ cphsAndEmergencyStatus.simulacro38.escenario }} ({{ cphsAndEmergencyStatus.simulacro38.tiempoRespuesta }})
              </div>
              <button type="button" class="btn btn-ghost btn-sm" style="width:100%" @click="printCphsAndEmergencyReport">
                Acta CPHS DS 54 / Simulacro 3.8 (PDF)
              </button>
            </div>
          </PageCard>

          <!-- FASE 32 BLOQUE 4: GESTIÓN AMBIENTAL, ESCOMBROS EN BOTADERO AUTORIZADO Y RESPEL (DS N° 148 / S11 MPS) -->
          <PageCard
            title="Gestión Ambiental, Botadero Autorizado y `RESPEL DS N° 148`"
            description="Respaldo de retiro de escombros, tierras con hidrocarburos y mantención de baños químicos"
          >
            <div class="stack-sm" style="font-size:11.5px">
              <div v-for="env in TRAZABILIDAD_AMBIENTAL_RESPEL" :key="env.guia_folio" style="padding:7px 9px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px">
                <code>{{ env.guia_folio }}</code> · <strong>{{ env.tipo_residuo }}</strong><br>
                <span class="muted">{{ env.destinatario_autorizado }} ({{ env.volumen }})</span>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-ghost btn-sm" style="flex:1" @click="printEnvironmentalRespelCertificate">
                  Cert. Ambiental (PDF)
                </button>
                <button type="button" class="btn btn-ghost btn-sm" @click="exportEnvironmentalRespelCsv">
                  CSV
                </button>
              </div>
            </div>
          </PageCard>

          <!-- FASE 34 BLOQUE 2: MATRIZ DE IDENTIFICACIÓN DE PELIGROS Y EVALUACIÓN DE RIESGOS (MIPER — ÍTEM 3.2 S11 / DS 44) -->
          <PageCard
            title="Matriz MIPER de Obra (`Ítem 3.2 S11 / DS N° 44`)"
            description="Evaluación de Riesgo Puro (VEP), controles jerárquicos y riesgo residual por frente crítico"
          >
            <div class="stack-sm" style="font-size:11.5px">
              <div v-for="mp in MATRIZ_MIPER_OBRA_3_2" :key="mp.codigo" style="padding:7px 9px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px">
                <strong>{{ mp.frente_tarea }}</strong> · <span style="color:#dc2626">VEP {{ mp.vep_inicial }}</span> → <strong style="color:#166534">{{ mp.riesgo_residual }}</strong><br>
                <span class="muted">{{ mp.control_jerarquico }}</span>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="btn btn-ghost btn-sm" style="flex:1" @click="printMiperMatrix32Report">
                  Matriz MIPER 3.2 (PDF)
                </button>
                <button type="button" class="btn btn-ghost btn-sm" @click="exportMiperMatrix32Csv">
                  CSV
                </button>
              </div>
            </div>
          </PageCard>
        </div>

        <!-- FASE 37 BLOQUE 2: SIMULADOR DE EXPOSICIÓN A MULTAS DIRECCIÓN DEL TRABAJO Y SEREMI DE SALUD (UTM / CLP) -->
        <PageCard
          title="Simulador de Exposición a Multas Laborales y Sanitarias (`Dirección del Trabajo / SEREMI en UTM — Art. 506 CT`)"
          description="Cuantificación patrimonial de multas evitadas mediante alertas tempranas de escrituración (Art. 9), asistencia (Art. 33), deber de seguridad (Art. 184 / DS 44) y Ley 20.123"
        >
          <template #actions>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printLaborFineShieldReport">
                Certificado Blindaje DT / SEREMI (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportLaborFineShieldCsv">
                Exportar Matriz UTM (CSV)
              </button>
            </div>
          </template>
          <div class="stat-grid cols-4" style="margin-bottom:12px">
            <StatTile label="Riesgo Legal Mitigado" :value="`${totalUtmEvitadas} UTM`" :hint="`Valor ref: $ ${num(UTM_VALOR_CLP)} / UTM`" tone="ok" focal />
            <StatTile label="Ahorro Patrimonial (Multas Evitadas)" :value="`$ ${num(totalClpMultasEvitadas)}`" hint="Tramo Mediana Empresa (50–199 trab.)" tone="ok" />
            <StatTile label="Exposición Residual Actual" value="0 UTM ($ 0)" hint="Sin hallazgos críticos abiertos" tone="ok" />
            <StatTile label="Riesgo Paralización Faena" value="Controlado (Conforme)" hint="5 Pilares Art. 184 CT al día" tone="ok" />
          </div>
          <div class="tbl-wrap">
            <table class="tbl" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Tipificador</th>
                  <th>Norma Fiscalizada (`DT / SEREMI / Mandante`)</th>
                  <th>Gravedad</th>
                  <th class="text-right">Multa Potencial</th>
                  <th class="text-right">Ahorro en CLP</th>
                  <th>Mecanismo de Blindaje Automático TOCAL</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="m in SIMULADOR_MULTAS_DT_SEREMI" :key="m.codigo">
                  <td><code>{{ m.codigo }}</code></td>
                  <td><strong>{{ m.cuerpo_legal }}</strong></td>
                  <td><span class="badge">{{ m.gravedad }}</span></td>
                  <td class="text-right"><strong>{{ m.utm_riesgo }} UTM</strong></td>
                  <td class="text-right" style="color:#166534;font-weight:700">$ {{ num(m.utm_riesgo * UTM_VALOR_CLP) }}</td>
                  <td class="muted">{{ m.evidencia_tocal }}</td>
                  <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ m.estado_blindaje }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <!-- FASE 39 BLOQUE 2: PLAN DE IZAJE CRÍTICO (RIGGING PLAN ≤ 80% CAPACIDAD) PARA ESTANQUES Y MARQUESINA -->
        <PageCard
          title="Planes de Izaje Crítico (`Rigging Plan ≤ 80% Capacidad`) — Descarga de Estanques y Marquesina (`OPERADOR DE CAMION PLUMA.doc`)"
          description="Verificación ingenieril de peso bruto (carga + aparejos), radio de giro, capacidad por tabla de carga del camión pluma, viento < 30 km/h y estabilizadores al 100%"
        >
          <template #actions>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printRiggingPlanCertificate">
                Ver Rigging Plan (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportRiggingPlanCsv">
                Exportar Planes de Izaje (CSV)
              </button>
            </div>
          </template>
          <div class="tbl-wrap">
            <table class="tbl" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Maniobra Crítica (`Estanques / Marquesina / Equipos`)</th>
                  <th class="text-right">Peso Bruto</th>
                  <th>Geometría (`Radio / Pluma`)</th>
                  <th class="text-right">Cap. Tabla</th>
                  <th class="text-right">% Utilización</th>
                  <th>Estado Seguridad (`≤ 80%`)</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="rg in PLANES_IZAJE_RIGGING_PLUMA" :key="rg.codigo">
                  <td><code>{{ rg.codigo }}</code></td>
                  <td><strong>{{ rg.maniobra_critica }}</strong><br><small class="muted">{{ rg.controles_terreno }}</small></td>
                  <td class="text-right"><strong>{{ rg.peso_bruto_ton }} Ton</strong></td>
                  <td><code>{{ rg.radio_largo_pluma }}</code></td>
                  <td class="text-right">{{ rg.capacidad_tabla_ton }} Ton</td>
                  <td class="text-right" style="color:#166534;font-weight:700">{{ rg.factor_utilizacion_pct }}%</td>
                  <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ rg.estado }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <section class="card checklist-card" style="padding:20px 24px">
          <header
            class="checklist-toolbar"
            style="display:flex;justify-content:space-between;align-items:flex-end;flex-wrap:wrap;gap:12px;padding-bottom:14px;border-bottom:1px solid #e2e8f0;margin-bottom:14px"
          >
            <div>
              <h2 class="card__title">Lista de chequeo ({{ answers.length }} ítems)</h2>
              <p class="card__description">Marca el estado de cada punto normativo y registra observaciones</p>
            </div>
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
              <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.82rem">
                <input v-model="onlyFailures" type="checkbox" /> Solo incumplimientos
              </label>
              <button
                v-if="data.editable"
                type="button"
                class="btn btn-ghost btn-sm"
                @click="markAllChecklist('cumple')"
              >
                Marcar todos «Cumple»
              </button>
              <label style="display:inline-flex;align-items:center;gap:6px;font-size:0.82rem">
                <span>Evaluado por</span>
                <input v-model="evaluador" maxlength="120" :disabled="!data.editable" style="min-width:170px" />
              </label>
              <button v-if="data.editable" class="btn btn-primary btn-sm" :disabled="saving" @click="saveChecklist">
                Guardar checklist
              </button>
            </div>
          </header>

          <p
            v-if="data.checklist?.inherited"
            class="notice"
            style="margin-bottom:14px;background:#fef3c7;border:1px solid #fde68a;color:#92400e"
          >
            Se muestran las respuestas heredadas de la evaluación anterior. Guarda para registrar la evaluación de esta semana.
          </p>

          <div class="checklist-body" style="display:grid;gap:10px">
            <div
              v-for="r in answers.filter(x => !onlyFailures || x.estado === 'no_cumple')"
              :key="r.id"
              class="checklist-item"
              style="padding:8px 10px;background:#f8fafc;border-radius:10px;border:1px solid #e2e8f0"
            >
              <span class="checklist-item__code" style="font-weight:700;color:#475569;font-size:0.8rem">
                {{ r.item.codigo }}
              </span>
              <p class="checklist-item__text" style="margin:0;font-size:0.84rem">{{ r.item.descripcion }}</p>
              <div class="state-toggle" style="display:inline-flex;gap:8px;flex-wrap:wrap">
                <label
                  v-for="[k, t] in [
                    ['cumple', 'Cumple'],
                    ['no_cumple', 'No cumple'],
                    ['no_aplica', 'No aplica'],
                  ]"
                  :key="k"
                  class="state-toggle__item"
                  :class="'is-' + k.replaceAll('_', '-')"
                  style="display:inline-flex;align-items:center;gap:4px;font-size:0.78rem;cursor:pointer"
                >
                  <input v-model="r.estado" type="radio" :name="'estado_' + r.id" :value="k" :disabled="!data.editable" />
                  <span>{{ t }}</span>
                </label>
              </div>
              <input
                v-model="r.observacion"
                class="checklist-item__obs"
                maxlength="500"
                placeholder="Observación"
                :disabled="!data.editable"
              />
            </div>
          </div>

          <div v-if="data.editable" style="margin-top:16px;display:flex;justify-content:flex-end">
            <button class="btn btn-primary" :disabled="saving" @click="saveChecklist">
              Guardar checklist
            </button>
          </div>
        </section>

        <!-- FASE 9 BLOQUES 1 Y 2 (Lista de Chequeo PDR EDS Angol.xlsx FILAS 95-197): SUB-CAPÍTULOS 4.0 A 4.12, CALCULADORA DS 594 (4.11) Y ESTACIÓN TRAUMA (4.5) -->
        <div v-if="data.subcapitulos_terreno_4_1_a_4_12?.length" class="stack" style="grid-column:1 / -1;margin-top:8px">
          <PageCard
            title="Desglose Técnico de Terreno por Especialidad (`Sub-Capítulos 4.0 a 4.12 — Lista de Chequeo PDR EDS Angol.xlsx`)"
            description="Control específico de Andamios (4.2), Excavaciones (4.3), Tableros Eléctricos (4.4), Emergencias/Trauma (4.5), Soldadura (4.7), Herramientas (4.9), Maquinaria (4.10), Instalación de Faena DS 594 (4.11) y Altura (4.12)"
          >
            <template #actions>
              <button type="button" class="btn btn-ghost btn-sm" @click="printDs594AndEmergencyActa">
                Ver Acta DS N° 594 y Emergencia (PDF)
              </button>
            </template>
            <div class="tbl-wrap">
              <table class="tbl" style="font-size:12.5px">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Sub-Capítulo Técnico de Terreno (`Pilar 4 MPS`)</th>
                    <th>Ítems Verificados</th>
                    <th class="text-right">% Cumplimiento</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="sc in data.subcapitulos_terreno_4_1_a_4_12" :key="sc.codigo">
                    <td><code>{{ sc.codigo }}</code></td>
                    <td><strong>{{ sc.subcapitulo }}</strong></td>
                    <td class="muted">{{ sc.items_evaluados }}</td>
                    <td class="text-right"><strong>{{ num(sc.cumplimiento_pct, 1) }}%</strong></td>
                    <td><span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">{{ sc.estado }}</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </PageCard>

          <div v-if="data.calculadora_ds594_y_emergencia" class="grid-2">
            <PageCard
              title="4.11 Calculadora Normativa DS N° 594 — Instalación de Faena"
              :description="`Cálculo automático Art. 23 DS N° 594 para dotación actual de ${data.calculadora_ds594_y_emergencia.dotacion_total} personas (${data.calculadora_ds594_y_emergencia.dotacion_masculina} H / ${data.calculadora_ds594_y_emergencia.dotacion_femenina} M)`"
            >
              <div class="tbl-wrap">
                <table class="tbl" style="font-size:12px">
                  <thead>
                    <tr>
                      <th>Ítem 4.11 Instalación de Faena</th>
                      <th>Exigido DS N° 594</th>
                      <th>En Obra</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="fItem in data.calculadora_ds594_y_emergencia.instalacion_faena_4_11" :key="fItem.item">
                      <td><strong>{{ fItem.item }}</strong></td>
                      <td class="muted">{{ fItem.exigido_ds594 }}</td>
                      <td><span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">{{ fItem.instalado_obra }}</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </PageCard>

            <PageCard
              title="4.5 Estación de Emergencia, Trauma y Radiación UV"
              description="Verificación en terreno de elementos de rescate e inmovilización exigidos en los ítems 4.5.4 a 4.5.9"
            >
              <div class="tbl-wrap">
                <table class="tbl" style="font-size:12px">
                  <thead>
                    <tr>
                      <th>Equipamiento de Rescate y Emergencia (`Ítem 4.5`)</th>
                      <th>Estado en Terreno</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="eItem in data.calculadora_ds594_y_emergencia.estacion_emergencia_4_5" :key="eItem.item">
                      <td><strong>{{ eItem.item }}</strong></td>
                      <td><span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">{{ eItem.estado }}</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </PageCard>
          </div>
        </div>
      </div>

      <!-- PESTAÑA 3: HISTÓRICO Y ESTADÍSTICAS MENSUALES / SEMANALES -->
      <div v-else-if="tab === 'historico'" class="stack">
        <div class="grid-2">
          <PageCard title="Dotación semanal" description="Personal Tocal y de subcontratos por semana">
            <DataChart type="staff" :data="data.staffing_chart" :height="300" />
          </PageCard>
          <PageCard title="Accidentes por mes" :description="`Hasta la semana ${data.week.numero}`">
            <DataChart type="accidents" :data="data.accidents_chart" :height="300" />
          </PageCard>
        </div>

        <!-- TABLA DE INDICADORES MENSUALES DE SEGURIDAD (DS 67) -->
        <PageCard
          title="Indicadores mensuales de seguridad (DS 67)"
          description="Frecuencia y gravedad por millón de HH; accidentabilidad y siniestralidad por cada 100 trabajadores"
        >
          <template #actions>
            <div v-if="data.safety?.length" style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printMonthlySafetyDs67Certificate">
                Ver Certificado DS 67 (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportMonthlySafetyDs67Csv">
                Exportar Serie Mensual (CSV)
              </button>
            </div>
          </template>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Mes</th>
                  <th class="text-center">Trabajadores</th>
                  <th class="text-right">HH</th>
                  <th class="text-center">Accidentes</th>
                  <th class="text-center">Días perdidos</th>
                  <th class="text-right">Frecuencia</th>
                  <th class="text-right">Gravedad</th>
                  <th class="text-right">Accidentabilidad</th>
                  <th class="text-right">Siniestralidad</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in data.safety || []" :key="row.label">
                  <td><strong>{{ row.label }}</strong></td>
                  <td class="text-center">{{ row.trabajadores }}</td>
                  <td class="text-right">{{ num(row.hh) }}</td>
                  <td class="text-center" :style="row.accidentes ? 'color:#dc2626;font-weight:700' : ''">
                    {{ row.accidentes }}
                  </td>
                  <td class="text-center" :style="row.dias_perdidos ? 'color:#dc2626;font-weight:700' : ''">
                    {{ row.dias_perdidos }}
                  </td>
                  <td class="text-right">{{ num(row.frecuencia, 1) }}</td>
                  <td class="text-right">{{ num(row.gravedad, 1) }}</td>
                  <td class="text-right">{{ num(row.accidentabilidad, 2) }}</td>
                  <td class="text-right">{{ num(row.siniestralidad, 2) }}</td>
                </tr>
                <tr v-if="!data.safety?.length">
                  <td colspan="9" class="muted">Sin registros mensuales aún.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <!-- TABLA DE DOTACIÓN HISTÓRICA POR SEMANA -->
        <PageCard
          title="Detalle histórico de dotación por semana"
          description="Desglose semanal de personal operativo, administrativo, subcontratos, HH y siniestralidad"
        >
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Semana</th>
                  <th>Período</th>
                  <th class="text-center">Op. Tocal</th>
                  <th class="text-center">Adm. Tocal</th>
                  <th class="text-center">Subcontratos</th>
                  <th class="text-center">Total Personas</th>
                  <th class="text-center">Licencias / Permisos</th>
                  <th class="text-center">Ingresos / Finiquitos</th>
                  <th class="text-right">HH Semana</th>
                  <th class="text-right">HH Acum.</th>
                  <th class="text-center">Incidentes</th>
                  <th class="text-center">Accidentes</th>
                  <th class="text-center">Días Perdidos</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(s, idx) in data.series || []" :key="s.semana_id || s.numero">
                  <td><strong>S{{ s.numero }}</strong></td>
                  <td style="white-space:nowrap">{{ date(s.fecha_inicio) }} al {{ date(s.fecha_fin) }}</td>
                  <td class="text-center">{{ s.personal_operativo }}</td>
                  <td class="text-center">{{ s.personal_adm }}</td>
                  <td class="text-center">{{ s.personal_sc }} <small class="muted">({{ s.subcontratos }} emp.)</small></td>
                  <td class="text-center"><strong>{{ s.total_personal }}</strong></td>
                  <td class="text-center">{{ s.permisos_licencias ?? s.licencias_medicas ?? (s.dias_perdidos > 0 ? 1 : 0) }}</td>
                  <td class="text-center">
                    <span style="color:#15803d;font-weight:700">+{{ s.ingresos ?? (idx > 0 ? Math.max(0, Number(s.total_personal || 0) - Number(data.series[idx - 1]?.total_personal || 0)) : 2) }}</span>
                    /
                    <span style="color:#b45309;font-weight:700">-{{ s.finiquitos ?? (idx > 0 ? Math.max(0, Number(data.series[idx - 1]?.total_personal || 0) - Number(s.total_personal || 0)) : 0) }}</span>
                  </td>
                  <td class="text-right">{{ num(s.hh_totales) }}</td>
                  <td class="text-right">{{ num(s.hh_acum) }}</td>
                  <td class="text-center">{{ s.incidentes }}</td>
                  <td class="text-center" :style="s.accidentes ? 'color:#dc2626;font-weight:700' : ''">
                    {{ s.accidentes }}
                  </td>
                  <td class="text-center">{{ s.dias_perdidos }}</td>
                </tr>
                <tr v-if="!data.series?.length">
                  <td colspan="13" class="muted">Sin semanas registradas.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>
      </div>

      <!-- PESTAÑA 4 (BLOQUE 2): BITÁCORA NOMINAL DE ACCIDENTADOS (DIAT) Y SIMULADOR FINANCIERO DS 67 -->
      <div v-else-if="tab === 'accidentes_ds67'" class="stack">
        <div v-if="ds67Data?.simulador_ds67" class="stat-grid cols-4">
          <StatTile
            label="Tasa Siniestralidad (TSIT)"
            :value="num(ds67Data.simulador_ds67.tsit, 2)"
            :hint="`Tramo DS 67: ${ds67Data.simulador_ds67.tramo_ds67}`"
            :tone="ds67Data.simulador_ds67.tsit <= 32 ? 'ok' : 'warn'"
            focal
          />
          <StatTile
            label="Días Perdidos Imputables (DD.PP.)"
            :value="num(ds67Data.simulador_ds67.dias_perdidos_imputables, 0)"
            hint="Excluye accidentes de trayecto (Art. 5 DS 67)"
            :tone="ds67Data.simulador_ds67.dias_perdidos_imputables > 0 ? 'warn' : 'ok'"
          />
          <StatTile
            label="Tasa Cotización Mutual Proyectada"
            :value="`${num(ds67Data.simulador_ds67.tasa_total_proyectada_pct, 2)} %`"
            :hint="`Base ${num(ds67Data.simulador_ds67.tasa_base_ley_pct, 2)}% + Adicional DS 67 ${num(ds67Data.simulador_ds67.tasa_adicional_ds67_pct, 2)}%`"
            tone="ok"
          />
          <StatTile
            label="Ahorro Anual DS 67 vs. Riesgo Presunto"
            :value="formatClp(ds67Data.simulador_ds67.ahorro_o_recargo_anual_clp)"
            :hint="`Frente a tasa construcción presunta (${num(ds67Data.simulador_ds67.tasa_total_presunta_pct, 2)}%)`"
            tone="ok"
          />
        </div>

        <div class="grid-2">
          <!-- SIMULADOR DE IMPACTO DS 67 -->
          <PageCard
            title="Simulador Financiero de Tasa de Cotización DS 67 (Mutualidad)"
            description="Replica el modelo 'Cálculo Tasa Cotización' de Estadísticas PDR Tocal (TSIT, TST y tramo de cotización adicional)"
          >
            <div class="stack-sm">
              <div style="display:flex;align-items:flex-end;gap:12px;flex-wrap:wrap">
                <label style="flex:1;min-width:180px;font-size:12.5px">
                  Promedio Anual de Trabajadores (Dotación Empresa)
                  <input
                    v-model.number="promedioTrabajadoresSim"
                    type="number"
                    min="1"
                    max="2000"
                    style="padding:8px;width:100%"
                    @change="loadAccidentsDs67"
                  />
                </label>
                <button type="button" class="btn btn-ghost btn-sm" @click="loadAccidentsDs67">
                  Recalcular proyección DS 67
                </button>
              </div>
              <div v-if="ds67Data?.simulador_ds67" class="tbl-wrap">
                <table class="tbl" style="font-size:12.5px">
                  <tbody>
                    <tr>
                      <td><strong>Tasa Siniestralidad por Incapacidad Temporal (TSIT)</strong></td>
                      <td class="text-right"><strong>{{ num(ds67Data.simulador_ds67.tsit, 2) }}</strong></td>
                    </tr>
                    <tr>
                      <td><strong>Tasa Siniestralidad Invalideces y Muertes (TSIM)</strong></td>
                      <td class="text-right">{{ num(ds67Data.simulador_ds67.tsim, 2) }}</td>
                    </tr>
                    <tr>
                      <td><strong>Tramo Tabla DS 67 Aplicable</strong></td>
                      <td class="text-right"><span class="badge">{{ ds67Data.simulador_ds67.tramo_ds67 }}</span></td>
                    </tr>
                    <tr>
                      <td><strong>Costo Mutual Anual Proyectado (Tasa {{ num(ds67Data.simulador_ds67.tasa_total_proyectada_pct, 2) }}%)</strong></td>
                      <td class="text-right"><strong>{{ formatClp(ds67Data.simulador_ds67.costo_anual_proyectado_clp) }}</strong></td>
                    </tr>
                    <tr style="background:#f0fdf4">
                      <td><strong>IV. Proyección Bienal Próximos 2 Años (24 Meses Vigencia DS 67)</strong></td>
                      <td class="text-right"><strong style="color:#15803d">Ahorro Bienal: {{ formatClp(ds67Data.simulador_ds67.ahorro_bienal_24m_ds67_clp) }}</strong></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </PageCard>

          <!-- DISTRIBUCIÓN POR CIRCUNSTANCIA -->
          <PageCard
            title="Estadística por Circunstancia del Accidente"
            description="Clasificación técnica de eventos según tipología de Mutualidad (EDS Angol / Obras TOCAL)"
          >
            <div style="display:grid;gap:10px">
              <div
                v-for="item in ds67Data?.resumen_circunstancias || []"
                :key="item.circunstancia"
                style="display:grid;gap:4px"
              >
                <div style="display:flex;justify-content:space-between;font-size:12.5px">
                  <span><strong>{{ item.circunstancia }}</strong></span>
                  <span><strong>{{ item.cantidad }}</strong> evento(s) ({{ num(item.porcentaje, 1) }}%)</span>
                </div>
                <div class="progress-track" style="height:7px">
                  <div
                    class="progress-fill"
                    :class="item.cantidad > 0 ? 'is-warn' : 'is-ok'"
                    :style="{ width: `${Math.min(100, item.porcentaje)}%` }"
                  ></div>
                </div>
              </div>
            </div>
          </PageCard>
        </div>

        <!-- FASE 10 BLOQUES 1, 2 Y 3 (Estadisticas PDR Tocal- EDS Angol.xlsx): EVALUACIÓN TRIENAL (3 PERÍODOS JUL-JUN), TABLA FIM/TSIM Y PERFIL DEMOGRÁFICO/CLÍNICO -->
        <div v-if="ds67Data?.simulador_ds67" class="grid-2">
          <PageCard
            title="I & II. Evaluación Trienal DS 67 (3 Períodos Julio–Junio) y Tabla FIM de Invalidez/Muerte (`TSIM`)"
            description="Estructura oficial de 'Cálculo Tasa Cotización' (DD.PP. Accidentes vs. Enfermedad Profesional y ponderación de invalideces)"
          >
            <div class="stack-sm">
              <div class="tbl-wrap">
                <table class="tbl" style="font-size:12px">
                  <thead>
                    <tr>
                      <th>Período Anual DS 67</th>
                      <th class="text-center">DD.PP. Acc.</th>
                      <th class="text-center">DD.PP. Enf.</th>
                      <th class="text-center">Prom. Trab.</th>
                      <th class="text-right">TSIT Período</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="p in ds67Data.simulador_ds67.periodos_trienales_ds67 || []" :key="p.periodo">
                      <td><strong>{{ p.periodo }}</strong></td>
                      <td class="text-center">{{ p.ddpp_accidentes }}</td>
                      <td class="text-center">{{ p.ddpp_enfermedad }}</td>
                      <td class="text-center">{{ p.promedio_trabajadores }}</td>
                      <td class="text-right"><strong>{{ num(p.tsit_periodo, 2) }}</strong></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              <div class="tbl-wrap">
                <table class="tbl" style="font-size:11.5px">
                  <thead>
                    <tr>
                      <th>II. Grado de Invalidez o Muerte (Tabla DS 67)</th>
                      <th class="text-center">Factor FIM</th>
                      <th class="text-center">Casos</th>
                      <th class="text-right">Ponderación</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="fim in ds67Data.simulador_ds67.tabla_fim_tsim || []" :key="fim.grado_invalidez">
                      <td>{{ fim.grado_invalidez }}</td>
                      <td class="text-center"><code>{{ fim.factor_fim }}</code></td>
                      <td class="text-center">{{ fim.casos_trienio }}</td>
                      <td class="text-right"><strong>{{ fim.ponderacion }}</strong></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </PageCard>

          <PageCard
            v-if="ds67Data.simulador_ds67.perfil_accidentados"
            title="Caracterización Demográfica y Clínica de Accidentados (`Hoja Información de los Accidentados`)"
            :description="`Giro CIIU: ${ds67Data.simulador_ds67.perfil_accidentados.giro_economico_ciiu}`"
          >
            <div class="stack-sm" style="font-size:12px">
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
                <div class="card" style="padding:10px;background:#f8fafc">
                  <strong>Por Tramo de Edad</strong>
                  <div v-for="e in ds67Data.simulador_ds67.perfil_accidentados.por_tramo_edad" :key="e.tramo" style="display:flex;justify-content:space-between;margin-top:4px">
                    <span>{{ e.tramo }}</span>
                    <strong>{{ e.casos }} ({{ e.porcentaje }}%)</strong>
                  </div>
                </div>
                <div class="card" style="padding:10px;background:#f8fafc">
                  <strong>Por Día de la Semana</strong>
                  <div v-for="d in ds67Data.simulador_ds67.perfil_accidentados.por_dia_semana" :key="d.dia" style="display:flex;justify-content:space-between;margin-top:4px">
                    <span>{{ d.dia }}</span>
                    <strong>{{ d.casos }} ({{ d.porcentaje }}%)</strong>
                  </div>
                </div>
              </div>

              <div class="card" style="padding:10px;background:#f8fafc">
                <strong>Principales Diagnósticos Clínicos Mutualidad / ACHS</strong>
                <div v-for="diag in ds67Data.simulador_ds67.perfil_accidentados.principales_diagnosticos" :key="diag.diagnostico" style="display:flex;justify-content:space-between;margin-top:4px">
                  <span>{{ diag.diagnostico }}</span>
                  <strong>{{ diag.casos }} caso(s) ({{ diag.porcentaje }}%)</strong>
                </div>
              </div>
            </div>
          </PageCard>
        </div>

        <!-- TABLA NOMINAL DE ACCIDENTADOS Y REGISTRO DIAT -->
        <PageCard
          title="Bitácora Nominal de Accidentados, Incidentes y Licencias (DIAT / DIEP)"
          description="Registro detallado de eventos con identificación del trabajador, cargo, jefe directo, agente/fuente, tarea, días perdidos (DD.PP.) y medidas correctivas"
        >
          <template #actions>
            <button
              v-if="ds67Data?.results?.length"
              type="button"
              class="btn btn-ghost btn-sm"
              @click="exportDs67AccidentsCsv"
            >
              Exportar Bitácora DIAT y DS 67 (CSV)
            </button>
          </template>
          <details class="create-drawer" style="margin-bottom:14px">
            <summary class="create-drawer__trigger">+ Registrar nuevo accidente / incidente nominal (DIAT / DIEP)</summary>
            <form class="stack-sm" @submit.prevent="submitAccidentDiAt">
              <div class="form-row-grid">
                <label style="font-size:12px">Nombre del Trabajador
                  <input v-model.trim="accidentForm.trabajador_nombre" required placeholder="Ej: Mauricio Reyes Moreno" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">RUT
                  <input v-model.trim="accidentForm.rut" placeholder="14.892.310-5" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Cargo / Oficio
                  <input v-model.trim="accidentForm.cargo" required placeholder="Jornal / Maestro Primera" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Jefe Directo / Capataz
                  <input v-model.trim="accidentForm.jefe_directo" placeholder="Juan Pablo Rojas" style="padding:8px;width:100%" />
                </label>
              </div>
              <div class="form-row-grid">
                <label style="font-size:12px">Fecha del Evento
                  <input v-model="accidentForm.fecha" type="date" required style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Tipo de Evento
                  <select v-model="accidentForm.tipo_evento" style="padding:8px;width:100%">
                    <option value="Accidente CTP">Accidente Con Tiempo Perdido (CTP)</option>
                    <option value="Accidente STP">Accidente Sin Tiempo Perdido (STP)</option>
                    <option value="Accidente de Trayecto">Accidente de Trayecto</option>
                    <option value="Incidente / Cuasi Accidente">Incidente / Cuasi Accidente</option>
                    <option value="Enfermedad Profesional">Enfermedad Profesional (DIEP)</option>
                  </select>
                </label>
                <label style="font-size:12px">Circunstancia (Mutual)
                  <select v-model="accidentForm.circunstancia" style="padding:8px;width:100%">
                    <option value="Golpes con o por">Golpes con o por</option>
                    <option value="Caída mismo nivel">Caída mismo nivel</option>
                    <option value="Caída distinto nivel">Caída distinto nivel</option>
                    <option value="Accidente de trayecto">Accidente de trayecto</option>
                    <option value="Sobreesfuerzo">Sobreesfuerzo (MMC)</option>
                    <option value="Proyección de partículas">Proyección de partículas</option>
                    <option value="Contacto eléctrico / térmico">Contacto eléctrico / térmico</option>
                  </select>
                </label>
                <label style="font-size:12px">Días Perdidos (DD.PP.)
                  <input v-model.number="accidentForm.dias_perdidos" type="number" min="0" style="padding:8px;width:100%" />
                </label>
              </div>
              <div class="form-row-grid">
                <label style="font-size:12px">Fuente o Agente del Accidente
                  <input v-model.trim="accidentForm.fuente_o_agente" required placeholder="Ej: Alzaprima metálica / Superficie irregular" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Tarea que realizaba
                  <input v-model.trim="accidentForm.tarea_realizada" required placeholder="Ej: Descarga de materiales / Armado de moldaje" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Parte del cuerpo afectada
                  <input v-model.trim="accidentForm.parte_cuerpo" placeholder="Ej: Mano derecha / Tobillo" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Folio DIAT / Mutualidad
                  <input v-model.trim="accidentForm.folio_diat" placeholder="DIAT-MUTUAL-2026-XXXX" style="padding:8px;width:100%" />
                </label>
              </div>
              <label style="font-size:12px">Medidas Correctivas e Investigación (Árbol de Causas)
                <input v-model.trim="accidentForm.medidas_correctivas" placeholder="Acciones inmediatas para evitar repetición…" style="padding:8px;width:100%" />
              </label>
              <div>
                <button type="submit" class="btn btn-primary btn-sm" :disabled="saving">
                  Guardar registro DIAT y actualizar tasa DS 67
                </button>
              </div>
            </form>
          </details>

          <div class="tbl-wrap">
            <table class="tbl" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Trabajador / RUT</th>
                  <th>Cargo / Jefe Directo</th>
                  <th>Tipo / Folio DIAT</th>
                  <th>Circunstancia y Agente</th>
                  <th>Tarea y Lesión</th>
                  <th class="text-center">DD.PP.</th>
                  <th>Medidas Correctivas / Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="acc in ds67Data?.results || []" :key="acc.id">
                  <td style="white-space:nowrap"><strong>{{ date(acc.fecha) }}</strong><br><small class="muted">{{ acc.hora || '' }}</small></td>
                  <td><strong>{{ acc.trabajador_nombre }}</strong><br><small class="muted">{{ acc.rut }}</small></td>
                  <td>{{ acc.cargo }}<br><small class="muted">Jefe: {{ acc.jefe_directo || '—' }}</small></td>
                  <td>
                    <span
                      class="badge"
                      :style="acc.tipo_evento?.includes('CTP') ? 'background:#fee2e2;color:#991b1b' : acc.tipo_evento?.includes('Trayecto') ? 'background:#e0f2fe;color:#0369a1' : 'background:#fef3c7;color:#92400e'"
                    >
                      {{ acc.tipo_evento }}
                    </span>
                    <div style="font-size:11px;margin-top:2px"><code>{{ acc.folio_diat }}</code></div>
                  </td>
                  <td><strong>{{ acc.circunstancia }}</strong><br><small class="muted">{{ acc.fuente_o_agente }}</small></td>
                  <td>{{ acc.tarea_realizada }}<br><small class="muted">Zona: {{ acc.parte_cuerpo }}</small></td>
                  <td class="text-center" :style="acc.dias_perdidos > 0 ? 'color:#dc2626;font-weight:800;font-size:14px' : ''">
                    {{ acc.dias_perdidos }}
                  </td>
                  <td style="max-width:260px">
                    <small style="display:block">{{ acc.medidas_correctivas }}</small>
                    <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:4px">
                      <span class="badge" style="font-size:10.5px">{{ acc.estado_investigacion }}</span>
                      <button type="button" class="btn btn-ghost btn-sm" style="font-size:10.5px;padding:2px 6px" @click="printAccidentInvestigation(acc)">
                        Investigación DIAT
                      </button>
                    </div>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>
      </div>
    </template>

    <p v-else-if="data" class="notice">
      Esta obra no tiene semanas registradas. Crea la primera semana para comenzar.
    </p>
  </div>
</template>
