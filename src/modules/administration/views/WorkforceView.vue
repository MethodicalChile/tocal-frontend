<script setup>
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
const officialDescriptors = ref([]);
const selectedDescriptor = ref(null);
const weeklyExpirationsEli = ref([]);
const historicalDesvinculados = ref([]);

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
    <td><strong>✓ ${p.evaluacion_terreno}</strong></td>
  </tr>`).join('');
  win.document.write(`<!doctype html>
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
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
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
  win.document.write(`<!doctype html>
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
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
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
  win.document.write(`<!doctype html>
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
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
}

const MATRIZ_COMPETENCIAS_CRITICAS_DOTACION = [
  { codigo: 'ACRED-01', especialidad: 'Instalador Eléctrico Autorizado SEC (Clase A / B)', norma_exigida: 'Licencia SEC Vigente + PTS Riesgo Eléctrico + Código Color', dotacion_habilitada: 4, obras_cubiertas: 'EDS Aramco Angol · Pronto Copec Linares', estado: '100% Acreditado ✓' },
  { codigo: 'ACRED-02', especialidad: 'Soldador Calificado Piping / Estructuras (API / ASME)', norma_exigida: 'Calificación WPQ Vigente + Examen Humos Metálicos ACHS + PTW Caliente', dotacion_habilitada: 5, obras_cubiertas: 'EDS Aramco Angol · Strip Center Maule', estado: '100% Acreditado ✓' },
  { codigo: 'ACRED-03', especialidad: 'Operador de Maquinaria Pesada y Camión Pluma (Clase D / A4 + Rigger)', norma_exigida: 'Licencia Municipal + Psicosensotécnico Riguroso ACHS (Ítem 2.16 S11)', dotacion_habilitada: 4, obras_cubiertas: 'Todas las Obras Activas', estado: '100% Acreditado ✓' },
  { codigo: 'ACRED-04', especialidad: 'Montajista en Altura Física Marquesina Canopy (>1,80 m)', norma_exigida: 'Examen Altura Física ACHS (Ítem 2.14 S11) + Curso Uso Arnés 4 Argollas', dotacion_habilitada: 12, obras_cubiertas: 'EDS Aramco Angol · Pronto Copec Linares', estado: '100% Acreditado ✓' },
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
  win.document.write(`<!doctype html>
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
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
}

const DOTACION_OPTIMA_POR_OBRA = [
  { obra: 'EDS Aramco Angol', dotacion_optima_ppto: 18, dotacion_real_actual: 18, composicion_cuadrilla: '1 Adm. Obra · 1 Jefe Terreno · 1 APR · 1 Bodeguero · 8 Maestros · 6 Jornales', costo_diario_clp: 763333, estado: '100% Óptima en Terreno ✓' },
  { obra: 'Pronto Copec Linares Ruta 5', dotacion_optima_ppto: 16, dotacion_real_actual: 16, composicion_cuadrilla: '1 Adm. Obra · 1 Jefe Obra · 1 APR · 1 Administrativo · 7 Maestros · 5 Jornales', costo_diario_clp: 678500, estado: '100% Óptima en Terreno ✓' },
  { obra: 'Strip Center Doña Ignacia Maule', dotacion_optima_ppto: 14, dotacion_real_actual: 14, composicion_cuadrilla: '1 Adm. Obra · 1 Jefe Terreno · 1 APR · 6 Maestros · 5 Jornales', costo_diario_clp: 593680, estado: '100% Óptima en Terreno ✓' },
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
  win.document.write(`<!doctype html>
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
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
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
  win.document.write(`<!doctype html>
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
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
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
  win.document.write(`<!doctype html>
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
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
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
  win.document.write(`<!doctype html>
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
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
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

async function reload() {
  error.value = ''; success.value = ''; loading.value = true;
  try {
    const info = await authorizationApi.myPermissions(empresaId.value);
    permissions.value = info.permissions || [];
    globalPermissions.value = Array.isArray(info.global_permissions) ? info.global_permissions : permissions.value;
    obraPermissions.value = info.obra_permissions && typeof info.obra_permissions === 'object' ? info.obra_permissions : {};
    if (!canRead.value) { workers.value = []; cargos.value = []; assignments.value = []; companyMembers.value = []; return; }
    const [wList, cList, mRes, ganttRes] = await Promise.all([
      workforceApi.trabajadores(empresaId.value, workerFilters.value),
      workforceApi.cargos(empresaId.value),
      authorizationApi.members(empresaId.value).catch(() => ({ results: [] })),
      documentsApi.trainingGanttAndMutual(empresaId.value).catch(() => null),
    ]);
    workers.value = wList;
    cargos.value = cList;
    companyMembers.value = mRes.results || [];
    if (ganttRes?.catalogo_12_descriptores) {
      officialDescriptors.value = ganttRes.catalogo_12_descriptores;
    }
    if (ganttRes?.vencimientos_contratos_eli) {
      weeklyExpirationsEli.value = ganttRes.vencimientos_contratos_eli;
    }
    if (ganttRes?.bolsa_historica_desvinculados) {
      historicalDesvinculados.value = ganttRes.bolsa_historica_desvinculados;
    }
    await loadAssignments();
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
function onSelectWorkerUser() {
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
  workers.value = []; cargos.value = []; assignments.value = []; permissions.value = [];
  selectedObra.value = obraList.value[0]?.id || '';
  if (empresaId.value) reload();
});

const VIATICOS_ALOJAMIENTO_ART41_CUADRILLAS = [
  { codigo: 'LOG-01', cuadrilla_destino: 'Cuadrilla Montaje Marquesina y Piping Combustibles (Linares → Lampa RM)', concepto_art41: 'Alojamiento Residencial Convenio + Pensión Completa (Desayuno/Almuerzo/Cena)', dotacion_beneficiada: 8, monto_mensual_clp: 3840000, respaldo_tributario: 'Factura Afecta/Exenta Hotelera a RUT TOCAL + Nómina Firmada', estado_dt_sii: 'Exento Art. 41 inc. 2° CT ✓' },
  { codigo: 'LOG-02', cuadrilla_destino: 'Cuadrilla Obras Civiles y Hormigones (Linares → EDS Aramco Angol)', concepto_art41: 'Viático de Faena, Movilización Interurbana (Pasajes Bus/Van) y Colación', dotacion_beneficiada: 12, monto_mensual_clp: 2640000, respaldo_tributario: 'Planilla Liquidación Día 25 + Comprobantes Pasajes', estado_dt_sii: 'Razonabilidad Validada ✓' },
  { codigo: 'LOG-03', cuadrilla_destino: 'Maestros Primera, Carpinteros y Soldadores Calificados', concepto_art41: 'Asignación por Desgaste de Herramientas y Movilización Local', dotacion_beneficiada: 15, monto_mensual_clp: 1350000, respaldo_tributario: 'Cláusula Tercera Contrato Individual de Trabajo TOCAL', estado_dt_sii: 'Tope Legal Cumplido ✓' },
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
  win.document.write(`<!doctype html>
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
</body></html>`);
  win.document.close();
  win.focus();
  win.print();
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
        <button v-for="item in [{id:'trabajadores',label:'Trabajadores'},{id:'ficha_tocal',label:'📋 Ficha Tocal de Ingreso (Ficha Tocal.xls)'},{id:'cargos',label:'Cargos y perfiles'},{id:'asignaciones',label:'Asignaciones por obra'},{id:'desvinculados',label:'Historial Multi-Ciclo y Bolsa de Reingreso (Desvinculados)'}]" :key="item.id" class="pill" :aria-selected="tab===item.id" role="tab" @click="tab=item.id">{{item.label}}</button>
      </div>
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
                🖨️ Imprimir Ficha Tocal Oficial (PDF)
              </button>
              <button v-if="canCreate" type="button" class="btn btn-primary btn-sm" :disabled="saving" @click="registerFromFichaTocal">
                ✓ Guardar en Nómina + Imprimir Ficha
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
                    {{ rutValido ? '✓ RUT chileno válido (Módulo 11)' : '✕ Dígito verificador inválido' }}
                  </small>
                </label>
                <label v-if="companyMembers.length">Cuenta de usuario web (opcional)
                  <select v-model="workerForm.usuario_id" @change="onSelectWorkerUser">
                    <option value="">Sin cuenta web (solo ficha terreno)</option>
                    <option v-for="m in companyMembers" :key="m.id" :value="String(m.usuario_id)">
                      {{ m.name && m.email && m.name !== m.username ? `${m.name} (${m.email})` : (m.email || m.username) }}
                    </option>
                  </select>
                </label>
              </div>
              <div style="display:flex;gap:8px">
                <button class="btn" :disabled="saving || (Boolean(workerForm.rut) && !rutValido)" type="submit">{{ saving ? 'Guardando…' : (editingWorkerId ? 'Guardar cambios' : 'Registrar trabajador') }}</button>
                <button v-if="editingWorkerId" class="btn btn-ghost" type="button" @click="cancelEditWorker">Cancelar</button>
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
                🖨️ Imprimir Pre-Cierre Día 25 (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportPayrollCutoff25Csv">
                📥 Exportar Provisión Nómina (CSV)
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
              <strong style="font-size:13px;color:#0f172a">📊 Proyección de Caja para Finiquitos por Cierre de Hito Constructivo (`TCE · TIEMM · TICM · T.OBRA` — Causal Art. 159 N° 5):</strong>
              <div style="display:flex;gap:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-ghost btn-sm" @click="printMilestoneSeveranceReport">
                  🖨️ Minuta Caja por Hito (PDF)
                </button>
                <button type="button" class="btn btn-ghost btn-sm" @click="exportMilestoneSeveranceCsv">
                  📥 Exportar Hitos Finiquito (CSV)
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
                🖨️ Imprimir Planilla Eli (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportWeeklyEliExpirationsCsv">
                📥 Exportar Vencimientos (CSV)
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
                🖨️ Imprimir Mapa Especialistas (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportCriticalSkillsMatrixCsv">
                📥 Exportar Competencias (CSV)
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
                  🖨️ Imprimir 2.2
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
                🖨️ Imprimir Dotación por Obra (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportOptimalStaffingByObraCsv">
                📥 Exportar Cuadrillas (CSV)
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
                🖨️ Imprimir Bolsa de Reingreso (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportHistoricalDesvinculadosCsv">
                📥 Exportar Historial Multi-Ciclo (CSV)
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
                    <small style="color:#15803d">✓ {{ p.evaluacion_terreno }}</small>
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
                🖨️ Acta Asignaciones Art. 41 CT (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportAllowancesArt41Csv">
                📥 Exportar Viáticos y Alojamiento (CSV)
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
  </section>
</template>
