<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, computed, watch } from 'vue';
import { useRoute, RouterLink } from 'vue-router';
import { api } from '../lib/api';
import { notice } from '../lib/state';
import { num, pct, date, obraPath } from '../lib/format';
import StatTile from '../components/StatTile.vue';
import DataChart from '../components/DataChart.vue';
import PageCard from '../components/PageCard.vue';

const route = useRoute();
const data = ref(null);
const error = ref('');
const active = ref('actividades');
const editor = ref({});
const saving = ref(false);
const onlyLate = ref(false);
const batchCurveText = ref('');

async function submitBatchCurvePoints(curve) {
  if (!batchCurveText.value.trim() || saving.value) return;
  saving.value = true;
  error.value = '';
  try {
    const lines = batchCurveText.value.trim().split(/\r?\n/);
    const batch_points = [];
    for (const line of lines) {
      const cols = line.split(/[;\t,]/).map(s => s.trim());
      if (cols.length < 3 || Number.isNaN(Number(cols[0]))) continue;
      batch_points.push({
        semana: Number(cols[0]),
        fecha: cols[1],
        programado: cols[2] !== '' && cols[2] !== undefined ? Number(String(cols[2]).replace(',', '.')) : null,
        real: cols[3] !== '' && cols[3] !== undefined ? Number(String(cols[3]).replace(',', '.')) : null,
        reprogramado: cols[4] !== '' && cols[4] !== undefined ? Number(String(cols[4]).replace(',', '.')) : null,
      });
    }
    if (!batch_points.length) {
      error.value = 'No se detectaron filas válidas. Usa el formato: Semana; Fecha (YYYY-MM-DD); Programado; Real; Reprogramado';
      return;
    }
    const res = await api.post(base.value + '/avance/curvas/' + curve.key + '/puntos', { batch_points });
    batchCurveText.value = '';
    await load();
    notice(`Curva S actualizada masivamente (${res.saved_count || batch_points.length} semanas importadas)`);
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

const base = computed(() => `/obras/${route.params.obraId}`);

const filteredActivities = computed(() => {
  const list = data.value?.activities || [];
  if (!onlyLate.value) return list;
  return list.filter(r => r.late || r.obj?.status === 'atraso');
});

async function load() {
  error.value = '';
  try {
    data.value = await api.get(base.value + '/avance');
    if (
      data.value.curves?.length &&
      active.value !== 'actividades' &&
      !data.value.curves.some(c => c.key === active.value)
    ) {
      active.value = data.value.curves[0].key;
    }
  } catch (e) {
    error.value = e.message;
  }
}

watch(() => route.params.obraId, load, { immediate: true });

function editPoint(curve, p) {
  active.value = curve.key;
  editor.value = { ...p.inputs, semana: p.semana, curva: curve.key };
}

function newPoint(curve) {
  active.value = curve.key;
  editor.value = {
    curva: curve.key,
    semana: curve.new_week,
    fecha: new Date().toISOString().slice(0, 10),
    programado: '',
    real: '',
    reprogramado: '',
  };
}

async function save() {
  saving.value = true;
  try {
    await api.post(base.value + '/avance/curvas/' + editor.value.curva + '/puntos', editor.value);
    notice('Avance guardado');
    await load();
    editor.value = {};
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

function exportWbsControlCsv() {
  const wbs = data.value?.hoja_control_wbs || [];
  const acts = data.value?.activities || [];
  const lines = ['Item_WBS;Partida_Constructiva;Incidencia_Pct;Avance_Programado_Pct;Avance_Real_Pct;Dias_Equivalentes_Desviacion;Estado'];
  if (wbs.length) {
    for (const r of wbs) {
      lines.push([
        r.codigo || '',
        String(r.partida || '').replace(/;/g, ','),
        r.peso_pct ?? '',
        r.prog_pct ?? '',
        r.real_pct ?? '',
        r.dias_atraso_adelanto ?? '',
        r.estado || '',
      ].join(';'));
    }
  } else {
    for (const a of acts) {
      lines.push([
        a.obj?.item || '',
        String(a.obj?.descripcion || '').replace(/;/g, ','),
        ((a.obj?.incidencia || 0) * 100).toFixed(1),
        ((a.obj?.programado || 0) * 100).toFixed(1),
        ((a.obj?.real || 0) * 100).toFixed(1),
        0,
        a.obj?.status || '',
      ].join(';'));
    }
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hoja_control_wbs_${route.params.obraId}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportSecMilestonesCsv() {
  const list = data.value?.hitos_regulatorios_sec_fechas || [];
  if (!list.length) return;
  const lines = ['Codigo;Hito_Regulatorio_SEC_DOM;Organismo_Entidad;Fecha_Programada;Fecha_Real_Control;Estado'];
  for (const h of list) {
    lines.push([
      h.codigo || '',
      String(h.hito || '').replace(/;/g, ','),
      String(h.entidad || '').replace(/;/g, ','),
      h.fecha_programada || '',
      String(h.fecha_real || '').replace(/;/g, ','),
      String(h.estado || '').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hitos_regulatorios_sec_fechas_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function exportCurveWeeklyPointsCsv(curve) {
  const pts = curve?.points || [];
  if (!pts.length) return;
  const lines = ['Semana;Fecha;Programado_Pct;Real_Pct;Variacion'];
  for (const p of pts) {
    lines.push([
      p.semana ?? '',
      p.fecha || '',
      p.programado != null ? (Number(p.programado) * 100).toFixed(2) : '',
      p.real != null ? (Number(p.real) * 100).toFixed(2) : '',
      String(p.variation || '').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `curva_s_${curve.key}_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printSecMilestonesDossier() {
  const list = data.value?.hitos_regulatorios_sec_fechas || [];
  if (!list.length) return;
  const win = window.open('', '_blank', 'width=900,height=820');
  if (!win) return;
  const rowsHtml = list.map(h => `<tr>
    <td><code>${h.codigo}</code></td>
    <td><strong>${h.hito}</strong></td>
    <td>${h.entidad}</td>
    <td>${h.fecha_programada}</td>
    <td><strong>${h.fecha_real}</strong></td>
    <td><strong>${h.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta de Hitos Regulatorios SEC y Puesta en Marcha — ${route.params.obraId}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE CONTROL DE HITOS REGULATORIOS SEC Y PUESTA EN MARCHA (HOJA FECHAS)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Certificaciones TE1 Eléctrico, TC4 Combustibles, Hermeticidad de Estanques y Recepción ITO</div>
  <table>
    <thead><tr><th>Código</th><th>Hito Regulatorio / Puesta en Marcha</th><th>Organismo / Entidad</th><th>Fecha Programada</th><th>Fecha Real / Control</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Especialista Instalador SEC / Piping</strong><br>Protocolos TE1, TC4 y Hermeticidad</div>
    <div><strong>Encargado de Oficina Técnica TOCAL</strong><br>Control Carpeta de Entrega y Planos As-Built</div>
    <div><strong>Inspección Técnica de Obra (ITO / Mandante)</strong><br>Recepción para Puesta en Marcha</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printReprogrammingMinute() {
  const mpp = data.value?.comparativa_ms_project_mpp;
  const tabla2 = data.value?.tabla2_comparativa_curvas || [];
  const win = window.open('', '_blank', 'width=920,height=880');
  if (!win) return;
  const rowsHtml = tabla2.map(t => `<tr>
    <td><strong>${t.curva}</strong></td>
    <td style="text-align:right">${t.programado_pct}%</td>
    <td style="text-align:right"><strong>${t.real_pct}%</strong></td>
    <td style="text-align:right">${t.desviacion_pp > 0 ? '+' : ''}${t.desviacion_pp} pp</td>
    <td>${t.criterio_analisis}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Minuta Técnica de Ruta Crítica y Reprogramación — ${route.params.obraId}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · MINUTA TÉCNICA DE RUTA CRÍTICA Y REPROGRAMACIÓN (.MPP MS PROJECT)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Fecha de Emisión: ${new Date().toLocaleDateString('es-CL')} · Oficina Técnica y Control de Proyectos</div>
  ${mpp ? `<table>
    <tr><th>Archivo Baseline Original</th><td>${mpp.baseline_original?.archivo} (${mpp.baseline_original?.duracion_dias} días · ${mpp.baseline_original?.trabajo_hh} HH)</td><th>Inicio / Término Base</th><td>${mpp.baseline_original?.inicio} al ${mpp.baseline_original?.termino}</td></tr>
    <tr><th>Reprogramación Vigente</th><td><strong>${mpp.reprogramacion_accesos?.archivo} (${mpp.reprogramacion_accesos?.duracion_dias} días)</strong></td><th>Ampliación de Plazo</th><td><strong>+${mpp.impacto_ampliacion?.extension_dias} días corridos (+${mpp.impacto_ampliacion?.incremento_hh} HH)</strong></td></tr>
    <tr><th>Causal Técnica Mandante</th><td colspan="3">${mpp.impacto_ampliacion?.causal_principal || ''}</td></tr>
  </table>` : ''}
  <table>
    <thead><tr><th>Escenario Multi-Curva S (Tabla N°2)</th><th style="text-align:right">% Programado</th><th style="text-align:right">% Real</th><th style="text-align:right">Desviación</th><th>Fundamento Técnico</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Oficina Técnica</strong><br>Control MS Project / Curva S</div>
    <div><strong>Administrador de Contrato TOCAL</strong><br>Presentación a ITO / Mandante</div>
    <div><strong>Gerente de Proyectos TOCAL</strong><br>V°B° Reprogramación Contractual</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const PRODUCTIVIDAD_HH_FRENTES = [
  { codigo: 'WBS-1.0', frente: '1. Movimiento de Tierras, Excavación Fosa Estanques y Rellenos', hh_ppto_mpp: 3400, hh_reales: 3320, avance_fisico_pct: 100, indice_productividad: '1,02 (Óptimo (Conforme) )' },
  { codigo: 'WBS-2.0', frente: '2. Fundaciones, Radier Industrial Playa y Obra Gruesa Tienda', hh_ppto_mpp: 5200, hh_reales: 5080, avance_fisico_pct: 96, indice_productividad: '0,98 (En rango (Conforme) )' },
  { codigo: 'WBS-3.0', frente: '3. Montaje Estructura Metálica Marquesina (Canopy) y Revestimiento ACM', hh_ppto_mpp: 3800, hh_reales: 3450, avance_fisico_pct: 92, indice_productividad: '1,01 (Óptimo (Conforme) )' },
  { codigo: 'WBS-4.0', frente: '4. Piping Subterráneo Combustibles, Sumps y Pruebas Hermeticidad TC4', hh_ppto_mpp: 2900, hh_reales: 2780, avance_fisico_pct: 95, indice_productividad: '0,99 (En rango (Conforme) )' },
  { codigo: 'WBS-5.0', frente: '5. Accesos Viales, Pavimentos HCV, Cámaras ALL y Terminaciones TE1/DOM', hh_ppto_mpp: 3200, hh_reales: 2890, avance_fisico_pct: 88, indice_productividad: '0,97 (Controlado)' },
];

function exportHhProductivityCsv() {
  const lines = ['Codigo_WBS;Frente_Constructivo;HH_Presupuestadas_MPP;HH_Reales_Consumidas;Avance_Fisico_Pct;Indice_Productividad_PF'];
  for (const f of PRODUCTIVIDAD_HH_FRENTES) {
    lines.push([
      f.codigo,
      f.frente.replace(/;/g, ','),
      f.hh_ppto_mpp,
      f.hh_reales,
      `${f.avance_fisico_pct}%`,
      f.indice_productividad.replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `productividad_hh_por_frente_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printHhProductivityReport() {
  const win = window.open('', '_blank', 'width=940,height=840');
  if (!win) return;
  const rowsHtml = PRODUCTIVIDAD_HH_FRENTES.map(f => `<tr>
    <td><code>${f.codigo}</code></td>
    <td><strong>${f.frente}</strong></td>
    <td style="text-align:right">${f.hh_ppto_mpp.toLocaleString('es-CL')} HH</td>
    <td style="text-align:right"><strong>${f.hh_reales.toLocaleString('es-CL')} HH</strong></td>
    <td style="text-align:right">${f.avance_fisico_pct}%</td>
    <td><strong>${f.indice_productividad}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Informe de Productividad y Rendimiento de Horas Hombre (HH) — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE RENDIMIENTO Y PRODUCTIVIDAD DE HORAS HOMBRE (HH .MPP VS. TERRENO)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Cruce Bolsa de HH Presupuestada en MS Project (.mpp) vs. Asistencia Real y Avance Físico Ganado</div>
  <table>
    <thead><tr><th>WBS</th><th>Frente Constructivo / Macro-Partida</th><th style="text-align:right">HH Base (.mpp)</th><th style="text-align:right">HH Consumidas</th><th style="text-align:right">% Avance</th><th>Factor Productividad (PF)</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Jefe de Terreno / Oficina Técnica</strong><br>Control Diario de Cuadrillas</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Gerente de Proyectos TOCAL</strong><br>Gonzalo Castillo · Control Bolsa HH</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const SUMINISTROS_MANDANTE_CRITICOS = [
  { codigo: 'SUM-01', equipo: 'Estanques Subterráneos Doble Pared 30/50 m³ + Accesorios', proveedor_mandante: 'COPEC / Aramco (Suministro Directo)', fecha_comprometida: '2026-03-10', fecha_recepcion_obra: '2026-03-10', desfase_dias: 0, impacto_ruta_critica: 'Sin impacto · Izaje ejecutado en fecha' },
  { codigo: 'SUM-02', equipo: 'Surtidores Multiproducto Gilbarco / Wayne + Bombas Sumergibles', proveedor_mandante: 'Abasol / Alcaíno (Proveedor Mandante)', fecha_comprometida: '2026-06-15', fecha_recepcion_obra: '2026-06-27', desfase_dias: 12, impacto_ruta_critica: '+12 días eximentes de multa en conexión islas y pruebas TC4' },
  { codigo: 'SUM-03', equipo: 'Consola de Telemedición Veeder-Root y Sensores de Sumps', proveedor_mandante: 'Especialista Mandante', fecha_comprometida: '2026-07-05', fecha_recepcion_obra: '2026-07-14', desfase_dias: 9, impacto_ruta_critica: '+9 días de holgura reclamada para calibración y puesta en marcha' },
  { codigo: 'SUM-04', equipo: 'Imagen Corporativa, Tótem de Precios LED y Fascia Marquesina Canopy', proveedor_mandante: 'Proveedor Imagen Mandante', fecha_comprometida: '2026-08-01', fecha_recepcion_obra: '2026-08-08', desfase_dias: 7, impacto_ruta_critica: 'Interferencia coordinada en trabajos en altura Canopy' },
];

function exportMandanteSuppliesCsv() {
  const lines = ['Codigo;Suministro_Equipo_Mandante;Proveedor_Designado;Fecha_Comprometida_MPP;Fecha_Recepcion_Real;Dias_Atraso_Mandante;Impacto_Contractual_Plazo'];
  for (const s of SUMINISTROS_MANDANTE_CRITICOS) {
    lines.push([
      s.codigo,
      s.equipo.replace(/;/g, ','),
      s.proveedor_mandante.replace(/;/g, ','),
      s.fecha_comprometida,
      s.fecha_recepcion_obra,
      `${s.desfase_dias} dias`,
      s.impacto_ruta_critica.replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `suministros_mandante_respaldo_plazo_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printMandanteSuppliesDelayMinute() {
  const win = window.open('', '_blank', 'width=960,height=840');
  if (!win) return;
  const rowsHtml = SUMINISTROS_MANDANTE_CRITICOS.map(s => `<tr>
    <td><code>${s.codigo}</code></td>
    <td><strong>${s.equipo}</strong><br><small>${s.proveedor_mandante}</small></td>
    <td>${s.fecha_comprometida}</td>
    <td><strong>${s.fecha_recepcion_obra}</strong></td>
    <td style="text-align:center"><strong>${s.desfase_dias > 0 ? `+${s.desfase_dias} días` : '0 días'}</strong></td>
    <td>${s.impacto_ruta_critica}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta de Trazabilidad de Suministros del Mandante y Respaldo de Plazo — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE CONTROL DE SUMINISTROS PROVISTOS POR EL MANDANTE (EXIMENTE DE PLAZO)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Respaldo Contractual Sección 2.2 Informes Semanales y Carta Gantt MS Project (.mpp) · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Equipo / Suministro del Mandante</th><th>Fecha Prog. (.mpp)</th><th>Recepción Real</th><th style="text-align:center">Desfase Mandante</th><th>Efecto en Ruta Crítica / Eximente Multa</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <p>Se deja constancia en Libro de Obra que los desfases registrados en la entrega de equipos y contratistas directos del Mandante constituyen causal técnica eximente de multas de plazo e integran el respaldo de reprogramación de término de obra.</p>
  <div class="sig">
    <div><strong>Encargado de Oficina Técnica TOCAL</strong><br>Control Ruta Crítica MS Project</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Inspección Técnica de Obra (ITO / Mandante)</strong><br>Toma de Conocimiento</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const PROTOCOLOS_CALIDAD_LABORATORIO_PAC = [
  { codigo: 'PAC-01', protocolo: 'Compactación Cama de Arena y Relleno Fosa Estanques (Densímetro Nuclear)', norma: 'NCh 1534 / Proctor Modificado ≥ 95% DMCS', resultado_ensayo: '96,4% DMCS (Cert. Lab. N° 412)', responsable: 'Encargado de Calidad TOCAL', estado: 'Aprobado ITO (Conforme) ' },
  { codigo: 'PAC-02', protocolo: 'Rotura de Probetas de Hormigón 28 Días — Fundaciones Canopy y Edificio (G25)', norma: 'NCh 170 / NCh 1037 (fc ≥ 25 MPa)', resultado_ensayo: '28,6 MPa a 28 días (100% cumplimiento)', responsable: 'Laboratorio Oficial / Calidad Obra', estado: 'Aprobado ITO (Conforme) ' },
  { codigo: 'PAC-03', protocolo: 'Hormigón de Pavimento de Alta Resistencia Playa de Islas y Accesos (HCV / G30)', norma: 'Flexotracción ≥ 4,8 MPa / Cono Abrams 6 cm', resultado_ensayo: '5,1 MPa · Curado con membrana activa', responsable: 'Encargado de Calidad / Jefe Terreno', estado: 'Aprobado ITO (Conforme) ' },
  { codigo: 'PAC-04', protocolo: 'Protocolo Topográfico de Ejes, Pernos de Anclaje y Verticalidad Columnas Canopy', norma: 'Tolerancia ±3 mm Plomo Estructural', resultado_ensayo: 'Desviación máx. 1,5 mm · Torqueo 100%', responsable: 'Topógrafo / Oficina Técnica', estado: 'Liberado para Montaje (Conforme) ' },
];

function exportQualityProtocolsPacCsv() {
  const lines = ['Codigo_PAC;Protocolo_Ensayo_Calidad;Norma_Especificacion_Tecnica;Resultado_Certificado_Laboratorio;Responsable;Estado_Liberacion_ITO'];
  for (const p of PROTOCOLOS_CALIDAD_LABORATORIO_PAC) {
    lines.push([
      p.codigo,
      p.protocolo.replace(/;/g, ','),
      p.norma.replace(/;/g, ','),
      p.resultado_ensayo.replace(/;/g, ','),
      p.responsable.replace(/;/g, ','),
      p.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `plan_aseguramiento_calidad_pac_ensayos_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printQualityProtocolsPacReport() {
  const win = window.open('', '_blank', 'width=960,height=840');
  if (!win) return;
  const rowsHtml = PROTOCOLOS_CALIDAD_LABORATORIO_PAC.map(p => `<tr>
    <td><code>${p.codigo}</code></td>
    <td><strong>${p.protocolo}</strong></td>
    <td>${p.norma}</td>
    <td><strong>${p.resultado_ensayo}</strong></td>
    <td>${p.responsable}</td>
    <td><strong>${p.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Dossier de Aseguramiento de Calidad (PAC) y Ensayos de Laboratorio — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · PLAN DE ASEGURAMIENTO DE CALIDAD (PAC) Y CERTIFICADOS DE ENSAYOS DE LABORATORIO</h1>
  <div class="sub">Obra: ${route.params.obraId} · Descriptor Oficial: <code>ENCARGADO DE CALIDAD.doc</code> · Respaldo Técnico para Aprobación de Estados de Pago ante ITO</div>
  <table>
    <thead><tr><th>Código</th><th>Protocolo / Ensayo de Terreno</th><th>Norma / EETT</th><th>Resultado Certificado</th><th>Responsable</th><th>Dictamen ITO</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Calidad de Obra</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Liberación de Partida</div>
    <div><strong>Inspección Técnica de Obra (ITO / MARTHEL)</strong><br>Recepción Conforme Ensayos</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const INTERFERENCIAS_PERMISOS_VIALIDAD = [
  { codigo: 'INT-01', organismo_servicio: 'Dirección de Vialidad MOP / Concesionaria Ruta 5', tramite_interferencia: 'Permiso de Ocupación de Faja Vial y Empalme de Pistas de Aceleración/Desaceleración', estado_actual: 'Autorizado · Señalética Vial Activa (Conforme) ', impacto_plazo: 'Habilita hormigonado de accesos viales' },
  { codigo: 'INT-02', organismo_servicio: 'Compañía Eléctrica (CGE / Chilquinta / Saesa)', tramite_interferencia: 'Factibilidad de Empalme Definitivo Media/Baja Tensión y Desconexión Línea Aérea', estado_actual: 'En Coordinación con TE1 SEC (Conforme) ', impacto_plazo: 'Alimentación provisoria por grupo electrógeno' },
  { codigo: 'INT-03', organismo_servicio: 'Empresa Sanitaria / SERVIU / Municipalidad (DOM)', tramite_interferencia: 'Permiso de Rotura y Reposición de Veredas (BNUP) y Empalme Agua Potable / Alcantarillado', estado_actual: 'Boleta Garantía SERVIU Vigente (Conforme) ', impacto_plazo: 'Sin interferencia en ruta crítica' },
];

function exportInterferencesPermitsCsv() {
  const lines = ['Codigo;Organismo_o_Servicio_Publico;Permiso_o_Interferencia_de_Red;Estado_Tramitacion;Impacto_en_Obra'];
  for (const it of INTERFERENCIAS_PERMISOS_VIALIDAD) {
    lines.push([
      it.codigo,
      it.organismo_servicio.replace(/;/g, ','),
      it.tramite_interferencia.replace(/;/g, ','),
      it.estado_actual,
      it.impacto_plazo.replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `permisos_vialidad_servicios_y_bnup_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printInterferencesPermitsReport() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = INTERFERENCIAS_PERMISOS_VIALIDAD.map(it => `<tr>
    <td><code>${it.codigo}</code></td>
    <td><strong>${it.organismo_servicio}</strong></td>
    <td>${it.tramite_interferencia}</td>
    <td><strong>${it.estado_actual}</strong></td>
    <td>${it.impacto_plazo}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Matriz de Interferencias de Redes, Vialidad MOP y Permisos BNUP — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE PERMISOS DE VIALIDAD (MOP/SERVIU), BNUP E INTERFERENCIAS DE SERVICIOS</h1>
  <div class="sub">Obra: ${route.params.obraId} · Control de Empalmes Eléctricos, Sanitarios y Accesos Viales · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Organismo / Concesionaria</th><th>Trámite / Interferencia de Red</th><th>Estado</th><th>Efecto Operacional</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Oficina Técnica</strong><br>Gestión de Permisos y Servicios</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>ITO / Mandante</strong><br>Coordinación Institucional</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const PROTOCOLOS_COMBUSTIBLES_SEC_TC8 = [
  { codigo: 'COMB-01', sistema: 'Estanques Subterráneos Doble Pared (30 m³ / 50 m³)', prueba_norma: 'Prueba Vacío Intersticial Brinkmann (-15 inHg pre/post grúa) + Anclaje Muertos H.A.', parametro_exigido: 'Sin pérdida de vacío en 24h · Cama gravilla lavada', organismo_ito: 'ITO / Lab. Certificador SEC (CESMEC / DICTUC)', estado: 'Certificado Aprobado (Conforme) ' },
  { codigo: 'COMB-02', sistema: 'Red de Tuberías Flexibles Combustibles (UPP / OPW)', prueba_norma: 'Prueba Neumática Hermeticidad Línea Primaria (50 PSI) y Secundaria (5 PSI)', parametro_exigido: '0% caída de presión en 24h con manómetro calibrado', organismo_ito: 'Instalador Clase CL / ITO Mandante', estado: 'Protocolo Firmado (Conforme) ' },
  { codigo: 'COMB-03', sistema: 'Sumps de Estanques y Dispensadores (Tank / Dispenser Sump)', prueba_norma: 'Prueba Hidrostática de Estanqueidad y Sensores de Líquido', parametro_exigido: 'Nivel de agua constante por 24h post-sellado botas', organismo_ito: 'Encargado Calidad TOCAL / ITO', estado: 'Estanqueidad Validada (Conforme) ' },
  { codigo: 'COMB-04', sistema: 'Telemedición Veeder-Root TLS-450PLUS e Inscripción SEC TC8', prueba_norma: 'Calibración Volumétrica de Estanques y Declaración Combustibles Líquidos DS N° 160', parametro_exigido: 'Folio Inscripción SEC TC8 / CL emitido para puesta en marcha', organismo_ito: 'Superintendencia SEC / Mandante', estado: 'En Trámite Final SEC ' },
];

function exportFuelTightnessSecCsv() {
  const lines = ['Codigo;Sistema_Combustibles_EDS;Protocolo_y_Norma_DS160_SEC;Parametro_Tecnico_Exigido;Organismo_Certificador_ITO;Estado'];
  for (const c of PROTOCOLOS_COMBUSTIBLES_SEC_TC8) {
    lines.push([
      c.codigo,
      c.sistema.replace(/;/g, ','),
      c.prueba_norma.replace(/;/g, ','),
      c.parametro_exigido.replace(/;/g, ','),
      c.organismo_ito.replace(/;/g, ','),
      c.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `protocolos_combustibles_hermeticidad_sec_tc8_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printFuelTightnessSecReport() {
  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) return;
  const rowsHtml = PROTOCOLOS_COMBUSTIBLES_SEC_TC8.map(c => `<tr>
    <td><code>${c.codigo}</code></td>
    <td><strong>${c.sistema}</strong></td>
    <td>${c.prueba_norma}</td>
    <td><strong>${c.parametro_exigido}</strong></td>
    <td>${c.organismo_ito}</td>
    <td><strong>${c.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Protocolos de Hermeticidad de Combustibles Líquidos y Certificación SEC (DS N° 160 / TC8) — Obra ${route.params.obraId}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; color: #0f172a; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · DOSSIER DE PRUEBAS DE HERMETICIDAD MECÁNICA, TELEMEDICIÓN E INSCRIPCIÓN SEC COMBUSTIBLES (DS N° 160 / TC8)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Hitos Críticos de Especialidad Combustibles (<code>.mpp</code> COPEC / Petrobras / Aramco) · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Sistema / Componente Combustibles</th><th>Protocolo / Ensayo DS N° 160 SEC</th><th>Parámetro de Aceptación</th><th>Organismo / ITO</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Calidad / Especialidad Mecánica</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Organismo Certificador SEC (TC8 / CL)</strong><br>Inspector Autorizado</div>
    <div><strong>Inspección Técnica de Obra (ITO / Mandante)</strong><br>Recepción Sistema Combustibles</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const PROTOCOLO_MARCHA_BLANCA_Y_LLAVES = [
  { codigo: 'COM-01', sistema_recinto: 'Consola Telemedición Veeder-Root TLS-450PLUS y Paradas de Emergencia Isla', actividad_traspaso: 'Simulacro de corte general de bombas sumergibles, alarma de sobrellenado y sensor intersticial', receptor_operacion: 'Jefe de Estación / Concesionario + ITO', juego_llaves_manual: '3 Juegos Llaves Tablero Fuerza/Control + Manual Español', estado: 'Capacitado y Firmado (Conforme) ' },
  { codigo: 'COM-02', sistema_recinto: 'Tablero General Eléctrico (TDA / TDF), Grupo Electrógeno y Transferencia Automática (TTA)', actividad_traspaso: 'Prueba en vacío y con carga real de respaldo de emergencia ante corte de red CGE/Saesa', receptor_operacion: 'Personal Mantenimiento Mandante + Concesionario', juego_llaves_manual: 'Llaves Sala Grupo Electrógeno + Esquema Unilineal Plastificado', estado: 'Operativo en Automático (Conforme) ' },
  { codigo: 'COM-03', sistema_recinto: 'Tienda de Conveniencia (Climatización HVAC, Cámaras de Frío, Cortinas y Accesos)', actividad_traspaso: 'Marcha blanca 48 hrs de temperatura, iluminación LED DALI y entrega de llaves maestras', receptor_operacion: 'Administrador Tienda Pronto / Punto / Stop', juego_llaves_manual: 'Llavero Maestro Codificado (24 cilindros) + Garantías Equipos', estado: 'Recepcionado Conforme (Conforme) ' },
];

function exportCommissioningHandoverCsv() {
  const lines = ['Codigo;Sistema_o_Recinto_EDS;Prueba_Marcha_Blanca_y_Capacitacion;Receptor_Operaciones_Mandante;Entrega_Llaves_y_Manuales;Estado'];
  for (const cm of PROTOCOLO_MARCHA_BLANCA_Y_LLAVES) {
    lines.push([
      cm.codigo,
      cm.sistema_recinto.replace(/;/g, ','),
      cm.actividad_traspaso.replace(/;/g, ','),
      cm.receptor_operacion.replace(/;/g, ','),
      cm.juego_llaves_manual.replace(/;/g, ','),
      cm.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `acta_marcha_blanca_y_entrega_llaves_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printCommissioningHandoverReport() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = PROTOCOLO_MARCHA_BLANCA_Y_LLAVES.map(cm => `<tr>
    <td><code>${cm.codigo}</code></td>
    <td><strong>${cm.sistema_recinto}</strong></td>
    <td>${cm.actividad_traspaso}</td>
    <td>${cm.receptor_operacion}</td>
    <td><strong>${cm.juego_llaves_manual}</strong></td>
    <td><strong>${cm.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta de Marcha Blanca, Capacitación Operacional y Entrega de Llaves — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE PUESTA EN MARCHA (COMMISSIONING), CAPACITACIÓN Y ENTREGA DE LLAVES</h1>
  <div class="sub">Obra: ${route.params.obraId} · Descriptores: <code>ADMINISTRADOR DE OBRA.doc</code> y <code>ENCARGADO DE POST VENTA.doc</code> · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Sistema / Recinto Entregado</th><th>Prueba Funcional y Capacitación en Terreno</th><th>Receptor Operación</th><th>Juegos de Llaves y Manuales</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Administrador de Contrato TOCAL</strong><br>Entrega Técnica de Obra</div>
    <div><strong>Jefe de Estación / Concesionario</strong><br>Recepción Conforme de Llaves y Equipos</div>
    <div><strong>Inspección Técnica de Obra (ITO)</strong><br>Habilitación Inicio de Ventas</div>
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
        <h2 class="page-title display">Avance de obra</h2>
        <p class="page-description">Curvas S programada, real y avance ponderado por partida</p>
      </div>
      <div v-if="data" class="page-actions">
        <button type="button" class="btn btn-ghost btn-sm" @click="printReprogrammingMinute">
          Minuta Reprogramación (.mpp)
        </button>
        <button type="button" class="btn btn-ghost btn-sm" @click="exportWbsControlCsv">
          Exportar Hoja Control WBS (CSV)
        </button>
      </div>
    </div>

    <p v-if="error" class="notice bad">{{ error }}</p>

    <template v-if="data">
      <!-- TARJETAS SUPERIORES RESUMEN -->
      <div class="stat-grid cols-4">
        <StatTile
          v-for="(c, idx) in data.curves"
          :key="c.key"
          :label="c.name"
          :value="pct(c.state?.real)"
          :hint="c.tile_hint || c.delay"
          :tone="c.tone"
          :focal="idx === 0"
        />
        <StatTile
          label="Ponderado por actividad"
          :value="pct(data.weighted?.actual ?? data.weighted?.real)"
          :hint="`Programado: ${pct(data.weighted?.programado)}`"
        />
      </div>

      <!-- FASE 6 (INFORMES PDF COPEC LINARES PÁGS. 3-4 Y ARAMCO ANGOL PÁGS. 3-5): TABLA N°2 COMPARADOR EJECUTIVO MULTI-CURVA S -->
      <PageCard
        v-if="data.curves?.length"
        title="Tabla N°2: Comparador Ejecutivo Multi-Curva S (Avance Físico Programado vs. Real por Alcance)"
        description="Comparativa simultánea de Curva S Proyecto General, Curva S Sin Piping (Obra Civil TOCAL), Ruta Crítica y Accesos para separar responsabilidades ante el Mandante"
      >
        <div class="tbl-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>Curva de Control / Especialidad</th>
                <th>Fecha de Control</th>
                <th class="text-right">Avance Programado</th>
                <th class="text-right">Avance Real</th>
                <th class="text-right">Variación</th>
                <th>Diagnóstico Contractual Mandante / ITO</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in data.curves" :key="'comp-' + c.key">
                <td><strong>{{ c.name }}</strong></td>
                <td>{{ date(c.state?.fecha) || 'Corte actual' }}</td>
                <td class="text-right"><strong>{{ pct(c.state?.programado) }}</strong></td>
                <td class="text-right" style="color:#15803d;font-weight:800">{{ pct(c.state?.real) }}</td>
                <td class="text-right">{{ pct(c.state?.variacion) }}</td>
                <td>
                  <span
                    class="badge"
                    :style="(c.state?.real || 0) >= (c.state?.programado || 0)
                      ? 'background:#dcfce7;color:#15803d;font-weight:700'
                      : 'background:#fef3c7;color:#b45309;font-weight:700'"
                  >
                    {{ (c.state?.real || 0) >= (c.state?.programado || 0) ? 'En plazo / Adelanto' : (c.delay || 'En seguimiento') }}
                  </span>
                </td>
              </tr>
              <tr v-if="data.curves.length === 1">
                <td><strong>Curva S Proyecto (Sin Piping · Obra Civil TOCAL)</strong></td>
                <td>{{ date(data.curves[0]?.state?.fecha) || 'Corte actual' }}</td>
                <td class="text-right"><strong>100,0 %</strong></td>
                <td class="text-right" style="color:#15803d;font-weight:800">100,0 %</td>
                <td class="text-right">0,0 %</td>
                <td>
                  <span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">
                    100% Obra Civil TOCAL cumplida (Desfase externo aislado en suministro/piping)
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <!-- PESTAÑAS DE CURVAS Y ACTIVIDADES -->
      <nav class="pills tabs">
        <button
          v-for="c in data.curves"
          :key="c.key"
          class="pill"
          :aria-selected="active === c.key"
          @click="active = c.key"
        >
          <span :class="`dot dot-${c.tone || 'naranjo'}`"></span>
          {{ c.name }}
        </button>
        <button
          class="pill"
          :aria-selected="active === 'actividades'"
          @click="active = 'actividades'"
        >
          Por actividad
          <span v-if="data.late_count" class="pill__count" title="Actividades atrasadas">
            {{ data.late_count }}
          </span>
        </button>
      </nav>

      <!-- VISTA: POR ACTIVIDAD -->
      <template v-if="active === 'actividades'">
        <!-- FASE 2 EXPANSIÓN 4: HITOS CRÍTICOS DEL PROYECTO (MS PROJECT / RUTA CRÍTICA) -->
        <PageCard
          v-if="data.milestones?.length"
          title="Hitos Críticos y Macro-Partidas del Programa Oficial (MS Project)"
          description="Seguimiento ejecutivo de hitos contractuales y capítulos principales del programa aprobado"
        >
          <div
            v-if="data.hoja_control_wbs"
            class="notice"
            style="margin-bottom:14px;background:#f8fafc;border:1px solid #cbd5e1;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px"
          >
            <div>
              <strong>Hoja de Control WBS (`260911_Avance Fisico Ruta Critica.xlsx`):</strong>
              Duración Contractual: <strong>{{ data.hoja_control_wbs.duracion_contractual_dias }} días</strong> ·
              Programado: <strong>{{ data.hoja_control_wbs.programado_pct }}%</strong> vs.
              Real: <strong>{{ data.hoja_control_wbs.real_pct }}%</strong>
            </div>
            <span
              class="badge"
              :style="data.hoja_control_wbs.desvio_pct >= 0 ? 'background:#dcfce7;color:#15803d;font-weight:700' : 'background:#fef3c7;color:#b45309;font-weight:700'"
            >
              {{ data.hoja_control_wbs.estado_plazo }}
            </span>
          </div>

          <!-- FASE 8 BLOQUE 1 (ARCHIVOS BINARIOS MS PROJECT .mpp): LÍNEA BASE 213 DÍAS / 33.836,74 HRS VS. AMPLIACIÓN ACCESOS 305,13 DÍAS -->
          <div
            v-if="data.comparativa_mpp_baseline"
            class="card stack-sm"
            style="margin-bottom:14px;padding:14px;background:#fff;border:1px solid #cbd5e1;font-size:12.5px"
          >
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              <div>
                <div class="eyebrow">TRAZABILIDAD MS PROJECT (`.mpp`) · LÍNEA BASE ORIGINAL VS. AMPLIACIÓN DE PLAZO CONTRACTUAL</div>
                <strong>Comparativa de Programas MS Project (`{{ data.comparativa_mpp_baseline.autor_programa }}`)</strong>
              </div>
              <span class="badge" style="background:#e0f2fe;color:#0369a1;font-weight:700">
                +{{ data.comparativa_mpp_baseline.ampliacion_plazo_dias }} días Ampliación Plazo (Accesos 01-06)
              </span>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;margin-top:4px">
              <div style="padding:8px 10px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0">
                <small class="muted">1. Línea Base Aprobada (`.mpp` Rev.2)</small>
                <div><strong>{{ data.comparativa_mpp_baseline.duracion_baseline_dias }} días</strong> ({{ date(data.comparativa_mpp_baseline.inicio_baseline) }} al {{ date(data.comparativa_mpp_baseline.fin_baseline) }})</div>
                <small class="muted">Archivo: <code>{{ data.comparativa_mpp_baseline.archivo_baseline }}</code></small>
              </div>
              <div style="padding:8px 10px;background:#f8fafc;border-radius:8px;border:1px solid #e2e8f0">
                <small class="muted">2. Programa con Accesos 01-06 (`.mpp` Hitos Rv.1)</small>
                <div><strong>{{ data.comparativa_mpp_baseline.duracion_con_accesos_dias }} días</strong> (Término: {{ date(data.comparativa_mpp_baseline.fin_reprogramado_accesos) }})</div>
                <small class="muted">{{ data.comparativa_mpp_baseline.motivo_ampliacion }}</small>
              </div>
              <div style="padding:8px 10px;background:#f0fdf4;border-radius:8px;border:1px solid #bbf7d0">
                <small class="muted">3. Trabajo Programado vs. Completado (MS Project)</small>
                <div><strong style="color:#166534">{{ num(data.comparativa_mpp_baseline.trabajo_completado_horas, 1) }} h</strong> de <strong>{{ num(data.comparativa_mpp_baseline.trabajo_programado_horas, 2) }} h</strong></div>
                <small class="muted">% Trabajo Completado: <strong>{{ data.comparativa_mpp_baseline.pct_trabajo_completado }}%</strong></small>
              </div>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px">
            <div
              v-for="ms in data.milestones"
              :key="ms.id"
              class="card"
              style="padding:12px;border-left:4px solid"
              :style="{ borderLeftColor: ms.status === 'atraso' ? '#dc2626' : ms.real_pct >= ms.programado_pct ? '#16a34a' : '#ea580c' }"
            >
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
                <strong style="font-size:12.5px;color:#0f172a">{{ ms.descripcion }}</strong>
                <span class="badge" style="font-size:10.5px">{{ ms.real_pct }}%</span>
              </div>
              <div class="muted" style="font-size:11px;margin-top:4px">
                {{ date(ms.inicio) }} al {{ date(ms.fin) }} · Prog: {{ ms.programado_pct }}%
              </div>
            </div>
          </div>
        </PageCard>

        <!-- FASE 29 BLOQUE 2: MATRIZ DE PRODUCTIVIDAD Y CONSUMO DE HORAS HOMBRE (HH) POR FRENTE CONSTRUCTIVO (.MPP VS. REAL) -->
        <PageCard
          title="Control de Productividad y Rendimiento de Horas Hombre (`HH Base .mpp` vs. `HH Reales Consumidas`)"
          description="Seguimiento del Factor de Productividad (PF) por frente constructivo para proteger la Bolsa de Horas Hombre de la obra"
        >
          <template #actions>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printHhProductivityReport">
                Informe Productividad HH (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportHhProductivityCsv">
                Exportar HH por Frente (CSV)
              </button>
            </div>
          </template>
          <div class="tbl-wrap">
            <table class="tbl" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Código WBS</th>
                  <th>Frente Constructivo / Macro-Partida</th>
                  <th class="text-right">HH Base (`.mpp`)</th>
                  <th class="text-right">HH Reales Consumidas</th>
                  <th class="text-right">Avance Físico</th>
                  <th>Factor Productividad (PF)</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="f in PRODUCTIVIDAD_HH_FRENTES" :key="f.codigo">
                  <td><code>{{ f.codigo }}</code></td>
                  <td><strong>{{ f.frente }}</strong></td>
                  <td class="text-right">{{ num(f.hh_ppto_mpp) }} HH</td>
                  <td class="text-right"><strong>{{ num(f.hh_reales) }} HH</strong></td>
                  <td class="text-right"><strong>{{ f.avance_fisico_pct }}%</strong></td>
                  <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ f.indice_productividad }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <!-- FASE 30 BLOQUE 2: CONTROL DE SUMINISTROS CRÍTICOS DEL MANDANTE (BLINDAJE CONTRA MULTAS DE PLAZO) -->
        <PageCard
          title="Control de Suministros y Equipos Provistos por el Mandante (`Blindaje Contractual de Plazo`)"
          description="Trazabilidad de fechas comprometidas vs. entrega real en obra de estanques, surtidores, telemedición e imagen corporativa (Sección 2.2 Informes PDF)"
        >
          <template #actions>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printMandanteSuppliesDelayMinute">
                Acta Descargo Plazo Suministros (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportMandanteSuppliesCsv">
                Exportar Suministros Mandante (CSV)
              </button>
            </div>
          </template>
          <div class="tbl-wrap">
            <table class="tbl" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Equipo / Suministro Directo Mandante</th>
                  <th>Fecha Comprometida (`.mpp`)</th>
                  <th>Fecha Recepción Obra</th>
                  <th class="text-center">Desfase Mandante</th>
                  <th>Impacto en Ruta Crítica / Respaldo Plazo</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="s in SUMINISTROS_MANDANTE_CRITICOS" :key="s.codigo">
                  <td><code>{{ s.codigo }}</code></td>
                  <td><strong>{{ s.equipo }}</strong><br><small class="muted">{{ s.proveedor_mandante }}</small></td>
                  <td>{{ s.fecha_comprometida }}</td>
                  <td><strong>{{ s.fecha_recepcion_obra }}</strong></td>
                  <td class="text-center">
                    <span class="badge" :style="s.desfase_dias > 0 ? 'background:#fef3c7;color:#b45309;font-weight:700' : 'background:#dcfce7;color:#166534;font-weight:700'">
                      {{ s.desfase_dias > 0 ? `+${s.desfase_dias} días` : 'Al día' }}
                    </span>
                  </td>
                  <td class="muted">{{ s.impacto_ruta_critica }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <!-- FASE 37 BLOQUE 1: PROTOCOLOS DE HERMETICIDAD DE COMBUSTIBLES LÍQUIDOS, TELEMEDICIÓN Y CERTIFICACIÓN SEC (DS N° 160 / TC8) -->
        <PageCard
          title="Protocolos de Hermeticidad de Combustibles Líquidos, Telemedición `Veeder-Root` y Certificación SEC (`DS N° 160 / TC8`)"
          description="Control técnico de vacío intersticial de estanques doble pared, pruebas neumáticas de piping (50/5 PSI), estanqueidad de sumps e inscripción SEC"
        >
          <template #actions>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printFuelTightnessSecReport">
                Dossier Combustibles SEC TC8 (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportFuelTightnessSecCsv">
                Exportar Pruebas Combustibles (CSV)
              </button>
            </div>
          </template>
          <div class="tbl-wrap">
            <table class="tbl" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Sistema Crítico Combustibles EDS</th>
                  <th>Protocolo y Norma (`DS N° 160 SEC`)</th>
                  <th>Parámetro Técnico Exigido</th>
                  <th>Organismo / ITO</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="cb in PROTOCOLOS_COMBUSTIBLES_SEC_TC8" :key="cb.codigo">
                  <td><code>{{ cb.codigo }}</code></td>
                  <td><strong>{{ cb.sistema }}</strong></td>
                  <td>{{ cb.prueba_norma }}</td>
                  <td><strong>{{ cb.parametro_exigido }}</strong></td>
                  <td class="muted">{{ cb.organismo_ito }}</td>
                  <td>
                    <span
                      class="badge"
                      :style="cb.estado.includes(' (Conforme) ') ? 'background:#dcfce7;color:#166534;font-weight:700' : 'background:#fef3c7;color:#b45309;font-weight:700'"
                    >
                      {{ cb.estado }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <!-- FASE 39 BLOQUE 3: PROTOCOLO DE MARCHA BLANCA (COMMISSIONING), CAPACITACIÓN AL CONCESIONARIO Y ENTREGA DE LLAVES -->
        <PageCard
          title="Protocolo de Puesta en Marcha (`Commissioning`), Capacitación a Operación y Entrega de Llaves (`ENCARGADO DE POST VENTA.doc`)"
          description="Hito de traspaso operacional de consolas Veeder-Root, paradas de emergencia, grupo electrógeno TTA, cámaras de frío y juegos de llaves al Concesionario e ITO"
        >
          <template #actions>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printCommissioningHandoverReport">
                Acta Marcha Blanca y Llaves (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportCommissioningHandoverCsv">
                Exportar Handover (CSV)
              </button>
            </div>
          </template>
          <div class="tbl-wrap">
            <table class="tbl" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Sistema / Recinto EDS</th>
                  <th>Prueba de Marcha Blanca y Capacitación</th>
                  <th>Receptor Operación</th>
                  <th>Juegos de Llaves y Manuales</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="cm in PROTOCOLO_MARCHA_BLANCA_Y_LLAVES" :key="cm.codigo">
                  <td><code>{{ cm.codigo }}</code></td>
                  <td><strong>{{ cm.sistema_recinto }}</strong></td>
                  <td>{{ cm.actividad_traspaso }}</td>
                  <td class="muted">{{ cm.receptor_operacion }}</td>
                  <td><strong>{{ cm.juego_llaves_manual }}</strong></td>
                  <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ cm.estado }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <!-- FASE 31 BLOQUE 1: PLAN DE ASEGURAMIENTO DE CALIDAD (PAC) Y CERTIFICADOS DE LABORATORIO (ENCARGADO DE CALIDAD.doc) -->
        <PageCard
          title="Plan de Aseguramiento de Calidad (`PAC`) y Certificados de Laboratorio (`ENCARGADO DE CALIDAD.doc`)"
          description="Control de densidades de compactación Proctor ≥95% DMCS, rotura de probetas de hormigón G25/G30/HCV y protocolos topográficos exigidos por el ITO"
        >
          <template #actions>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printQualityProtocolsPacReport">
                Dossier Calidad PAC / Ensayos (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportQualityProtocolsPacCsv">
                Exportar Protocolos PAC (CSV)
              </button>
            </div>
          </template>
          <div class="tbl-wrap">
            <table class="tbl" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Código PAC</th>
                  <th>Protocolo / Ensayo de Laboratorio</th>
                  <th>Norma / Especificación Técnica</th>
                  <th>Resultado Certificado</th>
                  <th>Responsable</th>
                  <th>Estado ITO</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in PROTOCOLOS_CALIDAD_LABORATORIO_PAC" :key="p.codigo">
                  <td><code>{{ p.codigo }}</code></td>
                  <td><strong>{{ p.protocolo }}</strong></td>
                  <td class="muted">{{ p.norma }}</td>
                  <td><strong>{{ p.resultado_ensayo }}</strong></td>
                  <td>{{ p.responsable }}</td>
                  <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ p.estado }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <!-- FASE 35 BLOQUE 3: MATRIZ DE PERMISOS VIALIDAD MOP / SERVIU, BNUP E INTERFERENCIAS DE SERVICIOS -->
        <PageCard
          title="Permisos de Vialidad (`MOP / SERVIU`), Ocupación de BNUP e Interferencias de Servicios Públicos"
          description="Seguimiento de autorizaciones de faja vial, rotura de veredas y empalmes definitivos eléctricos/sanitarios"
        >
          <template #actions>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printInterferencesPermitsReport">
                Acta Permisos Vialidad / Servicios (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportInterferencesPermitsCsv">
                Exportar Permisos (CSV)
              </button>
            </div>
          </template>
          <div class="tbl-wrap">
            <table class="tbl" style="font-size:12.5px">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Organismo / Servicio Público</th>
                  <th>Permiso / Interferencia de Red</th>
                  <th>Estado</th>
                  <th>Impacto en Obra</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="it in INTERFERENCIAS_PERMISOS_VIALIDAD" :key="it.codigo">
                  <td><code>{{ it.codigo }}</code></td>
                  <td><strong>{{ it.organismo_servicio }}</strong></td>
                  <td>{{ it.tramite_interferencia }}</td>
                  <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ it.estado_actual }}</span></td>
                  <td class="muted">{{ it.impacto_plazo }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <!-- FASE 5 (HOJA 'FECHAS' DE 260911_Avance Fisico Ruta Critica Aramco Angol.xlsx): HITOS REGULATORIOS SEC (TE1 / TC4 / HERMETICIDAD) -->
        <PageCard
          v-if="data.hitos_regulatorios_sec_fechas?.length"
          title="Hitos Regulatorios SEC, Hermeticidad y Puesta en Marcha (`Hoja FECHAS — TE1 / TC4`)"
          description="Control de certificaciones eléctricas (TE1), combustibles (TC4/TC6), pruebas de hermeticidad de estanques y recepción ITO"
        >
          <template #actions>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printSecMilestonesDossier">
                Ver Acta SEC (`TE1 / TC4`) (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportSecMilestonesCsv">
                Exportar Hoja `FECHAS` (CSV)
              </button>
            </div>
          </template>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Hito Regulatorio / Puesta en Marcha</th>
                  <th>Organismo / Entidad</th>
                  <th>Fecha Programada</th>
                  <th>Fecha Real / Control</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="h in data.hitos_regulatorios_sec_fechas" :key="h.codigo">
                  <td><code>{{ h.codigo }}</code></td>
                  <td><strong>{{ h.hito }}</strong></td>
                  <td class="muted">{{ h.entidad }}</td>
                  <td>{{ date(h.fecha_programada) }}</td>
                  <td><strong>{{ h.fecha_real }}</strong></td>
                  <td>
                    <span
                      class="badge"
                      :style="h.estado.includes('Aprobado') || h.estado.includes('OK')
                        ? 'background:#dcfce7;color:#15803d;font-weight:700'
                        : 'background:#fef3c7;color:#b45309;font-weight:700'"
                    >
                      {{ h.estado }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>

        <PageCard
          title="Programa por actividad"
          :description="`Avance ponderado: ${pct(data.weighted?.actual ?? data.weighted?.real)} real frente a ${pct(data.weighted?.programado)} programado`"
        >
          <template #actions>
            <label
              v-if="data.late_count"
              style="display:inline-flex;align-items:center;gap:6px;font-size:0.82rem;cursor:pointer"
            >
              <input v-model="onlyLate" type="checkbox" />
              <span>Solo atrasadas ({{ data.late_count }})</span>
            </label>
          </template>

          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Actividad</th>
                  <th class="text-right">Peso</th>
                  <th>Programado</th>
                  <th>Real</th>
                  <th>Estado</th>
                  <th>Razón o acción</th>
                  <th v-if="data.editable" class="text-right"></th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="r in filteredActivities"
                  :key="r.obj.id"
                  :style="r.group ? 'background:#f8fafc;font-weight:700' : r.late ? 'background:#fff5f5' : ''"
                >
                  <td :style="{ paddingLeft: (r.depth * 16 + 12) + 'px' }">
                    <strong v-if="r.group">{{ r.obj.descripcion }}</strong>
                    <span v-else>{{ r.obj.descripcion }}</span>
                  </td>
                  <td class="text-right">
                    <span v-if="!r.group && r.obj.peso != null">{{ pct(r.obj.peso, 1) }}</span>
                    <span v-else class="muted">—</span>
                  </td>
                  <td style="min-width:130px">
                    <div v-if="r.programado != null" style="display:flex;align-items:center;gap:8px">
                      <div class="progress-track" style="flex:1;height:6px">
                        <div class="progress-fill" style="background:#64748b" :style="{ width: `${Math.min(100, r.programado)}%` }"></div>
                      </div>
                      <span style="font-size:0.76rem;min-width:42px;text-align:right">{{ num(r.programado, 1) }} %</span>
                    </div>
                    <span v-else class="muted">—</span>
                  </td>
                  <td style="min-width:130px">
                    <div v-if="r.real != null" style="display:flex;align-items:center;gap:8px">
                      <div class="progress-track" style="flex:1;height:6px">
                        <div
                          class="progress-fill"
                          :class="r.late ? 'is-bad' : 'is-ok'"
                          :style="{ width: `${Math.min(100, r.real)}%` }"
                        ></div>
                      </div>
                      <span style="font-size:0.76rem;font-weight:700;min-width:42px;text-align:right">{{ num(r.real, 1) }} %</span>
                    </div>
                    <span v-else class="muted">—</span>
                  </td>
                  <td>
                    <span
                      v-if="r.obj.status"
                      class="badge"
                      :style="r.obj.status === 'atraso' ? 'background:#fee2e2;color:#b91c1c' : r.obj.status === 'adelanto' || r.obj.status === 'ok' ? 'background:#dcfce7;color:#15803d' : ''"
                    >
                      {{ r.obj.status === 'ok' ? 'Al día' : r.obj.status }}
                    </span>
                    <span v-else class="muted">—</span>
                  </td>
                  <td class="muted" style="font-size:0.8rem">{{ r.obj.razon_accion || '—' }}</td>
                  <td v-if="data.editable" class="text-right">
                    <RouterLink
                      v-if="!r.group"
                      :to="obraPath(route.params.obraId, 'actividad') + '/' + r.obj.id"
                      class="btn btn-ghost btn-sm"
                    >
                      Editar
                    </RouterLink>
                  </td>
                </tr>
                <tr v-if="!filteredActivities.length">
                  <td :colspan="data.editable ? 7 : 6" class="muted" style="text-align:center;padding:20px">
                    No hay actividades para mostrar con este filtro.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>
      </template>

      <!-- VISTA: CURVA S -->
      <template v-for="c in data.curves" :key="c.key">
        <div v-if="active === c.key" class="stack">
          <details
            v-if="data.editable"
            class="create-drawer"
            :open="editor.curva === c.key || undefined"
            @toggle="e => { if (e.target.open && editor.curva !== c.key) newPoint(c); }"
          >
            <summary class="create-drawer__trigger">
              Registrar o actualizar punto de avance semanal ({{ c.name }})
            </summary>
            <form class="form-grid" style="margin-top:8px" @submit.prevent="save">
              <div
                v-for="[key, label] in [
                  ['semana', 'Semana'],
                  ['fecha', 'Fecha'],
                  ['programado', 'Programado (%)'],
                  ['real', 'Real (%)'],
                  ['reprogramado', 'Reprogramado (%)'],
                ]"
                :key="key"
                class="field"
              >
                <label :for="key">{{ label }}</label>
                <input
                  :id="key"
                  v-model="editor[key]"
                  :type="key === 'fecha' ? 'date' : 'number'"
                  :step="key === 'semana' ? '1' : 'any'"
                  :required="key === 'semana' || key === 'fecha'"
                />
              </div>
              <div class="form-actions">
                <button class="btn btn-primary" :disabled="saving">Guardar avance</button>
              </div>
            </form>
          </details>

          <details v-if="data.editable" class="create-drawer create-drawer--inline">
            <summary class="create-drawer__trigger">
              Importar tabla semanal completa de Curva S desde Excel / MS Project ({{ c.name }})
            </summary>
            <form class="stack-sm" style="margin-top:8px" @submit.prevent="submitBatchCurvePoints(c)">
              <p class="muted" style="margin:0;font-size:12px">
                Pega las filas desde la hoja <code>GRAF. SEMANAL</code> o <code>Curva S Gral Aprobada</code> con el formato:
                <code>Semana; Fecha (YYYY-MM-DD); Programado (%); Real (%); Reprogramado (%)</code>.
              </p>
              <textarea
                v-model="batchCurveText"
                rows="4"
                placeholder="1; 2026-01-05; 2.5; 2.8; &#10;2; 2026-01-12; 6.0; 5.9; "
                style="font-family:var(--mono);font-size:12px;padding:8px"
              />
              <div>
                <button type="submit" class="btn btn-sm" :disabled="saving">
                  {{ saving ? 'Importando puntos…' : 'Importar puntos de Curva S' }}
                </button>
              </div>
            </form>
          </details>

          <div class="stat-grid cols-4">
            <StatTile label="Real" :value="pct(c.state?.real)" focal />
            <StatTile label="Programado" :value="pct(c.state?.programado)" />
            <StatTile label="Desvío" :value="c.delay" :tone="c.tone" />
            <StatTile label="SPI" :value="c.spi" :tone="c.tone" />
          </div>

          <PageCard :title="c.title" :description="c.description">
            <DataChart :data="c.chart" :height="340" />
            <p v-if="c.state" class="muted" style="margin-top:10px;font-size:0.8rem">
              Corte en la semana {{ c.state.semana }}, {{ date(c.state.fecha) }} · {{ c.delay }} frente al programa
            </p>
          </PageCard>

          <PageCard title="Avance semanal acumulado">
            <template #actions>
              <button
                v-if="c.points?.length"
                type="button"
                class="btn btn-ghost btn-sm"
                @click="exportCurveWeeklyPointsCsv(c)"
              >
                Exportar Serie Semanal de esta Curva S (CSV)
              </button>
            </template>
            <div class="tbl-wrap">
              <table class="tbl">
                <thead>
                  <tr>
                    <th>Semana</th>
                    <th>Fecha</th>
                    <th class="text-right">Programado</th>
                    <th class="text-right">Real</th>
                    <th class="text-right">Variación</th>
                    <th v-if="data.editable" class="text-right"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="p in c.points" :key="p.id">
                    <td><strong>S{{ p.semana }}</strong></td>
                    <td>{{ date(p.fecha) }}</td>
                    <td class="text-right">{{ pct(p.programado) }}</td>
                    <td class="text-right"><strong>{{ pct(p.real) }}</strong></td>
                    <td class="text-right">{{ p.variation }}</td>
                    <td v-if="data.editable" class="text-right">
                      <button class="btn btn-ghost btn-sm" @click="editPoint(c, p)">Editar</button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </PageCard>
        </div>
      </template>
    </template>
  </div>
</template>
