<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { computed, ref, watch, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { state, can } from '../../../lib/state';
import { documentsApi } from '../services/documentsApi';
import { workforceApi } from '../services/workforceApi';
import { worksApi } from '../services/worksApi';
import RequirementsMaintainer from './RequirementsMaintainer.vue';

const route = useRoute();
const companyId = computed(() => state.activeCompanyId);
const canCreate = computed(() => can('tipos_documentales.crear') || can('documentos.crear'));
const canEdit = computed(() => can('tipos_documentales.editar') || can('documentos.editar'));
const canConfigureAlerts = computed(() => can('alertas.configurar') || can('tipos_documentales.editar'));
const canViewAlerts = computed(() => can('alertas.ver') || can('documentos.ver'));

const items = ref([]);
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const info = ref('');
const category = ref('todas');
const search = ref('');
const statusFilter = ref('todos');
const activeTab = ref('tipos');
const editing = ref(null);
const emptyForm = () => ({ codigo: '', nombre: '', categoria: 'trabajador', descripcion: '', requiere_vencimiento: false, activo: true });
const form = ref(emptyForm());

const alertThresholds = ref({ u1: 30, u2: 15, u3: 7 });
const alertConfig = ref({ dias_anticipacion: [30, 15, 7], notificar_vencidos: true, activo: true });
const alertsList = ref([]);
const alertsSummary = ref({ total: 0, no_leidas: 0, vencidos: 0, por_vencer: 0 });
const loadingAlerts = ref(false);

const MATRIZ_VIGENCIAS_NORMATIVAS_TOCAL = [
  {
    item: 'Examen Ocupacional Altura Física / Andamios',
    categoria: 'Salud Ocupacional (ACHS)',
    vigencia: '12 meses (1 año)',
    preaviso: '60 días antes (Citación ACHS)',
    norma: 'Guía Técnica MINSAL / Estándar S11 COPEC-Aramco',
    preset: { u1: 60, u2: 30, u3: 15 },
  },
  {
    item: 'Batería Preocupacional General / Espacios Confinados',
    categoria: 'Salud Ocupacional (ACHS)',
    vigencia: '12 a 36 meses (según edad)',
    preaviso: '60 días antes (Agenda Mutualidad)',
    norma: 'Art. 186 Código del Trabajo / Protocolos MINSAL',
    preset: { u1: 60, u2: 30, u3: 7 },
  },
  {
    item: 'Examen Psicosensotécnico Riguroso (Maquinaria / Conductores)',
    categoria: 'Equipos y Maquinaria',
    vigencia: '12 meses (Riguroso) / 4 años (Básico)',
    preaviso: '45 días antes',
    norma: 'Ley de Tránsito N° 18.290 / DS 44',
    preset: { u1: 45, u2: 20, u3: 7 },
  },
  {
    item: 'Certificados F30 y F30-1 (Cumplimiento Laboral EE.CC.)',
    categoria: 'Subcontratos / EE.CC.',
    vigencia: '30 días (Mensual por EDP)',
    preaviso: '7 días antes del cierre de EDP (Día 25)',
    norma: 'Art. 183-C Código del Trabajo (Ley Subcontratación)',
    preset: { u1: 15, u2: 7, u3: 3 },
  },
  {
    item: 'Anexos de Plazo Fijo y Renovaciones («Planilla de la Eli»)',
    categoria: 'RR.HH. y Contratos',
    vigencia: 'Mensual / Por Hito de Obra',
    preaviso: '7 días corridos antes del vencimiento',
    norma: 'Art. 159 N° 4 CT (Alerta transformación a Indefinido)',
    preset: { u1: 15, u2: 7, u3: 5 },
  },
  {
    item: 'Escrituración y Firma de Contrato de Trabajo al Ingreso',
    categoria: 'RR.HH. / DT',
    vigencia: 'Plazo único legal al ingreso',
    preaviso: '5 días hábiles desde incorporación',
    norma: 'Art. 9° Código del Trabajo (Multa DT si supera 5 días)',
    preset: { u1: 5, u2: 3, u3: 1 },
  },
  {
    item: 'Inducción ODI / Homologación de PTS y Entrega RIOHS',
    categoria: 'Prevención DS 44',
    vigencia: '12 meses / Por cambio de revisión PTS',
    preaviso: '30 días antes',
    norma: 'DS N° 44 / Art. 184 Código del Trabajo',
    preset: { u1: 30, u2: 15, u3: 7 },
  },
];

function applyThresholdPreset(preset, label) {
  alertThresholds.value = { ...preset };
  info.value = `Umbrales preconfigurados para «${label}» (${preset.u1}d / ${preset.u2}d / ${preset.u3}d). Haz clic en "Guardar y sincronizar alertas" para aplicar.`;
}

function exportDocTypesAndValidityCsv() {
  const lines = ['Seccion;Codigo_o_Categoria;Nombre_Documento_o_Hito;Vigencia_o_Vencimiento;Regla_Preaviso_o_Estado;Norma_Base'];
  for (const row of MATRIZ_VIGENCIAS_NORMATIVAS_TOCAL) {
    lines.push([
      'MATRIZ VIGENCIA NORMATIVA TOCAL',
      String(row.categoria || '').replace(/;/g, ','),
      String(row.item || '').replace(/;/g, ','),
      String(row.vigencia || '').replace(/;/g, ','),
      String(row.preaviso || '').replace(/;/g, ','),
      String(row.norma || '').replace(/;/g, ','),
    ].join(';'));
  }
  for (const it of filtered.value) {
    lines.push([
      'CATALOGO TIPOS DOCUMENTALES',
      it.codigo || '',
      String(it.nombre || '').replace(/;/g, ','),
      it.requiere_vencimiento ? 'Requiere vencimiento' : 'Permanente',
      it.activo ? 'Activo' : 'Inactivo',
      it.categoria || '',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `catalogo_tipos_y_vigencias_normativas_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printDocTypesAndValidityReport() {
  const win = window.open('', '_blank', 'width=960,height=860');
  if (!win) return;
  const matRows = MATRIZ_VIGENCIAS_NORMATIVAS_TOCAL.map(r => `<tr>
    <td><strong>${r.item}</strong></td>
    <td>${r.categoria}</td>
    <td>${r.vigencia}</td>
    <td><strong>${r.preaviso}</strong></td>
    <td>${r.norma}</td>
  </tr>`).join('');
  const typeRows = filtered.value.map(t => `<tr>
    <td><strong>${t.nombre}</strong></td>
    <td><code>${t.codigo}</code></td>
    <td>${t.categoria}</td>
    <td>${t.requiere_vencimiento ? 'Sí' : 'No'}</td>
    <td>${t.activo ? 'Activo (Conforme) ' : 'Inactivo'}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Catálogo de Tipos Documentales y Vigencias Normativas — Constructora Tocal Ltda.</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 5px 7px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 34px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CATÁLOGO MAESTRO DE TIPOS DOCUMENTALES Y MATRIZ DE VIGENCIAS NORMATIVAS (RF-10)</h1>
  <div class="sub">Umbrales Activos: ${alertThresholds.value.u1}d / ${alertThresholds.value.u2}d / ${alertThresholds.value.u3}d · Emisión: ${new Date().toLocaleDateString('es-CL')}</div>
  <h3>1. Matriz Normativa de Vigencias y Reglas de Preaviso (ACHS / Dirección del Trabajo / S11)</h3>
  <table>
    <thead><tr><th>Documento / Examen / Hito</th><th>Categoría</th><th>Vigencia Normativa</th><th>Regla Preaviso TOCAL</th><th>Base Legal / Mandante</th></tr></thead>
    <tbody>${matRows}</tbody>
  </table>
  <h3>2. Catálogo de Tipos Documentales Registrados (${filtered.value.length})</h3>
  <table>
    <thead><tr><th>Nombre Tipo Documental</th><th>Código</th><th>Categoría</th><th>Control Vencimiento</th><th>Estado</th></tr></thead>
    <tbody>${typeRows}</tbody>
  </table>
  <div class="sig">
    <div><strong>Departamento de Recursos Humanos</strong><br>Iván Gajardo · Casa Matriz Linares</div>
    <div><strong>Departamento de Prevención PDR</strong><br>Alejandro Nilo</div>
    <div><strong>Gerencia de Operaciones TOCAL</strong><br>Mario Poblete Álvarez</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

// Catálogos de Prevención (Etapa 3.5 y Etapa 9)
const trainingTypes = ref([]);
const trainingReqs = ref([]);
const eppCategories = ref([]);
const cargos = ref([]);
const obras = ref([]);
const loadingPrevention = ref(false);
const trainingTypeForm = ref({ codigo: '', nombre: '', descripcion: '', vigencia_meses: '', horas_duracion: 1, activo: true });
const trainingReqForm = ref({ tipo_capacitacion_id: '', cargo_id: '', obra_id: '', obligatorio: true, activo: true });
const eppCategoryForm = ref({ codigo: '', nombre: '', descripcion: '', vida_util_dias: '', activo: true });

const ESTANDAR_EPP_ISP_BODEGA_TOCAL = [
  { codigo: 'casco-dielectrico-isp', nombre: 'Casco de Seguridad Dieléctrico Clase E + Barbiquejo', vida_util_dias: 365, descripcion: 'Certificación ISP NCh 461 / ANSI Z89.1 · Obligatorio todo frente y altura' },
  { codigo: 'calzado-seguridad-isp', nombre: 'Calzado / Botín de Seguridad Dieléctrico Puntera Composite', vida_util_dias: 180, descripcion: 'Certificación ISP NCh 772/1 · Planta anticlavos para obra civil y enfierradura' },
  { codigo: 'arnes-altura-isp', nombre: 'Arnés Cuerpo Completo 4 Argollas + Doble Cabo de Vida con Amortiguador', vida_util_dias: 365, descripcion: 'Certificación ISP NCh 1258 · Obligatorio montaje Canopy >1,80 m' },
  { codigo: 'lentes-uv-isp', nombre: 'Lentes de Seguridad Policarbonato Filtro UV 99.9% Antiempañante', vida_util_dias: 90, descripcion: 'Certificación ISP ANSI Z87.1 · Claro interior / Oscuro patio exterior' },
  { codigo: 'guantes-cabritilla-hyflex', nombre: 'Guantes de Cabritilla / Nitrilo Anticorte Nivel 5', vida_util_dias: 30, descripcion: 'Certificación ISP EN 388 · Recambio contra entrega en Bodega de Obra' },
];

function applyEppStandardPreset(preset) {
  eppCategoryForm.value = {
    codigo: preset.codigo,
    nombre: preset.nombre,
    vida_util_dias: preset.vida_util_dias,
    descripcion: preset.descripcion,
    activo: true,
  };
  info.value = `Estándar ISP «${preset.nombre}» cargado en el formulario de Bodega.`;
}

function exportPreventionCatalogsCsv() {
  const lines = ['Seccion;Codigo;Nombre_Curso_o_EPP;Vigencia_o_Vida_Util;Detalle_Norma_ISP_o_Horas;Estado'];
  for (const tt of trainingTypes.value) {
    lines.push([
      'CATALOGO CAPACITACIONES Y PTS',
      tt.codigo || '',
      String(tt.nombre || '').replace(/;/g, ','),
      tt.vigencia_meses ? `${tt.vigencia_meses} meses` : 'Permanente',
      `${tt.horas_duracion || 1} hrs`,
      tt.activo ? 'Activo' : 'Inactivo',
    ].join(';'));
  }
  for (const cat of eppCategories.value) {
    lines.push([
      'CATALOGO EPP BODEGA ISP (2.10)',
      cat.codigo || '',
      String(cat.nombre || '').replace(/;/g, ','),
      cat.vida_util_dias ? `${cat.vida_util_dias} dias` : 'Segun desgaste',
      String(cat.descripcion || 'Certificado ISP DS 18').replace(/;/g, ','),
      cat.activo ? 'Activo' : 'Inactivo',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `catalogos_prevencion_pts_y_epp_isp_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

let seq = 0;
const filtered = computed(() => {
  const q = search.value.trim().toLowerCase();
  return items.value.filter(t => {
    if (category.value !== 'todas' && t.categoria !== category.value) return false;
    if (statusFilter.value === 'activos' && !t.activo) return false;
    if (statusFilter.value === 'inactivos' && t.activo) return false;
    if (q && !t.nombre.toLowerCase().includes(q) && !t.codigo.toLowerCase().includes(q)) return false;
    return true;
  });
});

async function load() {
  const id = companyId.value;
  const current = ++seq;
  items.value = [];
  error.value = '';
  if (!id) return;
  loading.value = true;
  try {
    const result = await documentsApi.types(id);
    if (seq === current && companyId.value === id) items.value = result;
  } catch (e) {
    if (seq === current) error.value = e.message;
  } finally {
    if (seq === current) loading.value = false;
  }
}

async function loadPreventionCatalogs() {
  const id = companyId.value;
  if (!id) return;
  loadingPrevention.value = true;
  error.value = '';
  try {
    const [tTypes, tReqs, eppCats, cargosResp, obrasResp] = await Promise.all([
      documentsApi.trainingTypes(id),
      documentsApi.trainingRequirements(id),
      documentsApi.eppCategories(id),
      workforceApi.cargos(id).catch(() => ({ results: [] })),
      worksApi.listByCompany(id).catch(() => ({ results: [] })),
    ]);
    trainingTypes.value = tTypes;
    trainingReqs.value = tReqs;
    eppCategories.value = eppCats;
    cargos.value = Array.isArray(cargosResp) ? cargosResp : (cargosResp?.results || []);
    obras.value = Array.isArray(obrasResp) ? obrasResp : (obrasResp?.results || []);
  } catch (e) {
    error.value = e.message || 'No se pudieron cargar los catálogos de prevención.';
  } finally {
    loadingPrevention.value = false;
  }
}

async function saveTrainingType() {
  if (!companyId.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.createTrainingType(companyId.value, {
      codigo: trainingTypeForm.value.codigo.trim().toLowerCase(),
      nombre: trainingTypeForm.value.nombre.trim(),
      descripcion: trainingTypeForm.value.descripcion,
      vigencia_meses: trainingTypeForm.value.vigencia_meses ? Number(trainingTypeForm.value.vigencia_meses) : null,
      horas_duracion: Number(trainingTypeForm.value.horas_duracion) || 1,
      activo: trainingTypeForm.value.activo,
    });
    trainingTypeForm.value = { codigo: '', nombre: '', descripcion: '', vigencia_meses: '', horas_duracion: 1, activo: true };
    await loadPreventionCatalogs();
    info.value = 'Tipo de capacitación registrado.';
  } catch (e) {
    error.value = e.message || 'No se pudo crear el tipo de capacitación.';
  } finally {
    saving.value = false;
  }
}

async function saveTrainingReq() {
  if (!companyId.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.createTrainingRequirement(companyId.value, {
      tipo_capacitacion_id: trainingReqForm.value.tipo_capacitacion_id,
      cargo_id: trainingReqForm.value.cargo_id || null,
      obra_id: trainingReqForm.value.obra_id || null,
      obligatorio: trainingReqForm.value.obligatorio,
      activo: trainingReqForm.value.activo,
    });
    trainingReqForm.value = { tipo_capacitacion_id: '', cargo_id: '', obra_id: '', obligatorio: true, activo: true };
    await loadPreventionCatalogs();
    info.value = 'Requisito de capacitación registrado.';
  } catch (e) {
    error.value = e.message || 'No se pudo crear el requisito de capacitación.';
  } finally {
    saving.value = false;
  }
}

async function saveEppCategory() {
  if (!companyId.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.createEppCategory(companyId.value, {
      codigo: eppCategoryForm.value.codigo.trim().toLowerCase(),
      nombre: eppCategoryForm.value.nombre.trim(),
      descripcion: eppCategoryForm.value.descripcion,
      vida_util_dias: eppCategoryForm.value.vida_util_dias ? Number(eppCategoryForm.value.vida_util_dias) : null,
      activo: eppCategoryForm.value.activo,
    });
    eppCategoryForm.value = { codigo: '', nombre: '', descripcion: '', vida_util_dias: '', activo: true };
    await loadPreventionCatalogs();
    info.value = 'Categoría de EPP registrada.';
  } catch (e) {
    error.value = e.message || 'No se pudo crear la categoría de EPP.';
  } finally {
    saving.value = false;
  }
}

async function loadAlertsSection(syncNow = false) {
  const id = companyId.value;
  if (!id || !canViewAlerts.value) return;
  loadingAlerts.value = true;
  error.value = '';
  try {
    if (syncNow) {
      await documentsApi.syncAlerts(id);
    }
    const [cfg, listResp] = await Promise.all([
      documentsApi.alertsConfig(id),
      documentsApi.alerts(id),
    ]);
    alertConfig.value = cfg;
    const dias = Array.isArray(cfg.dias_anticipacion) ? cfg.dias_anticipacion : [30, 15, 7];
    alertThresholds.value = { u1: dias[0] || 30, u2: dias[1] || 15, u3: dias[2] || 7 };
    alertsList.value = listResp.results || [];
    alertsSummary.value = listResp.resumen || { total: 0, no_leidas: 0, vencidos: 0, por_vencer: 0 };
  } catch (e) {
    error.value = e.message || 'No se pudieron cargar las alertas.';
  } finally {
    loadingAlerts.value = false;
  }
}

async function saveAlertConfig() {
  if (!companyId.value || !canConfigureAlerts.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    const dias = [
      Number(alertThresholds.value.u1) || 30,
      Number(alertThresholds.value.u2) || 15,
      Number(alertThresholds.value.u3) || 7,
    ].filter(n => n >= 1 && n <= 365);
    const updated = await documentsApi.updateAlertsConfig(companyId.value, {
      dias_anticipacion: dias,
      notificar_vencidos: alertConfig.value.notificar_vencidos,
      activo: alertConfig.value.activo,
    });
    alertConfig.value = updated;
    await loadAlertsSection(true);
    info.value = 'Configuración de alertas actualizada y sincronizada.';
  } catch (e) {
    error.value = e.message || 'No se pudo actualizar la configuración de alertas.';
  } finally {
    saving.value = false;
  }
}

async function toggleAlertRead(alerta) {
  if (!companyId.value || saving.value) return;
  saving.value = true;
  try {
    await documentsApi.markAlert(companyId.value, alerta.id, !alerta.leida);
    await loadAlertsSection(false);
  } catch (e) {
    error.value = e.message || 'No se pudo actualizar la alerta.';
  } finally {
    saving.value = false;
  }
}

function exportActiveAlertsCsv() {
  if (!alertsList.value.length) return;
  const lines = ['Detalle_Documento;Nivel_Alerta;Obra;Fecha_Vencimiento;Dias_Restantes;Estado_Lectura'];
  for (const al of alertsList.value) {
    lines.push([
      String(al.titulo || '').replace(/;/g, ','),
      al.nivel === 'vencido' ? 'Vencido' : `Por vencer (${al.umbral_dias}d)`,
      String(al.obra_nombre || 'General').replace(/;/g, ','),
      al.fecha_vencimiento || '',
      al.dias_restantes ?? 0,
      al.leida ? 'Revisada' : 'Pendiente',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `alertas_activas_vencimiento_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printActiveAlertsReport() {
  if (!alertsList.value.length) return;
  const win = window.open('', '_blank', 'width=940,height=840');
  if (!win) return;
  const rowsHtml = alertsList.value.map(al => `<tr>
    <td><strong>${al.titulo}</strong></td>
    <td><strong>${al.nivel === 'vencido' ? 'VENCIDO' : `Por vencer (${al.umbral_dias}d)`}</strong></td>
    <td>${al.obra_nombre || 'General'}</td>
    <td>${al.fecha_vencimiento} (${al.dias_restantes < 0 ? `vencido hace ${Math.abs(al.dias_restantes)}d` : `${al.dias_restantes}d`})</td>
    <td>${al.leida ? 'Revisada (Conforme) ' : 'Pendiente'}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Reporte de Alertas Activas de Vencimiento Documental y Exámenes ACHS</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; color: #991b1b; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #fef2f2; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · REPORTE DE ALERTAS ACTIVAS DE VENCIMIENTO DOCUMENTAL Y SALUD OCUPACIONAL ACHS</h1>
  <div class="sub">Total Activas: ${alertsSummary.value.total} · Vencidos: ${alertsSummary.value.vencidos} · Próximos a Vencer: ${alertsSummary.value.por_vencer} · Emisión: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Detalle / Documento / Examen</th><th>Nivel</th><th>Obra</th><th>Fecha Vencimiento</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>RR.HH. y Contratos</strong><br>Iván Gajardo / Eli</div>
    <div><strong>Prevención de Riesgos PDR</strong><br>Alejandro Nilo</div>
    <div><strong>Administración de Obra</strong><br>Gestión de Renovación</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function newItem() { editing.value = null; form.value = emptyForm(); error.value = ''; info.value = ''; }
function editItem(item) {
  editing.value = item.id;
  form.value = { codigo: item.codigo, nombre: item.nombre, categoria: item.categoria,
    descripcion: item.descripcion || '', requiere_vencimiento: item.requiere_vencimiento, activo: item.activo };
  error.value = ''; info.value = '';
}
async function save() {
  if (saving.value || !companyId.value) return;
  const id = companyId.value;
  saving.value = true; error.value = ''; info.value = '';
  try {
    if (editing.value) {
      await documentsApi.updateType(id, editing.value, {
        nombre: form.value.nombre.trim(), descripcion: form.value.descripcion,
        requiere_vencimiento: form.value.requiere_vencimiento, activo: form.value.activo,
      });
    } else {
      await documentsApi.createType(id, {
        codigo: form.value.codigo.trim().toLowerCase(), nombre: form.value.nombre.trim(),
        categoria: form.value.categoria, descripcion: form.value.descripcion,
        requiere_vencimiento: form.value.requiere_vencimiento, activo: form.value.activo,
      });
    }
    if (companyId.value !== id) return;
    const action = editing.value ? 'actualizado' : 'creado';
    newItem(); await load(); info.value = `Tipo documental ${action} correctamente.`;
  } catch (e) { if (companyId.value === id) error.value = e.message; }
  finally { saving.value = false; }
}
async function toggle(item) {
  if (!canEdit.value || saving.value) return;
  const id = companyId.value;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.updateType(id, item.id, { activo: !item.activo });
    if (companyId.value === id) { await load(); info.value = item.activo ? 'Tipo desactivado.' : 'Tipo activado.'; }
  } catch(e) { if (companyId.value === id) error.value = e.message; }
  finally { saving.value = false; }
}
async function seedBaseCatalogs() {
  if (!companyId.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    const res = await documentsApi.seedTocalCatalogs(companyId.value);
    await load();
    if (activeTab.value === 'capacitaciones' || activeTab.value === 'epp') await loadPreventionCatalogs();
    info.value = `Catálogos TOCAL sincronizados: +${res.cargos_creados || 0} cargos, +${res.tipos_documentales_creados || 0} tipos documentales, +${res.requisitos_documentales_creados || 0} requisitos, +${res.tipos_capacitacion_creados || 0} capacitaciones y +${res.categorias_epp_creadas || 0} categorías de EPP.`;
  } catch (e) {
    error.value = e.message || 'No se pudieron cargar los catálogos base de TOCAL.';
  } finally {
    saving.value = false;
  }
}

watch(companyId, () => {
  newItem();
  load();
  if (activeTab.value === 'alertas') loadAlertsSection();
  if (activeTab.value === 'capacitaciones' || activeTab.value === 'epp') loadPreventionCatalogs();
});
watch(activeTab, tab => {
  error.value = ''; info.value = '';
  if (tab === 'alertas') loadAlertsSection();
  if (tab === 'capacitaciones' || tab === 'epp') loadPreventionCatalogs();
});
watch(() => route.query.tab, qTab => {
  if (qTab && ['tipos', 'requisitos', 'capacitaciones', 'epp', 'alertas'].includes(String(qTab))) {
    activeTab.value = String(qTab);
  }
}, { immediate: true });
onMounted(load);

const DICCIONARIO_HITOS_OBRA_FAENA_TOCAL = [
  { codigo_hito: 'TCE', nombre_hito: 'Término Construcción Edificio y Obra Gruesa', partida_wbs_mpp: 'Fundaciones, Radieres, Albañilería/Tabiquería y Losa Tienda Pronto / Stop', cargos_asociados: 'Enfierrador, Carpintero Obra Gruesa, Albañil, Jornal Civil', verificador_ito: 'Acta Recepción Obra Gruesa Edificio firmada por ITO', indemnizacion_ley21122: '2,5 días por mes trabajado (Art. 159 N° 5 CT)' },
  { codigo_hito: 'TIEMM', nombre_hito: 'Término Instalación Estructura Metálica Marquesina', partida_wbs_mpp: 'Montaje Columnas, Envigado Reticulado, Costaneras y Cubierta Marquesina Canopy', cargos_asociados: 'Soldador Estructural, Maestro Montajista, Rigger, Operador Camión Pluma', verificador_ito: 'Protocolo Torque y Verticalidad Marquesina aprobado por ITO', indemnizacion_ley21122: '2,5 días por mes trabajado (Art. 159 N° 5 CT)' },
  { codigo_hito: 'TICM', nombre_hito: 'Término Instalación Combustibles y Marquesina', partida_wbs_mpp: 'Fosa Estanques, Piping UPP, Sumps, Hermeticidad 50 PSI y Revestimiento ACM', cargos_asociados: 'Maestro Piping Combustibles, Instalador SEC, Maestro Primera', verificador_ito: 'Protocolo Hermeticidad DS 160 / TC8 y Cierre Islas', indemnizacion_ley21122: '2,5 días por mes trabajado (Art. 159 N° 5 CT)' },
  { codigo_hito: 'T.OBRA', nombre_hito: 'Término Total de Obra y Recepción Provisoria', partida_wbs_mpp: 'Terminaciones Finas, Pavimento HCV, Pintura, Aseo Final y Puesta en Marcha', cargos_asociados: 'Ceramista, Pintor, Maestro Terminaciones, Capataz, Bodeguero', verificador_ito: 'Acta de Recepción Provisoria sin Observaciones', indemnizacion_ley21122: '2,5 días por mes trabajado (Art. 159 N° 5 CT)' },
];

function exportMilestoneDictionaryCsv() {
  const lines = ['Codigo_Hito;Nombre_Oficial_Hito;Alcance_Partidas_WBS_MPP;Cargos_Vinculados;Hito_Verificador_ITO;Regimen_Legal_Termino'];
  for (const h of DICCIONARIO_HITOS_OBRA_FAENA_TOCAL) {
    lines.push([
      h.codigo_hito,
      h.nombre_hito.replace(/;/g, ','),
      h.partida_wbs_mpp.replace(/;/g, ','),
      h.cargos_asociados.replace(/;/g, ','),
      h.verificador_ito.replace(/;/g, ','),
      h.indemnizacion_ley21122,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'diccionario_maestro_hitos_contrato_obra_faena_tocal.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function printMilestoneDictionaryReport() {
  const win = window.open('', '_blank', 'width=960,height=800');
  if (!win) return;
  const rowsHtml = DICCIONARIO_HITOS_OBRA_FAENA_TOCAL.map(h => `<tr>
    <td><code><strong>${h.codigo_hito}</strong></code></td>
    <td><strong>${h.nombre_hito}</strong></td>
    <td>${h.partida_wbs_mpp}</td>
    <td>${h.cargos_asociados}</td>
    <td>${h.verificador_ito}</td>
    <td><strong>${h.indemnizacion_ley21122}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Diccionario Maestro de Hitos Contractuales por Obra o Faena (Ley N° 21.122) — TOCAL</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CATÁLOGO MAESTRO DE HITOS CONTRACTUALES POR OBRA O FAENA (ART. 159 N° 5 CT / LEY N° 21.122)</h1>
  <div class="sub">Fuentes Oficiales: <code>CONTRATO DE TRABAJO.doc</code> · <code>PLANILLA PERSONAL OBRA.xlsx</code> · <code>FINIQUITO.docx</code></div>
  <table>
    <thead><tr><th>Código</th><th>Nombre del Hito Contractual</th><th>Partidas WBS MS Project (.mpp)</th><th>Cargos Asociados</th><th>Verificador Objetivo de Término</th><th>Régimen Ley 21.122</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Subgerencia Recursos Humanos</strong><br>Iván Gajardo · Casa Matriz Linares</div>
    <div><strong>Gerencia de Proyectos</strong><br>Gonzalo Castillo</div>
    <div><strong>Gerencia General TOCAL</strong><br>Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <section class="stack" style="max-width:1100px">
    <header style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
      <div>
        <h1>Ajustes y mantenedores</h1>
        <p>Administra los catálogos documentales, requisitos, prevención y parámetros operacionales de la empresa seleccionada.</p>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-ghost" @click="printDocTypesAndValidityReport">
          Ver Catálogo y Vigencias (PDF)
        </button>
        <button type="button" class="btn btn-ghost" @click="exportDocTypesAndValidityCsv">
          Exportar Catálogo (CSV)
        </button>
        <button v-if="canCreate" type="button" class="btn btn-primary" :disabled="saving || loading" @click="seedBaseCatalogs">
          Cargar catálogos base TOCAL
        </button>
      </div>
    </header>
    <div class="maint-layout">
      <aside class="card maint-aside">
        <h2>Mantenedores</h2>
        <button type="button" class="maint-tab" :class="{'maint-selected':activeTab==='tipos'}" @click="activeTab='tipos'">Tipos de documento</button>
        <button type="button" class="maint-tab" :class="{'maint-selected':activeTab==='requisitos'}" @click="activeTab='requisitos'">Requisitos por cargo y obra</button>
        <button type="button" class="maint-tab" :class="{'maint-selected':activeTab==='capacitaciones'}" @click="activeTab='capacitaciones'">Catálogo de capacitaciones</button>
        <button type="button" class="maint-tab" :class="{'maint-selected':activeTab==='epp'}" @click="activeTab='epp'">Categorías de EPP</button>
        <button type="button" class="maint-tab" :class="{'maint-selected':activeTab==='alertas'}" @click="activeTab='alertas'">Alertas y vencimientos</button>
      </aside>

      <div v-if="activeTab==='tipos'" class="stack" style="min-width:0">
        <details v-if="canCreate || (canEdit && editing)" class="create-drawer" :open="Boolean(editing) || undefined">
          <summary class="create-drawer__trigger">{{ editing ? 'Editar tipo documental' : 'Crear nuevo tipo documental' }}</summary>
          <form @submit.prevent="save">
            <div class="maint-grid">
              <label>Código <input v-model.trim="form.codigo" required maxlength="64" pattern="[a-z0-9]+(?:[-_][a-z0-9]+)*" :disabled="!!editing" placeholder="contrato-trabajo" /></label>
              <label>Nombre <input v-model.trim="form.nombre" required maxlength="180" placeholder="Contrato de trabajo" /></label>
              <label>Categoría <select v-model="form.categoria" :disabled="!!editing"><option value="trabajador">Trabajador</option><option value="empresa">Empresa</option><option value="equipo">Equipo</option></select></label>
              <label>Descripción <input v-model="form.descripcion" maxlength="500" placeholder="Descripción opcional" /></label>
            </div>
            <label class="maint-check"><input v-model="form.requiere_vencimiento" type="checkbox" /> Requiere fecha de vencimiento</label>
            <label class="maint-check"><input v-model="form.activo" type="checkbox" /> Activo</label>
            <div class="maint-actions"><button class="btn" type="submit" :disabled="saving">{{ saving ? 'Guardando…' : (editing ? 'Guardar cambios' : 'Crear tipo documental') }}</button><button v-if="editing" type="button" class="btn btn-ghost" @click="newItem">Cancelar</button></div>
            <p class="maint-muted" style="margin-top:8px">Los códigos y las categorías no se cambian después de crear un tipo para proteger los documentos existentes.</p>
          </form>
        </details>
        <div class="card maint-content">
          <h2>Tipos de documento</h2>
          <p class="maint-muted">Catálogo utilizado por los expedientes de trabajadores y los documentos de empresa y equipos.</p>
          <p v-if="error" role="alert" class="maint-error">{{ error }}</p>
          <p v-if="info" role="status" class="maint-success">{{ info }}</p>
          <div class="maint-tools">
            <label>Buscar
              <input v-model="search" type="search" placeholder="Nombre o código…" />
            </label>
            <label>Categoría
              <select v-model="category"><option value="todas">Todas</option><option value="trabajador">Trabajador</option><option value="empresa">Empresa</option><option value="equipo">Equipo</option></select>
            </label>
            <label>Estado
              <select v-model="statusFilter"><option value="todos">Todos</option><option value="activos">Activos</option><option value="inactivos">Inactivos</option></select>
            </label>
            <button type="button" class="btn btn-ghost" :disabled="loading" @click="load">Actualizar</button>
          </div>
          <p v-if="loading">Cargando tipos documentales…</p>
          <p v-else-if="!filtered.length">No hay tipos documentales para los filtros seleccionados.</p>
          <div v-else class="maint-table-wrap"><table class="maint-table"><thead><tr><th>Nombre</th><th>Código</th><th>Categoría</th><th>Vencimiento</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
            <tr v-for="item in filtered" :key="item.id"><td>{{ item.nombre }}</td><td>{{ item.codigo }}</td><td>{{ item.categoria }}</td><td>{{ item.requiere_vencimiento ? 'Sí' : 'No' }}</td><td>{{ item.activo ? 'Activo' : 'Inactivo' }}</td>
              <td><div class="maint-actions"><button v-if="canEdit" type="button" class="btn btn-ghost" :disabled="saving" @click="editItem(item)">Editar</button><button v-if="canEdit" type="button" class="btn btn-ghost" :disabled="saving" @click="toggle(item)">{{ item.activo ? 'Desactivar' : 'Activar' }}</button></div></td>
            </tr>
          </tbody></table></div>
        </div>
      </div>

      <RequirementsMaintainer v-else-if="activeTab==='requisitos'" :empresa-id="companyId" :can-create="canCreate" :can-edit="canEdit" />

      <div v-else-if="activeTab==='capacitaciones'" class="stack" style="min-width:0">
        <div v-if="canCreate" style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start">
          <details class="create-drawer" style="flex:1;min-width:260px">
            <summary class="create-drawer__trigger">Crear nuevo tipo de capacitación</summary>
            <form @submit.prevent="saveTrainingType">
              <div class="maint-grid">
                <label>Código <input v-model.trim="trainingTypeForm.codigo" required placeholder="odi-general" /></label>
                <label>Nombre <input v-model.trim="trainingTypeForm.nombre" required placeholder="Inducción ODI General" /></label>
                <label>Vigencia en meses (opcional) <input v-model="trainingTypeForm.vigencia_meses" type="number" min="1" placeholder="12" /></label>
                <label>Horas de duración <input v-model="trainingTypeForm.horas_duracion" type="number" step="0.5" min="0.5" required /></label>
              </div>
              <button class="btn" type="submit" :disabled="saving">Crear tipo de capacitación</button>
            </form>
          </details>

          <details v-if="trainingTypes.length" class="create-drawer create-drawer--inline" style="flex:1;min-width:260px">
            <summary class="create-drawer__trigger">Asociar nuevo requisito de capacitación</summary>
            <form @submit.prevent="saveTrainingReq">
              <div class="maint-grid">
                <label>Capacitación
                  <select v-model="trainingReqForm.tipo_capacitacion_id" required>
                    <option value="">Selecciona…</option>
                    <option v-for="tt in trainingTypes" :key="tt.id" :value="tt.id">{{ tt.nombre }}</option>
                  </select>
                </label>
                <label>Cargo (opcional)
                  <select v-model="trainingReqForm.cargo_id">
                    <option value="">Todos los cargos</option>
                    <option v-for="c in cargos" :key="c.id" :value="c.id">{{ c.nombre }}</option>
                  </select>
                </label>
                <label>Obra (opcional)
                  <select v-model="trainingReqForm.obra_id">
                    <option value="">Todas las obras</option>
                    <option v-for="o in obras" :key="o.id" :value="o.id">{{ o.nombre }}</option>
                  </select>
                </label>
              </div>
              <button class="btn" type="submit" :disabled="saving">Guardar requisito de capacitación</button>
            </form>
          </details>
        </div>

        <div class="card maint-content">
          <h2>Catálogo de capacitaciones y charlas</h2>
          <p class="maint-muted">Define cursos, inducciones ODI y charlas preventivas junto con su vigencia y horas.</p>
          <p v-if="error" role="alert" class="maint-error">{{ error }}</p>
          <p v-if="info" role="status" class="maint-success">{{ info }}</p>
          <p v-if="loadingPrevention">Cargando capacitaciones…</p>
          <div v-else-if="trainingTypes.length" class="maint-table-wrap">
            <table class="maint-table">
              <thead><tr><th>Nombre</th><th>Código</th><th>Vigencia (meses)</th><th>Duración (hrs)</th><th>Estado</th></tr></thead>
              <tbody>
                <tr v-for="tt in trainingTypes" :key="tt.id">
                  <td>{{ tt.nombre }}</td><td>{{ tt.codigo }}</td><td>{{ tt.vigencia_meses || 'Permanente' }}</td><td>{{ tt.horas_duracion }}</td><td>{{ tt.activo ? 'Activo' : 'Inactivo' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="maint-muted">No hay tipos de capacitación registrados todavía.</p>
        </div>

        <div class="card maint-content">
          <h2>Requisitos de capacitación por cargo y obra</h2>
          <div v-if="trainingReqs.length" class="maint-table-wrap">
            <table class="maint-table">
              <thead><tr><th>Capacitación</th><th>Cargo</th><th>Obra</th><th>Obligatorio</th></tr></thead>
              <tbody>
                <tr v-for="tr in trainingReqs" :key="tr.id">
                  <td>{{ tr.tipo_capacitacion_nombre }}</td>
                  <td>{{ tr.cargo_nombre || 'Todos los cargos' }}</td>
                  <td>{{ tr.obra_nombre || 'Todas las obras' }}</td>
                  <td>{{ tr.obligatorio ? 'Obligatoria' : 'Opcional' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="maint-muted">No hay requisitos de capacitación configurados.</p>
        </div>
      </div>

      <div v-else-if="activeTab==='epp'" class="stack" style="min-width:0">
        <details v-if="canCreate" class="create-drawer">
          <summary class="create-drawer__trigger">Crear nueva categoría de EPP</summary>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px">
            <small style="width:100%;font-weight:700;font-size:11.5px;color:#0f172a">Cargar Estándar Oficial de Bodega de Obra (`BODEGUERO DE OBRA.doc` + Estudio EPP ISP 2.10 S11):</small>
            <button
              v-for="ep in ESTANDAR_EPP_ISP_BODEGA_TOCAL"
              :key="ep.codigo"
              type="button"
              class="btn btn-ghost btn-sm"
              style="font-size:11.5px;padding:3px 8px"
              @click="applyEppStandardPreset(ep)"
            >
              + {{ ep.nombre.split('+')[0].trim() }}
            </button>
          </div>
          <form @submit.prevent="saveEppCategory">
            <div class="maint-grid">
              <label>Código <input v-model.trim="eppCategoryForm.codigo" required placeholder="casco-seguridad" /></label>
              <label>Nombre <input v-model.trim="eppCategoryForm.nombre" required placeholder="Casco de seguridad dieléctrico" /></label>
              <label>Vida útil referencial (días) <input v-model="eppCategoryForm.vida_util_dias" type="number" min="1" placeholder="180" /></label>
              <label>Descripción <input v-model="eppCategoryForm.descripcion" placeholder="Observaciones técnicas" /></label>
            </div>
            <button class="btn" type="submit" :disabled="saving">Crear categoría de EPP</button>
          </form>
        </details>
        <div class="card maint-content">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <h2 style="margin:0">Categorías de Elementos de Protección Personal (EPP)</h2>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportPreventionCatalogsCsv">
              Exportar Catálogo EPP y PTS (CSV)
            </button>
          </div>
          <p class="maint-muted">Catálogo de EPP utilizado para registrar entregas y controlar reposiciones.</p>
          <p v-if="error" role="alert" class="maint-error">{{ error }}</p>
          <p v-if="info" role="status" class="maint-success">{{ info }}</p>
          <div v-if="eppCategories.length" class="maint-table-wrap">
            <table class="maint-table">
              <thead><tr><th>Nombre</th><th>Código</th><th>Vida útil (días)</th><th>Estado</th></tr></thead>
              <tbody>
                <tr v-for="cat in eppCategories" :key="cat.id">
                  <td>{{ cat.nombre }}</td><td>{{ cat.codigo }}</td><td>{{ cat.vida_util_dias || 'Segun desgaste' }}</td><td>{{ cat.activo ? 'Activo' : 'Inactivo' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-else class="maint-muted">No hay categorías de EPP registradas todavía.</p>
        </div>
      </div>

      <div v-else-if="activeTab==='alertas'" class="stack" style="min-width:0">
        <div class="card maint-content">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:10px">
            <div>
              <h2 style="margin:0">Matriz Normativa de Vigencias y Reglas de Preaviso TOCAL</h2>
              <p class="maint-muted" style="margin:4px 0 0">
                Estándar operacional levantado con Prevención (Alejandro Nilo) y RR.HH. (Iván Gajardo): exámenes ACHS (60d), documental mensual (30d), Planilla de Contratos (7d) y firma Art. 9° CT (5d).
              </p>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button
                v-if="canConfigureAlerts"
                type="button"
                class="btn btn-ghost btn-sm"
                @click="applyThresholdPreset({ u1: 60, u2: 30, u3: 7 }, 'Estándar Integral ACHS + RR.HH. (60d / 30d / 7d)')"
              >
                Aplicar Estándar Integral (60d / 30d / 7d)
              </button>
              <button
                v-if="canConfigureAlerts"
                type="button"
                class="btn btn-ghost btn-sm"
                @click="applyThresholdPreset({ u1: 30, u2: 15, u3: 5 }, 'Estándar Contratos y Firma Legal (30d / 15d / 5d)')"
              >
                Aplicar Estándar RR.HH. (30d / 15d / 5d)
              </button>
            </div>
          </div>
          <div class="maint-table-wrap">
            <table class="maint-table">
              <thead>
                <tr>
                  <th>Documento / Examen / Hito</th>
                  <th>Categoría</th>
                  <th>Vigencia Normativa</th>
                  <th>Regla de Preaviso TOCAL</th>
                  <th>Base Legal / Mandante</th>
                  <th v-if="canConfigureAlerts">Usar Umbrales</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in MATRIZ_VIGENCIAS_NORMATIVAS_TOCAL" :key="row.item">
                  <td><strong>{{ row.item }}</strong></td>
                  <td>{{ row.categoria }}</td>
                  <td><span class="badge">{{ row.vigencia }}</span></td>
                  <td style="color:#b45309;font-weight:600">{{ row.preaviso }}</td>
                  <td class="maint-muted">{{ row.norma }}</td>
                  <td v-if="canConfigureAlerts">
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      @click="applyThresholdPreset(row.preset, row.item)"
                    >
                      {{ row.preset.u1 }}/{{ row.preset.u2 }}/{{ row.preset.u3 }}d
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <form class="card maint-content" @submit.prevent="saveAlertConfig">
          <h2>Parámetros de alertas de vencimiento</h2>
          <p class="maint-muted">Configura los días de anticipación para generar alertas preventivas de documentos por vencer.</p>
          <p v-if="error" role="alert" class="maint-error">{{ error }}</p>
          <p v-if="info" role="status" class="maint-success">{{ info }}</p>
          <div class="maint-grid">
            <label>Umbral preventivo 1 (días)
              <input v-model.number="alertThresholds.u1" type="number" min="1" max="365" :disabled="!canConfigureAlerts || saving" />
            </label>
            <label>Umbral preventivo 2 (días)
              <input v-model.number="alertThresholds.u2" type="number" min="1" max="365" :disabled="!canConfigureAlerts || saving" />
            </label>
            <label>Umbral crítico 3 (días)
              <input v-model.number="alertThresholds.u3" type="number" min="1" max="365" :disabled="!canConfigureAlerts || saving" />
            </label>
          </div>
          <label class="maint-check"><input v-model="alertConfig.notificar_vencidos" type="checkbox" :disabled="!canConfigureAlerts || saving" /> Alertar documentos ya vencidos</label>
          <label class="maint-check"><input v-model="alertConfig.activo" type="checkbox" :disabled="!canConfigureAlerts || saving" /> Detección de alertas activa</label>
          <div class="maint-actions">
            <button v-if="canConfigureAlerts" class="btn" type="submit" :disabled="saving">Guardar y sincronizar alertas</button>
            <button type="button" class="btn btn-ghost" :disabled="loadingAlerts" @click="loadAlertsSection(true)">Detectar vencimientos ahora</button>
          </div>
        </form>

        <div class="card maint-content">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <h2 style="margin:0">Alertas activas de vencimiento</h2>
            <div v-if="alertsList.length" style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printActiveAlertsReport">
                Ver Alertas Activas (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportActiveAlertsCsv">
                Exportar Alertas (CSV)
              </button>
            </div>
          </div>
          <p class="maint-muted">
            Activas: <strong>{{ alertsSummary.total }}</strong> ·
            No leídas: <strong>{{ alertsSummary.no_leidas }}</strong> ·
            Vencidos: <strong>{{ alertsSummary.vencidos }}</strong> ·
            Próximos a vencer: <strong>{{ alertsSummary.por_vencer }}</strong>
          </p>
          <p v-if="loadingAlerts">Cargando alertas…</p>
          <p v-else-if="!alertsList.length">No hay alertas de vencimiento activas.</p>
          <div v-else class="maint-table-wrap">
            <table class="maint-table">
              <thead>
                <tr>
                  <th>Detalle / Documento</th>
                  <th>Nivel</th>
                  <th>Obra</th>
                  <th>Vencimiento</th>
                  <th>Estado alerta</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="al in alertsList" :key="al.id">
                  <td>{{ al.titulo }}</td>
                  <td>{{ al.nivel === 'vencido' ? 'Vencido' : `Por vencer (${al.umbral_dias}d)` }}</td>
                  <td>{{ al.obra_nombre || 'General' }}</td>
                  <td>{{ al.fecha_vencimiento }} ({{ al.dias_restantes < 0 ? `vencido hace ${Math.abs(al.dias_restantes)}d` : `${al.dias_restantes}d` }})</td>
                  <td>{{ al.leida ? 'Revisada' : 'Pendiente de lectura' }}</td>
                  <td>
                    <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="toggleAlertRead(al)">
                      {{ al.leida ? 'Marcar no leída' : 'Marcar revisada' }}
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- FASE 40 BLOQUE 4: DICCIONARIO MAESTRO DE HITOS CONTRACTUALES POR OBRA O FAENA (TCE · TIEMM · TICM · T.OBRA — LEY N° 21.122) -->
      <div class="card maint-content" style="grid-column:1 / -1;border-left:4px solid #ea580c">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:10px;margin-bottom:10px">
          <div>
            <div class="eyebrow">ESTÁNDAR JURÍDICO-LABORAL TOCAL · `CONTRATO DE TRABAJO.doc` · `PLANILLA PERSONAL OBRA.xlsx` · `LEY N° 21.122`</div>
            <h2 style="margin:4px 0 0">Diccionario Maestro de Hitos de Término de Contrato por Obra o Faena (`TCE · TIEMM · TICM · T.OBRA`)</h2>
            <p class="maint-muted" style="margin:4px 0 0">
              Definición objetiva y auditable de cada hito constructivo para respaldar la causal del <strong>Art. 159 N° 5 del Código del Trabajo</strong> ante la Dirección del Trabajo.
            </p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printMilestoneDictionaryReport">
              Catálogo Hitos Ley 21.122 (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportMilestoneDictionaryCsv">
              Exportar Hitos (CSV)
            </button>
          </div>
        </div>
        <div class="maint-table-wrap">
          <table class="maint-table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Hito Contractual Oficial</th>
                <th>Partidas Constructivas (`WBS .mpp`)</th>
                <th>Especialidades / Cargos</th>
                <th>Evidencia Objetiva de Cierre</th>
                <th>Indemnización (`Ley 21.122`)</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ht in DICCIONARIO_HITOS_OBRA_FAENA_TOCAL" :key="ht.codigo_hito">
                <td><code><strong>{{ ht.codigo_hito }}</strong></code></td>
                <td><strong>{{ ht.nombre_hito }}</strong></td>
                <td>{{ ht.partida_wbs_mpp }}</td>
                <td>{{ ht.cargos_asociados }}</td>
                <td class="maint-muted">{{ ht.verificador_ito }}</td>
                <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ ht.indemnizacion_ley21122 }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.maint-tab{display:block;width:100%;border:0;background:transparent;text-align:left;padding:12px;cursor:pointer;border-radius:8px}.maint-tab.maint-selected{background:#f0ece5}.maint-layout{display:grid;grid-template-columns:210px minmax(0,1fr);gap:16px;align-items:start}.maint-aside,.maint-content{padding:20px}.maint-selected{padding:12px;border-radius:8px;background:#f0ece5;font-weight:600}.maint-muted{color:#697386;font-size:13px}.maint-tools,.maint-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.maint-tools{margin:15px 0}.maint-tools label{display:flex;gap:8px;align-items:center}.maint-table-wrap{overflow-x:auto}.maint-table{width:100%;border-collapse:collapse;font-size:13px}.maint-table td,.maint-table th{padding:10px 8px;border-bottom:1px solid #e1e4e8;text-align:left}.maint-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:12px 0}.maint-grid label{display:flex;flex-direction:column;gap:5px}.maint-grid input,.maint-grid select{min-width:0;width:100%;padding:9px}.maint-check{display:flex;align-items:center;gap:8px;margin:10px 0}.maint-error{color:#b91c1c}.maint-success{color:#166534}@media(max-width:780px){.maint-layout,.maint-grid{grid-template-columns:1fr}}
</style>
