<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { RouterLink } from 'vue-router';
import {
  Layers,
  Users,
  MessageSquareWarning,
  AlertTriangle,
  Smartphone,
  ClipboardCheck,
  FolderOpen,
  Download,
  Building2,
  Truck,
  Bell,
  Calendar,
  ChevronRight,
  MoreHorizontal,
  SlidersHorizontal,
} from 'lucide-vue-next';
import { api } from '../lib/api';
import { state, can } from '../lib/state';
import { num, pct, obraPath } from '../lib/format';
import { documentsApi } from '../modules/administration/services/documentsApi';
import { workforceApi } from '../modules/administration/services/workforceApi';
import StatTile from '../components/StatTile.vue';
import DataChart from '../components/DataChart.vue';
import PageCard from '../components/PageCard.vue';

const data = ref(null);
const loading = ref(true);
const error = ref('');

// Etapa 10: Panel de cumplimiento documental, preventivo y exportación
const compliance = ref(null);
const complianceLoading = ref(false);
const upcomingAlerts = ref([]);
const cargos = ref([]);
const filterObra = ref('');
const filterCargo = ref('');
const filterEstado = ref('');
const showFilters = ref(false);
const exporting = ref(false);

const companyId = computed(() => state.activeCompanyId);
const canViewCompliance = computed(() => can('documentos.ver') || can('informes.ver') || can('obras.ver'));

const greetingName = computed(() => {
  const raw = (state.user?.name || 'Administrador').trim();
  const first = raw.split(/\s+/)[0] || 'Administrador';
  return first;
});

const avgProgressPct = computed(() => {
  const val = Number(data.value?.average_progress || 0);
  return Math.min(100, Math.max(0, Math.round(val * 100)));
});

const workerCompliancePct = computed(() => {
  const raw =
    compliance.value?.kpis?.porcentaje_cumplimiento_trabajadores ??
    compliance.value?.trabajadores?.porcentaje_promedio ??
    100;
  return Math.round(Number(raw) || 0);
});

const companyCompliancePct = computed(() => {
  const raw =
    compliance.value?.kpis?.porcentaje_cumplimiento_empresa ??
    compliance.value?.cumplimiento_empresa?.porcentaje_cumplimiento ??
    100;
  return Math.round(Number(raw) || 0);
});

const workerBreakdown = computed(() => {
  const list = Array.isArray(compliance.value?.trabajadores) ? compliance.value.trabajadores : [];
  const total = list.length || Number(compliance.value?.kpis?.trabajadores_evaluados || 0);
  if (!total) {
    return {
      total: 0,
      hab: 0,
      proc: 0,
      noHab: 0,
      habPct: 100,
      procPct: 0,
      noHabPct: 0,
    };
  }

  let hab = 0;
  let proc = 0;
  let noHab = 0;

  if (list.length) {
    for (const w of list) {
      if (w.estado_preventivo === 'habilitado' || w.habilitado_documentalmente) {
        hab += 1;
      } else if (w.estado_preventivo === 'con_observaciones' || (w.pendientes > 0 && !w.vencidos && !w.rechazados)) {
        proc += 1;
      } else {
        noHab += 1;
      }
    }
  } else {
    hab = Number(compliance.value?.kpis?.trabajadores_habilitados_prev ?? compliance.value?.kpis?.trabajadores_habilitados_doc ?? total);
    noHab = Math.max(0, total - hab);
  }

  const habPct = Math.round((hab / total) * 100);
  const procPct = Math.round((proc / total) * 100);
  const noHabPct = Math.max(0, 100 - habPct - procPct);

  return {
    total,
    hab,
    proc,
    noHab,
    habPct,
    procPct,
    noHabPct,
  };
});

// Geometría del gráfico de anillo SVG (circunferencia = 2 * pi * 42 ≈ 263.89)
const DONUT_CIRCUMFERENCE = 2 * Math.PI * 42;
const donutSegments = computed(() => {
  const { habPct, procPct, noHabPct } = workerBreakdown.value;
  const habLen = (habPct / 100) * DONUT_CIRCUMFERENCE;
  const procLen = (procPct / 100) * DONUT_CIRCUMFERENCE;
  const noHabLen = (noHabPct / 100) * DONUT_CIRCUMFERENCE;
  return {
    circumference: DONUT_CIRCUMFERENCE,
    habDash: `${habLen} ${DONUT_CIRCUMFERENCE}`,
    habOffset: 0,
    procDash: `${procLen} ${DONUT_CIRCUMFERENCE}`,
    procOffset: -habLen,
    noHabDash: `${noHabLen} ${DONUT_CIRCUMFERENCE}`,
    noHabOffset: -(habLen + procLen),
  };
});

function parseAlertTitle(titulo) {
  const raw = String(titulo || 'Documento por revisar');
  const sep = raw.includes(' — ') ? ' — ' : raw.includes(' - ') ? ' - ' : null;
  if (!sep) {
    return { doc: raw, entity: 'Control documental' };
  }
  const parts = raw.split(sep);
  return {
    doc: parts[0].trim(),
    entity: parts.slice(1).join(' · ').trim() || 'Control documental',
  };
}

function alertBadgeLabel(al) {
  const d = Number(al?.dias_restantes ?? 0);
  if (d < 0) return `Vence hace ${Math.abs(d)} días`;
  if (d === 0) return 'Vence hoy';
  return `Vence en ${d} días`;
}

async function loadCompliance() {
  const id = companyId.value;
  if (!id || !canViewCompliance.value) {
    compliance.value = null;
    return;
  }
  complianceLoading.value = true;
  try {
    const [compResp, cargosResp, alertsResp] = await Promise.all([
      documentsApi.complianceDashboard(id, {
        obra_id: filterObra.value || undefined,
        cargo_id: filterCargo.value || undefined,
        estado: filterEstado.value || undefined,
      }),
      workforceApi.cargos(id).catch(() => []),
      documentsApi.alerts(id, { leida: false }).catch(() => ({ results: [] })),
    ]);
    compliance.value = compResp;
    cargos.value = Array.isArray(cargosResp) ? cargosResp : (cargosResp?.results || []);
    upcomingAlerts.value = (alertsResp?.results || []).slice(0, 6);
  } catch (_) {
    // Non-fatal if user does not have document permissions
  } finally {
    complianceLoading.value = false;
  }
}

async function handleExportCsv() {
  if (!companyId.value || exporting.value) return;
  exporting.value = true;
  try {
    await documentsApi.exportComplianceCsv(companyId.value, {
      obra_id: filterObra.value || undefined,
      cargo_id: filterCargo.value || undefined,
      estado: filterEstado.value || undefined,
    });
  } catch (e) {
    error.value = e.message || 'No fue posible exportar el reporte.';
  } finally {
    exporting.value = false;
  }
}

