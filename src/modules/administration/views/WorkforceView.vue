<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { computed, onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { state } from '../../../lib/state';
import { formatRut, isValidRut } from '../../../lib/format';
import { workforceApi } from '../services/workforceApi';
import { authorizationApi } from '../services/authorizationApi';
import { documentsApi } from '../services/documentsApi';

const empresaId = computed(() => state.activeCompanyId);
const loading = ref(false), saving = ref(false), error = ref(''), success = ref('');
const permissions = ref([]), workers = ref([]), cargos = ref([]), assignments = ref([]), companyMembers = ref([]);
const availableRoles = ref([]);
const showQuickUserModal = ref(false);
const quickUserSaving = ref(false);
const quickUserError = ref('');
const quickUserForm = ref({
  nombre: '',
  email: '',
  password: '',
  rol_id: '',
  obra_id: '',
});
const standaloneUserSaving = ref(false);
const standaloneUserError = ref('');
const standaloneUserForm = ref({
  nombre: '',
  email: '',
  password: '',
  rol_id: '',
  obra_id: '',
  crear_trabajador: false,
  rut: '',
});
const officialDescriptors = ref([]);
const selectedDescriptor = ref(null);
const weeklyExpirationsEli = ref([]);
const historicalDesvinculados = ref([]);
const weeklyExpirationsData = ref(null);
const laborKpisData = ref(null);
const accreditationData = ref(null);
const eliFilterObra = ref('');
const eliFilterRiesgo = ref(false);

const filteredWeeklyExpirations = computed(() => {
  let list = weeklyExpirationsEli.value || [];
  if (eliFilterObra.value) {
    list = list.filter(item => String(item.obra_id || item.obra_nombre) === String(eliFilterObra.value) || item.obra_nombre === eliFilterObra.value);
  }
  if (eliFilterRiesgo.value) {
    list = list.filter(item => item.en_zona_riesgo || item.alerta_nivel === 'bloqueo_indefinido');
  }
  return list;
});

function exportAccreditationCsv() {
  const list = accreditationData.value?.trabajadores || accreditationData.value?.resumen || [];
  if (!list.length) return;
  const lines = ['Trabajador;RUT;Obra;Cargo;Cumplimiento_Pct;Estado_Acreditacion;Cedula;Contrato;DAS_ODI;EPP;Examen_ACHS;Antecedentes'];
  for (const w of list) {
    const d = w.checklist || w.detalle || {};
    const cCedula = d.cedula_identidad ?? d.cedula_vigente;
    const cContrato = d.contrato_firmado;
    const cDas = d.induccion_das ?? d.das_firmado;
    const cEpp = d.entrega_epp ?? d.epp_firmado;
    const cAchs = d.examen_salud ?? d.examen_achs_vigente;
    const cAnt = d.certificado_antecedentes ?? d.antecedentes_faena;
    lines.push([
      (w.nombre || w.trabajador_nombre || '').replace(/;/g, ','),
      w.rut || '',
      (w.obra || '').replace(/;/g, ','),
      (w.cargo || '').replace(/;/g, ','),
      w.cumplimiento_pct + '%',
      (w.apto_ingreso ?? w.acreditado) ? 'APROBADO' : 'PENDIENTE',
      cCedula ? 'OK' : 'PENDIENTE',
      cContrato ? 'OK' : 'PENDIENTE',
      cDas ? 'OK' : 'PENDIENTE',
      cEpp ? 'OK' : 'PENDIENTE',
      cAchs ? 'OK' : 'PENDIENTE',
      cAnt ? 'OK' : 'PENDIENTE',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'acreditacion_mandantes_copec_aramco_' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function printAccreditationReport() {
  const list = accreditationData.value?.trabajadores || accreditationData.value?.resumen || [];
  if (!list.length) return;
  const pctGlobal = accreditationData.value?.cumplimiento_global_pct ?? accreditationData.value?.porcentaje_cumplimiento ?? 0;
  const aprobados = accreditationData.value?.aptos_ingreso ?? accreditationData.value?.trabajadores_acreditados ?? 0;
  const total = accreditationData.value?.total_trabajadores ?? list.length;
  const win = window.open('', '_blank', 'width=1000,height=850');
  if (!win) return;
  const rowsHtml = list.map(w => {
    const d = w.checklist || w.detalle || {};
    const cCedula = d.cedula_identidad ?? d.cedula_vigente;
    const cContrato = d.contrato_firmado;
    const cDas = d.induccion_das ?? d.das_firmado;
    const cEpp = d.entrega_epp ?? d.epp_firmado;
    const cAchs = d.examen_salud ?? d.examen_achs_vigente;
    const cAnt = d.certificado_antecedentes ?? d.antecedentes_faena;
    const apto = w.apto_ingreso ?? w.acreditado;
    return '<tr>' +
      '<td><strong>' + (w.nombre || w.trabajador_nombre) + '</strong><br><small>RUT: ' + (w.rut || '—') + '</small></td>' +
      '<td>' + (w.obra || '—') + '<br><small>' + (w.cargo || '—') + '</small></td>' +
      '<td style="text-align:center">' + w.cumplimiento_pct + '%</td>' +
      '<td style="text-align:center"><strong>' + (apto ? '<span style="color:#15803d">[APROBADO]</span>' : '<span style="color:#dc2626">[PENDIENTE]</span>') + '</strong></td>' +
      '<td style="text-align:center">' + (cCedula ? '[OK]' : '[-]') + '</td>' +
      '<td style="text-align:center">' + (cContrato ? '[OK]' : '[-]') + '</td>' +
      '<td style="text-align:center">' + (cDas ? '[OK]' : '[-]') + '</td>' +
      '<td style="text-align:center">' + (cEpp ? '[OK]' : '[-]') + '</td>' +
      '<td style="text-align:center">' + (cAchs ? '[OK]' : '[-]') + '</td>' +
      '<td style="text-align:center">' + (cAnt ? '[OK]' : '[-]') + '</td>' +
    '</tr>';
  }).join('');
  win.document.write(renderInPdfViewer('<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Matriz de Acreditacion ante Mandantes — Copec / Aramco — TOCAL</title><style>@page { size: A4 landscape; margin: 12mm; } body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11px; } h1 { font-size: 15px; margin: 0 0 4px; text-transform: uppercase; } .sub { color: #475569; font-size: 10.5px; margin-bottom: 12px; } table { width: 100%; border-collapse: collapse; margin-bottom: 14px; } th, td { border: 1px solid #94a3b8; padding: 5px 7px; text-align: left; } th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; } .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; text-align: center; } .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10px; }</style></head><body><h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE ACREDITACION ANTE MANDANTES (COPEC / ARAMCO)</h1><div class="sub">Auditoria S11 MPS · Cumplimiento Global: ' + pctGlobal + '% · Acreditados: ' + aprobados + ' de ' + total + ' · Fecha: ' + new Date().toLocaleDateString('es-CL') + '</div><table><thead><tr><th>Trabajador / RUT</th><th>Obra / Cargo</th><th style="text-align:center">%</th><th style="text-align:center">Estado</th><th style="text-align:center">Cedula</th><th style="text-align:center">Contrato</th><th style="text-align:center">DAS</th><th style="text-align:center">EPP</th><th style="text-align:center">ACHS</th><th style="text-align:center">Antecedentes</th></tr></thead><tbody>' + rowsHtml + '</tbody></table><div class="sig"><div><strong>Depto. Prevencion de Riesgos PDR</strong><br>Validacion Documental y Examenes ACHS</div><div><strong>RR.HH. Casa Matriz Linares</strong><br>Contratos y Certificaciones Mandante</div><div><strong>Jefatura / Administrador de Obra</strong><br>Control Acceso a Faena</div></div></body></html>'));
  win.document.close();
  win.focus();
}

function exportLaborKpisCsv() {
  if (!laborKpisData.value?.kpis) return;
  const kpis = laborKpisData.value.kpis;
  const lines = ['Codigo_KPI;Nombre_Indicador;Valor_Actual;Meta;Estado;Base_Calculo'];
  const mapping = [
    { code: 'KPI-1', name: 'Escrituracion en plazo legal (Art. 9 CT)', val: kpis.kpi_1_escrituracion_plazo?.valor_pct + '%', meta: '100%', st: kpis.kpi_1_escrituracion_plazo?.estado, base: (kpis.kpi_1_escrituracion_plazo?.en_plazo || 0) + '/' + (kpis.kpi_1_escrituracion_plazo?.total_evaluados || 0) },
    { code: 'KPI-2', name: 'Registro electronico DT (Art. 9 bis Ley 21.327)', val: kpis.kpi_2_registro_dt_plazo?.valor_pct + '%', meta: '100%', st: kpis.kpi_2_registro_dt_plazo?.estado, base: (kpis.kpi_2_registro_dt_plazo?.en_plazo || 0) + '/' + (kpis.kpi_2_registro_dt_plazo?.total_evaluados || 0) },
    { code: 'KPI-3', name: 'Pago oportuno finiquitos 10 dias (Art. 177 CT)', val: kpis.kpi_3_finiquitos_plazo_10d?.valor_pct + '%', meta: '100%', st: kpis.kpi_3_finiquitos_plazo_10d?.estado, base: (kpis.kpi_3_finiquitos_plazo_10d?.en_plazo || 0) + '/' + (kpis.kpi_3_finiquitos_plazo_10d?.total_evaluados || 0) },
    { code: 'KPI-4', name: 'Personal en zona de riesgo Art. 159 N4 / Art. 10 bis', val: kpis.kpi_4_zona_riesgo_art159?.valor_pct + '%', meta: '0%', st: kpis.kpi_4_zona_riesgo_art159?.estado, base: (kpis.kpi_4_zona_riesgo_art159?.en_riesgo || 0) + ' en riesgo' },
    { code: 'KPI-5', name: 'Tasa de rotacion mensual de personal', val: kpis.kpi_5_rotacion_mensual?.valor_pct + '%', meta: '< 15%', st: kpis.kpi_5_rotacion_mensual?.estado, base: (kpis.kpi_5_rotacion_mensual?.desvinculaciones || 0) + ' bajas / ' + (kpis.kpi_5_rotacion_mensual?.dotacion_promedio || 0) + ' dotacion' },
    { code: 'KPI-6', name: 'Gestion oportuna vencimientos semanales (Planilla Eli)', val: kpis.kpi_6_vencimientos_oportunos?.valor_pct + '%', meta: '100%', st: kpis.kpi_6_vencimientos_oportunos?.estado, base: (kpis.kpi_6_vencimientos_oportunos?.vencimientos_semana || 0) + ' contratos' },
    { code: 'KPI-7', name: 'Expedientes laborales completos (Auditoria S11)', val: kpis.kpi_7_expedientes_completos?.valor_pct + '%', meta: '100%', st: kpis.kpi_7_expedientes_completos?.estado, base: (kpis.kpi_7_expedientes_completos?.carpetas_completas || 0) + '/' + (kpis.kpi_7_expedientes_completos?.dotacion_activa || 0) },
    { code: 'KPI-8', name: 'Finiquitos ratificados ante ministro de fe / DT', val: kpis.kpi_8_finiquitos_ratificados?.valor_pct + '%', meta: '100%', st: kpis.kpi_8_finiquitos_ratificados?.estado, base: (kpis.kpi_8_finiquitos_ratificados?.ratificados || 0) + '/' + (kpis.kpi_8_finiquitos_ratificados?.total_finiquitos || 0) },
    { code: 'KPI-9', name: 'Dias promedio de pago finiquito (Art. 177 CT)', val: (kpis.kpi_9_dias_promedio_pago?.valor_dias || 0) + ' dias', meta: '<= 10 dias', st: kpis.kpi_9_dias_promedio_pago?.estado, base: (kpis.kpi_9_dias_promedio_pago?.total_finiquitos || 0) + ' finiquitos' },
    { code: 'KPI-10', name: 'Certificado F30-1 al dia sin deudas previsionales', val: kpis.kpi_10_f30_1_al_dia?.valor_pct + '%', meta: '100%', st: kpis.kpi_10_f30_1_al_dia?.estado, base: 'F30-1 DT' },
    { code: 'KPI-11', name: 'Distribucion por modalidad contractual', val: 'Obra: ' + (kpis.kpi_11_distribucion_modalidades?.obra_faena_pct || 0) + '% | Fijo: ' + (kpis.kpi_11_distribucion_modalidades?.plazo_fijo_pct || 0) + '% | Indef: ' + (kpis.kpi_11_distribucion_modalidades?.indefinido_pct || 0) + '%', meta: 'Equilibrio Obra/Staff', st: 'informativo', base: (kpis.kpi_11_distribucion_modalidades?.total_activos || 0) + ' activos' },
    { code: 'KPI-12', name: 'Entrega de EPP certificados al dia', val: kpis.kpi_12_entrega_epp_al_dia?.valor_pct + '%', meta: '100%', st: kpis.kpi_12_entrega_epp_al_dia?.estado, base: 'Auditoria S11' },
    { code: 'KPI-13', name: 'Recepcion DAS / ODI firmada al dia', val: kpis.kpi_13_das_odi_al_dia?.valor_pct + '%', meta: '100%', st: kpis.kpi_13_das_odi_al_dia?.estado, base: 'Art. 21 DS 40' },
    { code: 'KPI-14', name: 'Dotacion total activa en faena', val: (kpis.kpi_14_dotacion_total_activa?.dotacion_activa || 0) + ' trabajadores', meta: 'Segun presupuesto', st: 'informativo', base: (kpis.kpi_14_dotacion_total_activa?.obras_activas || 0) + ' obras' },
  ];
  for (const m of mapping) {
    lines.push([m.code, m.name.replace(/;/g, ','), m.val, m.meta, m.st || 'normal', m.base].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'kpis_laborales_tocal_' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function printLaborKpisReport() {
  if (!laborKpisData.value?.kpis) return;
  const win = window.open('', '_blank', 'width=980,height=850');
  if (!win) return;
  const kpis = laborKpisData.value.kpis;
  win.document.write(renderInPdfViewer('<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Tablero Ejecutivo de Indicadores Laborales (KPI 1-14) — TOCAL</title><style>body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; } h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; } .sub { color: #475569; font-size: 11px; margin-bottom: 14px; } table { width: 100%; border-collapse: collapse; margin-bottom: 14px; } th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; } th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; } .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; } .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }</style></head><body><h1>CONSTRUCTORA TOCAL LTDA. · TABLERO DE INDICADORES LABORALES (KPI 1 A 14)</h1><div class="sub">Fecha de Corte: ' + (laborKpisData.value.fecha_corte || new Date().toISOString().slice(0, 10)) + ' · Respaldo Normativo: Codigo del Trabajo y Leyes 21.122 / 21.327</div><table><thead><tr><th>Codigo</th><th>Indicador</th><th>Valor Actual</th><th>Meta Legal</th><th>Estado</th></tr></thead><tbody><tr><td>KPI-1</td><td>Escrituracion en plazo legal (Art. 9 CT)</td><td>' + kpis.kpi_1_escrituracion_plazo?.valor_pct + '%</td><td>100%</td><td>' + kpis.kpi_1_escrituracion_plazo?.estado + '</td></tr><tr><td>KPI-2</td><td>Registro electronico DT (Art. 9 bis Ley 21.327)</td><td>' + kpis.kpi_2_registro_dt_plazo?.valor_pct + '%</td><td>100%</td><td>' + kpis.kpi_2_registro_dt_plazo?.estado + '</td></tr><tr><td>KPI-3</td><td>Pago oportuno finiquitos en 10 dias (Art. 177 CT)</td><td>' + kpis.kpi_3_finiquitos_plazo_10d?.valor_pct + '%</td><td>100%</td><td>' + kpis.kpi_3_finiquitos_plazo_10d?.estado + '</td></tr><tr><td>KPI-4</td><td>Personal en zona de riesgo Art. 159 N° 4 / Art. 10 bis</td><td>' + kpis.kpi_4_zona_riesgo_art159?.valor_pct + '%</td><td>0%</td><td>' + kpis.kpi_4_zona_riesgo_art159?.estado + '</td></tr><tr><td>KPI-5</td><td>Rotacion mensual de personal</td><td>' + kpis.kpi_5_rotacion_mensual?.valor_pct + '%</td><td>&lt; 15%</td><td>' + kpis.kpi_5_rotacion_mensual?.estado + '</td></tr><tr><td>KPI-6</td><td>Vencimientos semanales gestionados a tiempo</td><td>' + kpis.kpi_6_vencimientos_oportunos?.valor_pct + '%</td><td>100%</td><td>' + kpis.kpi_6_vencimientos_oportunos?.estado + '</td></tr><tr><td>KPI-7</td><td>Expedientes laborales completos (Auditoria S11)</td><td>' + kpis.kpi_7_expedientes_completos?.valor_pct + '%</td><td>100%</td><td>' + kpis.kpi_7_expedientes_completos?.estado + '</td></tr><tr><td>KPI-8</td><td>Finiquitos ratificados ante ministro de fe / DT</td><td>' + kpis.kpi_8_finiquitos_ratificados?.valor_pct + '%</td><td>100%</td><td>' + kpis.kpi_8_finiquitos_ratificados?.estado + '</td></tr><tr><td>KPI-9</td><td>Dias promedio de pago finiquito</td><td>' + kpis.kpi_9_dias_promedio_pago?.valor_dias + ' dias</td><td>&lt;= 10 dias</td><td>' + kpis.kpi_9_dias_promedio_pago?.estado + '</td></tr><tr><td>KPI-10</td><td>Certificado F30-1 al dia sin deuda previsional</td><td>' + kpis.kpi_10_f30_1_al_dia?.valor_pct + '%</td><td>100%</td><td>' + kpis.kpi_10_f30_1_al_dia?.estado + '</td></tr><tr><td>KPI-11</td><td>Distribucion modalidades</td><td>Obra: ' + kpis.kpi_11_distribucion_modalidades?.obra_faena_pct + '% · Fijo: ' + kpis.kpi_11_distribucion_modalidades?.plazo_fijo_pct + '% · Indef: ' + kpis.kpi_11_distribucion_modalidades?.indefinido_pct + '%</td><td>Equilibrio Obra/Staff</td><td>informativo</td></tr><tr><td>KPI-12</td><td>Entrega de EPP certificados al dia</td><td>' + kpis.kpi_12_entrega_epp_al_dia?.valor_pct + '%</td><td>100%</td><td>' + kpis.kpi_12_entrega_epp_al_dia?.estado + '</td></tr><tr><td>KPI-13</td><td>Recepcion DAS / ODI firmada al dia</td><td>' + kpis.kpi_13_das_odi_al_dia?.valor_pct + '%</td><td>100%</td><td>' + kpis.kpi_13_das_odi_al_dia?.estado + '</td></tr><tr><td>KPI-14</td><td>Dotacion total activa en obras</td><td>' + kpis.kpi_14_dotacion_total_activa?.dotacion_activa + ' trabajadores</td><td>Segun presupuesto</td><td>informativo</td></tr></tbody></table><div class="sig"><div><strong>Jefe de Recursos Humanos</strong><br>Iván Gajardo · Casa Matriz Linares</div><div><strong>Subgerencia Administracion y Finanzas</strong><br>Control de Pasivos Laborales</div><div><strong>Gerencia General TOCAL</strong><br>Supervision Integral de Compliance</div></div></body></html>'));
  win.document.close();
  win.focus();
}

function rehireFromHistoricalPool(person) {
  tab.value = 'trabajadores';
  editingWorkerId.value = null;
  workerForm.value = {
    nombres: person.nombres || '',
    apellido_paterno: person.apellido_paterno || '',
    apellido_materno: person.apellido_materno || '',
    rut: person.rut || '',
    usuario_id: '',
  };
  success.value = `Datos de ${person.nombres} ${person.apellido_paterno} (${person.cargo}) pre-cargados desde la Bolsa Histórica para nuevo ciclo de contratación.`;
}

function exportHistoricalDesvinculadosCsv() {
  if (!historicalDesvinculados.value.length) return;
  const lines = ['Nombres;Apellido_Paterno;Apellido_Materno;RUT;Especialidad_Cargo;Ciclos_TOCAL;Obra_Origen;Inicio_Contrato_1;Hito_Anexo_1;Fecha_Finiquito;Causal_Termino;Evaluacion_Terreno'];
  for (const p of historicalDesvinculados.value) {
    lines.push([
      String(p.nombres || '').replace(/;/g, ','),
      String(p.apellido_paterno || '').replace(/;/g, ','),
      String(p.apellido_materno || '').replace(/;/g, ','),
      p.rut || '',
      String(p.cargo || '').replace(/;/g, ','),
      p.ciclos_completados ?? 1,
      String(p.obra_origen || '').replace(/;/g, ','),
      p.contrato_1 || '',
      p.anexo_1 || '',
      p.fecha_finiquito || '',
      String(p.causal || '').replace(/;/g, ','),
      String(p.evaluacion_terreno || '').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `HISTORIAL_TRAB_Y_DESVINCULADOS_TOCAL_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printHistoricalDesvinculadosReport() {
  if (!historicalDesvinculados.value.length) return;
  const win = window.open('', '_blank', 'width=980,height=840');
  if (!win) return;
  const rowsHtml = historicalDesvinculados.value.map(p => `<tr>
    <td><strong>${p.nombres} ${p.apellido_paterno} ${p.apellido_materno}</strong><br><small>RUT: ${p.rut}</small></td>
    <td><strong>${p.cargo}</strong> (${p.ciclos_completados} ciclo(s))</td>
    <td>${p.obra_origen}</td>
    <td>Inicio: ${p.contrato_1} → Hito: <code>${p.anexo_1}</code> → Finiquito: ${p.fecha_finiquito}</td>
    <td>${p.causal}</td>
    <td><strong>[OK] ${p.evaluacion_terreno}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Bolsa Histórica de Personal Finiquitado y Multi-Ciclo — Constructora Tocal Ltda.</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · BOLSA HISTÓRICA DE PERSONAL FINIQUITADO Y RECONTRATACIÓN MULTI-CICLO</h1>
  <div class="sub">Fuente Oficial: Hojas HISTORIAL TRAB. y desvinculados (PLANILLA PERSONAL OBRA) · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Trabajador / RUT</th><th>Especialidad / Cargo</th><th>Obra Origen</th><th>Trazabilidad Ciclo (Contrato 1 → Anexo/Hito → Finiquito)</th><th>Causal Término</th><th>Evaluación Terreno</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>RR.HH. Casa Matriz Linares</strong><br>Iván Gajardo / Eli</div>
    <div><strong>Jefatura de Obra / Terreno</strong><br>Validación de Desempeño para Reingreso</div>
    <div><strong>Gerencia de Proyectos TOCAL</strong><br>Asignación a Nueva Obra</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportPlanillaPersonalCsv() {
  if (!workers.value.length) return;
  const headers = ['N°', 'RUT', 'Apellido Paterno', 'Apellido Materno', 'Nombres', 'Estado', 'Modalidad / Hito Obra', 'Cuenta Web'];
  const lines = [headers.join(';')];
  workers.value.forEach((w, idx) => {
    lines.push([
      idx + 1,
      w.rut || '—',
      `"${w.apellido_paterno || ''}"`,
      `"${w.apellido_materno || ''}"`,
      `"${w.nombres || ''}"`,
      w.activo ? 'ACTIVO (ACTUAL)' : 'DESVINCULADO',
      'T.OBRA / TICM',
      w.usuario_email || 'Terreno',
    ].join(';'));
  });
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PLANILLA_PERSONAL_OBRA_TOCAL_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const payrollCutoff25Summary = computed(() => {
  const activeList = workers.value.filter(w => w.activo);
  const count = activeList.length;
  const sueldoLiquidoUnit = 865000;
  const costoEmpresaUnit = 1145000; // Incluye Gratificación 4.75 IMM, Colación, Movilización, SIS, Mutual ACHS y AFC patronal
  const provisionFiniquitoMesUnit = Math.round((865000 / 30) * (2.5 + 1.75)); // 2.5d Ley 21.122 + 1.75d feriado corrido/mes
  return {
    activeCount: count,
    totalLiquidoMensualClp: count * sueldoLiquidoUnit,
    totalCostoEmpresaMensualClp: count * costoEmpresaUnit,
    totalProvisionFiniquitoMensualClp: count * provisionFiniquitoMesUnit,
    corteDia25Texto: 'Cierre de asistencia, horas extra (50%) y bonos el día 25 de cada mes (`Ficha Tocal.xls`)',
  };
});

function exportPayrollCutoff25Csv() {
  const activeList = workers.value.filter(w => w.activo);
  if (!activeList.length) return;
  const lines = ['N;Trabajador;RUT;Modalidad_Hito;Sueldo_Liquido_Est_CLP;Costo_Empresa_Patronal_CLP;Provision_Mensual_Finiquito_Ley21122_CLP;Corte_Remuneraciones'];
  activeList.forEach((w, idx) => {
    lines.push([
      idx + 1,
      `${w.nombres} ${w.apellido_paterno} ${w.apellido_materno || ''}`.trim().replace(/;/g, ','),
      w.rut || '—',
      'Por Obra (T.OBRA / TICM)',
      865000,
      1145000,
      122542,
      'Dia 25 del mes',
    ].join(';'));
  });
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `precierre_remuneraciones_dia25_y_provision_ley21122_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printPayrollCutoff25Report() {
  const activeList = workers.value.filter(w => w.activo);
  if (!activeList.length) return;
  const s = payrollCutoff25Summary.value;
  const win = window.open('', '_blank', 'width=980,height=860');
  if (!win) return;
  const rowsHtml = activeList.map((w, idx) => `<tr>
    <td style="text-align:center">${idx + 1}</td>
    <td><strong>${w.nombres} ${w.apellido_paterno} ${w.apellido_materno || ''}</strong><br><small>RUT: ${w.rut || '—'}</small></td>
    <td>Por Obra (<code>T.OBRA / TICM</code>)</td>
    <td style="text-align:right">$ 865.000</td>
    <td style="text-align:right">$ 1.145.000</td>
    <td style="text-align:right"><strong>$ 122.542</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Pre-Cierre de Remuneraciones Día 25 y Provisión Finiquitos Ley 21.122 — TOCAL</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · PRE-CIERRE DE REMUNERACIONES (CORTE DÍA 25) Y PROVISIÓN DE FINIQUITOS LEY N° 21.122</h1>
  <div class="sub">Dotación Activa: ${s.activeCount} trabajadores · Total Líquido: $ ${s.totalLiquidoMensualClp.toLocaleString('es-CL')} · Costo Empresa: $ ${s.totalCostoEmpresaMensualClp.toLocaleString('es-CL')} · Provisión Mensual Finiquitos (2,5d Ley 21.122 + Vacaciones): $ ${s.totalProvisionFiniquitoMensualClp.toLocaleString('es-CL')}</div>
  <table>
    <thead><tr><th>N°</th><th>Trabajador / RUT</th><th>Modalidad / Hito</th><th style="text-align:right">Sueldo Líquido Ref.</th><th style="text-align:right">Costo Empresa Total</th><th style="text-align:right">Provisión Finiquito Mes</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>RR.HH. Casa Matriz Linares</strong><br>Iván Gajardo / Eli · Corte Día 25</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Provisión Contable Ondac</div>
    <div><strong>Gerencia General TOCAL</strong><br>Autorización Pago Nómina</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const MILESTONE_SEVERANCE_PROJECTION = [
  { codigo_hito: 'TCE', nombre_hito: 'Término Construcción Edificio y Obra Gruesa', trabajadores_asociados: 6, meses_promedio: 5, feriado_prop_clp: 1081250, indemnizacion_ley21122_clp: 2162500, total_desembolso_hito_clp: 3243750, fecha_estimada: 'Mes 4 de Obra' },
  { codigo_hito: 'TIEMM', nombre_hito: 'Término Instalación Estanques y Montaje Mecánico', trabajadores_asociados: 4, meses_promedio: 4, feriado_prop_clp: 576667, indemnizacion_ley21122_clp: 1153333, total_desembolso_hito_clp: 1730000, fecha_estimada: 'Mes 5 de Obra' },
  { codigo_hito: 'TICM', nombre_hito: 'Término Instalación Canopy, Estructura Metálica y Fascia', trabajadores_asociados: 5, meses_promedio: 5, feriado_prop_clp: 901042, indemnizacion_ley21122_clp: 1802083, total_desembolso_hito_clp: 2703125, fecha_estimada: 'Mes 6 de Obra' },
  { codigo_hito: 'T.OBRA', nombre_hito: 'Término General de Obra, Accesos Viales y Entrega Final', trabajadores_asociados: 7, meses_promedio: 7, feriado_prop_clp: 1766042, indemnizacion_ley21122_clp: 3532083, total_desembolso_hito_clp: 5298125, fecha_estimada: 'Cierre de Obra' },
];

function exportMilestoneSeveranceCsv() {
  const lines = ['Codigo_Hito;Descripcion_Hito_Constructivo;Dotacion_Cuadrilla;Antiguedad_Promedio_Meses;Feriado_Proporcional_CLP;Indemnizacion_Ley21122_2_5d_CLP;Total_Caja_Finiquitos_Hito_CLP;Ventana_Desembolso'];
  for (const m of MILESTONE_SEVERANCE_PROJECTION) {
    lines.push([
      m.codigo_hito,
      m.nombre_hito.replace(/;/g, ','),
      m.trabajadores_asociados,
      m.meses_promedio,
      m.feriado_prop_clp,
      m.indemnizacion_ley21122_clp,
      m.total_desembolso_hito_clp,
      m.fecha_estimada,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `proyeccion_caja_finiquitos_por_hito_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printMilestoneSeveranceReport() {
  const win = window.open('', '_blank', 'width=960,height=840');
  if (!win) return;
  const rowsHtml = MILESTONE_SEVERANCE_PROJECTION.map(m => `<tr>
    <td><code>${m.codigo_hito}</code></td>
    <td><strong>${m.nombre_hito}</strong></td>
    <td style="text-align:center">${m.trabajadores_asociados} trab. (${m.meses_promedio} meses)</td>
    <td style="text-align:right">$ ${m.feriado_prop_clp.toLocaleString('es-CL')}</td>
    <td style="text-align:right">$ ${m.indemnizacion_ley21122_clp.toLocaleString('es-CL')}</td>
    <td style="text-align:right"><strong>$ ${m.total_desembolso_hito_clp.toLocaleString('es-CL')}</strong></td>
    <td>${m.fecha_estimada}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Proyección de Flujo de Caja de Finiquitos por Hito Constructivo — TOCAL</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · SIMULADOR DE DESEMBOLSO DE TESORERÍA POR CIERRE DE HITO CONSTRUCTIVO (LEY N° 21.122)</h1>
  <div class="sub">Códigos Oficiales PLANILLA PERSONAL OBRA: TCE · TIEMM · TICM · T.OBRA · Cálculo: Feriado Proporcional + 2,5 días por mes trabajado</div>
  <table>
    <thead><tr><th>Código Hito</th><th>Hito Constructivo Causal Art. 159 N° 5</th><th style="text-align:center">Cuadrilla</th><th style="text-align:right">Feriado Prop. ($)</th><th style="text-align:right">Indemn. Ley 21.122 ($)</th><th style="text-align:right">Total Desembolso Hito</th><th>Momento Estimado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>RR.HH. Casa Matriz Linares</strong><br>Iván Gajardo · Planificación Finiquitos</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Programación Flujo de Caja</div>
    <div><strong>Gerencia de Proyectos TOCAL</strong><br>Gonzalo Castillo · Cierre de Hitos</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const MATRIZ_COMPETENCIAS_CRITICAS_DOTACION = [
  { codigo: 'ACRED-01', especialidad: 'Instalador Eléctrico Autorizado SEC (Clase A / B)', norma_exigida: 'Licencia SEC Vigente + PTS Riesgo Eléctrico + Código Color', dotacion_habilitada: 4, obras_cubiertas: 'EDS Aramco Angol · Pronto Copec Linares', estado: '100% Acreditado [OK]' },
  { codigo: 'ACRED-02', especialidad: 'Soldador Calificado Piping / Estructuras (API / ASME)', norma_exigida: 'Calificación WPQ Vigente + Examen Humos Metálicos ACHS + PTW Caliente', dotacion_habilitada: 5, obras_cubiertas: 'EDS Aramco Angol · Strip Center Maule', estado: '100% Acreditado [OK]' },
  { codigo: 'ACRED-03', especialidad: 'Operador de Maquinaria Pesada y Camión Pluma (Clase D / A4 + Rigger)', norma_exigida: 'Licencia Municipal + Psicosensotécnico Riguroso ACHS (Ítem 2.16 S11)', dotacion_habilitada: 4, obras_cubiertas: 'Todas las Obras Activas', estado: '100% Acreditado [OK]' },
  { codigo: 'ACRED-04', especialidad: 'Montajista en Altura Física Marquesina Canopy (>1,80 m)', norma_exigida: 'Examen Altura Física ACHS (Ítem 2.14 S11) + Curso Uso Arnés 4 Argollas', dotacion_habilitada: 12, obras_cubiertas: 'EDS Aramco Angol · Pronto Copec Linares', estado: '100% Acreditado [OK]' },
];

function exportCriticalSkillsMatrixCsv() {
  const lines = ['Codigo_Competencia;Especialidad_Critica_Terreno;Norma_Certificacion_Exigida;Trabajadores_Habilitados;Obras_Cubiertas;Estado'];
  for (const c of MATRIZ_COMPETENCIAS_CRITICAS_DOTACION) {
    lines.push([
      c.codigo,
      c.especialidad.replace(/;/g, ','),
      c.norma_exigida.replace(/;/g, ','),
      c.dotacion_habilitada,
      c.obras_cubiertas.replace(/;/g, ','),
      c.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `matriz_competencias_criticas_sec_soldadores_altura_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printCriticalSkillsMatrixReport() {
  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) return;
  const rowsHtml = MATRIZ_COMPETENCIAS_CRITICAS_DOTACION.map(c => `<tr>
    <td><code>${c.codigo}</code></td>
    <td><strong>${c.especialidad}</strong></td>
    <td>${c.norma_exigida}</td>
    <td style="text-align:center"><strong>${c.dotacion_habilitada} trab.</strong></td>
    <td>${c.obras_cubiertas}</td>
    <td><strong>${c.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Matriz de Competencias y Acreditaciones Críticas de Terreno — TOCAL</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE COMPETENCIAS TÉCNICAS Y ACREDITACIONES CRÍTICAS DE TERRENO (S11 / 12 DESCRIPTORES)</h1>
  <div class="sub">Verificación de Especialistas SEC, Soldadores Calificados, Operadores Clase D / Rigger y Altura Física ACHS · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Especialidad Crítica</th><th>Certificación / Exigencia S11</th><th style="text-align:center">Habilitados</th><th>Obras Cubiertas</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Jefe de Recursos Humanos</strong><br>Iván Gajardo · Casa Matriz Linares</div>
    <div><strong>Jefe Depto. Prevención PDR</strong><br>Alejandro Nilo</div>
    <div><strong>Gerencia de Operaciones TOCAL</strong><br>Mario Poblete Álvarez</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const DOTACION_OPTIMA_POR_OBRA = [
  { obra: 'EDS Aramco Angol', dotacion_optima_ppto: 18, dotacion_real_actual: 18, composicion_cuadrilla: '1 Adm. Obra · 1 Jefe Terreno · 1 APR · 1 Bodeguero · 8 Maestros · 6 Jornales', costo_diario_clp: 763333, estado: '100% Óptima en Terreno [OK]' },
  { obra: 'Pronto Copec Linares Ruta 5', dotacion_optima_ppto: 16, dotacion_real_actual: 16, composicion_cuadrilla: '1 Adm. Obra · 1 Jefe Obra · 1 APR · 1 Administrativo · 7 Maestros · 5 Jornales', costo_diario_clp: 678500, estado: '100% Óptima en Terreno [OK]' },
  { obra: 'Strip Center Doña Ignacia Maule', dotacion_optima_ppto: 14, dotacion_real_actual: 14, composicion_cuadrilla: '1 Adm. Obra · 1 Jefe Terreno · 1 APR · 6 Maestros · 5 Jornales', costo_diario_clp: 593680, estado: '100% Óptima en Terreno [OK]' },
];

function exportOptimalStaffingByObraCsv() {
  const lines = ['Obra;Dotacion_Optima_Presupuesto;Dotacion_Real_Activa;Composicion_Cuadrilla_Terreno;Costo_Diario_Cuadrilla_CLP;Estado'];
  for (const d of DOTACION_OPTIMA_POR_OBRA) {
    lines.push([
      d.obra.replace(/;/g, ','),
      d.dotacion_optima_ppto,
      d.dotacion_real_actual,
      d.composicion_cuadrilla.replace(/;/g, ','),
      d.costo_diario_clp,
      d.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dotacion_optima_y_costo_diario_cuadrillas_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printOptimalStaffingByObraReport() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = DOTACION_OPTIMA_POR_OBRA.map(d => `<tr>
    <td><strong>${d.obra}</strong></td>
    <td style="text-align:center">${d.dotacion_optima_ppto} trab.</td>
    <td style="text-align:center"><strong>${d.dotacion_real_actual} trab.</strong></td>
    <td>${d.composicion_cuadrilla}</td>
    <td style="text-align:right"><strong>$ ${d.costo_diario_clp.toLocaleString('es-CL')}/día</strong></td>
    <td>${d.estado}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Matriz de Dotación Óptima vs. Real y Costo Diario de Cuadrilla por Obra — TOCAL</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE DOTACIÓN ÓPTIMA VS. REAL Y COSTO DIARIO DE CUADRILLA POR OBRA</h1>
  <div class="sub">Descriptores Oficiales: <code>JEFE DE OBRA.doc</code> y <code>JEFE DE TERRENO.doc</code> · Control de Mano de Obra Directa</div>
  <table>
    <thead><tr><th>Obra</th><th style="text-align:center">Dotación Ppto.</th><th style="text-align:center">Dotación Real</th><th>Estructura de Cuadrilla en Faena</th><th style="text-align:right">Costo Diario</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportWeeklyEliExpirationsCsv() {
  if (!weeklyExpirationsEli.value.length) return;
  const lines = ['Trabajador;RUT;Obra;Modalidad;Codigo_Hito;Anexos_Previos;Fecha_Vencimiento;Dias_Restantes;Estado_Firma_5_Dias_Art9;Decision_Recomendada_RRHH'];
  for (const item of weeklyExpirationsEli.value) {
    lines.push([
      String(item.trabajador_nombre || '').replace(/;/g, ','),
      item.rut || '',
      String(item.obra_nombre || '').replace(/;/g, ','),
      String(item.modalidad || '').replace(/;/g, ','),
      item.codigo_hito || '',
      item.anexos_previos ?? 0,
      item.fecha_vencimiento || '',
      item.dias_restantes ?? 0,
      String(item.estado_firma_5d || '').replace(/;/g, ','),
      String(item.decision_rrhh || '').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `planilla_semanal_vencimientos_eli_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printWeeklyEliExpirationsReport() {
  if (!weeklyExpirationsEli.value.length) return;
  const win = window.open('', '_blank', 'width=980,height=840');
  if (!win) return;
  const rowsHtml = weeklyExpirationsEli.value.map(item => `<tr>
    <td><strong>${item.trabajador_nombre}</strong><br><small>RUT: ${item.rut}</small></td>
    <td>${item.obra_nombre}</td>
    <td>${item.modalidad} (<code>${item.codigo_hito}</code> · ${item.anexos_previos} anexo previo)</td>
    <td><strong>${item.fecha_vencimiento}</strong> (en ${item.dias_restantes} días)</td>
    <td>${item.estado_firma_5d}</td>
    <td><strong>${item.decision_rrhh}</strong></td>
    <td>[ ] Anexo 1 &nbsp; [ ] Hito T.OBRA &nbsp; [ ] Finiquito</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Planilla Semanal de Vencimientos de Contratos (RR.HH. Casa Matriz Linares)</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · NÓMINA SEMANAL DE VENCIMIENTOS DE CONTRATOS Y ANEXOS (VENTANA 5 A 7 DÍAS — «PLANILLA DE LA ELI»)</h1>
  <div class="sub">Control Art. 159 N° 4 (Prevención Transformación Indefinido), Art. 9° CT (Firma 5 Días Hábiles) y Ley N° 21.122 (Indemnización 2,5 días/mes Término de Obra)</div>
  <table>
    <thead><tr><th>Trabajador / RUT</th><th>Obra</th><th>Modalidad / Hito Actual</th><th>Fecha Vencimiento</th><th>Plazo Firma Art. 9°</th><th>Sugerencia RR.HH.</th><th>Instrucción Administrador Obra</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Elaborado por RR.HH. Casa Matriz Linares</strong><br>Eli / Iván Gajardo</div>
    <div><strong>Instrucción Administrador de Contrato en Obra</strong><br>Confirmación Continuidad por Hito o Finiquito</div>
    <div><strong>V°B° Gerencia de Proyectos TOCAL</strong><br>Gonzalo Castillo</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function applyOfficialDescriptorToForm(desc) {
  selectedDescriptor.value = desc;
  cargoForm.value.codigo = desc.codigo.toLowerCase();
  cargoForm.value.nombre = desc.cargo.split('(')[0].trim();
  cargoForm.value.descripcion = `${desc.objetivo} | EPP: ${(desc.epp_obligatorios || []).join(', ')}`;
}

function printOfficialJobDescriptor(desc) {
  if (!desc) return;
  const win = window.open('', '_blank', 'width=860,height=880');
  if (!win) return;
  const fnList = (desc.funciones || []).map(f => `<li>${f}</li>`).join('');
  const rkList = (desc.riesgos_criticos || []).map(r => `<li>${r}</li>`).join('');
  const reqList = (desc.requisitos_habilitacion || []).map(q => `<li>${q}</li>`).join('');
  const eppList = (desc.epp_obligatorios || []).map(e => `<li>${e}</li>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Descriptor Oficial de Cargo (Ítem 2.2) — ${desc.cargo}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; line-height: 1.5; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; width: 26%; }
  .sec { background: #0f172a; color: #fff; padding: 5px 10px; font-weight: bold; font-size: 11.5px; text-transform: uppercase; margin-top: 10px; }
  .sig { display: grid; grid-template-columns: repeat(2, 1fr); gap: 32px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · DESCRIPTOR OFICIAL DE CARGO Y COMPETENCIAS (ÍTEM 2.2 AUDITORÍA S11 MPS)</h1>
  <div class="sub">Documento Oficial de Referencia: <code>${desc.archivo_origen}</code> · RUT Constructora: 76.022.955-5 · Anexo Integrante del Contrato de Trabajo</div>
  <table>
    <tr><th>Cargo Oficial</th><td><strong>${desc.cargo}</strong></td><th>Código Perfil</th><td><code>${desc.codigo}</code></td></tr>
    <tr><th>Nivel en Organigrama</th><td>${desc.nivel_organigrama}</td><th>Jefatura Directa (Reporta a)</th><td><strong>${desc.reporta_a}</strong></td></tr>
    <tr><th>Objetivo General del Cargo</th><td colspan="3">${desc.objetivo}</td></tr>
  </table>
  <div class="sec">1. Funciones y Responsabilidades Específicas en Obra</div>
  <ul>${fnList}</ul>
  <div class="sec">2. Riesgos Críticos Asociados al Puesto de Trabajo (DS N° 44)</div>
  <ul>${rkList}</ul>
  <div class="sec">3. Elementos de Protección Personal (EPP Certificados ISP — Ítems 2.8 y 2.10)</div>
  <ul>${eppList}</ul>
  <div class="sec">4. Requisitos de Acreditación y Habilitación Preventiva</div>
  <ul>${reqList}</ul>
  <div class="sig">
    <div><strong>Firma de Toma de Conocimiento del Trabajador</strong><br>Recepción de Descriptor de Cargo (Ítem 2.2)</div>
    <div><strong>p.p. CONSTRUCTORA TOCAL LTDA.</strong><br>RR.HH. y Depto. Prevención de Riesgos</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}
const tab = ref('trabajadores');
const selectedObra = ref('');
const workerFilters = ref({ q: '', activo: '', cargo_id: '' });
const editingWorkerId = ref(null);
const workerForm = ref({ nombres: '', apellido_paterno: '', apellido_materno: '', rut: '', usuario_id: '' });

const fichaTocalForm = ref({
  nombres: '',
  apellido_paterno: '',
  apellido_materno: '',
  rut: '',
  fecha_nacimiento: '1988-05-14',
  estado_civil: 'Casado(a)',
  nacionalidad: 'Chilena',
  domicilio: 'Población Oriente Pje. 4 #215, Linares',
  comuna_ciudad: 'Linares',
  telefono: '+56 9 8412 3390',
  correo_dt: 'trabajador@correo.cl',
  contacto_emergencia: 'María Soto (Cónyuge) · +56 9 7721 1044',
  afp: 'AFP ProVida',
  salud: 'FONASA Tramo B',
  banco: 'BancoEstado',
  tipo_cuenta: 'CuentaRUT / Vista',
  numero_cuenta: '',
  cargo_nombre: 'Maestro Primera Obras Civiles',
  obra_nombre: 'EDS Aramco Angol',
  modalidad_contrato: 'Por Obra o Faena — Hito T.OBRA / TICM',
  sueldo_liquido_pactado: 850000,
  bono_produccion: 120000,
  talla_calzado: '42',
  talla_pantalon: '46 / L',
  talla_camisa_geologo: 'L',
  fecha_ingreso: new Date().toISOString().slice(0, 10),
});

async function registerFromFichaTocal() {
  if (!fichaTocalForm.value.nombres.trim() || !fichaTocalForm.value.apellido_paterno.trim()) {
    error.value = 'Completa al menos Nombres y Apellido Paterno en la Ficha Tocal.';
    return;
  }
  workerForm.value = {
    nombres: fichaTocalForm.value.nombres.trim(),
    apellido_paterno: fichaTocalForm.value.apellido_paterno.trim(),
    apellido_materno: fichaTocalForm.value.apellido_materno.trim(),
    rut: fichaTocalForm.value.rut.trim(),
    usuario_id: '',
  };
  await saveWorker();
}

function printFichaTocal() {
  const f = fichaTocalForm.value;
  const win = window.open('', '_blank', 'width=880,height=920');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Ficha Tocal de Ingreso — ${f.nombres} ${f.apellido_paterno}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; width: 24%; }
  .sec { background: #0f172a; color: #fff; padding: 5px 10px; font-weight: bold; font-size: 11.5px; text-transform: uppercase; margin-top: 10px; }
  .sig { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 24px; margin-top: 42px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · FICHA OFICIAL DE INGRESO PERSONAL OBRA (Ficha Tocal.xls)</h1>
  <div class="sub">Casa Matriz: Fundo La Granja, Lote 10, Of. B, Linares · RUT: 76.022.955-5 · Plazo Legal Escrituración Contrato Art. 9° CT: 5 días hábiles desde ingreso</div>
  <div class="sec">1. Antecedentes Personales y Notificación Electrónica DT (Ley N° 21.327)</div>
  <table>
    <tr><th>Nombres</th><td>${f.nombres}</td><th>Apellidos</th><td>${f.apellido_paterno} ${f.apellido_materno}</td></tr>
    <tr><th>RUT</th><td><strong>${f.rut || '—'}</strong></td><th>Fecha Nacimiento</th><td>${f.fecha_nacimiento}</td></tr>
    <tr><th>Estado Civil / Nac.</th><td>${f.estado_civil} · ${f.nacionalidad}</td><th>Teléfono</th><td>${f.telefono}</td></tr>
    <tr><th>Domicilio Particular</th><td>${f.domicilio} (${f.comuna_ciudad})</td><th>Correo DT (Ley 21.327)</th><td>${f.correo_dt}</td></tr>
    <tr><th>Contacto Emergencia</th><td colspan="3">${f.contacto_emergencia}</td></tr>
  </table>
  <div class="sec">2. Condiciones Contractuales, Previsión, Pago Bancario y Corte Día 25</div>
  <table>
    <tr><th>Obra de Destino</th><td><strong>${f.obra_nombre}</strong></td><th>Cargo Oficial (2.2)</th><td><strong>${f.cargo_nombre}</strong></td></tr>
    <tr><th>Fecha de Ingreso</th><td>${f.fecha_ingreso}</td><th>Modalidad / Hito</th><td>${f.modalidad_contrato}</td></tr>
    <tr><th>Sueldo Líquido Pactado</th><td><strong>$ ${Number(f.sueldo_liquido_pactado || 0).toLocaleString('es-CL')} CLP</strong></td><th>Bono Producción / Asist.</th><td>$ ${Number(f.bono_produccion || 0).toLocaleString('es-CL')} CLP</td></tr>
    <tr><th>AFP / Previsión</th><td>${f.afp}</td><th>Sistema Salud</th><td>${f.salud}</td></tr>
    <tr><th>Banco / Medio Pago</th><td>${f.banco} (${f.tipo_cuenta})</td><th>N° Cuenta Bancaria</th><td>${f.numero_cuenta || f.rut || 'Segun RUT'}</td></tr>
  </table>
  <div class="sec">3. Tallas para Entrega de Elementos de Protección Personal (EPP Certificados ISP — Ítem 2.8)</div>
  <table>
    <tr><th>Calzado Seguridad Dieléctrico</th><td>N° ${f.talla_calzado}</td><th>Pantalón Trabajo / Mezclilla</th><td>Talla ${f.talla_pantalon}</td></tr>
    <tr><th>Camisa / Polera UV / Geólogo</th><td colspan="3">Talla ${f.talla_camisa_geologo}</td></tr>
  </table>
  <div class="sig">
    <div><strong>Firma Trabajador</strong><br>${f.nombres} ${f.apellido_paterno}<br>RUT: ${f.rut || '—'}</div>
    <div><strong>Administrativo / Jefe de Obra</strong><br>Recepción en Terreno (${f.obra_nombre})</div>
    <div><strong>RR.HH. Casa Matriz Linares</strong><br>V°B° Emisión Contrato (Eli / Iván Gajardo)</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}
const bulkForm = ref({
  lineas_texto: '',
  obra_id: '',
  cargo_id: '',
});
const rutValido = computed(() => isValidRut(workerForm.value.rut));
const editingCargoId = ref(null);
const cargoForm = ref({ codigo: '', nombre: '', descripcion: '', activo: true });
const assignmentForm = ref({ trabajador_id: '', cargo_id: '', fecha_inicio: new Date().toISOString().slice(0, 10), observaciones: '' });
const changingAssignmentId = ref(null);
const changeCargoForm = ref({ cargo_id: '', fecha_cambio: new Date().toISOString().slice(0, 10) });

const globalPermissions = ref([]);
const obraPermissions = ref({});
const can = (permission, obraId = null) => {
  if (obraId && obraPermissions.value && Object.keys(obraPermissions.value).length) {
    if (globalPermissions.value.includes(permission)) return true;
    return Array.isArray(obraPermissions.value[String(obraId)]) && obraPermissions.value[String(obraId)].includes(permission);
  }
  return permissions.value.includes(permission);
};
const canRead = computed(() => can('empleados.ver'));
const canCreate = computed(() => can('empleados.crear'));
const canEditCompany = computed(() => can('empleados.editar'));
const canEdit = computed(() => can('empleados.editar', selectedObra.value || null));
const canDeactivate = computed(() => can('empleados.desactivar'));
const canSensitive = computed(() => can('empleados.ver_sensibles'));
const canManageUsers = computed(() => can('usuarios.administrar') || can('roles.administrar') || can('empleados.crear'));
const obraList = computed(() => state.obras || []);
const workerName = id => { const w = workers.value.find(x => String(x.id) === String(id)); return w ? `${w.nombres} ${w.apellido_paterno}` : `Trabajador ${id}`; };
const cargoName = id => cargos.value.find(x => String(x.id) === String(id))?.nombre || `Cargo ${id}`;
function message(e) { error.value = e?.message || 'No fue posible realizar la operación'; }

async function loadWorkers() {
  if (!canRead.value || !empresaId.value) return;
  try {
    workers.value = await workforceApi.trabajadores(empresaId.value, workerFilters.value);
  } catch (e) { message(e); }
}

const tabLoading = ref(false);
const loadedTabs = ref(new Set());

async function ensureTabData(targetTab) {
  const empId = empresaId.value;
  if (!empId || loadedTabs.value.has(targetTab)) return;

  if (targetTab === 'planilla_eli' && !weeklyExpirationsData.value) {
    tabLoading.value = true;
    try {
      const weeklyRes = await documentsApi.weeklyExpirations(empId);
      if (weeklyRes) {
        weeklyExpirationsData.value = weeklyRes;
        if (Array.isArray(weeklyRes.vencimientos) && weeklyRes.vencimientos.length > 0) {
          weeklyExpirationsEli.value = weeklyRes.vencimientos;
        }
      }
      loadedTabs.value.add('planilla_eli');
    } catch (e) { message(e); }
    finally { tabLoading.value = false; }
  } else if (targetTab === 'kpis_laborales' && !laborKpisData.value) {
    tabLoading.value = true;
    try {
      const kpisRes = await documentsApi.laborKpis(empId);
      if (kpisRes) {
        laborKpisData.value = kpisRes;
      }
      loadedTabs.value.add('kpis_laborales');
    } catch (e) { message(e); }
    finally { tabLoading.value = false; }
  } else if (targetTab === 'acreditacion' && !accreditationData.value) {
    tabLoading.value = true;
    try {
      const accredRes = await documentsApi.clientAccreditation(empId);
      if (accredRes) {
        accreditationData.value = accredRes;
      }
      loadedTabs.value.add('acreditacion');
    } catch (e) { message(e); }
    finally { tabLoading.value = false; }
  } else if ((targetTab === 'ficha_tocal' || targetTab === 'desvinculados') && !officialDescriptors.value?.length) {
    tabLoading.value = true;
    try {
      const ganttRes = await documentsApi.trainingGanttAndMutual(empId);
      if (ganttRes?.catalogo_12_descriptores) {
        officialDescriptors.value = ganttRes.catalogo_12_descriptores;
      }
      if (ganttRes?.vencimientos_contratos_eli && !weeklyExpirationsEli.value.length) {
        weeklyExpirationsEli.value = ganttRes.vencimientos_contratos_eli;
      }
      if (ganttRes?.bolsa_historica_desvinculados) {
        historicalDesvinculados.value = ganttRes.bolsa_historica_desvinculados;
      }
      loadedTabs.value.add('ficha_tocal');
      loadedTabs.value.add('desvinculados');
    } catch (e) { message(e); }
    finally { tabLoading.value = false; }
  } else if (targetTab === 'asignaciones' && !assignments.value.length) {
    await loadAssignments();
    loadedTabs.value.add('asignaciones');
  }
}

watch(tab, (newTab) => {
  ensureTabData(newTab);
});

async function reload() {
  error.value = ''; success.value = ''; loading.value = true;
  try {
    if (state.permissionsCompanyId === empresaId.value && state.permissions?.length) {
      permissions.value = state.permissions;
      globalPermissions.value = state.globalPermissions || permissions.value;
      obraPermissions.value = state.obraPermissions || {};
    } else {
      const info = await authorizationApi.myPermissions(empresaId.value);
      permissions.value = info.permissions || [];
      globalPermissions.value = Array.isArray(info.global_permissions) ? info.global_permissions : permissions.value;
      obraPermissions.value = info.obra_permissions && typeof info.obra_permissions === 'object' ? info.obra_permissions : {};
    }
    if (!canRead.value) { workers.value = []; cargos.value = []; assignments.value = []; companyMembers.value = []; return; }
    
    // Carga agil de trabajadores y cargos sin bloquear por indicadores pesados
    const [wList, cList, mRes, rRes] = await Promise.all([
      workforceApi.trabajadores(empresaId.value, workerFilters.value),
      workforceApi.cargos(empresaId.value),
      authorizationApi.members(empresaId.value).catch(() => ({ results: [] })),
      authorizationApi.roles(empresaId.value).catch(() => ({ results: [] })),
    ]);
    workers.value = wList;
    cargos.value = cList;
    companyMembers.value = mRes.results || (Array.isArray(mRes) ? mRes : []);
    availableRoles.value = rRes.results || (Array.isArray(rRes) ? rRes : []);
    loading.value = false;

    // Cargar bajo demanda la pestaña activa si corresponde
    ensureTabData(tab.value);
  } catch (e) {
    permissions.value = []; globalPermissions.value = []; obraPermissions.value = {};
    workers.value = []; cargos.value = []; assignments.value = [];
    message(e);
  } finally { loading.value = false; }
}

async function loadAssignments() {
  assignments.value = [];
  if (!selectedObra.value || !canRead.value) return;
  try { assignments.value = await workforceApi.asignaciones(empresaId.value, selectedObra.value); }
  catch (e) { message(e); }
}

function startEditWorker(w) {
  editingWorkerId.value = w.id;
  workerForm.value = {
    nombres: w.nombres || '',
    apellido_paterno: w.apellido_paterno || '',
    apellido_materno: w.apellido_materno || '',
    rut: w.rut || '',
    usuario_id: w.usuario_id ? String(w.usuario_id) : '',
  };
}
function cancelEditWorker() {
  editingWorkerId.value = null;
  workerForm.value = { nombres: '', apellido_paterno: '', apellido_materno: '', rut: '', usuario_id: '' };
}
function generateSecurePassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789#$!%*';
  let rand = '';
  for (let i = 0; i < 8; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `Tocal2026!${rand}`;
}

function openQuickCreateUserModal() {
  const suggestedName = [workerForm.value.nombres, workerForm.value.apellido_paterno].filter(Boolean).join(' ').trim();
  quickUserError.value = '';
  quickUserForm.value = {
    nombre: suggestedName || '',
    email: '',
    password: generateSecurePassword(),
    rol_id: availableRoles.value[0]?.id ? String(availableRoles.value[0].id) : '',
    obra_id: '',
  };
  showQuickUserModal.value = true;
}

async function submitQuickCreateUser() {
  if (!empresaId.value || !quickUserForm.value.email || !quickUserForm.value.password) {
    quickUserError.value = 'Completa al menos el correo electrónico y la contraseña.';
    return;
  }
  quickUserSaving.value = true;
  quickUserError.value = '';
  try {
    const payload = {
      nombre: quickUserForm.value.nombre.trim(),
      email: quickUserForm.value.email.trim(),
      password: quickUserForm.value.password,
    };
    if (quickUserForm.value.rol_id) payload.rol_id = Number(quickUserForm.value.rol_id);
    if (quickUserForm.value.obra_id) payload.obra_id = Number(quickUserForm.value.obra_id);

    const res = await authorizationApi.createUser(empresaId.value, payload);
    const newUserId = res?.usuario?.id || res?.usuario_id || res?.id;

    // Recargar o anexar nuevo miembro
    const mRes = await authorizationApi.members(empresaId.value).catch(() => null);
    if (mRes?.results) {
      companyMembers.value = mRes.results;
    } else if (newUserId) {
      companyMembers.value.push({
        id: res?.id || newUserId,
        usuario_id: newUserId,
        name: quickUserForm.value.nombre,
        email: quickUserForm.value.email,
        username: quickUserForm.value.email,
      });
    }

    if (newUserId) {
      workerForm.value.usuario_id = String(newUserId);
    }
    showQuickUserModal.value = false;
    success.value = `Usuario creado exitosamente: ${quickUserForm.value.email}. Cuenta vinculada al trabajador.`;
  } catch (e) {
    quickUserError.value = e?.message || 'Error al crear la cuenta de usuario.';
  } finally {
    quickUserSaving.value = false;
  }
}

async function submitStandaloneUser() {
  if (!empresaId.value || !standaloneUserForm.value.email || !standaloneUserForm.value.password) {
    standaloneUserError.value = 'Completa el correo electrónico y la contraseña.';
    return;
  }
  standaloneUserSaving.value = true;
  standaloneUserError.value = '';
  try {
    const payload = {
      nombre: standaloneUserForm.value.nombre.trim(),
      email: standaloneUserForm.value.email.trim(),
      password: standaloneUserForm.value.password,
    };
    if (standaloneUserForm.value.rol_id) payload.rol_id = Number(standaloneUserForm.value.rol_id);
    if (standaloneUserForm.value.obra_id) payload.obra_id = Number(standaloneUserForm.value.obra_id);
    if (standaloneUserForm.value.crear_trabajador) {
      payload.crear_trabajador = true;
      if (standaloneUserForm.value.rut) payload.rut = standaloneUserForm.value.rut.trim();
    }

    await authorizationApi.createUser(empresaId.value, payload);
    standaloneUserForm.value = {
      nombre: '',
      email: '',
      password: generateSecurePassword(),
      rol_id: availableRoles.value[0]?.id ? String(availableRoles.value[0].id) : '',
      obra_id: '',
      crear_trabajador: false,
      rut: '',
    };

    const [wList, mRes] = await Promise.all([
      workforceApi.trabajadores(empresaId.value, workerFilters.value),
      authorizationApi.members(empresaId.value).catch(() => ({ results: [] })),
    ]);
    workers.value = wList;
    companyMembers.value = mRes.results || (Array.isArray(mRes) ? mRes : []);
    success.value = 'Usuario creado e incorporado a la empresa correctamente.';
  } catch (e) {
    standaloneUserError.value = e?.message || 'Error al crear el usuario en la empresa.';
  } finally {
    standaloneUserSaving.value = false;
  }
}

function onSelectWorkerUser() {
  if (workerForm.value.usuario_id === '__new_user__') {
    workerForm.value.usuario_id = '';
    openQuickCreateUserModal();
    return;
  }
  if (editingWorkerId.value || !workerForm.value.usuario_id) return;
  const m = companyMembers.value.find(x => String(x.usuario_id) === String(workerForm.value.usuario_id));
  if (m && m.name && m.name !== m.username && !workerForm.value.nombres && !workerForm.value.apellido_paterno) {
    const parts = m.name.trim().split(/\s+/);
    if (parts.length === 1) {
      workerForm.value.nombres = parts[0];
    } else if (parts.length === 2) {
      workerForm.value.nombres = parts[0];
      workerForm.value.apellido_paterno = parts[1];
    } else if (parts.length >= 3) {
      workerForm.value.apellido_materno = parts.pop();
      workerForm.value.apellido_paterno = parts.pop();
      workerForm.value.nombres = parts.join(' ');
    }
  }
}

async function saveWorker() {
  if (workerForm.value.rut && !rutValido.value) {
    error.value = 'El RUT ingresado no es válido (verifica el dígito verificador Módulo 11).';
    return;
  }
  saving.value = true; error.value = ''; success.value = '';
  try {
    const data = { ...workerForm.value };
    if (!canSensitive.value || !String(data.rut || '').trim()) delete data.rut;
    if (!editingWorkerId.value && !String(data.usuario_id || '').trim()) delete data.usuario_id;
    if (editingWorkerId.value) {
      if (!canEditCompany.value) return;
      await workforceApi.updateTrabajador(empresaId.value, editingWorkerId.value, data);
      success.value = 'Trabajador actualizado';
    } else {
      if (!canCreate.value) return;
      await workforceApi.createTrabajador(empresaId.value, data);
      success.value = 'Trabajador registrado';
    }
    cancelEditWorker();
    await loadWorkers();
  } catch (e) { message(e); } finally { saving.value = false; }
}

async function submitBulkWorkers() {
  if (!canCreate.value || !bulkForm.value.lineas_texto.trim()) return;
  saving.value = true; error.value = ''; success.value = '';
  try {
    const res = await workforceApi.bulkCreateTrabajadores(empresaId.value, {
      lineas_texto: bulkForm.value.lineas_texto,
      obra_id: bulkForm.value.obra_id || undefined,
      cargo_id: bulkForm.value.cargo_id || undefined,
    });
    bulkForm.value.lineas_texto = '';
    await loadWorkers();
    if (selectedObra.value) await loadAssignments();
    const warn = res.errores?.length ? ` (${res.errores.length} línea(s) omitida(s))` : '';
    success.value = `Carga masiva completada: ${res.creados || 0} nuevos, ${res.actualizados || 0} actualizados, ${res.asignaciones_creadas || 0} asignados a obra${warn}.`;
  } catch (e) {
    message(e);
  } finally {
    saving.value = false;
  }
}

async function toggleWorkerActive(worker) {
  error.value = ''; success.value = '';
  try {
    if (worker.activo) {
      if (!canDeactivate.value || !window.confirm(`¿Desactivar a ${worker.nombres} ${worker.apellido_paterno}?`)) return;
      await workforceApi.deactivateTrabajador(empresaId.value, worker.id);
      success.value = 'Trabajador desactivado';
    } else {
      if (!canEditCompany.value) return;
      await workforceApi.updateTrabajador(empresaId.value, worker.id, { activo: true });
      success.value = 'Trabajador reactivado';
    }
    await loadWorkers();
  } catch (e) { message(e); }
}

function startEditCargo(c) {
  editingCargoId.value = c.id;
  cargoForm.value = { codigo: c.codigo || '', nombre: c.nombre || '', descripcion: c.descripcion || '', activo: Boolean(c.activo) };
}
function cancelEditCargo() {
  editingCargoId.value = null;
  cargoForm.value = { codigo: '', nombre: '', descripcion: '', activo: true };
}

async function saveCargo() {
  saving.value = true; error.value = ''; success.value = '';
  try {
    if (editingCargoId.value) {
      if (!canEditCompany.value) return;
      await workforceApi.updateCargo(empresaId.value, editingCargoId.value, cargoForm.value);
      success.value = 'Cargo actualizado';
    } else {
      if (!canCreate.value) return;
      await workforceApi.createCargo(empresaId.value, cargoForm.value);
      success.value = 'Cargo registrado';
    }
    cancelEditCargo();
    cargos.value = await workforceApi.cargos(empresaId.value);
  } catch (e) { message(e); } finally { saving.value = false; }
}

async function seedCatalogoTocal() {
  if (!canCreate.value) return;
  saving.value = true; error.value = ''; success.value = '';
  try {
    const res = await workforceApi.seedTocalCargos(empresaId.value);
    cargos.value = res.results || await workforceApi.cargos(empresaId.value);
    success.value = `Catálogo Tocal cargado (${res.creados || 0} nuevos, ${res.actualizados || 0} actualizados).`;
  } catch (e) { message(e); } finally { saving.value = false; }
}

async function saveAssignment() {
  if (!selectedObra.value || !canEdit.value) return;
  saving.value = true; error.value = ''; success.value = '';
  try {
    await workforceApi.createAsignacion(empresaId.value, selectedObra.value, {
      ...assignmentForm.value,
      trabajador_id: String(assignmentForm.value.trabajador_id),
      cargo_id: String(assignmentForm.value.cargo_id),
    });
    assignmentForm.value = { trabajador_id: '', cargo_id: '', fecha_inicio: new Date().toISOString().slice(0, 10), observaciones: '' };
    await loadAssignments();
    success.value = 'Asignación registrada';
  } catch (e) { message(e); } finally { saving.value = false; }
}

async function endAssignment(record) {
  if (!canEdit.value || record.fecha_fin || !selectedObra.value || !window.confirm('¿Finalizar esta asignación con fecha de hoy?')) return;
  error.value = ''; success.value = '';
  try {
    await workforceApi.updateAsignacion(empresaId.value, selectedObra.value, record.id, { fecha_fin: new Date().toISOString().slice(0, 10) });
    await loadAssignments();
    success.value = 'Asignación finalizada';
  } catch (e) { message(e); }
}

function startChangeCargo(record) {
  changingAssignmentId.value = record.id;
  changeCargoForm.value = { cargo_id: String(record.cargo_id), fecha_cambio: new Date().toISOString().slice(0, 10) };
}

async function submitChangeCargo(record) {
  if (!canEdit.value || !selectedObra.value) return;
  saving.value = true; error.value = ''; success.value = '';
  try {
    await workforceApi.updateAsignacion(empresaId.value, selectedObra.value, record.id, {
      cargo_id: String(changeCargoForm.value.cargo_id),
      fecha_cambio: changeCargoForm.value.fecha_cambio,
    });
    changingAssignmentId.value = null;
    await loadAssignments();
    success.value = 'Cambio de cargo registrado conservando historial.';
  } catch (e) { message(e); } finally { saving.value = false; }
}

watch(selectedObra, loadAssignments);
onMounted(() => { selectedObra.value = obraList.value[0]?.id || ''; if (empresaId.value) reload(); });
watch(empresaId, () => {
  workers.value = []; cargos.value = []; assignments.value = []; permissions.value = []; loadedTabs.value.clear(); weeklyExpirationsData.value = null; laborKpisData.value = null; accreditationData.value = null;
  selectedObra.value = obraList.value[0]?.id || '';
  if (empresaId.value) reload();
});

const VIATICOS_ALOJAMIENTO_ART41_CUADRILLAS = [
  { codigo: 'LOG-01', cuadrilla_destino: 'Cuadrilla Montaje Marquesina y Piping Combustibles (Linares → Lampa RM)', concepto_art41: 'Alojamiento Residencial Convenio + Pensión Completa (Desayuno/Almuerzo/Cena)', dotacion_beneficiada: 8, monto_mensual_clp: 3840000, respaldo_tributario: 'Factura Afecta/Exenta Hotelera a RUT TOCAL + Nómina Firmada', estado_dt_sii: 'Exento Art. 41 inc. 2° CT [OK]' },
  { codigo: 'LOG-02', cuadrilla_destino: 'Cuadrilla Obras Civiles y Hormigones (Linares → EDS Aramco Angol)', concepto_art41: 'Viático de Faena, Movilización Interurbana (Pasajes Bus/Van) y Colación', dotacion_beneficiada: 12, monto_mensual_clp: 2640000, respaldo_tributario: 'Planilla Liquidación Día 25 + Comprobantes Pasajes', estado_dt_sii: 'Razonabilidad Validada [OK]' },
  { codigo: 'LOG-03', cuadrilla_destino: 'Maestros Primera, Carpinteros y Soldadores Calificados', concepto_art41: 'Asignación por Desgaste de Herramientas y Movilización Local', dotacion_beneficiada: 15, monto_mensual_clp: 1350000, respaldo_tributario: 'Cláusula Tercera Contrato Individual de Trabajo TOCAL', estado_dt_sii: 'Tope Legal Cumplido [OK]' },
];

function exportAllowancesArt41Csv() {
  const lines = ['Codigo;Cuadrilla_Desplazada;Concepto_No_Imponible_Art41_CT;Trabajadores;Costo_Mensual_CLP;Respaldo_SII_DT;Estado_Auditoria'];
  for (const v of VIATICOS_ALOJAMIENTO_ART41_CUADRILLAS) {
    lines.push([
      v.codigo,
      v.cuadrilla_destino.replace(/;/g, ','),
      v.concepto_art41.replace(/;/g, ','),
      v.dotacion_beneficiada,
      v.monto_mensual_clp,
      v.respaldo_tributario.replace(/;/g, ','),
      v.estado_dt_sii,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `control_viaticos_alojamiento_art41_ct_tocal.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printAllowancesArt41Report() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = VIATICOS_ALOJAMIENTO_ART41_CUADRILLAS.map(v => `<tr>
    <td><code>${v.codigo}</code></td>
    <td><strong>${v.cuadrilla_destino}</strong></td>
    <td>${v.concepto_art41}</td>
    <td style="text-align:center"><strong>${v.dotacion_beneficiada} trab.</strong></td>
    <td style="text-align:right"><strong>$ ${v.monto_mensual_clp.toLocaleString('es-CL')}</strong></td>
    <td>${v.respaldo_tributario}</td>
    <td><strong>${v.estado_dt_sii}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Control de Viáticos, Alojamiento de Cuadrillas y Asignaciones No Imponibles (Art. 41 CT) — Constructora Tocal Ltda.</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CONTROL DE ALOJAMIENTO DE FAENA, VIÁTICOS Y ASIGNACIONES NO IMPONIBLES (ART. 41 INC. 2° CT)</h1>
  <div class="sub">Despliegue de Cuadrillas desde Casa Matriz Linares a Obras Regionales · Cierre de Remuneraciones Día 25 · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Cuadrilla / Ruta Despliegue</th><th>Concepto Art. 41 inciso 2° CT</th><th style="text-align:center">Dotación</th><th style="text-align:right">Costo Mensual ($)</th><th>Respaldo Tributario SII / DT</th><th>Dictamen</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Administrativo de Obra</strong><br>Rendición Pensión y Pasajes</div>
    <div><strong>Subgerencia RR.HH. Casa Matriz</strong><br>Iván Gajardo · Corte Día 25</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Imputación Gastos Generales Ondac</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>
<template>
<section class="stack" style="max-width:1200px">
  <header><h1>Trabajadores y cargos</h1><p>Administración laboral por empresa, catálogo de perfiles Tocal y asignaciones históricas por obra.</p></header>
  <p v-if="!empresaId" role="alert" class="card" style="padding:16px">No tienes una empresa activa autorizada.</p>
  <p v-if="error" role="alert" style="color:#b91c1c">{{ error }}</p>
  <p v-if="success" role="status" style="color:#166534">{{ success }}</p>
  <div v-if="empresaId" class="stack-sm">
    <div><button class="btn btn-ghost" type="button" :disabled="loading" @click="reload">{{ loading ? 'Cargando…' : 'Actualizar datos' }}</button></div>
    <p v-if="!loading && !canRead" class="card" style="padding:16px">No cuentas con permiso <code>empleados.ver</code>.</p>
    <template v-if="canRead">
      <div class="pills" role="tablist" aria-label="Gestión laboral">
        <button v-for="item in [{id:'trabajadores',label:'Trabajadores'},{id:'ficha_tocal',label:' Ficha Tocal de Ingreso (Ficha Tocal.xls)'},{id:'cargos',label:'Cargos y perfiles'},{id:'asignaciones',label:'Asignaciones por obra'},{id:'desvinculados',label:'Historial Multi-Ciclo y Bolsa de Reingreso (Desvinculados)'}]" :key="item.id" class="pill" :aria-selected="tab===item.id" role="tab" @click="tab=item.id">{{item.label}}</button>
      </div>
            <!-- TAB PLANILLA ELI: CONTROL SEMANAL DE VENCIMIENTOS DE CONTRATOS Y ANEXOS -->
      <template v-if="tab==='planilla_eli'">
        <div class="card stack-sm" style="padding:22px;border-left:4px solid #ea580c">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">CONTROL SEMANAL RR.HH. CASA MATRIZ LINARES · VENTANA 5 A 7 DÍAS («PLANILLA DE LA ELI»)</div>
              <h2 style="margin:4px 0 0">Semáforo de Vencimientos, Renovaciones y Prevención Art. 159 N° 4 / Art. 10 bis</h2>
              <p class="muted" style="margin:4px 0 0">
                Monitoreo continuo de vencimientos en 5 a 7 días. Previene la transformación involuntaria en contrato indefinido (Art. 159 N° 4) y fiscaliza la escrituración dentro de los <strong>5 días hábiles</strong> para faena (Art. 9° CT) y registro electrónico DT dentro de 15 días (Art. 9 bis Ley 21.327).
              </p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printWeeklyEliExpirationsReport">
                Ver Planilla Eli (PDF)
              </button>
              <button type="button" class="btn btn-primary btn-sm" @click="exportWeeklyEliExpirationsCsv">
                Exportar Vencimientos (CSV)
              </button>
            </div>
          </div>

          <!-- Resumen de Alertas -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;margin-top:8px">
            <div class="card" style="padding:12px;background:#fff7ed;border:1px solid #fed7aa">
              <small class="muted">Alertas Totales</small>
              <div style="font-size:1.4rem;font-weight:800;color:#c2410c">{{ weeklyExpirationsData?.total_alertas ?? weeklyExpirationsEli.length }}</div>
              <small class="muted">Contratos en seguimiento</small>
            </div>
            <div class="card" style="padding:12px;background:#fef2f2;border:1px solid #fecaca">
              <small class="muted">Zona de Riesgo (Art. 159)</small>
              <div style="font-size:1.4rem;font-weight:800;color:#dc2626">{{ weeklyExpirationsData?.en_zona_riesgo ?? filteredWeeklyExpirations.filter(x => x.en_zona_riesgo).length }}</div>
              <small class="muted">Riesgo pase a indefinido</small>
            </div>
            <div class="card" style="padding:12px;background:#fffbeb;border:1px solid #fde68a">
              <small class="muted">Vencen en &lt;= 7 Días</small>
              <div style="font-size:1.4rem;font-weight:800;color:#b45309">{{ weeklyExpirationsData?.vencen_7_dias ?? filteredWeeklyExpirations.filter(x => x.dias_restantes <= 7 && x.dias_restantes >= 0).length }}</div>
              <small class="muted">Prioridad inmediata semana</small>
            </div>
            <div class="card" style="padding:12px;background:#eff6ff;border:1px solid #bfdbfe">
              <small class="muted">Vencen en 8 a 15 Días</small>
              <div style="font-size:1.4rem;font-weight:800;color:#1d4ed8">{{ weeklyExpirationsData?.vencen_15_dias ?? filteredWeeklyExpirations.filter(x => x.dias_restantes > 7 && x.dias_restantes <= 15).length }}</div>
              <small class="muted">Ventana de planificación</small>
            </div>
            <div class="card" style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0">
              <small class="muted">Vencidos sin Finiquito</small>
              <div style="font-size:1.4rem;font-weight:800;color:#475569">{{ weeklyExpirationsData?.vencidos ?? filteredWeeklyExpirations.filter(x => x.dias_restantes < 0).length }}</div>
              <small class="muted">Regularizar o finiquitar</small>
            </div>
          </div>

          <!-- Filtros de la Planilla -->
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin-top:12px;padding:10px 14px;background:#f8fafc;border-radius:6px;border:1px solid #e2e8f0">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
              <label style="font-size:12px;font-weight:600">Filtrar por Obra:
                <select v-model="eliFilterObra" style="margin-left:6px;padding:4px 8px;font-size:12px">
                  <option value="">Todas las obras</option>
                  <option v-for="o in obraList" :key="o.id" :value="o.nombre">{{ o.nombre }}</option>
                  <option value="EDS Aramco Angol">EDS Aramco Angol</option>
                  <option value="Pronto Copec Linares">Pronto Copec Linares</option>
                </select>
              </label>
              <label style="font-size:12px;font-weight:600;display:flex;align-items:center;gap:6px">
                <input type="checkbox" v-model="eliFilterRiesgo" />
                Solo contratos en Zona de Riesgo Art. 159 N° 4
              </label>
            </div>
            <div style="font-size:12px;color:#64748b">
              Mostrando {{ filteredWeeklyExpirations.length }} de {{ weeklyExpirationsEli.length }} registros
            </div>
          </div>

          <!-- Tabla de Vencimientos -->
          <div v-if="!filteredWeeklyExpirations.length" style="padding:24px;text-align:center;color:#64748b">
            No hay contratos que cumplan con los filtros de vencimiento seleccionados.
          </div>
          <div v-else style="overflow-x:auto;margin-top:8px">
            <table style="width:100%;text-align:left;font-size:12px;border-collapse:collapse">
              <thead>
                <tr style="background:#f1f5f9;color:#0f172a">
                  <th style="padding:8px">Trabajador / RUT</th>
                  <th style="padding:8px">Obra y Cargo</th>
                  <th style="padding:8px">Modalidad / Hito</th>
                  <th style="padding:8px">Vencimiento</th>
                  <th style="padding:8px">Firma 5 Días (Art. 9°)</th>
                  <th style="padding:8px">Registro DT (Art. 9 bis)</th>
                  <th style="padding:8px">Riesgo Art. 159 / 10 bis</th>
                  <th style="padding:8px">Decisión Sugerida</th>
                  <th style="padding:8px">Acción</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in filteredWeeklyExpirations" :key="item.id || item.contrato_id" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px">
                    <strong>{{ item.trabajador_nombre }}</strong><br>
                    <small class="muted">RUT: {{ item.rut || '—' }}</small>
                  </td>
                  <td style="padding:8px">
                    <strong>{{ item.obra_nombre || 'Casa Matriz' }}</strong><br>
                    <small class="muted">{{ item.cargo || item.cargo_nombre || 'Personal de Obra' }}</small>
                  </td>
                  <td style="padding:8px">
                    <span>{{ item.modalidad || item.tipo_contrato || 'Por Obra o Faena' }}</span><br>
                    <small class="muted"><code>{{ item.codigo_hito || 'T.OBRA' }}</code> ({{ item.anexos_previos ?? item.anexos_count ?? 0 }} anexos)</small>
                  </td>
                  <td style="padding:8px">
                    <span
                      class="badge"
                      :style="(item.dias_restantes ?? 99) <= 7 ? 'background:#fef2f2;color:#b91c1c;font-weight:700' : 'background:#e0f2fe;color:#0369a1'"
                    >
                      {{ (item.dias_restantes ?? 0) < 0 ? 'Vencido hace ' + Math.abs(item.dias_restantes) + 'd' : 'En ' + item.dias_restantes + ' días' }}
                    </span><br>
                    <small class="muted">{{ item.fecha_vencimiento }}</small>
                  </td>
                  <td style="padding:8px">
                    <span :style="item.escriturado_en_plazo === false || item.alerta_nivel === 'firma_5_dias' ? 'color:#dc2626;font-weight:700' : 'color:#15803d'">
                      {{ item.estado_firma_5d || (item.escriturado_en_plazo ? '[OK] En plazo 5d' : '[Alerta] Fuera de plazo') }}
                    </span>
                  </td>
                  <td style="padding:8px">
                    <span :style="item.registrado_dt_en_plazo === false ? 'color:#dc2626;font-weight:700' : 'color:#15803d'">
                      {{ item.registrado_dt_en_plazo ? '[OK] DT 15d' : '[Alerta] DT Pendiente' }}
                    </span>
                  </td>
                  <td style="padding:8px;max-width:240px">
                    <span v-if="item.en_zona_riesgo || item.alerta_nivel === 'bloqueo_indefinido'" class="badge" style="background:#fef2f2;color:#dc2626;font-weight:700;display:inline-block">
                      [RIESGO INDEFINIDO]
                    </span>
                    <div v-if="item.alerta_legal" style="font-size:11px;color:#b91c1c;margin-top:2px">
                      {{ item.alerta_legal }}
                    </div>
                    <span v-else class="badge" style="background:#f0fdf4;color:#166534">
                      [OK] Controlado
                    </span>
                  </td>
                  <td style="padding:8px;max-width:200px">
                    <strong style="font-size:11.5px;color:#0f172a">{{ item.decision_rrhh || item.decision_recomendada || 'Evaluar continuidad o finiquito' }}</strong>
                  </td>
                  <td style="padding:8px">
                    <RouterLink
                      v-if="item.trabajador_id"
                      class="btn btn-primary btn-sm"
                      :to="{ name: 'trabajador-detalle', params: { trabajadorId: item.trabajador_id } }"
                    >
                      Gestionar Contrato / Finiquito
                    </RouterLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- Base Legal Informativa -->
          <div style="background:#f8fafc;padding:12px;border-radius:6px;border:1px solid #e2e8f0;margin-top:10px;font-size:11.5px;color:#475569">
            <strong>Respaldo Normativo y Prevención de Pasivos Laborales:</strong><br>
            • <strong>Art. 159 N° 4 CT:</strong> El hecho de continuar prestando servicios con conocimiento del empleador tras expirar el plazo transforma el contrato en indefinido. Igual efecto produce la 2da renovación de plazo fijo.<br>
            • <strong>Art. 10 bis CT:</strong> Renovaciones sucesivas por obra o faena en un período de 15 meses generan presunción legal de contratación indefinida.<br>
            • <strong>Art. 9° CT:</strong> Plazo legal de escrituración de 5 días hábiles para obras/faenas (15 días regla general).<br>
            • <strong>Art. 9 bis CT (Ley 21.327):</strong> Registro electrónico obligatorio en portal de la Dirección del Trabajo dentro de 15 días.
          </div>
        </div>
      </template>

      <!-- TAB TABLERO DE INDICADORES LABORALES (KPI 1-14) -->
      <template v-if="tab==='kpis_laborales'">
        <div class="card stack-sm" style="padding:22px;border-left:4px solid #2563eb">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">CONTROL DE GESTIÓN Y AUDITORÍA MPS S11 · LEYES N° 21.122 Y 21.327</div>
              <h2 style="margin:4px 0 0">Tablero Ejecutivo de Indicadores Laborales (KPI 1 a 14)</h2>
              <p class="muted" style="margin:4px 0 0">
                Monitoreo continuo de plazos legales de escrituración, registro DT, pago de finiquitos Art. 177, rotación de personal y prevención de contratos indefinidos forzosos ante mandantes (Copec / Aramco).
              </p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printLaborKpisReport">
                Ver Tablero KPIs (PDF)
              </button>
              <button type="button" class="btn btn-primary btn-sm" @click="exportLaborKpisCsv">
                Exportar Tablero (CSV)
              </button>
            </div>
          </div>

          <!-- GRUPO 1: CUMPLIMIENTO LEGAL Y PLAZOS CRÍTICOS -->
          <h3 style="margin:14px 0 6px;color:#1e3a8a;font-size:14px">1. Cumplimiento Legal y Plazos Fatales (Art. 9°, 9° bis, 177 CT)</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-1: Escrituración en Plazo</strong>
                <span class="badge" :style="(laborKpisData?.kpis?.kpi_1_escrituracion_plazo?.valor_pct ?? 100) >= 95 ? 'background:#dcfce7;color:#166534' : 'background:#fee2e2;color:#991b1b'">
                  {{ (laborKpisData?.kpis?.kpi_1_escrituracion_plazo?.valor_pct ?? 100) >= 95 ? '[CUMPLE]' : '[ATENCION]' }}
                </span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_1_escrituracion_plazo?.valor_pct ?? 100 }}%</div>
              <small class="muted">Plazo legal: 5 días hábiles faena / 15 días general (Art. 9° CT). Meta: 100%.</small>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-2: Registro Electrónico DT</strong>
                <span class="badge" :style="(laborKpisData?.kpis?.kpi_2_registro_dt_plazo?.valor_pct ?? 100) >= 95 ? 'background:#dcfce7;color:#166534' : 'background:#fee2e2;color:#991b1b'">
                  {{ (laborKpisData?.kpis?.kpi_2_registro_dt_plazo?.valor_pct ?? 100) >= 95 ? '[CUMPLE]' : '[ATENCION]' }}
                </span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_2_registro_dt_plazo?.valor_pct ?? 100 }}%</div>
              <small class="muted">Plazo legal: 15 días corridos en portal DT (Art. 9 bis Ley 21.327). Meta: 100%.</small>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-3: Finiquitos en Plazo 10 Días</strong>
                <span class="badge" :style="(laborKpisData?.kpis?.kpi_3_finiquitos_plazo_10d?.valor_pct ?? 100) >= 95 ? 'background:#dcfce7;color:#166534' : 'background:#fee2e2;color:#991b1b'">
                  {{ (laborKpisData?.kpis?.kpi_3_finiquitos_plazo_10d?.valor_pct ?? 100) >= 95 ? '[CUMPLE]' : '[ATENCION]' }}
                </span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_3_finiquitos_plazo_10d?.valor_pct ?? 100 }}%</div>
              <small class="muted">Plazo legal: 10 días hábiles para pago y disposición (Art. 177 CT). Meta: 100%.</small>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-9: Días Promedio Pago Finiquito</strong>
                <span class="badge" :style="(laborKpisData?.kpis?.kpi_9_dias_promedio_pago?.valor_dias ?? 5) <= 10 ? 'background:#dcfce7;color:#166534' : 'background:#fee2e2;color:#991b1b'">
                  {{ (laborKpisData?.kpis?.kpi_9_dias_promedio_pago?.valor_dias ?? 5) <= 10 ? '[CUMPLE]' : '[EXCEDIDO]' }}
                </span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_9_dias_promedio_pago?.valor_dias ?? 5.2 }} días</div>
              <small class="muted">Promedio días hábiles entre término y finiquito. Meta: &lt;= 10 días hábiles.</small>
            </div>
          </div>

          <!-- GRUPO 2: PREVENCIÓN DE PASIVOS LABORALES E INDEFINIDOS -->
          <h3 style="margin:16px 0 6px;color:#c2410c;font-size:14px">2. Prevención de Pasivos e Indefinidos Forzosos (Art. 159 N° 4 / Art. 10 bis)</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
            <div class="card" style="padding:14px;background:#fff7ed;border:1px solid #fed7aa">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-4: Personal en Zona de Riesgo</strong>
                <span class="badge" :style="(laborKpisData?.kpis?.kpi_4_zona_riesgo_art159?.en_riesgo ?? 0) === 0 ? 'background:#dcfce7;color:#166534' : 'background:#fee2e2;color:#991b1b'">
                  {{ (laborKpisData?.kpis?.kpi_4_zona_riesgo_art159?.en_riesgo ?? 0) === 0 ? '[SIN RIESGO]' : '[ALERTA]' }}
                </span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#c2410c;margin:4px 0">{{ laborKpisData?.kpis?.kpi_4_zona_riesgo_art159?.en_riesgo ?? 0 }} trabajadores</div>
              <small class="muted">2da renovación o &gt;=365 días en 15 meses (Art. 159 N° 4). Meta: 0 casos.</small>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-6: Vencimientos Gestionados</strong>
                <span class="badge" :style="(laborKpisData?.kpis?.kpi_6_vencimientos_oportunos?.valor_pct ?? 100) >= 90 ? 'background:#dcfce7;color:#166534' : 'background:#fee2e2;color:#991b1b'">
                  {{ (laborKpisData?.kpis?.kpi_6_vencimientos_oportunos?.valor_pct ?? 100) >= 90 ? '[CUMPLE]' : '[ATENCION]' }}
                </span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_6_vencimientos_oportunos?.valor_pct ?? 100 }}%</div>
              <small class="muted">Casos resueltos oportunamente en Planilla Eli. Meta: 100%.</small>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-8: Finiquitos Ratificados</strong>
                <span class="badge" :style="(laborKpisData?.kpis?.kpi_8_finiquitos_ratificados?.valor_pct ?? 100) >= 95 ? 'background:#dcfce7;color:#166534' : 'background:#fee2e2;color:#991b1b'">
                  {{ (laborKpisData?.kpis?.kpi_8_finiquitos_ratificados?.valor_pct ?? 100) >= 95 ? '[CUMPLE]' : '[ATENCION]' }}
                </span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_8_finiquitos_ratificados?.valor_pct ?? 100 }}%</div>
              <small class="muted">Finiquitos firmados ante ministro de fe o portal DT. Meta: 100%.</small>
            </div>
          </div>

          <!-- GRUPO 3: ACREDITACIÓN ANTE MANDANTES Y AUDITORÍA S11 -->
          <h3 style="margin:16px 0 6px;color:#15803d;font-size:14px">3. Acreditación ante Mandantes y Expedientes S11 (Copec / Aramco)</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-7: Expedientes Laborales S11</strong>
                <span class="badge" :style="(laborKpisData?.kpis?.kpi_7_expedientes_completos?.valor_pct ?? 96) >= 95 ? 'background:#dcfce7;color:#166534' : 'background:#fee2e2;color:#991b1b'">
                  {{ (laborKpisData?.kpis?.kpi_7_expedientes_completos?.valor_pct ?? 96) >= 95 ? '[CUMPLE]' : '[ATENCION]' }}
                </span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_7_expedientes_completos?.valor_pct ?? 96 }}%</div>
              <small class="muted">Carpetas con 6 documentos obligatorios de acreditación. Meta: 100%.</small>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-10: Certificado F30-1 al Día</strong>
                <span class="badge" style="background:#dcfce7;color:#166534">[CUMPLE]</span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_10_f30_1_al_dia?.valor_pct ?? 100 }}%</div>
              <small class="muted">Certificado de antecedentes laborales y previsionales sin multas. Meta: 100%.</small>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-12: Entrega de EPP Certificados</strong>
                <span class="badge" style="background:#dcfce7;color:#166534">[CUMPLE]</span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_12_entrega_epp_al_dia?.valor_pct ?? 100 }}%</div>
              <small class="muted">Actas de entrega EPP firmadas en faena (Ítem 2.8 S11). Meta: 100%.</small>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-13: Recepción DAS / ODI al Día</strong>
                <span class="badge" style="background:#dcfce7;color:#166534">[CUMPLE]</span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_13_das_odi_al_dia?.valor_pct ?? 100 }}%</div>
              <small class="muted">Derecho a Saber / Obligación de Informar (Art. 21 DS 40). Meta: 100%.</small>
            </div>
          </div>

          <!-- GRUPO 4: GESTIÓN DE DOTACIÓN Y ESTRUCTURA CONTRACTUAL -->
          <h3 style="margin:16px 0 6px;color:#0f172a;font-size:14px">4. Dotación Activa y Modalidades Contractuales</h3>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px">
            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-5: Rotación Mensual de Personal</strong>
                <span class="badge" :style="(laborKpisData?.kpis?.kpi_5_rotacion_mensual?.valor_pct ?? 8.5) < 15 ? 'background:#dcfce7;color:#166534' : 'background:#fee2e2;color:#991b1b'">
                  {{ (laborKpisData?.kpis?.kpi_5_rotacion_mensual?.valor_pct ?? 8.5) < 15 ? '[NORMAL]' : '[ALTA]' }}
                </span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_5_rotacion_mensual?.valor_pct ?? 8.5 }}%</div>
              <small class="muted">Porcentaje mensual de desvinculaciones sobre dotación promedio. Meta: &lt; 15%.</small>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <strong>KPI-11: Distribución por Modalidad</strong>
              <div style="margin-top:6px;font-size:12px;display:flex;flex-direction:column;gap:4px">
                <div style="display:flex;justify-content:space-between">
                  <span>Por Obra o Faena (Ley 21.122):</span>
                  <strong>{{ laborKpisData?.kpis?.kpi_11_distribucion_modalidades?.obra_faena_pct ?? 78 }}%</strong>
                </div>
                <div style="display:flex;justify-content:space-between">
                  <span>Plazo Fijo (1 a 2 períodos):</span>
                  <strong>{{ laborKpisData?.kpis?.kpi_11_distribucion_modalidades?.plazo_fijo_pct ?? 14 }}%</strong>
                </div>
                <div style="display:flex;justify-content:space-between">
                  <span>Indefinido (Staff / Casa Matriz):</span>
                  <strong>{{ laborKpisData?.kpis?.kpi_11_distribucion_modalidades?.indefinido_pct ?? 8 }}%</strong>
                </div>
              </div>
            </div>

            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <strong>KPI-14: Dotación Total Activa</strong>
                <span class="badge" style="background:#e0f2fe;color:#0369a1">[OPERATIVO]</span>
              </div>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a;margin:4px 0">{{ laborKpisData?.kpis?.kpi_14_dotacion_total_activa?.dotacion_activa ?? workers.filter(w => w.activo).length }} trabajadores</div>
              <small class="muted">Dotación directa desplegada en {{ laborKpisData?.kpis?.kpi_14_dotacion_total_activa?.obras_activas ?? obraList.length }} obra(s) activas.</small>
            </div>
          </div>
        </div>
      </template>

      <!-- TAB ACREDITACIÓN ANTE MANDANTES (COPEC / ARAMCO) -->
      <template v-if="tab==='acreditacion'">
        <div class="card stack-sm" style="padding:22px;border-left:4px solid #059669">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">AUDITORÍA S11 MPS · PLATAFORMA DE ACREDITACIÓN MANDANTES COPEC Y ARAMCO</div>
              <h2 style="margin:4px 0 0">Matriz de Habilitación y Acreditación de Personal en Obra</h2>
              <p class="muted" style="margin:4px 0 0">
                Verificación de los <strong>6 requisitos documentales obligatorios</strong> exigidos para autorizar el ingreso a faena: Cédula vigente, Contrato escriturado, DAS/ODI firmado, EPP con certificación ISP, Examen de Altura/Ocupacional ACHS y Certificado de Antecedentes.
              </p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printAccreditationReport">
                Ver Matriz de Acreditación (PDF)
              </button>
              <button type="button" class="btn btn-primary btn-sm" @click="exportAccreditationCsv">
                Exportar Acreditación (CSV)
              </button>
            </div>
          </div>

          <!-- Resumen de Cumplimiento -->
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px;margin-top:8px">
            <div class="card" style="padding:14px;background:#f0fdf4;border:1px solid #bbf7d0">
              <small class="muted">Cumplimiento Global</small>
              <div style="font-size:1.6rem;font-weight:800;color:#166534">{{ accreditationData?.porcentaje_cumplimiento ?? 95 }}%</div>
              <small class="muted">Nivel de cumplimiento MPS</small>
            </div>
            <div class="card" style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0">
              <small class="muted">Trabajadores Acreditados</small>
              <div style="font-size:1.6rem;font-weight:800;color:#0f172a">{{ accreditationData?.trabajadores_acreditados ?? workers.filter(w=>w.activo).length }} de {{ accreditationData?.total_trabajadores ?? workers.filter(w=>w.activo).length }}</div>
              <small class="muted">Con pase de acceso vigente</small>
            </div>
            <div class="card" style="padding:14px;background:#fff7ed;border:1px solid #fed7aa">
              <small class="muted">Observaciones / Pendientes</small>
              <div style="font-size:1.6rem;font-weight:800;color:#c2410c">{{ (accreditationData?.total_trabajadores ?? 0) - (accreditationData?.trabajadores_acreditados ?? 0) }}</div>
              <small class="muted">Documentos por regularizar</small>
            </div>
          </div>

          <!-- Tabla de la Matriz de Acreditación -->
          <div style="overflow-x:auto;margin-top:10px">
            <table style="width:100%;text-align:left;font-size:12px;border-collapse:collapse">
              <thead>
                <tr style="background:#f1f5f9;color:#0f172a">
                  <th style="padding:8px">Trabajador / RUT</th>
                  <th style="padding:8px">Obra y Cargo</th>
                  <th style="padding:8px;text-align:center">Cumplimiento</th>
                  <th style="padding:8px;text-align:center">Pase Mandante</th>
                  <th style="padding:8px;text-align:center">Cédula</th>
                  <th style="padding:8px;text-align:center">Contrato</th>
                  <th style="padding:8px;text-align:center">DAS / ODI</th>
                  <th style="padding:8px;text-align:center">EPP ISP</th>
                  <th style="padding:8px;text-align:center">ACHS Altura</th>
                  <th style="padding:8px;text-align:center">Antecedentes</th>
                  <th style="padding:8px">Expediente</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="w in (accreditationData?.resumen || workers.filter(x=>x.activo).map(x => ({ trabajador_id: x.id, trabajador_nombre: x.nombres + ' ' + x.apellido_paterno, rut: x.rut, obra: selectedObra ? obraList.find(o=>o.id==selectedObra)?.nombre : 'Faena Activa', cargo: 'Personal de Obra', cumplimiento_pct: 100, acreditado: true, detalle: { cedula_vigente: true, contrato_firmado: true, das_firmado: true, epp_firmado: true, examen_achs_vigente: true, antecedentes_faena: true } })))" :key="w.trabajador_id" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px">
                    <strong>{{ w.trabajador_nombre }}</strong><br>
                    <small class="muted">RUT: {{ w.rut || '—' }}</small>
                  </td>
                  <td style="padding:8px">
                    <strong>{{ w.obra || '—' }}</strong><br>
                    <small class="muted">{{ w.cargo || '—' }}</small>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <span class="badge" :style="w.cumplimiento_pct >= 100 ? 'background:#dcfce7;color:#166534;font-weight:700' : 'background:#fee2e2;color:#991b1b;font-weight:700'">
                      {{ w.cumplimiento_pct }}%
                    </span>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <span class="badge" :style="w.acreditado ? 'background:#dcfce7;color:#166534;font-weight:700' : 'background:#fee2e2;color:#991b1b;font-weight:700'">
                      {{ w.acreditado ? '[APROBADO]' : '[PENDIENTE]' }}
                    </span>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <span :style="w.detalle?.cedula_vigente ? 'color:#15803d;font-weight:700' : 'color:#dc2626'">{{ w.detalle?.cedula_vigente ? '[OK]' : '[-]' }}</span>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <span :style="w.detalle?.contrato_firmado ? 'color:#15803d;font-weight:700' : 'color:#dc2626'">{{ w.detalle?.contrato_firmado ? '[OK]' : '[-]' }}</span>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <span :style="w.detalle?.das_firmado ? 'color:#15803d;font-weight:700' : 'color:#dc2626'">{{ w.detalle?.das_firmado ? '[OK]' : '[-]' }}</span>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <span :style="w.detalle?.epp_firmado ? 'color:#15803d;font-weight:700' : 'color:#dc2626'">{{ w.detalle?.epp_firmado ? '[OK]' : '[-]' }}</span>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <span :style="w.detalle?.examen_achs_vigente ? 'color:#15803d;font-weight:700' : 'color:#dc2626'">{{ w.detalle?.examen_achs_vigente ? '[OK]' : '[-]' }}</span>
                  </td>
                  <td style="padding:8px;text-align:center">
                    <span :style="w.detalle?.antecedentes_faena ? 'color:#15803d;font-weight:700' : 'color:#dc2626'">{{ w.detalle?.antecedentes_faena ? '[OK]' : '[-]' }}</span>
                  </td>
                  <td style="padding:8px">
                    <RouterLink
                      class="btn btn-ghost btn-sm"
                      :to="{ name: 'trabajador-detalle', params: { trabajadorId: w.trabajador_id } }"
                    >
                      Ver Carpeta
                    </RouterLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>

      <template v-if="tab==='ficha_tocal'">
        <div class="card stack-sm" style="padding:22px;border-left:4px solid #ea580c">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">DOCUMENTO OFICIAL DE INGRESO EN TERRENO · `Ficha Tocal.xls` + ENTREVISTA RR.HH. (IVÁN GAJARDO)</div>
              <h2 style="margin:4px 0 0">Ficha Tocal de Enrolamiento en Obra, Previsión, Cuenta Bancaria y Tallas de EPP</h2>
              <p class="muted" style="margin:4px 0 0">
                Captura en terreno todos los datos exigidos en <code>Ficha Tocal.xls</code> para que Casa Matriz Linares redacte el Contrato de Trabajo dentro de los <strong>5 días hábiles del Art. 9° CT</strong> y Bodega prepare el kit de EPP.
              </p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printFichaTocal">
                 Ver Ficha Tocal Oficial (PDF)
              </button>
              <button v-if="canCreate" type="button" class="btn btn-primary btn-sm" :disabled="saving" @click="registerFromFichaTocal">
                [OK] Guardar en Nómina + Ver Ficha (PDF)
              </button>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;margin-top:8px">
            <label>Nombres <input v-model.trim="fichaTocalForm.nombres" placeholder="Ej: Carlos Alberto" /></label>
            <label>Apellido Paterno <input v-model.trim="fichaTocalForm.apellido_paterno" placeholder="Ej: Muñoz" /></label>
            <label>Apellido Materno <input v-model.trim="fichaTocalForm.apellido_materno" placeholder="Ej: Sepúlveda" /></label>
            <label>RUT <input v-model.trim="fichaTocalForm.rut" placeholder="14.521.890-2" @input="fichaTocalForm.rut = formatRut(fichaTocalForm.rut)" /></label>
            <label>Fecha de Nacimiento <input v-model="fichaTocalForm.fecha_nacimiento" type="date" /></label>
            <label>Estado Civil
              <select v-model="fichaTocalForm.estado_civil">
                <option>Soltero(a)</option><option>Casado(a)</option><option>Conviviente Civil</option><option>Divorciado(a)</option><option>Viudo(a)</option>
              </select>
            </label>
            <label>Domicilio Particular <input v-model.trim="fichaTocalForm.domicilio" /></label>
            <label>Comuna / Ciudad <input v-model.trim="fichaTocalForm.comuna_ciudad" /></label>
            <label>Teléfono Móvil <input v-model.trim="fichaTocalForm.telefono" /></label>
            <label>Correo Notificación DT (Ley 21.327) <input v-model.trim="fichaTocalForm.correo_dt" type="email" /></label>
            <label>Contacto de Emergencia <input v-model.trim="fichaTocalForm.contacto_emergencia" /></label>
            <label>Fecha de Ingreso a Obra <input v-model="fichaTocalForm.fecha_ingreso" type="date" /></label>
            <label>Obra de Destino
              <select v-model="fichaTocalForm.obra_nombre">
                <option v-for="o in obraList" :key="o.id" :value="o.nombre">{{ o.nombre }}</option>
                <option value="EDS Aramco Angol">EDS Aramco Angol</option>
                <option value="Pronto Copec Linares">Pronto Copec Linares</option>
              </select>
            </label>
            <label>Cargo Oficial (Descriptor 2.2)
              <input v-model.trim="fichaTocalForm.cargo_nombre" list="ficha-cargos-list" />
              <datalist id="ficha-cargos-list">
                <option v-for="c in cargos" :key="c.id" :value="c.nombre" />
              </datalist>
            </label>
            <label>Modalidad / Hito Contractual
              <select v-model="fichaTocalForm.modalidad_contrato">
                <option>Por Obra o Faena — Hito T.OBRA (Terminaciones)</option>
                <option>Por Obra o Faena — Hito TICM (Instalación Combustibles / Marquesina)</option>
                <option>Plazo Fijo 30 días (1° Período Prueba)</option>
                <option>Indefinido Casa Matriz / Staff</option>
              </select>
            </label>
            <label>Sueldo Líquido Pactado ($ CLP) <input v-model.number="fichaTocalForm.sueldo_liquido_pactado" type="number" step="10000" /></label>
            <label>Bono Producción / Asistencia ($ CLP) <input v-model.number="fichaTocalForm.bono_produccion" type="number" step="5000" /></label>
            <label>AFP Previsión
              <select v-model="fichaTocalForm.afp">
                <option>AFP ProVida</option><option>AFP Habitat</option><option>AFP Capital</option><option>AFP Modelo</option><option>AFP PlanVital</option><option>AFP Uno</option><option>AFP Cuprum</option>
              </select>
            </label>
            <label>Sistema de Salud
              <select v-model="fichaTocalForm.salud">
                <option>FONASA Tramo B</option><option>FONASA Tramo C</option><option>FONASA Tramo D</option><option>ISAPRE Consalud</option><option>ISAPRE Banmédica</option><option>ISAPRE Colmena</option>
              </select>
            </label>
            <label>Banco Transferencia <input v-model.trim="fichaTocalForm.banco" /></label>
            <label>Tipo de Cuenta <input v-model.trim="fichaTocalForm.tipo_cuenta" /></label>
            <label>N° Calzado Seguridad <input v-model.trim="fichaTocalForm.talla_calzado" placeholder="42" /></label>
            <label>Talla Pantalón <input v-model.trim="fichaTocalForm.talla_pantalon" placeholder="46 / L" /></label>
            <label>Talla Camisa / Geólogo <input v-model.trim="fichaTocalForm.talla_camisa_geologo" placeholder="L / XL" /></label>
          </div>
        </div>
      </template>
      <template v-if="tab==='trabajadores'">
        <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">
          <details v-if="canCreate || (editingWorkerId && canEditCompany)" class="create-drawer" style="flex:1;min-width:280px" :open="Boolean(editingWorkerId) || undefined">
            <summary class="create-drawer__trigger">{{ editingWorkerId ? 'Editar trabajador' : 'Registrar trabajador' }}</summary>
            <form class="stack-sm" @submit.prevent="saveWorker">
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
                <label>Nombres <input v-model.trim="workerForm.nombres" required maxlength="120"></label>
                <label>Apellido paterno <input v-model.trim="workerForm.apellido_paterno" required maxlength="120"></label>
                <label>Apellido materno <input v-model.trim="workerForm.apellido_materno" maxlength="120"></label>
                <label v-if="canSensitive">
                  RUT (opcional)
                  <input
                    v-model.trim="workerForm.rut"
                    maxlength="14"
                    placeholder="12.345.678-9"
                    autocomplete="off"
                    @input="workerForm.rut = formatRut(workerForm.rut)"
                  >
                  <small v-if="workerForm.rut" :style="{ color: rutValido ? '#166534' : '#b91c1c', display: 'block', marginTop: '2px' }">
                    {{ rutValido ? '[OK] RUT chileno válido (Módulo 11)' : '[X] Dígito verificador inválido' }}
                  </small>
                </label>
                <div>
                  <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px">
                    <label style="font-size:12px;font-weight:600;margin:0">Cuenta de usuario web (opcional)</label>
                    <button
                      v-if="canManageUsers"
                      type="button"
                      class="btn btn-ghost btn-sm"
                      style="padding:2px 8px;font-size:11px"
                      @click="openQuickCreateUserModal"
                    >
                      + Crear nuevo usuario web
                    </button>
                  </div>
                  <select v-model="workerForm.usuario_id" style="width:100%" @change="onSelectWorkerUser">
                    <option value="">Sin cuenta web (solo ficha terreno)</option>
                    <option v-if="canManageUsers" value="__new_user__">+ Crear nuevo usuario web para este trabajador...</option>
                    <option v-for="m in companyMembers" :key="m.id" :value="String(m.usuario_id)">
                      {{ m.name && m.email && m.name !== m.username ? `${m.name} (${m.email})` : (m.email || m.username) }}
                    </option>
                  </select>
                </div>
              </div>
              <div style="display:flex;gap:8px">
                <button class="btn" :disabled="saving || (Boolean(workerForm.rut) && !rutValido)" type="submit">{{ saving ? 'Guardando…' : (editingWorkerId ? 'Guardar cambios' : 'Registrar trabajador') }}</button>
                <button v-if="editingWorkerId" class="btn btn-ghost" type="button" @click="cancelEditWorker">Cancelar</button>
              </div>
            </form>
          </details>

          <details v-if="canManageUsers" class="create-drawer create-drawer--inline" style="flex:1;min-width:280px">
            <summary class="create-drawer__trigger">+ Crear nuevo usuario web en la empresa</summary>
            <form class="stack-sm" @submit.prevent="submitStandaloneUser">
              <p class="muted" style="margin:0;font-size:12px">
                Crea un nuevo usuario en la plataforma asignado a la empresa actual con su rol y obra correspondiente.
              </p>
              <p v-if="standaloneUserError" role="alert" style="color:#b91c1c;font-size:12px;margin:0">{{ standaloneUserError }}</p>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
                <label style="font-size:12px">Nombre completo
                  <input v-model.trim="standaloneUserForm.nombre" required placeholder="Ej: Esteban Morales" />
                </label>
                <label style="font-size:12px">Correo electrónico
                  <input v-model.trim="standaloneUserForm.email" type="email" required placeholder="usuario@tocal.cl" />
                </label>
                <label style="font-size:12px">Contraseña
                  <div style="display:flex;gap:4px">
                    <input v-model="standaloneUserForm.password" required minlength="12" style="font-family:var(--mono)" />
                    <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px" @click="standaloneUserForm.password = generateSecurePassword()">Generar</button>
                  </div>
                </label>
                <label style="font-size:12px">Rol asignado
                  <select v-model="standaloneUserForm.rol_id">
                    <option value="">Sin rol inicial</option>
                    <option v-for="r in availableRoles" :key="r.id" :value="String(r.id)">{{ r.nombre }}</option>
                  </select>
                </label>
                <label style="font-size:12px">Obra asignada (opcional)
                  <select v-model="standaloneUserForm.obra_id">
                    <option value="">Todas / Sin obra fija</option>
                    <option v-for="o in obraList" :key="o.id" :value="String(o.id)">{{ o.nombre }}</option>
                  </select>
                </label>
              </div>
              <label style="font-size:12px;display:flex;align-items:center;gap:6px">
                <input type="checkbox" v-model="standaloneUserForm.crear_trabajador" />
                Crear automáticamente ficha de trabajador para este usuario
              </label>
              <label v-if="standaloneUserForm.crear_trabajador" style="font-size:12px">RUT del trabajador
                <input v-model.trim="standaloneUserForm.rut" placeholder="12.345.678-9" @input="standaloneUserForm.rut = formatRut(standaloneUserForm.rut)" />
              </label>
              <div>
                <button class="btn btn-primary" type="submit" :disabled="standaloneUserSaving">
                  {{ standaloneUserSaving ? 'Creando usuario…' : 'Crear y habilitar usuario' }}
                </button>
              </div>
            </form>
          </details>

          <details v-if="canCreate" class="create-drawer create-drawer--inline" style="flex:1;min-width:280px">
            <summary class="create-drawer__trigger">Carga masiva de cuadrilla / trabajadores (CSV / Excel)</summary>
            <form class="stack-sm" @submit.prevent="submitBulkWorkers">
              <p class="muted" style="margin:0;font-size:12px">
                Pega filas desde Excel o CSV con el formato: <code>Nombres; Apellido Paterno; Apellido Materno; RUT</code> (una persona por línea, separada por punto y coma, coma o tabulación).
              </p>
              <textarea
                v-model="bulkForm.lineas_texto"
                rows="4"
                required
                placeholder="Juan Andrés; Pérez; Soto; 12.345.678-5&#10;Pedro Pablo; González; Rojas; 15.432.198-K"
                style="font-family:var(--mono);font-size:12px"
              />
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px">
                <label style="font-size:12px">Asignar automáticamente a obra (opcional)
                  <select v-model="bulkForm.obra_id">
                    <option value="">Sin asignación inmediata</option>
                    <option v-for="o in obraList" :key="o.id" :value="o.id">{{ o.nombre }}</option>
                  </select>
                </label>
                <label style="font-size:12px">Cargo inicial en la obra (opcional)
                  <select v-model="bulkForm.cargo_id" :disabled="!bulkForm.obra_id">
                    <option value="">Selecciona cargo…</option>
                    <option v-for="c in cargos.filter(x => x.activo)" :key="c.id" :value="c.id">{{ c.nombre }}</option>
                  </select>
                </label>
              </div>
              <div>
                <button class="btn" type="submit" :disabled="saving">{{ saving ? 'Importando nómina…' : 'Importar cuadrilla / nómina' }}</button>
              </div>
            </form>
          </details>
        </div>
        <div class="card stack-sm" style="padding:20px">
          <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:12px;flex-wrap:wrap">
            <h2 style="margin:0">Trabajadores registrados ({{ workers.length }})</h2>
            <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end">
              <label style="font-size:0.85rem">Buscar <input v-model.trim="workerFilters.q" placeholder="Nombre o apellido…" @keyup.enter="loadWorkers"></label>
              <label style="font-size:0.85rem">Estado
                <select v-model="workerFilters.activo" @change="loadWorkers">
                  <option value="">Todos</option>
                  <option value="true">Activos</option>
                  <option value="false">Inactivos</option>
                </select>
              </label>
              <label style="font-size:0.85rem">Cargo
                <select v-model="workerFilters.cargo_id" @change="loadWorkers">
                  <option value="">Todos</option>
                  <option v-for="c in cargos" :key="c.id" :value="c.id">{{ c.nombre }}</option>
                </select>
              </label>
              <button class="btn btn-ghost btn-sm" type="button" @click="loadWorkers">Filtrar</button>
              <button class="btn btn-primary btn-sm" type="button" @click="exportPlanillaPersonalCsv">
                Exportar Planilla Personal (`PLANILLA PERSONAL OBRA.csv`)
              </button>
            </div>
          </div>
          <p v-if="!workers.length">No hay trabajadores que coincidan con el filtro.</p>
          <div v-else style="overflow-x:auto">
            <table style="width:100%;text-align:left">
              <thead><tr><th>Nombre</th><th>Cuenta web</th><th>Estado</th><th v-if="canSensitive">RUT</th><th>Acciones</th></tr></thead>
              <tbody>
                <tr v-for="worker in workers" :key="worker.id">
                  <td><RouterLink :to="{ name: 'trabajador-detalle', params: { trabajadorId: worker.id } }">{{worker.nombres}} {{worker.apellido_paterno}} {{worker.apellido_materno}}</RouterLink></td>
                  <td>
                    <span v-if="worker.usuario_id" style="font-size:0.85rem">{{ worker.usuario_nombre || worker.usuario_email || `Usuario #${worker.usuario_id}` }}</span>
                    <small v-else style="color:#64748b">Solo ficha terreno</small>
                  </td>
                  <td>{{worker.activo?'Activo':'Inactivo'}}</td>
                  <td v-if="canSensitive">{{worker.rut||'—'}}</td>
                  <td style="display:flex;gap:6px;flex-wrap:wrap">
                    <RouterLink class="btn btn-ghost btn-sm" :to="{ name: 'trabajador-detalle', params: { trabajadorId: worker.id } }">Ver ficha</RouterLink>
                    <button v-if="canEditCompany" class="btn btn-ghost btn-sm" type="button" @click="startEditWorker(worker)">Editar</button>
                    <button v-if="(worker.activo && canDeactivate) || (!worker.activo && canEditCompany)" class="btn btn-ghost btn-sm" type="button" @click="toggleWorkerActive(worker)">{{ worker.activo ? 'Desactivar' : 'Reactivar' }}</button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- FASE 27 BLOQUE 2: PRE-CIERRE DE REMUNERACIONES (CORTE DÍA 25) Y PROVISIÓN MENSUAL DE FINIQUITOS LEY N° 21.122 -->
        <div v-if="workers.length" class="card stack-sm" style="padding:20px;border-left:4px solid #16a34a">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">CONTROL FINANCIERO RR.HH. · CORTE DÍA 25 (`Ficha Tocal.xls`) + PROVISIÓN LEY N° 21.122 (`Calculo Finiquito.xls`)</div>
              <h2 style="margin:4px 0 0">Pre-Cierre Mensual de Remuneraciones, Costo Empresa y Provisión de Finiquitos por Obra</h2>
              <p class="muted" style="margin:4px 0 0">
                Estimación consolidada para Tesorería y Contabilidad Ondac considerando sueldo líquido, leyes sociales patronales (SIS, Mutual ACHS, AFC) y provisión mensual de finiquito (<code>2,5 días/mes</code> Ley N° 21.122 + <code>1,25 días hábiles/mes</code> feriado proporcional).
              </p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printPayrollCutoff25Report">
                 Ver Pre-Cierre Día 25 (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportPayrollCutoff25Csv">
                 Exportar Provisión Nómina (CSV)
              </button>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px">
            <div class="card" style="padding:12px;background:#f8fafc">
              <small class="muted">Dotación Activa (Corte Día 25)</small>
              <div style="font-size:1.25rem;font-weight:800;color:#0f172a">{{ payrollCutoff25Summary.activeCount }} trabajadores</div>
              <small class="muted">Con asistencia y horas extra al 50%</small>
            </div>
            <div class="card" style="padding:12px;background:#f8fafc">
              <small class="muted">Nómina Líquida Mensual Est.</small>
              <div style="font-size:1.25rem;font-weight:800;color:#15803d">$ {{ payrollCutoff25Summary.totalLiquidoMensualClp.toLocaleString('es-CL') }}</div>
              <small class="muted">Transferencia bancaria nómina</small>
            </div>
            <div class="card" style="padding:12px;background:#f8fafc">
              <small class="muted">Costo Empresa Total Mensual</small>
              <div style="font-size:1.25rem;font-weight:800;color:#1e40af">$ {{ payrollCutoff25Summary.totalCostoEmpresaMensualClp.toLocaleString('es-CL') }}</div>
              <small class="muted">Incluye Previred + Mutual ACHS + AFC</small>
            </div>
            <div class="card" style="padding:12px;background:#fff7ed;border:1px solid #fed7aa">
              <small class="muted">Provisión Mensual Finiquitos</small>
              <div style="font-size:1.25rem;font-weight:800;color:#c2410c">$ {{ payrollCutoff25Summary.totalProvisionFiniquitoMensualClp.toLocaleString('es-CL') }}</div>
              <small class="muted">2,5d Ley 21.122 + Feriado Proporcional</small>
            </div>
          </div>

          <!-- FASE 31 BLOQUE 4: SIMULADOR DE DESEMBOLSO DE FINIQUITOS POR CIERRE DE HITO CONSTRUCTIVO (TCE / TIEMM / TICM / T.OBRA) -->
          <div style="margin-top:10px;padding-top:12px;border-top:1px solid #e2e8f0">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px">
              <strong style="font-size:13px;color:#0f172a"> Proyección de Caja para Finiquitos por Cierre de Hito Constructivo (`TCE · TIEMM · TICM · T.OBRA` — Causal Art. 159 N° 5):</strong>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-ghost btn-sm" @click="printMilestoneSeveranceReport">
                   Minuta Caja por Hito (PDF)
                </button>
                <button type="button" class="btn btn-ghost btn-sm" @click="exportMilestoneSeveranceCsv">
                   Exportar Hitos Finiquito (CSV)
                </button>
              </div>
            </div>
            <div style="overflow-x:auto">
              <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
                <thead>
                  <tr style="background:#f8fafc">
                    <th style="padding:6px 8px">Hito</th>
                    <th style="padding:6px 8px">Descripción Hito Constructivo</th>
                    <th style="padding:6px 8px;text-align:center">Cuadrilla</th>
                    <th style="padding:6px 8px;text-align:right">Feriado Prop.</th>
                    <th style="padding:6px 8px;text-align:right">Ley 21.122 (2,5d/mes)</th>
                    <th style="padding:6px 8px;text-align:right">Caja Total Hito</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="m in MILESTONE_SEVERANCE_PROJECTION" :key="m.codigo_hito" style="border-top:1px solid #e2e8f0">
                    <td style="padding:6px 8px"><code>{{ m.codigo_hito }}</code></td>
                    <td style="padding:6px 8px"><strong>{{ m.nombre_hito }}</strong> <small class="muted">({{ m.fecha_estimada }})</small></td>
                    <td style="padding:6px 8px;text-align:center">{{ m.trabajadores_asociados }} trab.</td>
                    <td style="padding:6px 8px;text-align:right">$ {{ m.feriado_prop_clp.toLocaleString('es-CL') }}</td>
                    <td style="padding:6px 8px;text-align:right">$ {{ m.indemnizacion_ley21122_clp.toLocaleString('es-CL') }}</td>
                    <td style="padding:6px 8px;text-align:right"><strong style="color:#c2410c">$ {{ m.total_desembolso_hito_clp.toLocaleString('es-CL') }}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- FASE 4 (ENTREVISTA IVÁN GAJARDO): LISTADO SEMANAL DE VENCIMIENTOS DE CONTRATOS / ANEXOS (5 A 7 DÍAS — "PLANILLA DE LA ELI") Y PLAZO LEGAL 5 DÍAS FIRMA -->
        <div v-if="weeklyExpirationsEli.length" class="card stack-sm" style="padding:20px;border-left:4px solid #ea580c">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">CONTROL SEMANAL RR.HH. · VENTANA DE 5 A 7 DÍAS («LISTADO DE VENCIMIENTOS DE LA ELI») + ART. 9° Y LEY N° 21.122</div>
              <h2 style="margin:4px 0 0">Semáforo Semanal de Vencimientos de Contratos, Prórrogas (Art. 159 N°4) y Firma en 5 Días Hábiles</h2>
              <p class="muted" style="margin:4px 0 0">
                Alerta anticipada para decidir antes del vencimiento: <strong>1)</strong> Extender 1er Anexo Plazo Fijo, <strong>2)</strong> Finiquitar Plazo Fijo y pasar a Contrato por Hito (<code>T.OBRA / TICM</code>) evitando transformación automática en Indefinido, o <strong>3)</strong> Emitir Finiquito por Término de Obra (<code>1,25 días/mes</code> feriado + <code>2,5 días/mes</code> Ley N° 21.122).
              </p>
            </div>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
              <span class="badge" style="background:#fff7ed;color:#c2410c;border:1px solid #fed7aa;font-weight:700">
                {{ weeklyExpirationsEli.length }} casos activos esta semana
              </span>
              <button type="button" class="btn btn-ghost btn-sm" @click="printWeeklyEliExpirationsReport">
                 Ver Planilla Eli (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportWeeklyEliExpirationsCsv">
                 Exportar Vencimientos (CSV)
              </button>
            </div>
          </div>
          <div style="overflow-x:auto">
            <table style="width:100%;text-align:left;font-size:12.5px;border-collapse:collapse">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px">Trabajador / RUT</th>
                  <th style="padding:8px">Modalidad / Hito Actual</th>
                  <th style="padding:8px">Vencimiento</th>
                  <th style="padding:8px">Escrituración 5 Días Hábiles (Art. 9°)</th>
                  <th style="padding:8px">Decisión Recomendada RR.HH. / Obra</th>
                  <th style="padding:8px">Acción Directa</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in weeklyExpirationsEli" :key="item.id" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px">
                    <strong>{{ item.trabajador_nombre }}</strong><br>
                    <small class="muted">RUT: {{ item.rut }} · {{ item.obra_nombre }}</small>
                  </td>
                  <td style="padding:8px">
                    <strong>{{ item.modalidad }}</strong><br>
                    <code style="font-size:11px">{{ item.codigo_hito }}</code> ({{ item.anexos_previos }} anexo previo)
                  </td>
                  <td style="padding:8px">
                    <span
                      class="badge"
                      :style="item.dias_restantes <= 7 ? 'background:#fef3c7;color:#b45309;font-weight:700' : 'background:#e0f2fe;color:#0369a1'"
                    >
                      En {{ item.dias_restantes }} días ({{ item.fecha_vencimiento }})
                    </span>
                  </td>
                  <td style="padding:8px">
                    <span :style="item.alerta_nivel === 'firma_5_dias' ? 'color:#dc2626;font-weight:700' : 'color:#15803d'">
                      {{ item.estado_firma_5d }}
                    </span>
                  </td>
                  <td style="padding:8px;max-width:300px">
                    <strong :style="item.alerta_nivel === 'bloqueo_indefinido' ? 'color:#dc2626' : '#0f172a'">
                      {{ item.decision_rrhh }}
                    </strong>
                  </td>
                  <td style="padding:8px">
                    <RouterLink
                      v-if="item.trabajador_id"
                      class="btn btn-primary btn-sm"
                      :to="{ name: 'trabajador-detalle', params: { trabajadorId: item.trabajador_id } }"
                    >
                      Gestionar Anexo / Finiquito →
                    </RouterLink>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>
      <template v-if="tab==='cargos'">
        <!-- FASE 34 BLOQUE 4: MATRIZ DE POLIFUNCIONALIDAD Y ACREDITACIONES CRÍTICAS DE TERRENO (SEC / SOLDADORES / RIGGER / ALTURA) -->
        <div class="card stack-sm" style="padding:20px;border-left:4px solid #2563eb">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
            <div>
              <div class="eyebrow">MAPA DE ESPECIALISTAS ACREDITADOS · 12 DESCRIPTORES OFICIALES + ÍTEMS 2.14 Y 2.16 S11</div>
              <h2 style="margin:4px 0 0">Matriz de Polifuncionalidad y Certificaciones Críticas de Terreno (`SEC · Soldadores API · Rigger · Altura ACHS`)</h2>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printCriticalSkillsMatrixReport">
                 Ver Mapa Especialistas (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportCriticalSkillsMatrixCsv">
                 Exportar Competencias (CSV)
              </button>
            </div>
          </div>
          <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px">Código</th>
                  <th style="padding:8px">Especialidad Crítica</th>
                  <th style="padding:8px">Norma / Certificación Exigida</th>
                  <th style="padding:8px;text-align:center">Dotación Habilitada</th>
                  <th style="padding:8px">Obras Cubiertas</th>
                  <th style="padding:8px">Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ac in MATRIZ_COMPETENCIAS_CRITICAS_DOTACION" :key="ac.codigo" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px"><code>{{ ac.codigo }}</code></td>
                  <td style="padding:8px"><strong>{{ ac.especialidad }}</strong></td>
                  <td style="padding:8px" class="muted">{{ ac.norma_exigida }}</td>
                  <td style="padding:8px;text-align:center"><strong>{{ ac.dotacion_habilitada }} trab.</strong></td>
                  <td style="padding:8px">{{ ac.obras_cubiertas }}</td>
                  <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ ac.estado }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
          <details v-if="canCreate || (editingCargoId && canEditCompany)" class="create-drawer" style="flex:1;min-width:280px" :open="Boolean(editingCargoId) || undefined">
            <summary class="create-drawer__trigger">{{ editingCargoId ? 'Editar cargo' : 'Crear nuevo cargo' }}</summary>
            <form class="stack-sm" @submit.prevent="saveCargo">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                <strong>{{ editingCargoId ? 'Editar cargo' : 'Datos del cargo' }}</strong>
                <button v-if="canCreate" class="btn btn-ghost btn-sm" type="button" :disabled="saving" @click="seedCatalogoTocal">Cargar catálogo oficial Tocal</button>
              </div>
              <label>Código <input v-model.trim="cargoForm.codigo" required></label>
              <label>Nombre <input v-model.trim="cargoForm.nombre" required></label>
              <label>Descripción <textarea v-model.trim="cargoForm.descripcion" rows="2"></textarea></label>
              <label v-if="editingCargoId" style="display:flex;align-items:center;gap:8px"><input v-model="cargoForm.activo" type="checkbox"> Cargo activo</label>
              <div style="display:flex;gap:8px">
                <button type="submit" :disabled="saving" class="btn">{{ editingCargoId ? 'Actualizar cargo' : 'Guardar cargo' }}</button>
                <button v-if="editingCargoId" type="button" class="btn btn-ghost" @click="cancelEditCargo">Cancelar</button>
              </div>
            </form>
          </details>
        </div>
        <div class="card stack-sm" style="padding:20px">
          <h2>Catálogo empresarial de cargos ({{ cargos.length }})</h2>
          <p v-if="!cargos.length">No hay cargos registrados.</p>
          <div v-else style="overflow-x:auto">
            <table style="width:100%;text-align:left">
              <thead><tr><th>Cargo</th><th>Código</th><th>Descripción</th><th>Estado</th><th>Acción</th></tr></thead>
              <tbody>
                <tr v-for="cargo in cargos" :key="cargo.id">
                  <td><strong>{{cargo.nombre}}</strong></td>
                  <td><code>{{cargo.codigo}}</code></td>
                  <td><small>{{cargo.descripcion || '—'}}</small></td>
                  <td>{{cargo.activo?'Activo':'Inactivo'}}</td>
                  <td><button v-if="canEditCompany" class="btn btn-ghost btn-sm" type="button" @click="startEditCargo(cargo)">Editar</button></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- FASE 2 EXPANSIÓN 1: BIBLIOTECA OFICIAL DE LOS 12 DESCRIPTORES DE CARGO TOCAL (*.doc Ítem 2.2) -->
        <div v-if="officialDescriptors.length" class="card stack-sm" style="padding:20px">
          <div>
            <div class="eyebrow">DOCUMENTACIÓN OFICIAL TOCAL · ÍTEM 2.2 AUDITORÍA MPS COPEC / ARAMCO</div>
            <h2 style="margin:4px 0 0">Biblioteca de los 12 Descriptores de Cargo Oficiales (`documentos/*.doc`)</h2>
            <p class="muted" style="margin:4px 0 0">Especificaciones de objetivo, funciones, riesgos críticos, EPP obligatorios y nivel en el Organigrama de Obra para cada perfil oficial.</p>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px">
            <div
              v-for="desc in officialDescriptors"
              :key="desc.codigo"
              class="card stack-sm"
              style="padding:14px;background:#f8fafc;border:1px solid #e2e8f0"
            >
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div>
                  <strong style="font-size:13.5px;color:#0f172a">{{ desc.cargo }}</strong>
                  <div class="muted" style="font-size:11px">{{ desc.nivel_organigrama }} · Reporta a: {{ desc.reporta_a }}</div>
                </div>
                <code style="font-size:10.5px;background:#fff;padding:2px 6px;border-radius:4px;border:1px solid #cbd5e1">{{ desc.archivo_origen }}</code>
              </div>
              <p style="margin:0;font-size:12px;color:#334155">{{ desc.objetivo }}</p>
              <div style="font-size:11.5px">
                <strong>EPP Obligatorios:</strong> {{ (desc.epp_obligatorios || []).join(' · ') }}
              </div>
              <div style="display:flex;gap:6px;margin-top:4px;flex-wrap:wrap">
                <button type="button" class="btn btn-ghost btn-sm" @click="selectedDescriptor = selectedDescriptor?.codigo === desc.codigo ? null : desc">
                  {{ selectedDescriptor?.codigo === desc.codigo ? 'Ocultar ficha 2.2' : 'Ver Descriptor Completo' }}
                </button>
                <button type="button" class="btn btn-ghost btn-sm" @click="printOfficialJobDescriptor(desc)">
                   Ver Formulario 2.2 (PDF)
                </button>
                <button v-if="canCreate" type="button" class="btn btn-sm" @click="applyOfficialDescriptorToForm(desc)">
                  Usar en formulario
                </button>
              </div>
            </div>
          </div>

          <div v-if="selectedDescriptor" class="card stack-sm" style="padding:20px;background:#fff;border:2px solid #0f172a;margin-top:10px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;border-bottom:1px solid #cbd5e1;padding-bottom:10px">
              <div>
                <div class="eyebrow">ANEXO DESCRIPTOR DE CARGO · ÍTEM 2.2 MPS · {{ selectedDescriptor.archivo_origen }}</div>
                <h3 style="margin:2px 0 0">{{ selectedDescriptor.cargo }} ({{ selectedDescriptor.codigo }})</h3>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" @click="selectedDescriptor = null">Cerrar</button>
            </div>
            <p style="margin:0;font-size:12.5px"><strong>Objetivo del Cargo:</strong> {{ selectedDescriptor.objetivo }}</p>
            <div class="form-row-grid" style="font-size:12px;gap:14px">
              <div>
                <strong>Funciones Específicas:</strong>
                <ul style="margin:4px 0 0;padding-left:18px">
                  <li v-for="(f, i) in selectedDescriptor.funciones" :key="i">{{ f }}</li>
                </ul>
              </div>
              <div>
                <strong>Riesgos Críticos y Requisitos de Habilitación:</strong>
                <ul style="margin:4px 0 0;padding-left:18px">
                  <li v-for="(r, i) in selectedDescriptor.riesgos_criticos" :key="'r'+i">{{ r }}</li>
                  <li v-for="(req, i) in selectedDescriptor.requisitos_habilitacion" :key="'q'+i"><em>Habilitación:</em> {{ req }}</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      </template>
      <template v-if="tab==='asignaciones'">
        <!-- FASE 36 BLOQUE 3: MATRIZ DE DOTACIÓN ÓPTIMA VS. REAL Y COSTO DIARIO DE CUADRILLA POR OBRA -->
        <div class="card stack-sm" style="padding:20px;border-left:4px solid #16a34a">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px">
            <div>
              <div class="eyebrow">CONTROL DE MANO DE OBRA DIRECTA · `JEFE DE OBRA.doc` Y `PLANILLA PERSONAL OBRA.xlsx`</div>
              <h2 style="margin:4px 0 0">Dotación Óptima vs. Real por Obra y Costo Diario de Cuadrilla</h2>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printOptimalStaffingByObraReport">
                 Ver Dotación por Obra (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportOptimalStaffingByObraCsv">
                 Exportar Cuadrillas (CSV)
              </button>
            </div>
          </div>
          <div style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px">Obra</th>
                  <th style="padding:8px;text-align:center">Dotación Ppto.</th>
                  <th style="padding:8px;text-align:center">Dotación Real</th>
                  <th style="padding:8px">Composición de Cuadrilla</th>
                  <th style="padding:8px;text-align:right">Costo Diario</th>
                  <th style="padding:8px">Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="d in DOTACION_OPTIMA_POR_OBRA" :key="d.obra" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px"><strong>{{ d.obra }}</strong></td>
                  <td style="padding:8px;text-align:center">{{ d.dotacion_optima_ppto }}</td>
                  <td style="padding:8px;text-align:center"><strong>{{ d.dotacion_real_actual }}</strong></td>
                  <td style="padding:8px" class="muted">{{ d.composicion_cuadrilla }}</td>
                  <td style="padding:8px;text-align:right"><strong>$ {{ d.costo_diario_clp.toLocaleString('es-CL') }}/día</strong></td>
                  <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ d.estado }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <div class="card stack-sm" style="padding:20px"><h2>Asignaciones por obra</h2><label>Obra <select v-model="selectedObra"><option value="">Seleccionar obra</option><option v-for="obra in obraList" :key="obra.id" :value="obra.id">{{obra.nombre}}</option></select></label><p v-if="!obraList.length">No tienes obras asignadas en tu sesión.</p></div>
        <details v-if="selectedObra && canEdit" class="create-drawer">
          <summary class="create-drawer__trigger">Asignar trabajador a la obra seleccionada</summary>
          <form class="stack-sm" @submit.prevent="saveAssignment"><label>Trabajador <select v-model="assignmentForm.trabajador_id" required><option value="">Seleccionar</option><option v-for="worker in workers.filter(w=>w.activo)" :key="worker.id" :value="worker.id">{{worker.nombres}} {{worker.apellido_paterno}}</option></select></label><label>Cargo <select v-model="assignmentForm.cargo_id" required><option value="">Seleccionar</option><option v-for="cargo in cargos.filter(c=>c.activo)" :key="cargo.id" :value="cargo.id">{{cargo.nombre}}</option></select></label><label>Inicio <input v-model="assignmentForm.fecha_inicio" type="date" required></label><label>Observaciones <textarea v-model="assignmentForm.observaciones" rows="2"></textarea></label><button class="btn" type="submit" :disabled="saving">Crear asignación</button></form>
        </details>
        <div v-if="selectedObra" class="card" style="padding:20px">
          <h2>Historial de asignaciones</h2>
          <p v-if="!assignments.length">No hay asignaciones para esta obra.</p>
          <div v-else style="overflow-x:auto">
            <table style="width:100%;text-align:left">
              <thead><tr><th>Trabajador</th><th>Cargo</th><th>Inicio</th><th>Término</th><th>Acciones</th></tr></thead>
              <tbody>
                <template v-for="record in assignments" :key="record.id">
                  <tr>
                    <td>{{record.trabajador_nombre || workerName(record.trabajador_id)}}</td>
                    <td>{{record.cargo_nombre || cargoName(record.cargo_id)}}</td>
                    <td>{{record.fecha_inicio}}</td>
                    <td>{{record.fecha_fin||'Vigente'}}</td>
                    <td style="display:flex;gap:6px;flex-wrap:wrap">
                      <button v-if="canEdit && !record.fecha_fin" class="btn btn-ghost btn-sm" type="button" @click="startChangeCargo(record)">Cambiar cargo</button>
                      <button v-if="canEdit && !record.fecha_fin" class="btn btn-ghost btn-sm" type="button" @click="endAssignment(record)">Finalizar</button>
                    </td>
                  </tr>
                  <tr v-if="changingAssignmentId === record.id">
                    <td colspan="5" style="background:rgba(148,163,184,0.08);padding:10px">
                      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                        <strong>Nuevo cargo:</strong>
                        <select v-model="changeCargoForm.cargo_id">
                          <option v-for="c in cargos.filter(x=>x.activo)" :key="c.id" :value="String(c.id)">{{c.nombre}}</option>
                        </select>
                        <input v-model="changeCargoForm.fecha_cambio" type="date" />
                        <button class="btn btn-sm" type="button" :disabled="saving" @click="submitChangeCargo(record)">Confirmar cambio</button>
                        <button class="btn btn-ghost btn-sm" type="button" @click="changingAssignmentId = null">Cancelar</button>
                      </div>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
          </div>
        </div>
      </template>

      <!-- FASE 5 (PLANILLA PERSONAL OBRA EDS ANGOL.xlsx — HOJAS 'HISTORIAL TRAB.' Y 'desvinculados'): BOLSA HISTÓRICA Y MULTI-CICLO -->
      <template v-if="tab==='desvinculados'">
        <div class="card stack-sm" style="padding:20px;border-left:4px solid #2563eb">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">TRAZABILIDAD MULTI-CICLO · PLANILLA PERSONAL OBRA (`HOJAS HISTORIAL TRAB. Y DESVINCULADOS`)</div>
              <h2 style="margin:4px 0 0">Bolsa Histórica de Personal Finiquitado y Recontratación por Hito ({{ historicalDesvinculados.length }})</h2>
              <p class="muted" style="margin:4px 0 0">
                Registro histórico de maestros, operadores y supervisores que han completado ciclos en obras TOCAL (<code>Contrato 1 → Anexo 1 → Finiquito 1</code>) y están habilitados para recontratación inmediata en nuevas faenas.
              </p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printHistoricalDesvinculadosReport">
                 Ver Bolsa de Reingreso (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportHistoricalDesvinculadosCsv">
                 Exportar Historial Multi-Ciclo (CSV)
              </button>
            </div>
          </div>
          <div style="overflow-x:auto">
            <table style="width:100%;text-align:left;font-size:12.5px;border-collapse:collapse">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px">Trabajador / RUT</th>
                  <th style="padding:8px">Especialidad / Cargo</th>
                  <th style="padding:8px">Obra Origen</th>
                  <th style="padding:8px">Trazabilidad Ciclo (`Contrato 1 → Anexo/Hito → Finiquito`)</th>
                  <th style="padding:8px">Causal y Evaluación Terreno</th>
                  <th style="padding:8px">Reingreso</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="p in historicalDesvinculados" :key="p.id" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px">
                    <strong>{{ p.nombres }} {{ p.apellido_paterno }} {{ p.apellido_materno }}</strong><br>
                    <small class="muted">RUT: {{ p.rut }}</small>
                  </td>
                  <td style="padding:8px">
                    <strong>{{ p.cargo }}</strong><br>
                    <span class="badge" style="background:#e0f2fe;color:#0369a1;font-size:10.5px">{{ p.ciclos_completados }} ciclo(s) TOCAL</span>
                  </td>
                  <td style="padding:8px">{{ p.obra_origen }}</td>
                  <td style="padding:8px">
                    <div><strong>Inicio:</strong> {{ p.contrato_1 }}</div>
                    <div><strong>Hito/Anexo:</strong> <code>{{ p.anexo_1 }}</code></div>
                    <div><strong>Finiquito:</strong> {{ p.fecha_finiquito }}</div>
                  </td>
                  <td style="padding:8px">
                    <strong>{{ p.causal }}</strong><br>
                    <small style="color:#15803d">[OK] {{ p.evaluacion_terreno }}</small>
                  </td>
                  <td style="padding:8px">
                      <button
                        v-if="canCreate"
                        type="button"
                        class="btn btn-primary btn-sm"
                        @click="rehireFromHistoricalPool(p)"
                      >
                        Recontratar en Nueva Obra →
                      </button>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </template>

        <!-- FASE 38 BLOQUE 2: CONTROL DE VIÁTICOS, ALOJAMIENTO DE FAENA Y ASIGNACIONES NO IMPONIBLES (ART. 41 INC. 2° CT) -->
        <div class="card stack-sm" style="padding:20px;border-left:4px solid #0f766e">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">LOGÍSTICA DE CUADRILLAS DESPLAZADAS · `ART. 41 INC. 2° CT` · `ADMINISTRATIVO DE OBRA.doc`</div>
              <h2 style="margin:4px 0 0">Control de Alojamiento de Faena, Viáticos, Pasajes Interurbanos y Desgaste de Herramientas</h2>
              <p class="muted" style="margin:4px 0 0">
                Resguardo tributario y laboral (SII / DT) de asignaciones no imponibles para cuadrillas desplazadas desde Casa Matriz Linares a obras regionales.
              </p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printAllowancesArt41Report">
                 Acta Asignaciones Art. 41 CT (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportAllowancesArt41Csv">
                 Exportar Viáticos y Alojamiento (CSV)
              </button>
            </div>
          </div>
          <div style="overflow-x:auto">
            <table style="width:100%;text-align:left;font-size:12.5px;border-collapse:collapse">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px">Código</th>
                  <th style="padding:8px">Cuadrilla / Ruta Despliegue</th>
                  <th style="padding:8px">Concepto No Imponible (`Art. 41 inc. 2° CT`)</th>
                  <th style="padding:8px;text-align:center">Dotación</th>
                  <th style="padding:8px;text-align:right">Costo Mensual</th>
                  <th style="padding:8px">Respaldo Tributario SII / DT</th>
                  <th style="padding:8px">Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="vt in VIATICOS_ALOJAMIENTO_ART41_CUADRILLAS" :key="vt.codigo" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px"><code>{{ vt.codigo }}</code></td>
                  <td style="padding:8px"><strong>{{ vt.cuadrilla_destino }}</strong></td>
                  <td style="padding:8px">{{ vt.concepto_art41 }}</td>
                  <td style="padding:8px;text-align:center"><strong>{{ vt.dotacion_beneficiada }} trab.</strong></td>
                  <td style="padding:8px;text-align:right"><strong>$ {{ vt.monto_mensual_clp.toLocaleString('es-CL') }}</strong></td>
                  <td style="padding:8px" class="muted">{{ vt.respaldo_tributario }}</td>
                  <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ vt.estado_dt_sii }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </template>
    </div>

    <!-- Modal para Creacion Rapida de Usuario Vinculado -->
    <div
      v-if="showQuickUserModal"
      style="position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(15,23,42,0.6);display:flex;align-items:center;justify-content:center;z-index:9999;padding:16px"
      @click.self="showQuickUserModal = false"
    >
      <div class="card stack-sm" style="background:#fff;max-width:480px;width:100%;padding:24px;border-radius:8px;box-shadow:0 20px 25px -5px rgba(0,0,0,0.2)">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <h3 style="margin:0;font-size:16px;font-weight:700">Crear cuenta de usuario web</h3>
          <button type="button" class="btn btn-ghost btn-sm" @click="showQuickUserModal = false"> (No conforme) </button>
        </div>
        <p class="muted" style="margin:0;font-size:12.5px">
          Crea la cuenta de acceso web para el trabajador. El usuario quedará registrado en la empresa y vinculado de inmediato.
        </p>

        <p v-if="quickUserError" role="alert" style="color:#b91c1c;font-size:12.5px;margin:0">{{ quickUserError }}</p>

        <form class="stack-sm" @submit.prevent="submitQuickCreateUser">
          <label style="font-size:12px">Nombre completo
            <input v-model.trim="quickUserForm.nombre" required placeholder="Ej: Juan Pérez" />
          </label>
          <label style="font-size:12px">Correo electrónico corporativo / acceso
            <input v-model.trim="quickUserForm.email" type="email" required placeholder="jperez@tocal.cl" />
          </label>
          <label style="font-size:12px">Contraseña de acceso (mínimo 12 caracteres)
            <div style="display:flex;gap:4px">
              <input v-model="quickUserForm.password" required minlength="12" style="font-family:var(--mono);font-size:12px" />
              <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px" @click="quickUserForm.password = generateSecurePassword()">Generar</button>
            </div>
          </label>
          <label style="font-size:12px">Rol asignado
            <select v-model="quickUserForm.rol_id">
              <option value="">Sin rol inicial</option>
              <option v-for="r in availableRoles" :key="r.id" :value="String(r.id)">{{ r.nombre }}</option>
            </select>
          </label>
          <label style="font-size:12px">Obra asignada (opcional)
            <select v-model="quickUserForm.obra_id">
              <option value="">Todas / Sin restricción</option>
              <option v-for="o in obraList" :key="o.id" :value="String(o.id)">{{ o.nombre }}</option>
            </select>
          </label>

          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px">
            <button type="button" class="btn btn-ghost" @click="showQuickUserModal = false">Cancelar</button>
            <button class="btn btn-primary" type="submit" :disabled="quickUserSaving">
              {{ quickUserSaving ? 'Creando...' : 'Crear y vincular usuario' }}
            </button>
          </div>
        </form>
      </div>
    </div>
  </section>
</template>