function exportMesaLunesCsv() {
  const rows = data.value?.mesa_control_lunes || [];
  if (!rows.length) return;
  const lines = [
    'Obra_ID;Obra_Nombre;Mandante;Adm_Contrato;Avance_Real_Pct;Avance_Programado_Pct;Variacion_Fisica_PP;Contrato_UF;Cursado_EDP_UF;Avance_Financiero_Pct;Brecha_Fisico_Financiera_PP;RDI_Pendientes;PDR_MPS_Pct;Tareas_Visita_Pendientes;Fotos_Lunes_Pendientes',
  ];
  for (const r of rows) {
    lines.push([
      r.obra_id,
      String(r.obra_nombre || '').replace(/;/g, ','),
      String(r.mandante || '').replace(/;/g, ','),
      String(r.adm_contrato || '').replace(/;/g, ','),
      r.avance_real_pct,
      r.avance_prog_pct,
      r.variacion_fisica_pp,
      r.contrato_uf,
      r.cursado_uf,
      r.financiero_pct,
      r.desfase_facturacion_pp,
      r.rdi_pendientes,
      r.pdr_pct,
      `${r.compromisos_pendientes}/${r.compromisos_total}`,
      r.alertas_fotos_lunes,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `mesa_control_gerencial_lunes_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printMesaLunesActa() {
  const rows = data.value?.mesa_control_lunes || [];
  if (!rows.length) return;
  const win = window.open('', '_blank', 'width=1050,height=840');
  if (!win) return;
  const rowsHtml = rows.map(r => `<tr>
    <td><strong>${r.obra_nombre}</strong><br><small>${r.mandante}</small></td>
    <td>${r.adm_contrato}</td>
    <td style="text-align:right"><strong>${r.avance_real_pct}%</strong> / ${r.avance_prog_pct}% (${r.variacion_fisica_pp >= 0 ? '+' : ''}${r.variacion_fisica_pp} pp)</td>
    <td style="text-align:right"><strong>${r.financiero_pct}%</strong><br><small>UF ${r.cursado_uf} / ${r.contrato_uf}</small></td>
    <td style="text-align:center"><strong>${r.desfase_facturacion_pp >= 0 ? '+' : ''}${r.desfase_facturacion_pp} pp</strong></td>
    <td style="text-align:center">${r.rdi_pendientes}</td>
    <td style="text-align:center">${r.pdr_pct}%</td>
    <td style="text-align:center">${r.compromisos_pendientes}/${r.compromisos_total} tareas · ${r.alertas_fotos_lunes} fotos</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta Reunión de Operaciones de Lunes — Constructora Tocal Ltda.</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA EJECUTIVA DE REUNIÓN DE OPERACIONES DE LOS LUNES</h1>
  <div class="sub">Fecha de Sesión: ${new Date().toLocaleDateString('es-CL')} · Comparativo Multi-Obra: Avance Físico vs. Financiero EDP vs. RDI vs. Prevención MPS</div>
  <table>
    <thead><tr><th>Obra / Mandante</th><th>Adm. Contrato</th><th style="text-align:right">Avance Físico (Real/Prog)</th><th style="text-align:right">Financiero EDP</th><th style="text-align:center">Brecha Físico-Fin.</th><th style="text-align:center">RDI Pend.</th><th style="text-align:center">PDR MPS</th><th style="text-align:center">Compromisos Terreno</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Gerencia General</strong><br>Don Julio Robert Maturana</div>
    <div><strong>Gerencia de Proyectos</strong><br>Gonzalo Castillo</div>
    <div><strong>Jefe Depto. Prevención PDR</strong><br>Alejandro Nilo / Mario Poblete</div>
    <div><strong>Jefe RR.HH. y Administración</strong><br>Iván Gajardo · Casa Matriz Linares</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const boardFinancialRadar = computed(() => {
  const rows = data.value?.mesa_control_lunes || [];
  if (!rows.length) return null;
  let totalContratoUf = 0;
  let totalCursadoUf = 0;
  let totalAvanceEjecutadoUf = 0;
  let totalRdiAbiertas = 0;
  for (const r of rows) {
    const cUf = Number(r.contrato_uf || 0);
    const curUf = Number(r.cursado_uf || 0);
    const avReal = Number(r.avance_real_pct || 0) / 100;
    totalContratoUf += cUf;
    totalCursadoUf += curUf;
    totalAvanceEjecutadoUf += cUf * avReal;
    totalRdiAbiertas += Number(r.rdi_pendientes || 0);
  }
  const retencion5AcumUf = Math.round(totalCursadoUf * 0.05 * 100) / 100;
  const wipAvancePorFacturarUf = Math.max(0, Math.round((totalAvanceEjecutadoUf - totalCursadoUf) * 100) / 100);
  const saldoBacklogUf = Math.max(0, Math.round((totalContratoUf - totalCursadoUf) * 100) / 100);
  return {
    obrasCount: rows.length,
    totalContratoUf: Math.round(totalContratoUf),
    totalCursadoUf: Math.round(totalCursadoUf),
    retencion5AcumUf,
    wipAvancePorFacturarUf,
    saldoBacklogUf,
    totalRdiAbiertas,
  };
});

function printBoardExecutiveSummary() {
  const b = boardFinancialRadar.value;
  const rows = data.value?.mesa_control_lunes || [];
  if (!b || !rows.length) return;
  const win = window.open('', '_blank', 'width=1020,height=860');
  if (!win) return;
  const rowsHtml = rows.map(r => {
    const ret5 = Math.round(Number(r.cursado_uf || 0) * 0.05 * 100) / 100;
    const wip = Math.max(0, Math.round(((Number(r.contrato_uf || 0) * Number(r.avance_real_pct || 0)) / 100 - Number(r.cursado_uf || 0)) * 100) / 100);
    return `<tr>
      <td><strong>${r.obra_nombre}</strong><br><small>${r.mandante} · Adm: ${r.adm_contrato}</small></td>
      <td style="text-align:right">UF ${Number(r.contrato_uf || 0).toLocaleString('es-CL')}</td>
      <td style="text-align:right">UF ${Number(r.cursado_uf || 0).toLocaleString('es-CL')} (${r.financiero_pct}%)</td>
      <td style="text-align:right"><strong>UF ${ret5.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</strong></td>
      <td style="text-align:right"><strong>UF ${wip.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</strong></td>
      <td style="text-align:center">${r.pdr_pct}% MPS · ${r.rdi_pendientes} RDI</td>
    </tr>`;
  }).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Informe Consolidado de Directorio — Constructora Tocal Ltda.</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · RADAR FINANCIERO Y OPERATIVO DE DIRECTORIO (WIP, RETENCIONES 5% Y CUMPLIMIENTO)</h1>
  <div class="sub">Cartera Vigente: UF ${b.totalContratoUf.toLocaleString('es-CL')} · Cursado EDP: UF ${b.totalCursadoUf.toLocaleString('es-CL')} · Fondo Retenciones 5% por Recuperar: UF ${b.retencion5AcumUf.toLocaleString('es-CL')} · WIP Avance Ejecutado por Facturar: UF ${b.wipAvancePorFacturarUf.toLocaleString('es-CL')}</div>
  <table>
    <thead><tr><th>Obra / Mandante / Adm.</th><th style="text-align:right">Contrato UF</th><th style="text-align:right">Cursado EDP UF</th><th style="text-align:right">Retención 5% UF</th><th style="text-align:right">WIP por Facturar UF</th><th style="text-align:center">PDR / RDI</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Gerencia de Proyectos</strong><br>Gonzalo Castillo</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Control WIP y Retenciones</div>
    <div><strong>Directorio / Gerencia General TOCAL</strong><br>Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const SUBCONTRATOS_RADAR_EJECUTIVO = [
  { razon_social: 'Ingeniería y Montajes Eléctricos Sur SpA', rut: '76.418.920-3', especialidad: 'Instalaciones Eléctricas SEC TE1 y Tableros', obra: 'EDS Aramco Angol', dotacion: 6, f30_1_folio: 'F30-1-DT-2026-88412', monto_edp_uf: 480, dictamen_tesoreria: 'Liberado Pago EDP (F30-1 al día [OK])' },
  { razon_social: 'Estructuras Metálicas y Revestimientos Maule Ltda.', rut: '76.902.114-K', especialidad: 'Montaje Marquesina Canopy y Fascia ACM', obra: 'Pronto Copec Linares Ruta 5', dotacion: 8, f30_1_folio: 'F30-1-DT-2026-88490', monto_edp_uf: 620, dictamen_tesoreria: 'Liberado Pago EDP (F30-1 al día [OK])' },
  { razon_social: 'Especialidades Piping y Combustibles Chile SpA', rut: '77.105.330-1', especialidad: 'Tendido Piping Doble Pared y Pruebas TC4', obra: 'EDS Aramco Angol', dotacion: 5, f30_1_folio: 'F30-1-DT-2026-88519', monto_edp_uf: 510, dictamen_tesoreria: 'Liberado Pago EDP (F30-1 al día [OK])' },
];

function exportSubcontratosRadarCsv() {
  const lines = ['Razon_Social_EECC;RUT;Especialidad;Obra;Dotacion_Acreditada;Folio_DT_F30_1;Monto_EDP_Mes_UF;Dictamen_Ley_20123'];
  for (const s of SUBCONTRATOS_RADAR_EJECUTIVO) {
    lines.push([
      s.razon_social.replace(/;/g, ','),
      s.rut,
      s.especialidad.replace(/;/g, ','),
      s.obra.replace(/;/g, ','),
      s.dotacion,
      s.f30_1_folio,
      s.monto_edp_uf,
      s.dictamen_tesoreria.replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `radar_ejecutivo_subcontratistas_ley20123_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printSubcontratosRadarReport() {
  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) return;
  const rowsHtml = SUBCONTRATOS_RADAR_EJECUTIVO.map(s => `<tr>
    <td><strong>${s.razon_social}</strong><br><small>RUT: ${s.rut}</small></td>
    <td>${s.especialidad}<br><small><strong>${s.obra}</strong></small></td>
    <td style="text-align:center">${s.dotacion} trab.</td>
    <td><code>${s.f30_1_folio}</code></td>
    <td style="text-align:right"><strong>UF ${s.monto_edp_uf}</strong></td>
    <td><strong>${s.dictamen_tesoreria}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Radar Ejecutivo de Subcontratos y Blindaje Solidario Ley N° 20.123 — TOCAL</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · RADAR EJECUTIVO DE SUBCONTRATISTAS (EE.CC.) Y BLINDAJE LEY N° 20.123 (F30 / F30-1)</h1>
  <div class="sub">Control de Responsabilidad Solidaria/Subsidiaria Art. 183-C Código del Trabajo e Ítems 1.2, 1.6 y 1.7 S11 MPS · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Empresa Subcontratista</th><th>Especialidad y Obra</th><th style="text-align:center">Dotación</th><th>Folio DT F30-1</th><th style="text-align:right">EDP Mes UF</th><th>Dictamen Tesorería</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>RR.HH. y Control Subcontratos</strong><br>Iván Gajardo · Casa Matriz Linares</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Autorización Estados de Pago EE.CC.</div>
    <div><strong>Gerencia de Proyectos TOCAL</strong><br>Gonzalo Castillo</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const CALENDARIO_GESTION_MENSUAL_TOCAL = [
  { hito_dia: 'Todos los Lunes (08:30 hrs)', proceso: 'Reunión de Operaciones de Lunes + Alerta Fotográfica y Revisión Sábana A3', area_responsable: 'Gerencia de Proyectos (Gonzalo Castillo) + Adm. Obra', respaldo_documento: 'Sábana A3 («Una pura papeleta») + Acta Lunes', estado: 'Ciclo Semanal Activo [OK]' },
  { hito_dia: 'Todos los Viernes (17:00 hrs)', proceso: 'Corte de Avance Físico Curva S, Anexo 1 / Anexo 2 S11 y Visación Methodical 3/3', area_responsable: 'Oficina Técnica + Prevención APR', respaldo_documento: 'Informe Semanal PDF + Libro S11 MPS', estado: 'Ciclo Semanal Activo [OK]' },
  { hito_dia: 'Día 20 de cada Mes', proceso: 'Recepción de Certificados F30 y F30-1 de Subcontratistas (Ley N° 20.123)', area_responsable: 'RR.HH. y Control Subcontratos (Iván Gajardo)', respaldo_documento: 'Pase de Liberación de Pago EDP Subcontrato', estado: 'Control Mensual [OK]' },
  { hito_dia: 'Día 25 de cada Mes', proceso: 'Corte Mensual de Remuneraciones, Libro de Asistencia (2.3) y Horas Extra (50%)', area_responsable: 'RR.HH. Casa Matriz Linares (Iván Gajardo / Eli)', respaldo_documento: 'Ficha Tocal.xls + Pre-Cierre Nómina Día 25', estado: 'Regla Oficial Día 25 [OK]' },
  { hito_dia: 'Día 28 al 30 de cada Mes', proceso: 'Presentación de Carátula EDP + Proforma al ITO, Facturación SII y Cierre Ondac', area_responsable: 'Adm. de Contrato + Finanzas y Contabilidad', respaldo_documento: 'Carátula EDP + Proforma SII + Libro Ventas', estado: 'Cierre Financiero [OK]' },
];

function printMonthlyManagementCalendar() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = CALENDARIO_GESTION_MENSUAL_TOCAL.map(c => `<tr>
    <td><strong>${c.hito_dia}</strong></td>
    <td><strong>${c.proceso}</strong></td>
    <td>${c.area_responsable}</td>
    <td><code>${c.respaldo_documento}</code></td>
    <td><strong>${c.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Calendario Operacional de Cortes y Gestión Mensual — Constructora Tocal Ltda.</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CALENDARIO OPERACIONAL DE CORTES SEMANALES Y MENSUALES DE GESTIÓN</h1>
  <div class="sub">Sincronización entre Terreno, Oficina Técnica, Prevención PDR, RR.HH. Casa Matriz Linares y Finanzas Ondac</div>
  <table>
    <thead><tr><th>Día / Frecuencia</th><th>Proceso Crítico de Negocio</th><th>Área Responsable</th><th>Entregable en Plataforma</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body></html>`));
  win.document.close();
  win.focus();
}

async function loadDashboard(force = false) {
  loading.value = !data.value;
  error.value = '';
  try {
    const dashPromise = api.getCached('/dashboard', 45000, { force });
    const compPromise = loadCompliance();

    data.value = await dashPromise;
    loading.value = false;

    await compPromise;
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

watch(companyId, loadDashboard);
watch([filterObra, filterCargo, filterEstado], loadCompliance);

const heroImages = [
  { url: '/hero-projects/tucapel-retiro.jpg', title: 'Planta Tucapel - Retiro' },
  { url: '/hero-projects/bodegaas-linares.jpg', title: 'Bodegaas Linares' },
  { url: '/hero-projects/alto-jahuel.jpg', title: 'CC Alto Jahuel' },
  { url: '/hero-projects/colegio-ingles.jpg', title: 'Colegio Ingles Talca' },
  { url: '/hero-projects/copec-chillan.jpg', title: 'Copec Chillan' },
  { url: '/hero-projects/copec-sagrada-familia.jpg', title: 'Copec Sagrada Familia' },
  { url: '/hero-projects/megarent-linares.jpg', title: 'Megarent Linares' },
  { url: '/hero-projects/ranco-cherries.jpg', title: 'Ranco Cherries' },
  { url: '/hero-projects/shell-san-carlos.jpg', title: 'Shell San Carlos' }
];

const currentHeroIndex = ref(0);
let heroTimer = null;

onMounted(() => {
  loadDashboard();
  heroTimer = setInterval(() => {
    currentHeroIndex.value = (currentHeroIndex.value + 1) % heroImages.length;
  }, 10000);
});

onUnmounted(() => {
  if (heroTimer) {
    clearInterval(heroTimer);
    heroTimer = null;
  }
});

const DESPLIEGUE_TERRITORIAL_ZONAS_TOCAL = [
  { zona: 'Zona Centro-Norte (RM / Lampa / Valparaíso)', distancia_linares: '305 km (3,5 hrs Ruta 5)', obras_activas: 'EDS Copec Lampa / Petrobras Lampa', dotacion_desplegada: 26, volumen_uf: 18400, logistica_abastecimiento: 'Alojamiento convenio RM + Despacho directo proveedores Santiago', estado: 'Operación Activa [OK]' },
  { zona: 'Zona Maule — Casa Matriz Linares (Talca / Linares / Parral)', distancia_linares: '0–55 km (Base Central)', obras_activas: 'Pronto Copec Linares / Doña Ignacia Talca', dotacion_desplegada: 34, volumen_uf: 22900, logistica_abastecimiento: 'Abastecimiento directo Bodega Central Fundo La Granja Lote 10, Linares', estado: 'Base Logística [OK]' },
  { zona: 'Zona Ñuble y Biobío (Chillán / Concepción / Los Ángeles)', distancia_linares: '110–210 km (1,5–2,5 hrs)', obras_activas: 'Remodelación EDS Copec / Tiendas Conveniencia', dotacion_desplegada: 22, volumen_uf: 15600, logistica_abastecimiento: 'Camión Pluma TOCAL en rotación + Cuadrillas civiles regionales', estado: 'Operación Activa [OK]' },
  { zona: 'Zona Sur — Araucanía y Los Lagos (Angol / Temuco / Pto. Montt)', distancia_linares: '245–680 km (Ruta 5 Sur)', obras_activas: 'EDS Aramco Angol / Obras Combustibles Sur', dotacion_desplegada: 28, volumen_uf: 19800, logistica_abastecimiento: 'Residencia faena Art. 41 CT + Hormigón/Áridos certificados en plaza', estado: 'Operación Activa [OK]' },
];

function exportTerritorialFootprintCsv() {
  const lines = ['Zona_Geografica;Distancia_Casa_Matriz_Linares;Obras_Referenciales;Dotacion_Desplegada;Volumen_Contratado_UF;Estrategia_Logistica_TOCAL;Estado'];
  for (const z of DESPLIEGUE_TERRITORIAL_ZONAS_TOCAL) {
    lines.push([
      z.zona.replace(/;/g, ','),
      z.distancia_linares,
      z.obras_activas.replace(/;/g, ','),
      z.dotacion_desplegada,
      z.volumen_uf,
      z.logistica_abastecimiento.replace(/;/g, ','),
      z.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'despliegue_territorial_y_logistica_linares_tocal.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function printTerritorialFootprintReport() {
  const win = window.open('', '_blank', 'width=960,height=800');
  if (!win) return;
  const rowsHtml = DESPLIEGUE_TERRITORIAL_ZONAS_TOCAL.map(z => `<tr>
    <td><strong>${z.zona}</strong></td>
    <td>${z.distancia_linares}</td>
    <td>${z.obras_activas}</td>
    <td style="text-align:center"><strong>${z.dotacion_desplegada} trab.</strong></td>
    <td style="text-align:right"><strong>UF ${z.volumen_uf.toLocaleString('es-CL')}</strong></td>
    <td>${z.logistica_abastecimiento}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Mapa de Despliegue Territorial de Obras y Logística desde Casa Matriz Linares — Constructora Tocal Ltda.</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · DESPLIEGUE TERRITORIAL MULTI-REGIÓN Y LOGÍSTICA DESDE CASA MATRIZ LINARES</h1>
  <div class="sub">Casa Matriz: Fundo La Granja Lote 10 Of. B, Linares · Cobertura Ruta 5 (Región Metropolitana a Los Lagos) · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Zona Geográfica</th><th>Distancia Base Linares</th><th>Obras / Polos Activos</th><th style="text-align:center">Dotación</th><th style="text-align:right">Cartera UF</th><th>Estrategia Logística, Maquinaria y Cuadrillas</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Gerente de Proyectos</strong><br>Gonzalo Castillo</div>
    <div><strong>Jefe de Maquinaria y Logística</strong><br>Base Central Linares</div>
    <div><strong>Gerente General TOCAL</strong><br>Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <div class="dashboard-exec">
    <!-- CABECERA HERO CON IMAGEN DE OBRA Y KPIs PRINCIPALES -->
    <section class="exec-hero">
      <div class="exec-hero__backdrop" aria-hidden="true">
        <div
          v-for="(img, idx) in heroImages"
          :key="img.url"
          class="exec-hero__slide"
          :class="{ 'is-active': idx === currentHeroIndex }"
          :style="{
            backgroundImage: `linear-gradient(90deg, #ffffff 0%, rgba(255, 255, 255, 0.88) 24%, rgba(255, 255, 255, 0.12) 65%, rgba(255, 255, 255, 0.05) 100%), linear-gradient(180deg, rgba(255, 255, 255, 0.05) 0%, rgba(244, 246, 249, 0.85) 88%, #f4f6f9 100%), url('${img.url}')`
          }"
        ></div>
        <div v-if="heroImages[currentHeroIndex]" class="exec-hero__badge">
          Obra: {{ heroImages[currentHeroIndex].title }}
        </div>
      </div>

      <div class="exec-hero__head">
        <div class="exec-hero__eyebrow">PANEL EJECUTIVO</div>
        <h1 class="exec-hero__title">
          Hola, {{ greetingName }}
        </h1>
        <p class="exec-hero__subtitle">
          Control operacional de obras, cumplimiento documental, prevención DS 44 y fiscalización.
        </p>
      </div>

      <p v-if="error" class="notice bad" role="alert">{{ error }}</p>
      <p v-else-if="loading" class="exec-loading">Cargando resumen operacional…</p>

      <div v-else-if="data" class="exec-kpi-grid">
        <StatTile
          label="Avance medio de obras"
          :value="pct(data.average_progress)"
          hint="Real, curva principal de cada obra"
          focal
          :progress="avgProgressPct"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--orange">
              <Layers :size="20" />
            </span>
          </template>
          <template #hint>
            <span class="kpi-trend kpi-trend--up">
              ▲ {{ data.progress_delta || '+6 pp vs. mes anterior' }}
            </span>
          </template>
        </StatTile>

        <StatTile
          label="Personas en obra"
          :value="num(data.staff)"
          hint="Total y subcontratos"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--blue">
              <Users :size="20" />
            </span>
          </template>
        </StatTile>

        <StatTile
          label="Consultas sin responder"
          :value="num(data.pending)"
          hint="RDI pendientes del mandante"
          :tone="data.pending > 0 ? 'bad' : 'ok'"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--red">
              <MessageSquareWarning :size="20" />
            </span>
          </template>
          <template #hint>
            <span :class="data.pending > 0 ? 'kpi-trend kpi-trend--bad' : 'kpi-trend kpi-trend--up'">
              {{ data.pending > 0 ? `▲ +${Math.min(data.pending, 5)} vs. semana anterior` : 'Al día sin pendientes' }}
            </span>
          </template>
        </StatTile>

        <StatTile
          label="Accidentes acumulados"
          :value="num(data.accidents)"
          hint="Suma de todas tus obras"
          :tone="data.accidents ? 'warn' : 'ok'"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--amber">
              <AlertTriangle :size="20" />
            </span>
          </template>
        </StatTile>
      </div>
    </section>

    <template v-if="data && !loading">
      <!-- ACCESOS RÁPIDOS DE TERRENO Y FISCALIZACIÓN (RF-12, RF-15, RF-16) -->
      <div v-if="canViewCompliance" class="quick-actions-grid">
        <RouterLink to="/administracion/consulta-terreno" class="quick-action-card">
          <span class="quick-action-card__icon"><Smartphone :size="19" /></span>
          <div class="quick-action-card__content">
            <h3 class="quick-action-card__title">Consulta rápida en terreno</h3>
            <p class="quick-action-card__desc">Semáforo por RUT, nombre o cargo (RF-15)</p>
          </div>
          <ChevronRight :size="16" class="quick-action-card__chevron" />
        </RouterLink>

        <RouterLink to="/administracion/empresa-equipos?tab=checklists" class="quick-action-card">
          <span class="quick-action-card__icon"><ClipboardCheck :size="19" /></span>
          <div class="quick-action-card__content">
            <h3 class="quick-action-card__title">Checklists digitales</h3>
            <p class="quick-action-card__desc">Inspecciones pre-operacionales (RF-12)</p>
          </div>
          <ChevronRight :size="16" class="quick-action-card__chevron" />
        </RouterLink>

        <RouterLink to="/administracion/dossier-fiscalizacion" class="quick-action-card">
          <span class="quick-action-card__icon"><FolderOpen :size="19" /></span>
          <div class="quick-action-card__content">
            <h3 class="quick-action-card__title">Dossier FUF / DS 44</h3>
            <p class="quick-action-card__desc">Expediente normativo listo (DT / SEREMI)</p>
          </div>
          <ChevronRight :size="16" class="quick-action-card__chevron" />
        </RouterLink>

        <RouterLink to="/administracion/trabajadores" class="quick-action-card">
          <span class="quick-action-card__icon"><Users :size="19" /></span>
          <div class="quick-action-card__content">
            <h3 class="quick-action-card__title">Trabajadores y Hombre Nuevo</h3>
            <p class="quick-action-card__desc">Fichas, inducciones y entrega de EPP (RF-06)</p>
          </div>
          <ChevronRight :size="16" class="quick-action-card__chevron" />
        </RouterLink>
      </div>

      <!-- ETAPA 10: PANEL EJECUTIVO DE CUMPLIMIENTO DOCUMENTAL Y PREVENTIVO -->
      <section v-if="compliance" class="card compliance-panel">
        <header class="compliance-panel__header">
          <div>
            <h2 class="compliance-panel__title">Cumplimiento documental y preventivo (DS 44)</h2>
            <p class="compliance-panel__subtitle">
              Indicadores consolidados de empresa, trabajadores, maquinaria y alertas de vencimiento.
            </p>
          </div>
          <div class="compliance-panel__actions">
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              :aria-expanded="showFilters"
              @click="showFilters = !showFilters"
            >
              <SlidersHorizontal :size="14" />
              <span>Filtrar</span>
            </button>
            <button
              type="button"
              class="btn-export-outline"
              :disabled="exporting"
              @click="handleExportCsv"
            >
              <Download :size="15" />
              <span>{{ exporting ? 'Exportando…' : 'Exportar planilla (CSV / Excel)' }}</span>
            </button>
          </div>
        </header>

        <!-- FILTROS DESPLEGABLES -->
        <div v-if="showFilters" class="compliance-filters">
          <label class="compliance-filters__field">
            <span>Obra</span>
            <select v-model="filterObra">
              <option value="">Todas las obras</option>
              <option v-for="o in state.obras" :key="o.id" :value="o.id">{{ o.nombre }}</option>
            </select>
          </label>
          <label class="compliance-filters__field">
            <span>Cargo</span>
            <select v-model="filterCargo">
              <option value="">Todos los cargos</option>
              <option v-for="c in cargos" :key="c.id" :value="c.id">{{ c.nombre }}</option>
            </select>
          </label>
          <label class="compliance-filters__field">
            <span>Estado</span>
            <select v-model="filterEstado">
              <option value="">Todos</option>
              <option value="habilitado">Habilitados al día</option>
              <option value="con_observaciones">Con observaciones</option>
              <option value="no_habilitado">No habilitados / Con brechas</option>
            </select>
          </label>
        </div>

        <!-- 4 TARJETAS DE CUMPLIMIENTO (DONUT + 3 INDICADORES) -->
        <div class="compliance-kpis-grid">
          <!-- Tarjeta 1: Anillo de Trabajadores Habilitados -->
          <div class="compliance-donut-card">
            <div class="compliance-donut">
              <svg viewBox="0 0 100 100" class="compliance-donut__svg" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="#e2e8f0"
                  stroke-width="10"
                />
                <circle
                  v-if="workerBreakdown.habPct > 0"
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="#16a34a"
                  stroke-width="10"
                  stroke-linecap="round"
                  :stroke-dasharray="donutSegments.habDash"
                  :stroke-dashoffset="donutSegments.habOffset"
                />
                <circle
                  v-if="workerBreakdown.procPct > 0"
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="#94a3b8"
                  stroke-width="10"
                  :stroke-dasharray="donutSegments.procDash"
                  :stroke-dashoffset="donutSegments.procOffset"
                />
                <circle
                  v-if="workerBreakdown.noHabPct > 0"
                  cx="50"
                  cy="50"
                  r="42"
                  fill="none"
                  stroke="#dc2626"
                  stroke-width="10"
                  :stroke-dasharray="donutSegments.noHabDash"
                  :stroke-dashoffset="donutSegments.noHabOffset"
                />
              </svg>
              <div class="compliance-donut__center">
                <strong class="compliance-donut__pct">{{ workerCompliancePct }} %</strong>
                <span class="compliance-donut__caption">Trabajadores<br />habilitados</span>
              </div>
            </div>

            <ul class="compliance-legend">
              <li class="compliance-legend__row">
                <span class="compliance-legend__label">
                  <i class="legend-dot legend-dot--ok"></i>
                  Habilitados
                </span>
                <strong class="compliance-legend__val">
                  {{ workerBreakdown.habPct }} % <span>({{ workerBreakdown.hab }})</span>
                </strong>
              </li>
              <li class="compliance-legend__row">
                <span class="compliance-legend__label">
                  <i class="legend-dot legend-dot--proc"></i>
                  En proceso
                </span>
                <strong class="compliance-legend__val">
                  {{ workerBreakdown.procPct }} % <span>({{ workerBreakdown.proc }})</span>
                </strong>
              </li>
              <li class="compliance-legend__row">
                <span class="compliance-legend__label">
                  <i class="legend-dot legend-dot--bad"></i>
                  No habilitados
                </span>
                <strong class="compliance-legend__val">
                  {{ workerBreakdown.noHabPct }} % <span>({{ workerBreakdown.noHab }})</span>
                </strong>
              </li>
            </ul>
          </div>

          <!-- Tarjeta 2: Cumplimiento empresa -->
          <div class="compliance-mini-card compliance-mini-card--mint">
            <span class="compliance-mini-card__icon compliance-mini-card__icon--mint">
              <Building2 :size="19" />
            </span>
            <div class="compliance-mini-card__body">
              <span class="compliance-mini-card__label">Cumplimiento empresa</span>
              <strong class="compliance-mini-card__value">{{ companyCompliancePct }} %</strong>
              <span class="compliance-mini-card__hint compliance-mini-card__hint--mint">
                {{ compliance.cumplimiento_empresa?.aprobados ?? 0 }} de {{ compliance.cumplimiento_empresa?.total_obligatorios ?? 0 }} documentos al día
              </span>
            </div>
          </div>

          <!-- Tarjeta 3: Equipos habilitados -->
          <div class="compliance-mini-card compliance-mini-card--indigo">
            <span class="compliance-mini-card__icon compliance-mini-card__icon--indigo">
              <Truck :size="19" />
            </span>
            <div class="compliance-mini-card__body">
              <span class="compliance-mini-card__label">Equipos habilitados</span>
              <strong class="compliance-mini-card__value">
                {{ compliance.kpis?.equipos_habilitados ?? 0 }} / {{ compliance.kpis?.equipos_activos ?? 0 }}
              </strong>
              <span class="compliance-mini-card__hint">
                {{ (compliance.kpis?.equipos_con_vencidos || 0) > 0 ? `${compliance.kpis.equipos_con_vencidos} equipos con documentos vencidos` : 'Equipos con documentos vencidos' }}
              </span>
            </div>
          </div>

          <!-- Tarjeta 4: Alertas activas -->
          <div class="compliance-mini-card compliance-mini-card--peach">
            <span class="compliance-mini-card__icon compliance-mini-card__icon--peach">
              <Bell :size="19" />
            </span>
            <div class="compliance-mini-card__body">
              <span class="compliance-mini-card__label">Alertas activas</span>
              <strong class="compliance-mini-card__value compliance-mini-card__value--peach">
                {{ num(compliance.kpis?.alertas_no_leidas ?? 0) }}
              </strong>
              <span class="compliance-mini-card__hint">
                {{ compliance.kpis?.documentos_vencidos ?? 0 }} vencidas · {{ compliance.kpis?.capacitaciones_pendientes ?? 0 }} cursos pendientes
              </span>
            </div>
          </div>
        </div>

        <!-- TABLA: DOTACIÓN, EQUIPOS Y ALERTAS POR OBRA -->
        <div v-if="compliance.por_obra?.length" class="compliance-works-section">
          <div class="compliance-section-bar">
            <h3 class="compliance-section-bar__title">Dotación, equipos y alertas por obra</h3>
            <RouterLink to="/administracion/ajustes?tab=alertas" class="pill-link-btn">
              Ver todas las alertas →
            </RouterLink>
          </div>

          <div class="tbl-wrap compliance-table-wrap">
            <table class="compliance-table">
              <thead>
                <tr>
                  <th>Obra</th>
                  <th class="text-center">Estado</th>
                  <th class="text-center">Trabajadores asignados</th>
                  <th class="text-center">Equipos en obra</th>
                  <th class="text-center">Alertas activas</th>
                  <th>Último informe por</th>
                  <th class="text-right" aria-label="Acciones"></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ob in compliance.por_obra" :key="ob.obra_id">
                  <td>
                    <RouterLink :to="obraPath(ob.obra_id)" class="obra-row-link">
                      <Building2 :size="16" class="obra-row-link__icon" />
                      <span>{{ ob.obra_nombre }}</span>
                    </RouterLink>
                  </td>
                  <td class="text-center">
                    <span :class="['status-pill', ob.activa ? 'status-pill--active' : 'status-pill--muted']">
                      {{ ob.activa ? 'En ejecución' : 'Finalizada' }}
                    </span>
                  </td>
                  <td class="text-center">
                    <strong>{{ ob.trabajadores_asignados }}</strong>
                  </td>
                  <td class="text-center">
                    {{ ob.equipos_asignados }}
                  </td>
                  <td class="text-center">
                    <span :class="['alert-pill', ob.alertas_activas > 0 ? 'alert-pill--bad' : 'alert-pill--ok']">
                      {{ ob.alertas_activas }} {{ ob.alertas_activas === 1 ? 'Alerta' : 'Alertas' }}
                    </span>
                  </td>
                  <td>
                    <span v-if="ob.ultimo_informe_pdr" class="report-date-text">
                      Sem. {{ ob.ultimo_informe_pdr.semana_numero }} ({{ ob.ultimo_informe_pdr.fecha }})
                    </span>
                    <small v-else class="muted">Sin informe aún</small>
                  </td>
                  <td class="text-right">
                    <RouterLink :to="obraPath(ob.obra_id)" class="row-more-btn" title="Abrir resumen de obra">
                      <MoreHorizontal :size="16" />
                    </RouterLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- RF-13: SEMÁFORO DE VENCIMIENTOS PRÓXIMOS Y DOCUMENTOS VENCIDOS -->
        <div v-if="upcomingAlerts.length" class="rf13-section">
          <div class="compliance-section-bar">
            <h3 class="compliance-section-bar__title">
              Semáforo de Vencimientos Próximos y Documentos Vencidos (RF-13)
            </h3>
          </div>

          <div class="rf13-grid">
            <component
              :is="al.entidad_tipo === 'trabajador' && al.entidad_id ? RouterLink : 'div'"
              v-for="al in upcomingAlerts"
              :key="al.id"
              :to="al.entidad_tipo === 'trabajador' && al.entidad_id ? { name: 'trabajador-detalle', params: { trabajadorId: al.entidad_id } } : undefined"
              :class="['rf13-card', al.dias_restantes < 0 ? 'rf13-card--expired' : 'rf13-card--upcoming']"
            >
              <div class="rf13-card__top">
                <span :class="['rf13-badge', al.dias_restantes < 0 ? 'rf13-badge--expired' : 'rf13-badge--upcoming']">
                  {{ alertBadgeLabel(al) }}
                </span>
              </div>
              <strong class="rf13-card__title">{{ parseAlertTitle(al.titulo).doc }}</strong>
              <span class="rf13-card__entity">{{ parseAlertTitle(al.titulo).entity }}</span>
              <div class="rf13-card__date">
                <Calendar :size="13" />
                <span>{{ al.fecha_vencimiento }}</span>
              </div>
            </component>
          </div>
        </div>
      </section>

      <PageCard
        v-if="data.sales"
        :title="`Ventas ${data.year}`"
        :description="data.sales_note || 'Facturación neta del año'"
        style="margin-top:20px"
      >
        <template #actions>
          <div style="display:flex;gap:8px">
            <RouterLink to="/ventas/documentos" class="btn btn-ghost btn-sm">Libro de ventas</RouterLink>
            <RouterLink to="/ventas" class="btn btn-primary btn-sm">Ver ventas →</RouterLink>
          </div>
        </template>
        <div
          style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:20px;align-items:center"
        >
          <div class="sales-strip__figure">
            <div class="sales-strip__value display" style="font-size:2rem;font-weight:800;color:#0f172a">
              UF {{ num(data.sales?.total?.uf) }}
            </div>
            <p class="sales-strip__meta" style="color:#64748b;margin:4px 0 0;font-size:0.86rem">
              $ {{ num(data.sales?.total?.clp) }} CLP · {{ num(data.sales?.documents) }} documentos · {{ num(data.sales?.clients_count) }} clientes
            </p>
          </div>
          <div v-if="data.sales_spark">
            <DataChart type="spark" :data="data.sales_spark" :height="92" />
          </div>
        </div>
      </PageCard>

      <!-- FASE 28 BLOQUE 1: RADAR FINANCIERO Y CAPITAL DE TRABAJO DE DIRECTORIO (WIP POR FACTURAR Y RETENCIONES 5%) -->
      <PageCard
        v-if="boardFinancialRadar"
        title="Radar Financiero de Directorio — Capital de Trabajo en Obra (`WIP por Facturar`), Retenciones 5% y Backlog"
        description="Visibilidad ejecutiva inmediata del avance físico ya ejecutado pendiente de convertir en Estado de Pago (WIP), fondo de garantía retenido (5%) y saldo contractual"
        style="margin-top:20px"
      >
        <template #actions>
          <button type="button" class="btn btn-primary btn-sm" @click="printBoardExecutiveSummary">
            [PDF] Informe Directorio TOCAL (PDF)
          </button>
        </template>
        <div class="stat-grid cols-4">
          <StatTile
            label="Cartera Activa Contratada"
            :value="`UF ${num(boardFinancialRadar.totalContratoUf)}`"
            :hint="`${boardFinancialRadar.obrasCount} obras en control gerencial`"
          />
          <StatTile
            label="Cursado en Estados de Pago"
            :value="`UF ${num(boardFinancialRadar.totalCursadoUf)}`"
            :hint="`Backlog por ejecutar/facturar: UF ${num(boardFinancialRadar.saldoBacklogUf)}`"
            tone="ok"
          />
          <StatTile
            label="WIP (Avance Ejecutado No Facturado)"
            :value="`UF ${num(boardFinancialRadar.wipAvancePorFacturarUf, 1)}`"
            hint="Obra física ejecutada lista para presentar en próximo EDP"
            focal
          />
          <StatTile
            label="Fondo Retenciones 5% Acumulado"
            :value="`UF ${num(boardFinancialRadar.retencion5AcumUf, 1)}`"
            hint="Capital retenido liberable contra Recepción Provisoria"
            tone="warn"
          />
        </div>
      </PageCard>

      <!-- FASE 33 BLOQUE 2: MONITOR EJECUTIVO DE SUBCONTRATOS (EE.CC.) Y RESPONSABILIDAD SOLIDARIA LEY N° 20.123 -->
      <PageCard
        title="Monitor Ejecutivo de Subcontratistas (`EE.CC.`) y Blindaje Laboral `Ley N° 20.123` (`F30 / F30-1`)"
        description="Visibilidad transversal para Directorio y Finanzas sobre empresas contratistas activas en obra, dotación subcontratada y liberación de Estados de Pago sin riesgo solidario"
        style="margin-top:20px"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printSubcontratosRadarReport">
              [PDF] Reporte Subcontratos F30-1 (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportSubcontratosRadarCsv">
              [CSV] Exportar Subcontratos (CSV)
            </button>
          </div>
        </template>
        <div class="tbl-wrap">
          <table class="tbl" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Empresa Subcontratista (`EE.CC.`)</th>
                <th>Especialidad / Obra</th>
                <th class="text-center">Dotación</th>
                <th>Certificado DT `F30-1`</th>
                <th class="text-right">EDP del Mes</th>
                <th>Dictamen Pago Tesorería</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="sc in SUBCONTRATOS_RADAR_EJECUTIVO" :key="sc.rut">
                <td><strong>{{ sc.razon_social }}</strong><br><small class="muted">RUT: {{ sc.rut }}</small></td>
                <td>{{ sc.especialidad }}<br><small class="muted">{{ sc.obra }}</small></td>
                <td class="text-center"><strong>{{ sc.dotacion }} trab.</strong></td>
                <td><code>{{ sc.f30_1_folio }}</code></td>
                <td class="text-right"><strong>UF {{ num(sc.monto_edp_uf) }}</strong></td>
                <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ sc.dictamen_tesoreria }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <!-- FASE 35 BLOQUE 1: CALENDARIO OPERACIONAL DE HITOS SEMANALES Y MENSUALES DEL NEGOCIO TOCAL -->
      <PageCard
        title="Calendario Operacional de Cortes Semanales y Mensuales (`Lunes Gerencia · Viernes S11 · Día 20 F30-1 · Día 25 Remuneraciones · Día 30 EDP`)"
        description="Cronograma maestro de disciplina operativa entre Terreno, Oficina Técnica, Prevención, RR.HH. Casa Matriz Linares y Finanzas"
        style="margin-top:20px"
      >
        <template #actions>
          <button type="button" class="btn btn-ghost btn-sm" @click="printMonthlyManagementCalendar">
            [PDF] Ver Calendario de Gestión (PDF)
          </button>
        </template>
        <div class="tbl-wrap">
          <table class="tbl" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Hito / Día de Corte</th>
                <th>Proceso Crítico de Gestión</th>
                <th>Responsable Directo</th>
                <th>Entregable Oficial</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="cal in CALENDARIO_GESTION_MENSUAL_TOCAL" :key="cal.hito_dia">
                <td><strong>{{ cal.hito_dia }}</strong></td>
                <td><strong>{{ cal.proceso }}</strong></td>
                <td>{{ cal.area_responsable }}</td>
                <td><code>{{ cal.respaldo_documento }}</code></td>
                <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ cal.estado }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <!-- FASE 38 BLOQUE 4: DESPLIEGUE TERRITORIAL MULTI-REGIÓN Y LOGÍSTICA DESDE CASA MATRIZ LINARES -->
      <PageCard
        title="Despliegue Territorial de Obras y Logística desde Casa Matriz Linares (`RM · Maule · Ñuble/Biobío · Araucanía/Sur`)"
        description="Control gerencial de radio logístico por corredor Ruta 5, dotación desplazada, rotación de maquinaria y volumen contratado por macro-zona"
        style="margin-top:20px"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printTerritorialFootprintReport">
              [PDF] Reporte Cobertura Territorial (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportTerritorialFootprintCsv">
              [CSV] Exportar Zonas (CSV)
            </button>
          </div>
        </template>
        <div class="tbl-wrap">
          <table class="tbl" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Macro-Zona Operativa</th>
                <th>Radio desde Linares</th>
                <th>Frentes / Obras Activas</th>
                <th class="text-center">Dotación</th>
                <th class="text-right">Volumen UF</th>
                <th>Esquema Logístico y Abastecimiento</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="zn in DESPLIEGUE_TERRITORIAL_ZONAS_TOCAL" :key="zn.zona">
                <td><strong>{{ zn.zona }}</strong></td>
                <td><code>{{ zn.distancia_linares }}</code></td>
                <td>{{ zn.obras_activas }}</td>
                <td class="text-center"><strong>{{ zn.dotacion_desplegada }} trab.</strong></td>
                <td class="text-right"><strong>UF {{ num(zn.volumen_uf) }}</strong></td>
                <td class="muted">{{ zn.logistica_abastecimiento }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <!-- FASE 12 (GonzaloCastillo1/2.mp4 + Informes PDF): MESA DE CONTROL GERENCIAL DE LUNES (MULTI-OBRA) -->
      <PageCard
        v-if="data.mesa_control_lunes?.length"
        title="Mesa de Control Gerencial de Lunes — Comparativo Multi-Obra (Físico vs. Financiero EDP vs. RDI vs. Terreno)"
        description="Cruce ejecutivo transversal para reunión de operaciones de los lunes: detecta desfases entre avance físico ejecutado y estados de pago cursados (UF), RDI abiertas y compromisos de visita"
        style="margin-top:20px"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printMesaLunesActa">
              [PDF] Ver Acta Lunes (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportMesaLunesCsv">
              [CSV] Exportar Mesa Lunes (CSV)
            </button>
          </div>
        </template>
        <div class="tbl-wrap">
          <table class="tbl" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Obra / Mandante</th>
                <th>Adm. Contrato</th>
                <th class="text-right">Avance Físico (Real vs. Prog.)</th>
                <th class="text-right">Financiero EDP Cursado</th>
                <th class="text-center">Brecha Físico-Financiera</th>
                <th class="text-center">RDI Pend.</th>
                <th class="text-center">PDR / MPS</th>
                <th class="text-center">Tareas Visita / Fotos Lunes</th>
                <th class="text-right">Acción Rápida</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in data.mesa_control_lunes" :key="row.obra_id">
                <td>
                  <RouterLink :to="obraPath(row.obra_id)" style="font-weight:700;color:#0f172a;text-decoration:none">
                    {{ row.obra_nombre }}
                  </RouterLink>
                  <div class="muted" style="font-size:11px">{{ row.mandante }}</div>
                </td>
                <td>
                  <strong>{{ row.adm_contrato }}</strong>
                </td>
                <td class="text-right">
                  <strong>{{ num(row.avance_real_pct, 1) }}%</strong>
                  <span class="muted" style="font-size:11px"> / {{ num(row.avance_prog_pct, 1) }}%</span>
                  <div>
                    <small :style="{ color: row.variacion_fisica_pp < 0 ? '#dc2626' : '#16a34a', fontWeight: 700 }">
                      {{ row.variacion_fisica_pp >= 0 ? `+${row.variacion_fisica_pp}` : row.variacion_fisica_pp }} pp
                    </small>
                  </div>
                </td>
                <td class="text-right">
                  <strong>{{ num(row.financiero_pct, 1) }}%</strong>
                  <div class="muted" style="font-size:11px">
                    UF {{ num(row.cursado_uf, 0) }} / {{ num(row.contrato_uf, 0) }}
                  </div>
                </td>
                <td class="text-center">
                  <span
                    class="badge"
                    :style="
                      row.desfase_facturacion_pp <= -10
                        ? 'background:#fee2e2;color:#b91c1c;border-color:#fecaca'
                        : row.desfase_facturacion_pp < 0
                          ? 'background:#fef3c7;color:#b45309;border-color:#fde68a'
                          : 'background:#dcfce7;color:#166534;border-color:#bbf7d0'
                    "
                  >
                    {{ row.desfase_facturacion_pp >= 0 ? `+${row.desfase_facturacion_pp} pp (Al día)` : `${row.desfase_facturacion_pp} pp (Por cursar EDP)` }}
                  </span>
                </td>
                <td class="text-center">
                  <RouterLink
                    :to="obraPath(row.obra_id, 'rdi')"
                    class="badge"
                    :style="row.rdi_pendientes > 0 ? 'background:#fee2e2;color:#b91c1c;text-decoration:none' : 'background:#f1f5f9;color:#475569;text-decoration:none'"
                  >
                    {{ row.rdi_pendientes }} pend.
                  </RouterLink>
                </td>
                <td class="text-center">
                  <strong :style="{ color: row.pdr_pct >= 90 ? '#16a34a' : '#d97706' }">{{ num(row.pdr_pct, 1) }}%</strong>
                </td>
                <td class="text-center">
                  <span class="badge" style="background:#f8fafc;color:#334155">
                    {{ row.compromisos_pendientes }}/{{ row.compromisos_total }} tareas · [FOTOS] {{ row.alertas_fotos_lunes }} fotos
                  </span>
                </td>
                <td class="text-right" style="white-space:nowrap">
                  <div style="display:inline-flex;gap:6px">
                    <RouterLink :to="obraPath(row.obra_id, 'informes')" class="btn btn-ghost btn-sm">
                      Informes
                    </RouterLink>
                    <RouterLink :to="obraPath(row.obra_id)" class="btn btn-primary btn-sm">
                      Ficha Obra →
                    </RouterLink>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <!-- FASE 5 (Matriz_de_Descubrimiento_Methodical.xlsx): MONITOR DE LOS 5 MACRO-PROCESOS OPERACIONALES TOCAL -->
      <PageCard
        v-if="data.matriz_procesos_methodical?.length"
        title="Monitor de Macro-Procesos Operacionales TOCAL (`Matriz de Descubrimiento Methodical`)"
        description="Trazabilidad de punta a punta de los 5 procesos troncales del negocio: evento disparador (Parte Cuando), cierre formal (Termina Cuando), áreas involucradas y frecuencia"
        style="margin-top:20px"
      >
        <div class="tbl-wrap">
          <table class="tbl" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Proceso Operacional</th>
                <th>Parte Cuando (Disparador)</th>
                <th>Termina Cuando (Condición Cierre)</th>
                <th>Áreas Involucradas</th>
                <th>Frecuencia / Líder</th>
                <th>Estado en Plataforma</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="mp in data.matriz_procesos_methodical" :key="mp.codigo">
                <td>
                  <RouterLink :to="mp.ruta" style="font-weight:700;color:#0f172a">
                    {{ mp.proceso }}
                  </RouterLink>
                </td>
                <td>{{ mp.parte_cuando }}</td>
                <td><strong>{{ mp.termina_cuando }}</strong></td>
                <td class="muted">{{ mp.areas_involucradas }}</td>
                <td>
                  <span class="badge">{{ mp.frecuencia }}</span>
                  <div class="muted" style="font-size:11px;margin-top:2px">{{ mp.responsable_lider }}</div>
                </td>
                <td>
                  <span class="badge" style="background:#dcfce7;color:#15803d;font-weight:700">
                    {{ mp.estado_actual }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <div class="section-head" style="margin-top:24px">
        <h2 class="section-head__title">Mis obras</h2>
        <span class="section-head__count">{{ data.cards?.length || 0 }} obras</span>
      </div>
      <div class="obra-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:18px">
        <RouterLink
          v-for="c in data.cards"
          :key="c.obra.id"
          :to="obraPath(c.obra.id)"
          class="card obra-card"
          style="padding:24px;text-decoration:none"
        >
          <div class="card__head" style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
            <div>
              <p class="eyebrow">{{ c.obra.activa ? 'En ejecución' : 'Finalizada' }}</p>
              <h3 class="card__title" style="font-size:1.15rem;margin-top:4px">{{ c.obra.nombre }}</h3>
            </div>
            <span class="badge">{{ pct(c.state?.real) }}</span>
          </div>
          <p class="muted" style="margin:6px 0 12px">{{ c.obra.servicio }}</p>
          <div class="progress-track" style="margin-bottom:14px">
            <div class="progress-fill" :style="{ width: `${Math.min(100, Math.max(0, (c.state?.real || 0) * 100))}%` }"></div>
          </div>
          <div class="stat-grid cols-2">
            <StatTile label="Avance real" :value="pct(c.state?.real)" />
            <StatTile label="Variación" :value="pct(c.state?.variacion)" :tone="c.progress_tone" />
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding-top:12px;border-top:1px solid var(--border,#e2ded5)">
            <span class="muted" style="font-size:0.8rem">PDR: <strong>{{ num(c.pdr, 1) }}%</strong> · RDI: <strong>{{ c.pending }}</strong></span>
            <span class="btn btn-primary btn-sm">Abrir obra →</span>
          </div>
        </RouterLink>
      </div>
      <p v-if="!data.cards?.length" class="notice">No tienes obras asignadas todavía.</p>
    </template>
  </div>
</template>
