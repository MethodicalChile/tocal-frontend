<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { computed, ref, watch, onMounted } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { state, can } from '../../../lib/state';
import { documentsApi } from '../services/documentsApi';
import { worksApi } from '../services/worksApi';

const route = useRoute();
const companyId = computed(() => state.activeCompanyId);
const canCreateDoc = computed(() => can('documentos.crear'));
const canApproveDoc = computed(() => can('documentos.aprobar') || can('documentos.editar'));
const canUploadDoc = computed(() => can('documentos.subir') || can('documentos.crear'));

const activeTab = ref('empresa');
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const info = ref('');

// Obras y tipos documentales
const obras = ref([]);
const docTypes = ref([]);

// Etapa 7: Documentos de empresa
const companyDocs = ref([]);
const companyCompliance = ref(null);
const selectedCompanyDoc = ref(null);
const companyDocFiles = ref([]);
const companyDocHistory = ref([]);
const companyDocForm = ref({ tipo_documento_id: '', obra_id: '', fecha_emision: '', fecha_vencimiento: '', observaciones: '' });
const companyReviewObs = ref('');

// Etapa 8: Equipos y maquinaria
const equipmentList = ref([]);
const selectedEquipment = ref(null);
const equipmentAssignments = ref([]);
const equipmentDocs = ref([]);
const equipmentCompliance = ref(null);
const selectedEquipmentDoc = ref(null);
const equipmentDocFiles = ref([]);
const equipmentForm = ref({ codigo: '', nombre: '', tipo_equipo: 'Maquinaria', marca: '', modelo: '', patente_o_serie: '', estado: 'operativo' });
const assignmentForm = ref({ obra_id: '', responsable: '', fecha_inicio: '', fecha_fin: '', observaciones: '' });
const equipmentDocForm = ref({ tipo_documento_id: '', fecha_emision: '', fecha_vencimiento: '', observaciones: '' });
const equipmentReviewObs = ref('');

const PLANTILLAS_MAQUINARIA_TOCAL = [
  {
    codigo: 'exc-cat-416',
    nombre: 'Retroexcavadora CAT 416F2',
    tipo_equipo: 'Maquinaria Pesada Excavación',
    marca: 'Caterpillar',
    modelo: '416F2 4x4',
    uso: 'Excavación de fosa de estanques, zanjas de piping y fundaciones (Requiere Licencia Clase D + Psicosensotécnico Riguroso)',
  },
  {
    codigo: 'pluma-hiab-01',
    nombre: 'Camión Pluma Articulado Izaje Estanques',
    tipo_equipo: 'Equipo de Izaje / Camión Pluma',
    marca: 'Mercedes-Benz / Hiab',
    modelo: 'Atego 2426 / X-HiDuo',
    uso: 'Izaje y montaje de estanques subterráneos de combustible y estructura metálica Canopy (Requiere Rigger + Certificación Eslingas)',
  },
  {
    codigo: 'rodillo-bomag-01',
    nombre: 'Rodillo Compactador Vibratorio',
    tipo_equipo: 'Maquinaria Compactación Vial',
    marca: 'Bomag',
    modelo: 'BW 120 AD-5',
    uso: 'Compactación de cama de arena de estanques, sub-base y pavimentos de accesos viales',
  },
  {
    codigo: 'gen-cummins-01',
    nombre: 'Grupo Electrógeno Insonorizado 60 kVA',
    tipo_equipo: 'Generador Eléctrico Provisorio',
    marca: 'Cummins',
    modelo: 'C66D5',
    uso: 'Respaldo eléctrico de faena y soldadura de piping con parada de emergencia y puesta a tierra SEC',
  },
];

const PAUTAS_CHARLA_5M_TERRENO = [
  {
    key: 'excavacion_fosa',
    label: '1. Excavación Fosa Estanques y Taludes',
    tema: 'PTS-01: Excavación Profunda de Fosa de Estanques, Taludes y Segregación',
    riesgos_criticos: 'Derrumbe de talud, caída a distinto nivel en borde de excavación, atropello por retroexcavadora e interferencia con redes subterráneas. Control: talud escalonado, baranda rígida a 1,5m, loro vivo y PTW firmado.',
  },
  {
    key: 'altura_canopy',
    label: '2. Trabajo en Altura Marquesina / Canopy',
    tema: 'PTS-02: Trabajo Seguro en Altura Física, Montaje de Marquesina Canopy y Andamios',
    riesgos_criticos: 'Caída de altura (>1,8m), caída de herramientas o planchas ACM. Control: arnés de cuerpo completo con doble cabo de vida afianzado a línea de vida, examen de altura ACHS vigente y segregación inferior.',
  },
  {
    key: 'izaje_estanques',
    label: '3. Izaje de Estanques y Estructura con Rigger',
    tema: 'PTS-03: Maniobras de Izaje Crítico con Camión Pluma y Rigger',
    riesgos_criticos: 'Aplastamiento por carga suspendida, volcamiento por estabilizadores mal apoyados, corte de eslingas. Control: prohibido transitar bajo carga suspendida, vientos de dirección, Rigger exclusivo y chequeo de aparejos.',
  },
  {
    key: 'caliente_piping',
    label: '4. Soldadura de Piping y Trabajo en Caliente',
    tema: 'PTS-04: Trabajos en Caliente, Termofusión y Soldadura de Piping de Combustible',
    riesgos_criticos: 'Amago de incendio, proyección de partículas incandescentes, inhalación de humos metálicos. Control: biombos ignífugos, extintor PQS ABC 10 kg en el punto de trabajo, ropa de cuero completa y PTW en Caliente.',
  },
  {
    key: 'electrico_color',
    label: '5. Tableros Provisorios y Código Color Mensual',
    tema: 'PTS-05: Uso Seguro de Herramientas Eléctricas, Extensiones y Código de Color del Mes',
    riesgos_criticos: 'Contacto eléctrico directo/indirecto por cables dañados o humedad en terreno. Control: verificar cinta del código de color mensual en cada herramienta/extensión, enchufes industriales IP44 y protector diferencial.',
  },
  {
    key: 'hormigon_radier',
    label: '6. Hormigonado de Playa / Radier y MMC',
    tema: 'PTS-06: Descarga de Camión Mixer, Hormigonado de Losa/Playa y Manejo Manual de Carga',
    riesgos_criticos: 'Atrapamiento con canoa de camión mixer, salpicadura alcalina ocular, sobreesfuerzo lumbar (>25 kg Ley 20.949). Control: antiparras herméticas, botas concreteras, postura ergonómica y puntero guía para camión.',
  },
];

function applyEquipmentTemplate(tpl) {
  equipmentForm.value = {
    ...equipmentForm.value,
    codigo: tpl.codigo,
    nombre: tpl.nombre,
    tipo_equipo: tpl.tipo_equipo,
    marca: tpl.marca,
    modelo: tpl.modelo,
  };
  info.value = `Plantilla «${tpl.nombre}» cargada. Completa patente/serie y haz clic en Crear equipo.`;
}

function exportEquipmentFleetCsv() {
  if (!equipmentList.value.length) return;
  const lines = ['Codigo;Nombre_Equipo;Tipo_Equipo;Patente_o_Serie;Marca;Modelo;Estado_Operativo'];
  for (const eq of equipmentList.value) {
    lines.push([
      eq.codigo || '',
      String(eq.nombre || '').replace(/;/g, ','),
      String(eq.tipo_equipo || '').replace(/;/g, ','),
      String(eq.patente_o_serie || '').replace(/;/g, ','),
      String(eq.marca || '').replace(/;/g, ','),
      String(eq.modelo || '').replace(/;/g, ','),
      eq.estado || '',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `parque_maquinaria_equipos_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printEquipmentCabinPass() {
  const eq = selectedEquipment.value;
  if (!eq) return;
  const win = window.open('', '_blank', 'width=880,height=860');
  if (!win) return;
  const asigHtml = equipmentAssignments.value.map(a => `<tr>
    <td><strong>${a.obra_nombre}</strong></td>
    <td>${a.responsable || 'Operador Autorizado'}</td>
    <td>${a.fecha_inicio}</td>
    <td>${a.fecha_fin || 'Vigente en Obra'}</td>
  </tr>`).join('') || '<tr><td colspan="4">Disponible en Bodega Central / Patio de Maquinaria</td></tr>';
  const docsHtml = equipmentDocs.value.map(d => `<tr>
    <td><strong>${d.tipo_documento_nombre}</strong></td>
    <td>${d.fecha_vencimiento || 'Permanente'}</td>
    <td><strong>${d.estado}</strong></td>
  </tr>`).join('') || '<tr><td colspan="3">En proceso de carga documental</td></tr>';
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Hoja de Vida y Pase de Cabina S11 — ${eq.nombre}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · HOJA DE VIDA Y PASE DE ACREDITACIÓN EN CABINA DE MAQUINARIA (S11 / DS 44)</h1>
  <div class="sub">Descriptor Operador de Maquinaria · Estándar S11 COPEC / Aramco · Fecha de Emisión: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <tr><th>Equipo / Maquinaria</th><td><strong>${eq.nombre}</strong></td><th>Código Interno</th><td><code>${eq.codigo}</code></td></tr>
    <tr><th>Patente / N° Serie</th><td><strong>${eq.patente_o_serie || '—'}</strong></td><th>Marca / Modelo</th><td>${eq.marca || '—'} ${eq.modelo || ''}</td></tr>
    <tr><th>Tipo de Equipo</th><td>${eq.tipo_equipo || 'Maquinaria'}</td><th>Cumplimiento Documental</th><td><strong>${equipmentCompliance.value?.porcentaje_cumplimiento ?? 100}% (${eq.estado})</strong></td></tr>
  </table>
  <h3>1. Historial de Asignaciones a Obras y Operadores Responsables</h3>
  <table>
    <thead><tr><th>Obra Asignada</th><th>Operador / Responsable</th><th>Fecha Inicio</th><th>Estado / Término</th></tr></thead>
    <tbody>${asigHtml}</tbody>
  </table>
  <h3>2. Documentación Legal y Mantención Preventiva</h3>
  <table>
    <thead><tr><th>Documento Técnico / Legal</th><th>Vencimiento</th><th>Estado</th></tr></thead>
    <tbody>${docsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Operador de Maquinaria (Licencia Clase D)</strong><br>Responsable Pre-Operacional Diario</div>
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>V°B° Habilitación S11 en Faena</div>
    <div><strong>Jefe de Terreno / Maquinaria TOCAL</strong><br>Autorización de Operación</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const BITACORA_HOROMETRO_DIESEL_FLOTA = [
  { codigo: 'exc-cat-416', equipo: 'Retroexcavadora CAT 416F2 4x4', operador: 'Operador Clase D Acreditado', horometro_inicial: 4120, horometro_actual: 4265, horas_mes: 145, diesel_litros: 1088, rendimiento_lh: '7,5 L/hr', costo_mes_uf: 118, estado: 'Óptimo · Pre-Op OK' },
  { codigo: 'pluma-hiab-01', equipo: 'Camión Pluma Articulado Izaje Estanques', operador: 'Chofer A4 + Rigger Certificado', horometro_inicial: 2890, horometro_actual: 2985, horas_mes: 95, diesel_litros: 855, rendimiento_lh: '9,0 L/hr', costo_mes_uf: 142, estado: 'En Rango · Cert. Izaje OK' },
  { codigo: 'rodillo-bomag-01', equipo: 'Rodillo Compactador Vibratorio Bomag', operador: 'Operador Maquinaria Vial', horometro_inicial: 1540, horometro_actual: 1650, horas_mes: 110, diesel_litros: 550, rendimiento_lh: '5,0 L/hr', costo_mes_uf: 74, estado: 'Óptimo · Proctor ≥95%' },
  { codigo: 'gen-cummins-01', equipo: 'Grupo Electrógeno Insonorizado 60 kVA', operador: 'Eléctrico SEC / Bodeguero Obra', horometro_inicial: 3100, horometro_actual: 3280, horas_mes: 180, diesel_litros: 720, rendimiento_lh: '4,0 L/hr', costo_mes_uf: 48, estado: 'Operativo · Tierra SEC OK' },
];

function exportHorometroDieselCsv() {
  const lines = ['Codigo_Equipo;Maquinaria;Operador_Responsable;Horometro_Inicial;Horometro_Final;Horas_Trabajadas_Mes;Consumo_Diesel_Litros;Rendimiento_L_Hr;Costo_Mensual_UF;Estado'];
  for (const h of BITACORA_HOROMETRO_DIESEL_FLOTA) {
    lines.push([
      h.codigo,
      h.equipo.replace(/;/g, ','),
      h.operador.replace(/;/g, ','),
      h.horometro_inicial,
      h.horometro_actual,
      h.horas_mes,
      h.diesel_litros,
      h.rendimiento_lh,
      h.costo_mes_uf,
      h.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bitacora_horometro_y_combustible_diesel_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printHorometroDieselReport() {
  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) return;
  const rowsHtml = BITACORA_HOROMETRO_DIESEL_FLOTA.map(h => `<tr>
    <td><code>${h.codigo}</code></td>
    <td><strong>${h.equipo}</strong><br><small>${h.operador}</small></td>
    <td style="text-align:right">${h.horometro_inicial} → <strong>${h.horometro_actual} hrs</strong></td>
    <td style="text-align:right"><strong>${h.horas_mes} hrs</strong></td>
    <td style="text-align:right">${h.diesel_litros} L (${h.rendimiento_lh})</td>
    <td style="text-align:right"><strong>UF ${h.costo_mes_uf}</strong></td>
    <td>${h.estado}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Reporte de Horómetros, Consumo Diésel y Costo de Maquinaria — TOCAL</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CONTROL DE HORÓMETROS, CONSUMO DE PETRÓLEO DIÉSEL Y RENDIMIENTO DE MAQUINARIA</h1>
  <div class="sub">Descriptores Oficiales: <code>JEFE DE MAQUINARIA.doc</code> y <code>OPERADOR DE MAQUINARIA.doc</code> · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Maquinaria / Operador</th><th style="text-align:right">Horómetro</th><th style="text-align:right">Hrs Mes</th><th style="text-align:right">Diésel (L/hr)</th><th style="text-align:right">Costo UF</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Jefe de Maquinaria TOCAL</strong><br>Control de Flota y Mantención</div>
    <div><strong>Administrativo / Bodeguero de Obra</strong><br>Control Vales de Petróleo Diésel</div>
    <div><strong>Gerencia de Operaciones</strong><br>Mario Poblete Álvarez</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printCriticalWorkPermitPtw(ptw) {
  const win = window.open('', '_blank', 'width=880,height=860');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Permiso de Trabajo Crítico (${ptw.codigo}) — ${ptw.permiso}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; color: #991b1b; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #fef2f2; font-size: 11px; text-transform: uppercase; width: 28%; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 46px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · PERMISO DE TRABAJO CRÍTICO EN TERRENO (PTW — ÍTEM 4.2 MPS)</h1>
  <div class="sub">Documento obligatorio para exhibir en pizarra de terreno junto a Charla 5 Minutos y AST · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <tr><th>Código PTW</th><td><strong>${ptw.codigo}</strong></td><th>Vigencia Autorizada</th><td><strong>${ptw.vigencia}</strong></td></tr>
    <tr><th>Permiso de Alto Riesgo</th><td colspan="3"><strong style="font-size:13.5px">${ptw.permiso}</strong></td></tr>
    <tr><th>Controles Críticos Innegociables Verificados en Terreno</th><td colspan="3"><strong>${ptw.controles_criticos}</strong></td></tr>
    <tr><th>Verificación Previa</th><td colspan="3">[X] AST firmado por cuadrilla &nbsp;&nbsp; [X] PTS difundido &nbsp;&nbsp; [X] EPP específicos revisados &nbsp;&nbsp; [X] Área segregada</td></tr>
  </table>
  <div class="sig">
    <div><strong>${ptw.firma_supervisor || 'Supervisor / Jefe de Terreno'}</strong><br>Solicitante y Responsable de Cuadrilla</div>
    <div><strong>${ptw.firma_apr || 'Experto en Prevención APR'}</strong><br>Verificación de Controles Críticos en Terreno</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Toma de Conocimiento y Autorización</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function applyCharla5mPreset(pauta) {
  charlaForm.value = {
    ...charlaForm.value,
    tema: pauta.tema,
    riesgos_criticos: pauta.riesgos_criticos,
  };
  info.value = `Pauta AST «${pauta.label}» cargada en el registro de Charla de 5 Minutos.`;
}

function printCharla5mAttendanceSheet() {
  const c = charlaForm.value;
  const selectedWorkers = fieldResults.value.filter(w => c.trabajador_ids.includes(w.id));
  const listToPrint = selectedWorkers.length ? selectedWorkers : fieldResults.value.slice(0, 12);
  const win = window.open('', '_blank', 'width=900,height=880');
  if (!win) return;
  const rowsHtml = listToPrint.map((w, idx) => `<tr>
    <td style="text-align:center">${idx + 1}</td>
    <td><strong>${w.nombre}</strong></td>
    <td>${w.rut || '—'}</td>
    <td>${w.asignaciones_activas?.[0]?.cargo_nombre || 'Operativo Terreno'}</td>
    <td><code>${w.qr_codigo || ('#' + w.id)}</code></td>
    <td style="height:26px"></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Charla Operacional de 5 Minutos y AST — ${c.fecha}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · REGISTRO DIARIO DE CHARLA DE 5 MINUTOS Y ANÁLISIS SEGURO DEL TRABAJO (AST)</h1>
  <div class="sub">Exigencia DS N° 44 · Columna Charla 5M Anexo 1 S11 COPEC / Aramco · Fecha: <strong>${c.fecha}</strong></div>
  <table>
    <tr><th style="width:24%">Tema / Procedimiento (PTS)</th><td colspan="3"><strong>${c.tema || 'Charla Operacional Diaria de Seguridad y Coordinación de Frente'}</strong></td></tr>
    <tr><th>Relator / Supervisor</th><td>${c.relator || 'Jefe de Terreno / Capataz / APR'}</td><th>Total Cuadrilla</th><td><strong>${listToPrint.length} trabajador(es)</strong></td></tr>
    <tr><th>Riesgos Críticos y Controles AST</th><td colspan="3">${c.riesgos_criticos || 'Verificación de entorno de trabajo, herramientas con código de color del mes, uso permanente de los 5 EPP básicos y cumplimiento de PTS.'}</td></tr>
  </table>
  <table>
    <thead><tr><th style="width:6%">N°</th><th style="width:32%">Trabajador Asistente</th><th style="width:16%">RUT</th><th style="width:20%">Cargo en Obra</th><th style="width:12%">Credencial</th><th style="width:14%">Firma Asistencia</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Relator / Capataz de Cuadrilla</strong><br>${c.relator || 'Supervisor de Frente'}</div>
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>Revisión AST y Controles en Terreno</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>V°B° Carpeta S11 / DS 44</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printPtsTripleSignatureDocument(pts) {
  const win = window.open('', '_blank', 'width=920,height=880');
  if (!win) return;
  const blankRows = Array.from({ length: 8 }, (_, i) => `<tr>
    <td style="text-align:center">${i + 1}</td>
    <td></td><td></td><td></td><td></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Procedimiento de Trabajo Seguro (${pts.codigo}) — ${pts.nombre}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 28px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · PROCEDIMIENTO DE TRABAJO SEGURO (${pts.codigo}) Y REGISTRO DE DIFUSIÓN</h1>
  <div class="sub">Sistema de Gestión de Seguridad y Salud en el Trabajo (DS N° 44 / Art. 184 Código del Trabajo / Estándar S11 MPS)</div>
  <table>
    <tr><th>Código Documento</th><td><strong>${pts.codigo}</strong></td><th>Versión Vigente</th><td><strong>${pts.version}</strong></td></tr>
    <tr><th>Nombre Procedimiento</th><td colspan="3"><strong>${pts.nombre}</strong></td></tr>
    <tr><th>Alcance y Cargos Objetivo</th><td colspan="3">${pts.alcance}</td></tr>
  </table>
  <table>
    <thead><tr><th>1. Elaborado Por (Prevención de Riesgos)</th><th>2. Revisado Por (Gerencia de Proyectos)</th><th>3. Aprobado Por (Gerencia General)</th></tr></thead>
    <tbody><tr><td><strong>${pts.elabora}</strong><br><small>Firma Digital Vigente </small></td><td><strong>${pts.revisa}</strong><br><small>Firma Digital Vigente </small></td><td><strong>${pts.aprueba}</strong><br><small>Firma Digital Vigente </small></td></tr></tbody>
  </table>
  <h3>Registro de Toma de Conocimiento y Difusión en Terreno (Cuadrilla de Obra)</h3>
  <table>
    <thead><tr><th style="width:6%">N°</th><th style="width:32%">Nombre Completo Trabajador</th><th style="width:18%">RUT</th><th style="width:22%">Cargo en Obra</th><th style="width:22%">Firma Recepción PTS</th></tr></thead>
    <tbody>${blankRows}</tbody>
  </table>
  <div class="sig">
    <div><strong>Relator / Capataz / Supervisor</strong><br>Responsable de Difusión en Terreno</div>
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>Verificación DS N° 44</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Archivo Carpeta Prevención</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportAnnualGanttCsv() {
  const progs = ganttData.value?.programas || [];
  if (!progs.length) return;
  const header = ['Codigo', 'Programa_PTS_Protocolo_MINSAL', 'Responsable', 'Frecuencia', 'Norma', ...monthNamesShort, 'Porcentaje_Avance'];
  const lines = [header.join(';')];
  for (const p of progs) {
    const monthsCols = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      if (p.meses_ejecutados?.includes(m)) return 'EJECUTADO';
      if (p.meses_programados?.includes(m)) return 'PROGRAMADO';
      return '-';
    });
    lines.push([
      p.codigo || '',
      String(p.programa || '').replace(/;/g, ','),
      String(p.responsable || '').replace(/;/g, ','),
      String(p.frecuencia || '').replace(/;/g, ','),
      String(p.norma || '').replace(/;/g, ','),
      ...monthsCols,
      `${p.porcentaje_avance || 0}%`,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `carta_gantt_anual_prevencion_tocal_${ganttData.value?.anio || 2026}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printAnnualGanttReport() {
  const g = ganttData.value;
  if (!g?.programas?.length) return;
  const win = window.open('', '_blank', 'width=1100,height=840');
  if (!win) return;
  const mHeaders = monthNamesShort.map(m => `<th style="text-align:center">${m}</th>`).join('');
  const rowsHtml = g.programas.map(p => {
    const mCells = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const mark = p.meses_ejecutados?.includes(m) ? '' : p.meses_programados?.includes(m) ? 'P' : '·';
      return `<td style="text-align:center"><strong>${mark}</strong></td>`;
    }).join('');
    return `<tr>
      <td><strong>${p.programa}</strong><br><small>${p.responsable}</small></td>
      <td>${p.frecuencia}<br><small>${p.norma}</small></td>
      ${mCells}
      <td style="text-align:right"><strong>${p.porcentaje_avance}%</strong></td>
    </tr>`;
  }).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Carta Gantt Anual de Prevención y Protocolos MINSAL ${g.anio}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 10.5px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 5px 6px; text-align: left; }
  th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 34px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CARTA GANTT ANUAL DE CAPACITACIONES, PTS Y PROTOCOLOS MINSAL ${g.anio} (${g.porcentaje_cumplimiento_gantt}% EJECUCIÓN)</h1>
  <div class="sub">Programa Anual Preventivo DS N° 44 y Estándar S11 COPEC / Aramco · Simbología: [] Ejecutado · [P] Programado</div>
  <table>
    <thead><tr><th>Programa / PTS / Protocolo MINSAL</th><th>Frecuencia / Norma</th>${mHeaders}<th style="text-align:right">Avance</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Elabora: Jefe Depto. Prevención PDR</strong><br>Alejandro Nilo · Constructora Tocal Ltda.</div>
    <div><strong>Revisa: Gerente de Proyectos</strong><br>Gonzalo Castillo</div>
    <div><strong>Aprueba: Gerencia General / Operaciones</strong><br>Mario Poblete Álvarez / Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const companyDocTypes = computed(() => docTypes.value.filter(t => t.categoria === 'empresa' && t.activo));
const equipmentDocTypes = computed(() => docTypes.value.filter(t => t.categoria === 'equipo' && t.activo));

// RF-12: Checklists e inspecciones digitales
const checklistsList = ref([]);
const checklistTemplates = [
  'Check-list Pre-operacional de Maquinaria / Vehículo',
  'Inspección de Arnés y Sistema de Detención de Caídas (Altura)',
  'Inspección de Herramientas Eléctricas y Tableros Provisionales',
  'Inspección de Excavaciones, Taludes y Entibaciones',
  'Inspección de Extintores, Orden y Aseo en Obra',
];
const checklistForm = ref({
  tipo_checklist: checklistTemplates[0],
  obra_id: '',
  equipo_id: '',
  fecha: new Date().toISOString().slice(0, 10),
  inspector: '',
  resultado_global: 'conforme',
  hallazgos: '',
  medidas_correctivas: '',
});

const PAUTAS_CHECKLIST_RF12 = {
  'Check-list Pre-operacional de Maquinaria / Vehículo': {
    hallazgos: 'Se verifica alarma de retroceso operativa, baliza estroboscópica, espejo panorámico, extintor PQS vigente, neumáticos/orugas sin cortes, ausencia de fugas hidráulicas y licencia Clase D + Psicosensotécnico del operador al día.',
    medidas_correctivas: 'Maquinaria autorizada para operar en frente de excavación con segregación perimetral y señalero (loro vivo).',
  },
  'Inspección de Arnés y Sistema de Detención de Caídas (Altura)': {
    hallazgos: 'Se inspeccionan cintas textiles sin cortes ni quemaduras, costuras íntegras, argollas D sin deformación, amortiguador de impacto sellado, doble cabo de vida con mosquetones de doble seguro y código de color mensual vigente.',
    medidas_correctivas: 'Sistema de protección contra caídas habilitado para montaje de estructura Canopy y trabajos sobre 1,80 m.',
  },
  'Inspección de Herramientas Eléctricas y Tableros Provisionales': {
    hallazgos: 'Tablero provisorio cuenta con protector diferencial 30mA operativo, barra de puesta a tierra medida, parada de emergencia, contratapa aislante, enchufes industriales IP44 y herramientas con cinta del código de color del mes.',
    medidas_correctivas: 'Instalación eléctrica provisoria conforme a PTS Eléctrico SEC y estándar S11.',
  },
  'Inspección de Excavaciones, Taludes y Entibaciones': {
    hallazgos: 'Borde de excavación de fosa de estanques cuenta con baranda rígida a 1,50 m del borde, talud perfilado y humectado sin grietas de tracción, acopio de material a más de 2,0 m y escalera de evacuación afianzada.',
    medidas_correctivas: 'Se mantiene monitoreo diario post-lluvia o vibración de maquinaria pesada.',
  },
  'Inspección de Extintores, Orden y Aseo en Obra': {
    hallazgos: 'Extintores PQS ABC 10 kg presurizados en rango verde, con sello de seguridad, certificación vigente, instalados en nicho señalizado a 1,30 m y vías de evacuación hacia PEE despejadas.',
    medidas_correctivas: 'Estación de emergencia y acopios de faena operativos conforme a DS N° 594.',
  },
};

function applyChecklistStandardPreset() {
  const preset = PAUTAS_CHECKLIST_RF12[checklistForm.value.tipo_checklist];
  if (!preset) return;
  checklistForm.value.hallazgos = preset.hallazgos;
  checklistForm.value.medidas_correctivas = preset.medidas_correctivas;
  info.value = `Pauta estándar cargada para «${checklistForm.value.tipo_checklist}».`;
}

function exportChecklistsCsv() {
  if (!checklistsList.value.length) return;
  const lines = ['Fecha;Tipo_Checklist;Equipo;Obra;Inspector;Resultado_Global;Hallazgos_Verificados;Medidas_Correctivas'];
  for (const c of checklistsList.value) {
    lines.push([
      c.fecha || '',
      String(c.tipo_checklist || '').replace(/;/g, ','),
      String(c.equipo_nombre || 'General').replace(/;/g, ','),
      String(c.obra_nombre || 'General').replace(/;/g, ','),
      String(c.inspector || '').replace(/;/g, ','),
      c.resultado_global || '',
      String(c.hallazgos || '').replace(/;/g, ','),
      String(c.medidas_correctivas || '').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bitacora_checklists_rf12_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printSingleChecklistRf12(chk) {
  const win = window.open('', '_blank', 'width=860,height=820');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta de Inspección y Checklist Digital (RF-12) — ${chk.tipo_checklist}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; width: 28%; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE INSPECCIÓN Y LISTA DE CHEQUEO EN TERRENO (RF-12 / DS 44 / S11)</h1>
  <div class="sub">Verificación Preventiva Operacional · Estándar S11 COPEC / Aramco · Fecha Inspección: <strong>${chk.fecha}</strong></div>
  <table>
    <tr><th>Lista de Verificación</th><td colspan="3"><strong>${chk.tipo_checklist}</strong></td></tr>
    <tr><th>Obra / Faena</th><td><strong>${chk.obra_nombre || 'General Empresa'}</strong></td><th>Equipo / Activo</th><td>${chk.equipo_nombre || 'Instalación de Faena / General'}</td></tr>
    <tr><th>Inspector Responsable</th><td>${chk.inspector || 'Supervisor / APR de Obra'}</td><th>Resultado Global</th><td><strong>${chk.resultado_global}</strong></td></tr>
    <tr><th>Hallazgos y Puntos Verificados en Terreno</th><td colspan="3">${chk.hallazgos || 'Puntos críticos verificados conformes en terreno.'}</td></tr>
    <tr><th>Medidas Correctivas / Condición de Operación</th><td colspan="3"><strong>${chk.medidas_correctivas || 'Operación autorizada bajo estándar preventivo TOCAL.'}</strong></td></tr>
  </table>
  <div class="sig">
    <div><strong>${chk.inspector || 'Inspector / Capataz'}</strong><br>Realizó Inspección en Terreno</div>
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>Validación DS N° 44 / S11</div>
    <div><strong>Jefe de Terreno / Administrador Obra</strong><br>Toma de Conocimiento</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportSubcontractorsF30Csv() {
  const list = mpsAuditData.value?.subcontratistas || [];
  if (!list.length) return;
  const lines = ['Razon_Social_EECC;RUT;Especialidad;Obra;Dotacion;Periodo_Certificacion;Contrato_Civil_1_2;Certificado_F30_1_6;Certificado_F30_1_1_7;Folio_DT_F30_1;Estado_Pago_EDP'];
  for (const sc of list) {
    lines.push([
      String(sc.razon_social || '').replace(/;/g, ','),
      sc.rut || '',
      String(sc.especialidad || '').replace(/;/g, ','),
      String(sc.obra_nombre || '').replace(/;/g, ','),
      sc.dotacion ?? 0,
      sc.periodo_certificacion || '',
      sc.contrato_eecc_1_2 || '',
      sc.f30_1_6 || '',
      sc.f30_1_1_7 || '',
      sc.folio_f30_1 || '',
      String(sc.estado_pago_mandante || '').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `control_subcontratistas_f30_1_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printSubcontractorPaymentRelease(sc) {
  const win = window.open('', '_blank', 'width=860,height=820');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Pase de Liberación de Pago Subcontratista (F30-1) — ${sc.razon_social}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; width: 28%; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · PASE DE LIBERACIÓN DE ESTADO DE PAGO SUBCONTRATISTA (LEY N° 20.123)</h1>
  <div class="sub">Verificación de Derecho de Información y Retención (Art. 183-C Código del Trabajo · Ítems 1.2, 1.6 y 1.7 Estándar S11 MPS)</div>
  <table>
    <tr><th>Razón Social Subcontratista (EE.CC.)</th><td><strong>${sc.razon_social}</strong></td><th>RUT Empresa</th><td>${sc.rut}</td></tr>
    <tr><th>Especialidad / Partida</th><td>${sc.especialidad}</td><th>Obra Asignada</th><td><strong>${sc.obra_nombre}</strong></td></tr>
    <tr><th>Dotación Acreditada en Obra</th><td>${sc.dotacion} trabajadores</td><th>Período Certificación</th><td><strong>${sc.periodo_certificacion}</strong></td></tr>
    <tr><th>1.2 Contrato Civil EE.CC.</th><td>${sc.contrato_eecc_1_2}</td><th>1.6 Certificado Antecedentes F30</th><td><strong>${sc.f30_1_6}</strong></td></tr>
    <tr><th>1.7 Cumplimiento Laboral F30-1</th><td><strong>${sc.f30_1_1_7}</strong> (Folio DT: <code>${sc.folio_f30_1 || '—'}</code>)</td><th>Dictamen Financiero EDP</th><td><strong>${sc.estado_pago_mandante}</strong></td></tr>
  </table>
  <p>Se deja constancia de la revisión de los certificados emitidos por la Dirección del Trabajo (F30 y F30-1), planillas de cotizaciones previsionales pagadas y libro de remuneraciones del período, determinándose el estado indicado arriba para efectos de cursar el Estado de Pago de Subcontrato.</p>
  <div class="sig">
    <div><strong>Analista de Subcontratos / RR.HH.</strong><br>Revisión F30 y F30-1 Dirección del Trabajo</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Conformidad Avance Físico (${sc.obra_nombre})</div>
    <div><strong>Subgerencia Adm. y Finanzas TOCAL</strong><br>Autorización Tesorería / Pago EDP</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportS11DeliverablesCsv() {
  const m = mpsAuditData.value;
  if (!m?.guia_entregables_s11?.length) return;
  const lines = ['Seccion_Libro_S11;Item_Codigo;Entregable_o_EPP;Criterio_Norma_o_Periodo;Estado_o_HH'];
  for (const g of m.guia_entregables_s11) {
    lines.push([
      'GUIA ENTREGABLES S11 (1.1 A 3.2)',
      g.item || '',
      String(g.nombre || '').replace(/;/g, ','),
      String(g.criterio_mps || '').replace(/;/g, ','),
      g.estado || '',
    ].join(';'));
  }
  for (const ep of m.estudio_certificacion_epp_2_10 || []) {
    lines.push([
      'ESTUDIO CERTIFICACION ISP EPP (2.9/2.10)',
      '2.10',
      String(ep.epp || '').replace(/;/g, ','),
      String(ep.norma_certificacion || '').replace(/;/g, ','),
      ep.vigencia || '',
    ].join(';'));
  }
  for (const a2 of m.anexo2_estadisticas_semanales || []) {
    lines.push([
      'ANEXO 2 ESTADISTICA SEMANAL S11',
      a2.periodo || '',
      `CTP:${a2.ctp} / STP:${a2.stp} / Trayecto:${a2.trayecto}`,
      `Enf.Prof:${a2.enf_prof} / Fatal:${a2.fatalidades}`,
      `${a2.hh} HH`,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `entregables_s11_epp_isp_anexo2_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printS11DeliverablesDossier() {
  const m = mpsAuditData.value;
  if (!m?.guia_entregables_s11?.length) return;
  const fd = m.ficha_desempeno_s11 || {};
  const win = window.open('', '_blank', 'width=960,height=880');
  if (!win) return;
  const guiaRows = (m.guia_entregables_s11 || []).map(g => `<tr>
    <td><code>${g.item}</code></td>
    <td><strong>${g.nombre}</strong></td>
    <td>${g.criterio_mps}</td>
    <td><strong>${g.estado === 'cumple' ? 'Cumple ' : g.estado}</strong></td>
  </tr>`).join('');
  const eppRows = (m.estudio_certificacion_epp_2_10 || []).map(ep => `<tr>
    <td><strong>${ep.epp}</strong> (${ep.cargo_objetivo})</td>
    <td>${ep.norma_certificacion}</td>
    <td><strong>${ep.vigencia}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Dossier Verificador de Entregables S11 MPS — Constructora Tocal Ltda.</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 5px 7px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · DOSSIER DE VERIFICACIÓN DE ENTREGABLES S11 MPS (ÍTEMS 1.1 A 3.2 Y ESTUDIO EPP ISP 2.10)</h1>
  <div class="sub">Mandante: COPEC / Aramco · ITO Externo: ${fd.ito_externo || 'MARTHEL'} · Dotación: ${fd.dotacion_declarada || 18} (${fd.dotacion_masculina || 16} H / ${fd.dotacion_femenina || 2} M) · ${m.alerta_cphs_2_20?.glosa || ''}</div>
  <h3>1. Guía de Entregables Exigidos por Auditoría Mandante (Hoja Descripción S11)</h3>
  <table>
    <thead><tr><th>Ítem S11</th><th>Entregable Exigido</th><th>Criterio de Auditoría MPS</th><th>Estado</th></tr></thead>
    <tbody>${guiaRows}</tbody>
  </table>
  <h3>2. Estudio Técnico y Certificación de Calidad ISP de EPP (Ítems 2.9 y 2.10 — DS N° 18)</h3>
  <table>
    <thead><tr><th>EPP Definido en Estudio por Cargo</th><th>Norma / Sello Calidad ISP</th><th>Vigencia</th></tr></thead>
    <tbody>${eppRows}</tbody>
  </table>
  <div class="sig">
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Jefe Depto. Prevención Corporativo</strong><br>Alejandro Nilo / Mario Poblete</div>
    <div><strong>ITO Externo / Mandante (${fd.ito_externo || 'MARTHEL'})</strong><br>Recepción Auditoría S11</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportMinsalProtocolsCsv() {
  const list = mpsAuditData.value?.vigilancia_protocolos_minsal || [];
  if (!list.length) return;
  const lines = ['Codigo;Protocolo_MINSAL;Agente_Riesgo;Controles_Terreno_Oficina;Evaluacion_OAL_ACHS;Estado'];
  for (const pm of list) {
    lines.push([
      pm.codigo || '',
      String(pm.protocolo || '').replace(/;/g, ','),
      String(pm.agente_riesgo || '').replace(/;/g, ','),
      String(pm.controles_terreno || '').replace(/;/g, ','),
      String(pm.evaluacion_oal || '').replace(/;/g, ','),
      pm.estado || '',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `vigilancia_epidemiologica_protocolos_minsal_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printMinsalProtocolsReport() {
  const list = mpsAuditData.value?.vigilancia_protocolos_minsal || [];
  if (!list.length) return;
  const win = window.open('', '_blank', 'width=960,height=840');
  if (!win) return;
  const rowsHtml = list.map(pm => `<tr>
    <td><code>${pm.codigo}</code></td>
    <td><strong>${pm.protocolo}</strong></td>
    <td>${pm.agente_riesgo}</td>
    <td>${pm.controles_terreno}</td>
    <td><strong>${pm.evaluacion_oal}</strong></td>
    <td><strong>${pm.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Programa de Vigilancia Epidemiológica y Ambiental — Protocolos MINSAL</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · PROGRAMA DE VIGILANCIA EPIDEMIOLÓGICA Y AMBIENTAL — 6 PROTOCOLOS MINSAL / SEREMI</h1>
  <div class="sub">Organismo Administrador Ley 16.744: ACHS (Asociación Chilena de Seguridad) · Casa Matriz Linares, Sucursal Santiago y Agencias de Obra</div>
  <table>
    <thead><tr><th>Código</th><th>Protocolo MINSAL</th><th>Agente de Riesgo Identificado</th><th>Medidas de Control Obligatorias en Obra / Oficina</th><th>Evaluación OAL (ACHS)</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Jefe Depto. Prevención de Riesgos</strong><br>Alejandro Nilo · Constructora Tocal Ltda.</div>
    <div><strong>Especialista Higiene Ocupacional OAL</strong><br>ACHS · Evaluaciones Cualitativas/Cuantitativas</div>
    <div><strong>Gerencia de Operaciones / Representante Legal</strong><br>Respaldo Fiscalización SEREMI de Salud</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

// RF-15: Consulta rápida en terreno
const fieldQuery = ref('');
const fieldObraFilter = ref('');
const fieldResults = ref([]);
const fieldPtsSummary = ref([]);
const loadingField = ref(false);
const showQrScanner = ref(false);
const qrRawInput = ref('');
const qrCameraVideo = ref(null);
const qrCameraActive = ref(false);
let qrCameraStream = null;

function extractIdentifierFromQrText(raw) {
  const txt = String(raw || '').trim();
  if (!txt) return '';
  // 1. Código credencial TOCAL-XXXX
  const tocalMatch = txt.match(/TOCAL-\d+/i);
  if (tocalMatch) return tocalMatch[0].toUpperCase();
  // 2. URL de Cédula de Identidad Registro Civil de Chile (ej. ...?RUN=12345678-5&type=CEDULA...)
  const runParamMatch = txt.match(/[?&]RUN=([0-9]{7,8}-?[0-9kK])/i);
  if (runParamMatch) return runParamMatch[1].toUpperCase();
  // 3. Cualquier RUT chileno en el texto
  const rutMatch = txt.match(/\b(\d{1,2}\.?\d{3}\.?\d{3}-?[\dkK])\b/);
  if (rutMatch) return rutMatch[1].toUpperCase();
  return txt;
}

async function applyQrScanText(rawText) {
  const extracted = extractIdentifierFromQrText(rawText);
  if (!extracted) return;
  fieldQuery.value = extracted;
  stopQrCamera();
  showQrScanner.value = false;
  qrRawInput.value = '';
  info.value = `Código QR leído (${extracted}): mostrando Hoja de Vida y Semáforo del trabajador.`;
  await searchFieldWorkers();
}

async function startQrCamera() {
  error.value = '';
  if (!navigator?.mediaDevices?.getUserMedia) {
    error.value = 'Tu navegador no expone cámara en esta sesión; pega o escanea con lector USB el QR de la Cédula o Credencial abajo.';
    return;
  }
  try {
    qrCameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    qrCameraActive.value = true;
    setTimeout(() => {
      if (qrCameraVideo.value && qrCameraStream) {
        qrCameraVideo.value.srcObject = qrCameraStream;
        qrCameraVideo.value.play().catch(() => {});
      }
    }, 80);
    if ('BarcodeDetector' in window) {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      const scanLoop = async () => {
        if (!qrCameraActive.value || !qrCameraVideo.value) return;
        try {
          const barcodes = await detector.detect(qrCameraVideo.value);
          if (barcodes?.length && barcodes[0].rawValue) {
            await applyQrScanText(barcodes[0].rawValue);
            return;
          }
        } catch {
          // continue scanning
        }
        if (qrCameraActive.value) requestAnimationFrame(scanLoop);
      };
      requestAnimationFrame(scanLoop);
    }
  } catch {
    error.value = 'No se pudo abrir la cámara; utiliza el campo de lectura rápida de QR de Cédula / Credencial.';
  }
}

function stopQrCamera() {
  qrCameraActive.value = false;
  if (qrCameraStream) {
    qrCameraStream.getTracks().forEach(t => t.stop());
    qrCameraStream = null;
  }
}
const charlaForm = ref({
  tema: 'Charla Operacional Diaria de 5 Minutos y AST en Terreno',
  obra_id: '',
  relator: '',
  riesgos_criticos: 'Caída a distinto nivel, atrapamiento, proyección de partículas y uso obligatorio de EPP.',
   fecha: new Date().toISOString().slice(0, 10),
  trabajador_ids: [],
});

function toggleAllCharlaWorkers(checked) {
  charlaForm.value.trabajador_ids = checked ? fieldResults.value.map(w => w.id) : [];
}

async function submitCharlaCuadrilla() {
  if (!companyId.value || saving.value) return;
  if (!charlaForm.value.trabajador_ids.length) {
    error.value = 'Selecciona al menos un trabajador de la cuadrilla para registrar la asistencia.';
    return;
  }
  saving.value = true; error.value = ''; info.value = '';
  try {
    const res = await documentsApi.registerCrewSafetyTalk(companyId.value, {
      ...charlaForm.value,
      obra_id: charlaForm.value.obra_id || fieldObraFilter.value || null,
    });
    charlaForm.value.trabajador_ids = [];
    await searchFieldWorkers();
    info.value = `Charla Diaria 5 Minutos / AST registrada exitosamente para ${res.registrados || 0} trabajador(es) de la cuadrilla.`;
  } catch (e) {
    error.value = e.message || 'No fue posible registrar la charla de cuadrilla.';
  } finally {
    saving.value = false;
  }
}

// RF-16: Dossier de Fiscalización FUF / DS 44
import catalogoDs44OficialFallback from '../data/catalogoDs44Oficial.json';

const dossierObraFilter = ref('');
const dossierData = ref(null);
const loadingDossier = ref(false);

// Sub-navegacion y filtrado de la arquitectura documental DS 44 oficial (68 documentos / 60 items FUF)
const ds44ActiveTab = ref('fuf_resumen'); // 'fuf_resumen' | 'catalogo_ds44' | 'trazabilidad_fuf'
const ds44TemaFilter = ref('TODOS');
const ds44Search = ref('');
const ds44SelectedDoc = ref(null);

const ds44Catalog = computed(() => {
  return dossierData.value?.catalogo_ds44_oficial?.documentos || catalogoDs44OficialFallback.documentos || [];
});

const ds44ThematicStats = computed(() => {
  const docs = ds44Catalog.value;
  const map = {
    TODOS: docs.length,
    GES: 0,
    SEG: 0,
    CAP: 0,
    SAL: 0,
    EME: 0,
  };
  for (const d of docs) {
    if (map[d.tema_codigo] !== undefined) {
      map[d.tema_codigo]++;
    }
  }
  return map;
});

const ds44FilteredDocs = computed(() => {
  const query = ds44Search.value.trim().toLowerCase();
  const tema = ds44TemaFilter.value;
  return ds44Catalog.value.filter(doc => {
    if (tema !== 'TODOS' && doc.tema_codigo !== tema) return false;
    if (!query) return true;
    return (
      (doc.codigo || '').toLowerCase().includes(query) ||
      (doc.nombre || '').toLowerCase().includes(query) ||
      (doc.norma || '').toLowerCase().includes(query) ||
      (doc.item_fuf || '').toLowerCase().includes(query) ||
      (doc.evidencia_requerida || '').toLowerCase().includes(query)
    );
  });
});

const ds44FufItems = computed(() => {
  return dossierData.value?.catalogo_ds44_oficial?.trazabilidad_fuf || catalogoDs44OficialFallback.trazabilidad_fuf || [];
});

function exportDs44CatalogCsv() {
  const docs = ds44Catalog.value;
  if (!docs.length) return;
  const lines = ['Codigo;Nombre_Documento;Tema;Art_DS_44;Item_FUF_DT;Aplica_En;Evidencia_Requerida;Criterio_Fiscalizacion'];
  for (const d of docs) {
    lines.push([
      d.codigo || '',
      `"${(d.nombre || '').replace(/"/g, '""')}"`,
      `"${(d.tema || '').replace(/"/g, '""')}"`,
      `"${(d.norma || '').replace(/"/g, '""')}"`,
      d.item_fuf || '',
      `"${(d.aplica_en || '').replace(/"/g, '""')}"`,
      `"${(d.evidencia_requerida || '').replace(/"/g, '""')}"`,
      `"${(d.criterio_fiscalizacion || '').replace(/"/g, '""')}"`,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Indice_documental_DS44_Tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printDs44ThemeFolderReport(temaCodigo) {
  const docs = temaCodigo === 'TODOS'
    ? ds44Catalog.value
    : ds44Catalog.value.filter(d => d.tema_codigo === temaCodigo);
  if (!docs.length) return;

  const win = window.open('', '_blank', 'width=1000,height=880');
  if (!win) return;

  const temaLabel = temaCodigo === 'TODOS' ? 'EXPEDIENTE COMPLETO DS 44 (68 DOCUMENTOS)' : `CARPETA TEMÁTICA ${temaCodigo}: ${docs[0]?.tema || temaCodigo}`;
  const rowsHtml = docs.map((d, idx) => `<tr>
    <td style="text-align:center">${idx + 1}</td>
    <td><code>${d.codigo}</code></td>
    <td><strong>${d.nombre}</strong><br><small style="color:#475569">${d.aplica_en}</small></td>
    <td>${d.norma}</td>
    <td style="text-align:center"><strong>${d.item_fuf}</strong></td>
    <td>${d.evidencia_requerida}</td>
    <td style="text-align:center"><strong>Al día []</strong></td>
  </tr>`).join('');

  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Carpeta Oficial DS 44 — ${temaLabel}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 16px; font-size: 10.5px; }
  h1 { font-size: 15px; margin: 0 0 3px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 10px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 5px 6px; text-align: left; }
  th { background: #f1f5f9; font-size: 9.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 30px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10px; }
</style></head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ÍNDICE DOCUMENTAL OFICIAL SGSST — DS N° 44</h1>
  <div class="sub">${temaLabel} · Auditoría DT / SEREMI / ACHS · Emisión: ${new Date().toLocaleDateString('es-CL')} · Total Registros: ${docs.length}</div>
  <table>
    <thead><tr><th>N°</th><th>Código</th><th>Nombre del Documento / Formato</th><th>Art. DS 44</th><th>Ítem FUF</th><th>Evidencia Requerida en Obra</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Jefe Departamento Prevención de Riesgos</strong><br>Alejandro Nilo · Constructora Tocal Ltda.</div>
    <div><strong>Administrador de Contrato / Obra</strong><br>Custodia Carpeta en Faena</div>
    <div><strong>Representante Legal Empleador</strong><br>Julio Robert Maturana · RUT 76.022.955-5</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

// Bloque 3: Anexo 1 Matriz Cruzada de Auditoría Mandantes (MPS COPEC / Aramco) y Subcontratistas F30 / F30-1
const mpsAuditData = ref(null);
const mpsObraFilter = ref('');
const loadingMps = ref(false);
// Fase 2 Expansión 3: Carta Gantt Anual de Capacitaciones/PTS (12 meses) y Citaciones Anticipadas Mutualidad
const ganttData = ref(null);
const monthNamesShort = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

async function loadTrainingGantt() {
  if (!companyId.value) return;
  try {
    ganttData.value = await documentsApi.trainingGanttAndMutual(companyId.value);
  } catch (_) {
    // Non-fatal
  }
}

async function toggleGanttMonth(codigo, mes) {
  if (!companyId.value || !canCreateDoc.value) return;
  try {
    await documentsApi.toggleTrainingGanttMonth(companyId.value, { codigo, mes });
    await loadTrainingGantt();
  } catch (e) {
    error.value = e.message;
  }
}
const eeccForm = ref({
  rut: '',
  razon_social: '',
  especialidad: '',
  obra_nombre: 'EDS Aramco Angol',
  dotacion: 5,
  periodo_certificacion: new Date().toISOString().slice(0, 7),
  contrato_eecc_1_2: 'vigente',
  f30_1_6: 'vigente',
  f30_1_1_7: 'vigente',
  folio_f30_1: '',
});

async function loadMpsAudit() {
  if (!companyId.value) return;
  loadingMps.value = true;
  try {
    mpsAuditData.value = await documentsApi.mpsAuditAndSubcontractors(companyId.value, mpsObraFilter.value || null);
  } catch (e) {
    error.value = e.message || 'No fue posible cargar la Matriz de Auditoría MPS / Subcontratistas.';
  } finally {
    loadingMps.value = false;
  }
}

async function submitSubcontractor() {
  if (!companyId.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.saveSubcontractor(companyId.value, eeccForm.value);
    eeccForm.value.rut = '';
    eeccForm.value.razon_social = '';
    eeccForm.value.especialidad = '';
    eeccForm.value.folio_f30_1 = '';
    await loadMpsAudit();
    info.value = 'Empresa Subcontratista (EE.CC.) y certificación F30 / F30-1 registrada.';
  } catch (e) {
    error.value = e.message || 'No se pudo registrar el subcontratista.';
  } finally {
    saving.value = false;
  }
}

function exportMpsCsv() {
  const rows = mpsAuditData.value?.matriz_anexo1_trabajadores || [];
  if (!rows.length) return;
  const headers = [
    'Trabajador', 'RUT', 'Cargo', 'Obra',
    '2.1 Contrato', '2.2 Descriptor Cargo', '2.3 Libro Asistencia',
    '2.4 Induccion IRL/ODI', '2.7 RIOHS', '2.8 Entrega EPP',
    '2.11 Uso Extintores', '2.14 Examen Preocupacional', '2.16 Licencia/HVC',
    'Charla 5 Min', '3.8 Plan Emergencia', '% Cumplimiento'
  ];
  const lines = [headers.join(';')];
  for (const r of rows) {
    lines.push([
      `"${r.nombre}"`, r.rut, `"${r.cargo}"`, `"${r.obra}"`,
      r.c_2_1_contrato, r.c_2_2_descriptor, r.c_2_3_asistencia,
      r.c_2_4_irl, r.c_2_7_riohs, r.c_2_8_epp,
      r.c_2_11_extintores, r.c_2_14_examen, r.c_2_16_licencia,
      r.c_charla_5m, r.c_3_8_emergencia, `${r.porcentaje_cumplimiento}%`
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Anexo_1_Matriz_MPS_Trabajadores_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printMpsAnexo1Matrix() {
  const rows = mpsAuditData.value?.matriz_anexo1_trabajadores || [];
  if (!rows.length) return;
  const fd = mpsAuditData.value?.ficha_desempeno_s11 || {};
  const win = window.open('', '_blank', 'width=1120,height=860');
  if (!win) return;
  const rowsHtml = rows.map((r, i) => `<tr>
    <td style="text-align:center">${i + 1}</td>
    <td><strong>${r.nombre}</strong><br><small>${r.rut}</small></td>
    <td>${r.cargo}<br><small>${r.obra}</small></td>
    <td style="text-align:center">${r.c_2_1_contrato}</td>
    <td style="text-align:center">${r.c_2_2_descriptor}</td>
    <td style="text-align:center">${r.c_2_3_asistencia}</td>
    <td style="text-align:center">${r.c_2_4_irl}</td>
    <td style="text-align:center">${r.c_2_7_riohs}</td>
    <td style="text-align:center">${r.c_2_8_epp}</td>
    <td style="text-align:center">${r.c_2_11_extintores}</td>
    <td style="text-align:center">${r.c_2_14_examen}</td>
    <td style="text-align:center">${r.c_2_16_licencia}</td>
    <td style="text-align:center">${r.c_charla_5m}</td>
    <td style="text-align:center">${r.c_3_8_emergencia}</td>
    <td style="text-align:right"><strong>${r.porcentaje_cumplimiento}%</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Anexo 1 Matriz Cruzada de Verificación Documental S11 MPS</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 16px; font-size: 10.5px; }
  h1 { font-size: 15px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 10.5px; margin-bottom: 10px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 4px 5px; text-align: left; }
  th { background: #f1f5f9; font-size: 9.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 30px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ANEXO 1: MATRIZ CRUZADA DE VERIFICACIÓN DOCUMENTAL S11 MPS (${mpsAuditData.value?.porcentaje_global_mps ?? 100}% CUMPLIMIENTO)</h1>
  <div class="sub">Mandante: COPEC / Aramco · ITO Externo: ${fd.ito_externo || 'MARTHEL'} · Fecha Emisión: ${new Date().toLocaleDateString('es-CL')} · Total Evaluados: ${rows.length} trabajador(es)</div>
  <table>
    <thead>
      <tr>
        <th>N°</th><th>Trabajador / RUT</th><th>Cargo / Obra</th>
        <th style="text-align:center">2.1 Contr.</th><th style="text-align:center">2.2 Descr.</th><th style="text-align:center">2.3 Asist.</th>
        <th style="text-align:center">2.4 IRL</th><th style="text-align:center">2.7 RIOHS</th><th style="text-align:center">2.8 EPP</th>
        <th style="text-align:center">2.11 Ext.</th><th style="text-align:center">2.14 Exam.</th><th style="text-align:center">2.16 Lic.</th>
        <th style="text-align:center">Charla 5M</th><th style="text-align:center">3.8 Emerg.</th><th style="text-align:right">% MPS</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Revisión Documental Semanal</div>
    <div><strong>ITO Externo / Mandante (${fd.ito_externo || 'MARTHEL'})</strong><br>Conformidad Anexo 1 S11</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printDossierReport() {
  const d = dossierData.value || {};
  const caps = d.capitulos_fuf_ds44 || [];
  const win = window.open('', '_blank', 'width=1120,height=860');
  if (!win) return;
  const rowsHtml = caps.length ? caps.map(cap => `<tr>
    <td><code>${cap.codigo}</code></td>
    <td><strong>${cap.norma}</strong></td>
    <td><strong>${cap.titulo}</strong><br><small>${cap.descripcion}</small></td>
    <td>${cap.evidencia}</td>
    <td><strong>${cap.estado === 'cumple' ? 'Al día ' : cap.estado}</strong></td>
  </tr>`).join('') : '<tr><td colspan="5" style="text-align:center;padding:16px">Sin capítulos registrados</td></tr>';
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Dossier Oficial de Cumplimiento y Fiscalización FUF / DS N° 44 — Constructora Tocal Ltda.</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · EXPEDIENTE NORMATIVO DE FISCALIZACIÓN (FUF DIRECCIÓN DEL TRABAJO / DS N° 44 — RF-16)</h1>
  <div class="sub">Cumplimiento Empresa: ${d.kpis?.porcentaje_cumplimiento_empresa ?? 100}% · Trabajadores Habilitados: ${d.kpis?.trabajadores_habilitados_prev ?? 0}/${d.kpis?.trabajadores_evaluados ?? 0} · Equipos Habilitados: ${d.kpis?.equipos_habilitados ?? 0}/${d.kpis?.equipos_activos ?? 0} · Emisión: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Norma / Referencia</th><th>Exigencia Fiscalizable</th><th>Evidencia en Plataforma TOCAL</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Departamento de Prevención de Riesgos</strong><br>Alejandro Nilo · Constructora Tocal Ltda.</div>
    <div><strong>Administración de Contrato en Obra</strong><br>Verificación en Terreno</div>
    <div><strong>Representante Legal Empleador</strong><br>Don Julio Robert Maturana · RUT 76.022.955-5</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportAchsCitations60dCsv() {
  const list = ganttData.value?.citaciones_mutual || [];
  if (!list.length) return;
  const lines = ['Trabajador;RUT;Bateria_Examen_ACHS_2_14;Obra;Fecha_Vencimiento;Dias_Restantes;Urgencia;Agencia_Mutualidad'];
  for (const cit of list) {
    lines.push([
      String(cit.trabajador_nombre || '').replace(/;/g, ','),
      cit.rut || '',
      String(cit.examen_o_documento || '').replace(/;/g, ','),
      String(cit.obra_nombre || '').replace(/;/g, ','),
      cit.fecha_vencimiento || '',
      cit.dias_restantes ?? 0,
      String(cit.urgencia || '').replace(/;/g, ','),
      String(cit.organismo_sugerido || 'ACHS').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `orden_citacion_examenes_achs_60d_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printAchsCitations60dOrder() {
  const list = ganttData.value?.citaciones_mutual || [];
  if (!list.length) return;
  const win = window.open('', '_blank', 'width=940,height=840');
  if (!win) return;
  const rowsHtml = list.map(cit => `<tr>
    <td><strong>${cit.trabajador_nombre}</strong><br><small>RUT: ${cit.rut}</small></td>
    <td><strong>${cit.examen_o_documento}</strong></td>
    <td>${cit.obra_nombre}</td>
    <td>${cit.fecha_vencimiento}</td>
    <td><strong>${cit.urgencia} (${cit.dias_restantes}d)</strong></td>
    <td>${cit.organismo_sugerido}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Orden de Citación a Exámenes Ocupacionales ACHS (Ítem 2.14 S11 — Preaviso 60 Días)</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · ORDEN DE CITACIÓN ANTICIPADA A BATERÍAS DE EXÁMENES OCUPACIONALES ACHS (ÍTEM 2.14 S11)</h1>
  <div class="sub">Empresa Adherente: CONSTRUCTORA TOCAL LTDA. · RUT: 76.022.955-5 · Ventana Preventiva 60 Días · Fecha Solicitud: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Trabajador / RUT</th><th>Batería Ocupacional Solicitada (Altura / Confinados / Psicosensotécnico)</th><th>Obra</th><th>Vencimiento Actual</th><th>Prioridad</th><th>Agencia OAL</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Jefe Depto. Prevención de Riesgos</strong><br>Alejandro Nilo · Constructora Tocal Ltda.</div>
    <div><strong>Jefe de Recursos Humanos</strong><br>Iván Gajardo · Coordinación Permisos</div>
    <div><strong>Recepción Agencia ACHS</strong><br>Salud Ocupacional Ley N° 16.744</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const POLIZAS_SEGUROS_OBRA_1_3 = [
  { codigo: 'SEG-CAR-01', poliza: 'Póliza Todo Riesgo de Construcción y Montaje (CAR — Ítem 1.3 S11)', compania: 'Chubb / Liberty Seguros', cobertura_uf: 'UF 45.000 (100% Valor Obra)', vigencia: 'Vigente hasta Recepción Definitiva', beneficiario_endoso: 'Mandante COPEC / Aramco Endosado ' },
  { codigo: 'SEG-RC-02', poliza: 'Seguro de Responsabilidad Civil Patronal, Cruzada y Daños a Terceros', compania: 'HDI Seguros S.A.', cobertura_uf: 'UF 20.000 por Evento', vigencia: 'Anual Renovación Automática', beneficiario_endoso: 'Cobertura Obras y Subcontratos ' },
  { codigo: 'SEG-MAQ-03', poliza: 'Seguro de Equipo Móvil Contratista, Izaje (Camión Pluma) y SOAP Flota', compania: 'BCI Seguros Generales', cobertura_uf: 'UF 12.500 Parque Maquinaria', vigencia: 'Vigente en Carpeta S11', beneficiario_endoso: 'Habilitado para Maniobras Críticas ' },
];

function exportCorporateInsurancesCsv() {
  const lines = ['Codigo_Poliza;Tipo_Seguro_Contractual_S11;Compania_Aseguradora;Monto_Cobertura_UF;Vigencia;Endoso_Mandante'];
  for (const s of POLIZAS_SEGUROS_OBRA_1_3) {
    lines.push([
      s.codigo,
      s.poliza.replace(/;/g, ','),
      s.compania.replace(/;/g, ','),
      s.cobertura_uf,
      s.vigencia,
      s.beneficiario_endoso,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `polizas_seguros_car_rc_item_1_3_s11_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printCorporateInsurancesReport() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = POLIZAS_SEGUROS_OBRA_1_3.map(s => `<tr>
    <td><code>${s.codigo}</code></td>
    <td><strong>${s.poliza}</strong></td>
    <td>${s.compania}</td>
    <td><strong>${s.cobertura_uf}</strong></td>
    <td>${s.vigencia}</td>
    <td><strong>${s.beneficiario_endoso}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Certificado de Vigencia de Pólizas Todo Riesgo Construcción (CAR) y RC (Ítem 1.3 S11)</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · DOSSIER DE PÓLIZAS DE SEGURO TODO RIESGO CONSTRUCCIÓN (CAR) Y RC (ÍTEM 1.3 S11 MPS)</h1>
  <div class="sub">RUT: 76.022.955-5 · Respaldo Contractual de Cobertura Patrimonial y de Faenas · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Póliza Exigida (Estándar S11 / Contrato)</th><th>Compañía</th><th>Cobertura UF</th><th>Vigencia</th><th>Estado Endoso</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body></html>`));
  win.document.close();
  win.focus();
}

async function loadChecklists() {
  if (!companyId.value) return;
  try {
    checklistsList.value = await documentsApi.checklists(companyId.value);
  } catch (e) {
    error.value = e.message;
  }
}

async function saveChecklist() {
  if (!companyId.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.createChecklist(companyId.value, {
      ...checklistForm.value,
      obra_id: checklistForm.value.obra_id || null,
      equipo_id: checklistForm.value.equipo_id || null,
    });
    checklistForm.value = {
      tipo_checklist: checklistTemplates[0],
      obra_id: '',
      equipo_id: '',
      fecha: new Date().toISOString().slice(0, 10),
      inspector: '',
      resultado_global: 'conforme',
      hallazgos: '',
      medidas_correctivas: '',
    };
    await loadChecklists();
    info.value = 'Inspección / Checklist digital registrado con trazabilidad de auditoría.';
  } catch (e) {
    error.value = e.message || 'No se pudo guardar el checklist.';
  } finally {
    saving.value = false;
  }
}

async function searchFieldWorkers() {
  if (!companyId.value) return;
  loadingField.value = true; error.value = '';
  try {
    const res = await documentsApi.fieldLookupFull(companyId.value, {
      q: fieldQuery.value.trim(),
      obra_id: fieldObraFilter.value || '',
    });
    fieldResults.value = res.results || [];
    fieldPtsSummary.value = res.resumen_pts || [];
  } catch (e) {
    error.value = e.message || 'No fue posible realizar la consulta en terreno.';
  } finally {
    loadingField.value = false;
  }
}

function exportFieldClearanceCsv() {
  if (!fieldResults.value.length) return;
  const lines = ['Trabajador;RUT;Codigo_QR;Cargo_Obra;Estado_Habilitacion;Cumplimiento_Documental;Cursos_PTS_Vigentes;EPP_Terreno;Observaciones'];
  for (const w of fieldResults.value) {
    const asig = w.asignaciones_activas?.map(a => `${a.cargo_nombre} (${a.obra_nombre})`).join(' / ') || 'Sin obra';
    lines.push([
      String(w.nombre || '').replace(/;/g, ','),
      w.rut || '',
      w.qr_codigo || `#${w.id}`,
      asig.replace(/;/g, ','),
      w.estado_label || w.estado_habilitacion || '',
      `${w.documental?.porcentaje ?? 0}% (${w.documental?.aprobados ?? 0}/${w.documental?.total_obligatorios ?? 0})`,
      `${w.capacitaciones?.vigentes ?? 0}/${w.capacitaciones?.total_obligatorias ?? 0}`,
      `${w.epp?.vigentes ?? 0}/${w.epp?.total_obligatorios ?? 0}`,
      String((w.observaciones || []).join(' | ')).replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `semaforo_habilitacion_terreno_rf15_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printFieldClearanceReport() {
  if (!fieldResults.value.length) return;
  const win = window.open('', '_blank', 'width=980,height=860');
  if (!win) return;
  const ptsHtml = fieldPtsSummary.value.map(p => `<tr>
    <td><strong>${p.nombre}</strong></td>
    <td style="text-align:center"><strong>${p.cubiertos} / ${p.total_trabajadores}</strong></td>
    <td style="text-align:right"><strong>${p.porcentaje}%</strong> (${p.semaforo.toUpperCase()})</td>
  </tr>`).join('');
  const workersHtml = fieldResults.value.map(w => `<tr>
    <td><strong>${w.nombre}</strong><br><small>RUT: ${w.rut || '—'} · QR: <code>${w.qr_codigo || '#' + w.id}</code></small></td>
    <td>${w.asignaciones_activas?.map(a => `${a.cargo_nombre} (${a.obra_nombre})`).join('<br>') || 'Sin asignación'}</td>
    <td style="text-align:center">${w.documental?.porcentaje ?? 0}%</td>
    <td style="text-align:center">${w.capacitaciones?.vigentes ?? 0}/${w.capacitaciones?.total_obligatorias ?? 0}</td>
    <td style="text-align:center">${w.epp?.vigentes ?? 0}/${w.epp?.total_obligatorios ?? 0}</td>
    <td><strong>${w.estado_label}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Reporte de Habilitación en Terreno y Cobertura PTS (RF-07 / RF-15)</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 36px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · NÓMINA DE HABILITACIÓN EN TERRENO Y COBERTURA DE PTS (RF-07 / RF-15)</h1>
  <div class="sub">Control de Acceso y Portería de Obra · Estándar S11 COPEC / Aramco · Fecha: ${new Date().toLocaleDateString('es-CL')} · Trabajadores verificados: ${fieldResults.value.length}</div>
  <h3>1. Semáforo de Cobertura de Procedimientos de Trabajo Seguro (PTS) en Cuadrilla</h3>
  <table>
    <thead><tr><th>Procedimiento de Trabajo Seguro (PTS)</th><th style="text-align:center">Trabajadores Capacitados</th><th style="text-align:right">Cobertura</th></tr></thead>
    <tbody>${ptsHtml}</tbody>
  </table>
  <h3>2. Nómina de Habilitación Preventiva y Verificación QR en Terreno</h3>
  <table>
    <thead><tr><th>Trabajador / Credencial QR</th><th>Cargo y Obra</th><th style="text-align:center">Docs</th><th style="text-align:center">PTS</th><th style="text-align:center">EPP</th><th>Estado Semáforo</th></tr></thead>
    <tbody>${workersHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Jefe de Terreno / Portería Obra</strong><br>Verificación Acceso Diario</div>
    <div><strong>Experto en Prevención de Obra (APR)</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>ITO / Mandante</strong><br>Control Acreditación S11</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

async function loadDossier() {
  if (!companyId.value) return;
  loadingDossier.value = true; error.value = '';
  try {
    dossierData.value = await documentsApi.dossierFufDs44(companyId.value, dossierObraFilter.value || null);
  } catch (e) {
    error.value = e.message || 'No fue posible cargar el Dossier FUF / DS 44.';
  } finally {
    loadingDossier.value = false;
  }
}

const viewMode = computed(() => route.meta?.viewMode || 'empresa-equipos');

watch(activeTab, tab => {
  if (tab === 'checklists') loadChecklists();
  if (tab === 'terreno') searchFieldWorkers();
  if (tab === 'dossier') { loadDossier(); loadMpsAudit(); loadTrainingGantt(); }
  if (tab === 'auditoria_mps') { loadMpsAudit(); loadTrainingGantt(); }
});

watch(
  () => [route.path, route.query.tab, viewMode.value],
  ([, qTab, mode]) => {
    error.value = '';
    info.value = '';
    if (mode === 'terreno') {
      activeTab.value = 'terreno';
      searchFieldWorkers();
      return;
    }
    if (mode === 'dossier') {
      activeTab.value = 'dossier';
      loadDossier();
      loadMpsAudit();
      loadTrainingGantt();
      return;
    }
    if (qTab && ['empresa', 'equipos', 'checklists', 'auditoria_mps', 'terreno', 'dossier'].includes(String(qTab))) {
      activeTab.value = String(qTab);
    } else {
      activeTab.value = 'empresa';
    }
  },
  { immediate: true }
);

async function loadAll() {
  const id = companyId.value;
  if (!id) return;
  loading.value = true;
  error.value = '';
  try {
    const [typesResp, obrasResp, cDocs, cComp, eqList] = await Promise.all([
      documentsApi.types(id).catch(() => []),
      worksApi.list().catch(() => ({ results: [] })),
      documentsApi.companyDocuments(id).catch(() => []),
      documentsApi.companyCompliance(id).catch(() => null),
      documentsApi.equipmentList(id).catch(() => []),
    ]);
    docTypes.value = typesResp;
    obras.value = obrasResp.results || [];
    companyDocs.value = cDocs;
    companyCompliance.value = cComp;
    equipmentList.value = eqList;
    if (eqList.length && !selectedEquipment.value) {
      await selectEquipment(eqList[0]);
    }
    if (activeTab.value === 'empresa') await loadMpsAudit();
    if (activeTab.value === 'checklists') { await loadChecklists(); await loadMpsAudit(); }
    if (activeTab.value === 'terreno') await searchFieldWorkers();
    if (activeTab.value === 'dossier') await loadDossier();
  } catch (e) {
    error.value = e.message || 'No se pudo cargar la información.';
  } finally {
    loading.value = false;
  }
}

function formatStatusLabel(st) {
  if (!st) return '—';
  const map = {
    al_dia: 'Al día',
    con_observaciones: 'Con observaciones',
    critico: 'Crítico',
    aprobado: 'Aprobado',
    pendiente: 'En revisión',
    en_revision: 'En revisión',
    rechazado: 'Rechazado',
    operativo: 'Operativo',
    mantencion: 'En mantención',
    fuera_servicio: 'Fuera de servicio',
    conforme: 'Conforme',
    no_conforme: 'No conforme',
  };
  return map[String(st).toLowerCase()] || String(st).replace(/_/g, ' ');
}

function statusBadgeStyle(st) {
  const s = String(st || '').toLowerCase();
  if (['al_dia', 'aprobado', 'operativo', 'conforme', 'habilitado'].includes(s)) {
    return { background: '#dcfce7', color: '#166534', border: '1px solid #bbf7d0', fontWeight: 700 };
  }
  if (['pendiente', 'en_revision', 'con_observaciones', 'mantencion'].includes(s)) {
    return { background: '#fef3c7', color: '#92400e', border: '1px solid #fde68a', fontWeight: 700 };
  }
  if (['rechazado', 'critico', 'fuera_servicio', 'no_conforme', 'no_habilitado'].includes(s)) {
    return { background: '#fee2e2', color: '#991b1b', border: '1px solid #fecaca', fontWeight: 700 };
  }
  return { background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', fontWeight: 600 };
}

async function selectCompanyDocItem(doc, forceOpen = false) {
  if (!forceOpen && selectedCompanyDoc.value?.id === doc?.id) {
    selectedCompanyDoc.value = null;
    return;
  }
  selectedCompanyDoc.value = doc;
  companyReviewObs.value = doc.observaciones || '';
  if (!companyId.value || !doc) return;
  try {
    const resp = await documentsApi.companyDocumentFiles(companyId.value, doc.id);
    companyDocFiles.value = resp.results || [];
    companyDocHistory.value = resp.revisiones || [];
  } catch (e) {
    error.value = e.message;
  }
}

async function createCompanyDoc() {
  if (!companyId.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.createCompanyDocument(companyId.value, {
      tipo_documento_id: companyDocForm.value.tipo_documento_id,
      obra_id: companyDocForm.value.obra_id || null,
      fecha_emision: companyDocForm.value.fecha_emision || null,
      fecha_vencimiento: companyDocForm.value.fecha_vencimiento || null,
      observaciones: companyDocForm.value.observaciones,
    });
    companyDocForm.value = { tipo_documento_id: '', obra_id: '', fecha_emision: '', fecha_vencimiento: '', observaciones: '' };
    await loadAll();
    info.value = 'Documento de empresa registrado.';
  } catch (e) {
    error.value = e.message || 'No se pudo crear el documento de empresa.';
  } finally {
    saving.value = false;
  }
}

async function uploadCompanyDocFile(event) {
  const file = event.target?.files?.[0];
  if (!file || !companyId.value || !selectedCompanyDoc.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.uploadCompanyDocument(companyId.value, selectedCompanyDoc.value.id, file);
    await loadAll();
    const updated = companyDocs.value.find(d => d.id === selectedCompanyDoc.value.id);
    if (updated) await selectCompanyDocItem(updated, true);
    info.value = 'Evidencia cargada en documento de empresa.';
  } catch (e) {
    error.value = e.message || 'No se pudo subir el archivo.';
  } finally {
    saving.value = false;
    if (event.target) event.target.value = '';
  }
}

async function reviewCompanyDoc(estado) {
  if (!companyId.value || !selectedCompanyDoc.value || saving.value) return;
  const normalizedEstado = estado === 'en_revision' ? 'pendiente' : estado;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.reviewCompanyDocument(companyId.value, selectedCompanyDoc.value.id, {
      estado: normalizedEstado,
      observaciones: companyReviewObs.value,
      motivo_rechazo: normalizedEstado === 'rechazado' ? companyReviewObs.value : '',
    });
    await loadAll();
    const updated = companyDocs.value.find(d => d.id === selectedCompanyDoc.value.id);
    if (updated) await selectCompanyDocItem(updated, true);
    info.value = `Estado del documento actualizado a ${formatStatusLabel(normalizedEstado)}.`;
  } catch (e) {
    error.value = e.message || 'No fue posible actualizar la revisión.';
  } finally {
    saving.value = false;
  }
}

async function selectEquipment(eq) {
  selectedEquipment.value = eq;
  selectedEquipmentDoc.value = null;
  equipmentDocFiles.value = [];
  if (!companyId.value || !eq) return;
  try {
    const [asigs, docs, comp] = await Promise.all([
      documentsApi.equipmentAssignments(companyId.value, eq.id).catch(() => []),
      documentsApi.equipmentDocuments(companyId.value, eq.id).catch(() => []),
      documentsApi.equipmentCompliance(companyId.value, eq.id).catch(() => null),
    ]);
    equipmentAssignments.value = asigs;
    equipmentDocs.value = docs;
    equipmentCompliance.value = comp;
  } catch (e) {
    error.value = e.message;
  }
}

async function saveNewEquipment() {
  if (!companyId.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    const created = await documentsApi.createEquipment(companyId.value, {
      codigo: equipmentForm.value.codigo.trim().toLowerCase(),
      nombre: equipmentForm.value.nombre.trim(),
      tipo_equipo: equipmentForm.value.tipo_equipo,
      marca: equipmentForm.value.marca,
      modelo: equipmentForm.value.modelo,
      patente_o_serie: equipmentForm.value.patente_o_serie,
      estado: equipmentForm.value.estado,
    });
    equipmentForm.value = { codigo: '', nombre: '', tipo_equipo: 'Maquinaria', marca: '', modelo: '', patente_o_serie: '', estado: 'operativo' };
    await loadAll();
    await selectEquipment(created);
    info.value = 'Equipo registrado en el catálogo.';
  } catch (e) {
    error.value = e.message || 'No se pudo registrar el equipo.';
  } finally {
    saving.value = false;
  }
}

async function saveEquipmentAssignment() {
  if (!companyId.value || !selectedEquipment.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.createEquipmentAssignment(companyId.value, selectedEquipment.value.id, {
      obra_id: assignmentForm.value.obra_id,
      responsable: assignmentForm.value.responsable,
      fecha_inicio: assignmentForm.value.fecha_inicio,
      fecha_fin: assignmentForm.value.fecha_fin || null,
      observaciones: assignmentForm.value.observaciones,
    });
    assignmentForm.value = { obra_id: '', responsable: '', fecha_inicio: '', fecha_fin: '', observaciones: '' };
    await selectEquipment(selectedEquipment.value);
    info.value = 'Asignación de equipo a obra registrada.';
  } catch (e) {
    error.value = e.message || 'No se pudo registrar la asignación.';
  } finally {
    saving.value = false;
  }
}

async function saveEquipmentDocument() {
  if (!companyId.value || !selectedEquipment.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.createEquipmentDocument(companyId.value, selectedEquipment.value.id, {
      tipo_documento_id: equipmentDocForm.value.tipo_documento_id,
      fecha_emision: equipmentDocForm.value.fecha_emision || null,
      fecha_vencimiento: equipmentDocForm.value.fecha_vencimiento || null,
      observaciones: equipmentDocForm.value.observaciones,
    });
    equipmentDocForm.value = { tipo_documento_id: '', fecha_emision: '', fecha_vencimiento: '', observaciones: '' };
    await selectEquipment(selectedEquipment.value);
    info.value = 'Documento de equipo registrado.';
  } catch (e) {
    error.value = e.message || 'No se pudo crear el documento del equipo.';
  } finally {
    saving.value = false;
  }
}

async function selectEquipmentDocItem(doc, forceOpen = false) {
  if (!forceOpen && selectedEquipmentDoc.value?.id === doc?.id) {
    selectedEquipmentDoc.value = null;
    return;
  }
  selectedEquipmentDoc.value = doc;
  equipmentReviewObs.value = doc.observaciones || '';
  if (!companyId.value || !selectedEquipment.value || !doc) return;
  try {
    const resp = await documentsApi.equipmentDocumentFiles(companyId.value, selectedEquipment.value.id, doc.id);
    equipmentDocFiles.value = resp.results || [];
  } catch (e) {
    error.value = e.message;
  }
}

async function uploadEquipmentDocFile(event) {
  const file = event.target?.files?.[0];
  if (!file || !companyId.value || !selectedEquipment.value || !selectedEquipmentDoc.value || saving.value) return;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.uploadEquipmentDocument(companyId.value, selectedEquipment.value.id, selectedEquipmentDoc.value.id, file);
    await selectEquipment(selectedEquipment.value);
    const updated = equipmentDocs.value.find(d => d.id === selectedEquipmentDoc.value.id);
    if (updated) await selectEquipmentDocItem(updated, true);
    info.value = 'Evidencia de equipo cargada.';
  } catch (e) {
    error.value = e.message || 'No se pudo cargar el archivo.';
  } finally {
    saving.value = false;
    if (event.target) event.target.value = '';
  }
}

async function reviewEquipmentDoc(estado) {
  if (!companyId.value || !selectedEquipment.value || !selectedEquipmentDoc.value || saving.value) return;
  const normalizedEstado = estado === 'en_revision' ? 'pendiente' : estado;
  saving.value = true; error.value = ''; info.value = '';
  try {
    await documentsApi.reviewEquipmentDocument(companyId.value, selectedEquipment.value.id, selectedEquipmentDoc.value.id, {
      estado: normalizedEstado,
      observaciones: equipmentReviewObs.value,
      motivo_rechazo: normalizedEstado === 'rechazado' ? equipmentReviewObs.value : '',
    });
    await selectEquipment(selectedEquipment.value);
    const updated = equipmentDocs.value.find(d => d.id === selectedEquipmentDoc.value.id);
    if (updated) await selectEquipmentDocItem(updated, true);
    info.value = `Estado del documento de equipo actualizado a ${formatStatusLabel(normalizedEstado)}.`;
  } catch (e) {
    error.value = e.message || 'No fue posible actualizar la revisión.';
  } finally {
    saving.value = false;
  }
}

watch(companyId, () => {
  selectedCompanyDoc.value = null;
  selectedEquipment.value = null;
  loadAll();
});
onMounted(loadAll);

const CALIBRACION_METROLOGIA_E_IZAJE = [
  { codigo: 'CAL-01', instrumento_aparejo: 'Manómetros Patrón Glicerina 0–100 PSI y 0–15 PSI (Pruebas Piping Combustibles)', serie_lote: 'MAN-SEC-2026-04', laboratorio_certificador: 'CESMEC / Laboratorio Acreditado INN NCh-ISO 17025', vigencia_calibracion: '2026-12-31', estado: 'Calibrado Vigente ' },
  { codigo: 'CAL-02', instrumento_aparejo: 'Vacuómetro Intersticial Brinkmann Estanques Doble Pared (-30 inHg)', serie_lote: 'VAC-BRK-019', laboratorio_certificador: 'Fabricante / Organismo Certificador SEC TC8', vigencia_calibracion: '2026-11-30', estado: 'Calibrado Vigente ' },
  { codigo: 'CAL-03', instrumento_aparejo: 'Estación Total y Nivel Topográfico Automático (Pendientes Pavimento HCV / Islas)', serie_lote: 'TOP-LEICA-882', laboratorio_certificador: 'Servicio Técnico Oficial Geomática', vigencia_calibracion: '2027-02-15', estado: 'Colimación Vigente ' },
  { codigo: 'CAL-04', instrumento_aparejo: 'Kit Eslingas Tetracapa 10 Ton, Estrobos Acero y Grilletes Lira (Factor Seguridad 5:1)', serie_lote: 'IZJ-TOCAL-LOTE9', laboratorio_certificador: 'Certificación de Lote + Inspección Color del Mes (Ítem 3.6 S11)', vigencia_calibracion: 'Mensual en Obra', estado: 'Habilitado Izaje Crítico ' },
];

function exportCalibrationRiggingCsv() {
  const lines = ['Codigo;Instrumento_o_Elemento_Izaje;Serie_o_Lote;Laboratorio_Norma_Certificadora;Vigencia_Calibracion;Estado'];
  for (const c of CALIBRACION_METROLOGIA_E_IZAJE) {
    lines.push([
      c.codigo,
      c.instrumento_aparejo.replace(/;/g, ','),
      c.serie_lote,
      c.laboratorio_certificador.replace(/;/g, ','),
      c.vigencia_calibracion,
      c.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'calibracion_metrologica_y_elementos_izaje_tocal.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function printCalibrationRiggingCertificate() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = CALIBRACION_METROLOGIA_E_IZAJE.map(c => `<tr>
    <td><code>${c.codigo}</code></td>
    <td><strong>${c.instrumento_aparejo}</strong></td>
    <td><code>${c.serie_lote}</code></td>
    <td>${c.laboratorio_certificador}</td>
    <td><strong>${c.vigencia_calibracion}</strong></td>
    <td><strong>${c.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Certificado de Calibración Metrológica de Instrumentos y Elementos de Izaje — Constructora Tocal Ltda.</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · PROGRAMA DE CALIBRACIÓN METROLÓGICA (NCh-ISO 17025) Y ELEMENTOS DE IZAJE (ÍTEM 3.6 S11)</h1>
  <div class="sub">Descriptores: <code>ENCARGADO DE CALIDAD.doc</code> y <code>JEFE DE MAQUINARIA.doc</code> · Exigencia Mandantes COPEC / Esmax / Aramco · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Instrumento de Medición / Aparejo de Izaje</th><th>N° Serie / Lote</th><th>Laboratorio / Norma</th><th>Vigencia</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Calidad / Metrología</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Jefe de Maquinaria y Equipos</strong><br>Control de Aparejos e Izaje</div>
    <div><strong>Inspección Técnica de Obra (ITO)</strong><br>Validación de Certificados</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <section class="stack" style="width:100%">
    <header v-if="viewMode === 'terreno'" class="stack-sm">
      <h1>Consulta rápida de habilitación en terreno</h1>
      <p>Verifica al instante por RUT, nombre, cargo u obra el semáforo de habilitación (Verde / Amarillo / Rojo) antes de autorizar el ingreso o inicio de faena (RF-15).</p>
    </header>
    <header v-else-if="viewMode === 'dossier'" class="stack-sm">
      <h1>Dossier de Fiscalización FUF / DS 44</h1>
      <p>Consolidado ejecutivo y auditable de prevención de riesgos para inspecciones de la Dirección del Trabajo (DT), SEREMI de Salud y Mutualidades (RF-16).</p>
    </header>
    <header v-else class="stack-sm">
      <h1>Documentos de empresa, equipos e inspecciones</h1>
      <p>Control documental corporativo (PTS, RIOHS, IPER), maquinaria y checklists digitales en terreno (RF-12).</p>
    </header>

    <div v-if="viewMode === 'empresa-equipos'" class="pills" style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="pill" :aria-selected="activeTab==='empresa'" @click="activeTab='empresa'">Documentos de empresa y PTS</button>
      <button type="button" class="pill" :aria-selected="activeTab==='equipos'" @click="activeTab='equipos'">Equipos y maquinaria</button>
      <button type="button" class="pill" :aria-selected="activeTab==='checklists'" @click="activeTab='checklists'">Checklists e inspecciones (RF-12)</button>
      <button type="button" class="pill" :aria-selected="activeTab==='auditoria_mps'" @click="activeTab='auditoria_mps'">Auditoría Mandante MPS y Subcontratos (F30 / F30-1)</button>
    </div>

    <p v-if="error" role="alert" class="notice bad">{{ error }}</p>
    <p v-if="info" role="status" class="notice">{{ info }}</p>

    <!-- ETAPA 7: DOCUMENTOS DE EMPRESA -->
    <div v-if="activeTab==='empresa'" class="stack">
      <div v-if="companyCompliance" class="stat-grid cols-4">
        <div class="card" style="padding:16px">
          <small class="muted">Cumplimiento empresa</small>
          <h2>{{ companyCompliance.porcentaje_cumplimiento ?? 100 }}%</h2>
        </div>
        <div class="card" style="padding:16px">
          <small class="muted">Estado global</small>
          <div style="margin-top:6px">
            <span class="badge" :style="statusBadgeStyle(companyCompliance.estado_global)">
              {{ formatStatusLabel(companyCompliance.estado_global) }}
            </span>
          </div>
        </div>
        <div class="card" style="padding:16px">
          <small class="muted">Aprobados vigentes</small>
          <h2>{{ companyCompliance.aprobados ?? companyCompliance.cumplidos ?? companyCompliance.resumen?.aprobados ?? companyDocs.filter(d => d.estado === 'aprobado').length }} / {{ companyCompliance.total_obligatorios ?? companyDocs.length }}</h2>
        </div>
        <div class="card" style="padding:16px">
          <small class="muted">Faltantes / Vencidos</small>
          <h2>{{ (companyCompliance.resumen?.faltantes ?? companyCompliance.faltantes ?? 0) + (companyCompliance.resumen?.vencidos ?? companyCompliance.vencidos ?? 0) }}</h2>
        </div>
      </div>

      <div class="card stack-sm" style="padding:22px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <h2 style="margin:0">Expediente documental de la empresa ({{ companyDocs.length }})</h2>
            <p class="muted" style="margin:4px 0 0;font-size:13px">Haz clic en «Gestionar» sobre cualquier documento para ver sus archivos adjuntos, subir nuevas versiones o aprobarlo en línea.</p>
          </div>
        </div>

        <details v-if="canCreateDoc" class="create-drawer" style="margin-bottom:8px">
          <summary class="create-drawer__trigger">Registrar documento de empresa</summary>
          <form class="stack-sm" @submit.prevent="createCompanyDoc">
            <p v-if="!companyDocTypes.length" class="muted">Primero registra un tipo documental de categoría «Empresa» en Ajustes y mantenedores.</p>
            <template v-else>
              <div class="form-row-grid">
                <label class="stack-sm">Tipo documental
                  <select v-model="companyDocForm.tipo_documento_id" required style="padding:8px">
                    <option value="">Selecciona…</option>
                    <option v-for="t in companyDocTypes" :key="t.id" :value="t.id">{{ t.nombre }}</option>
                  </select>
                </label>
                <label class="stack-sm">Obra asociada (opcional)
                  <select v-model="companyDocForm.obra_id" style="padding:8px">
                    <option value="">General empresa</option>
                    <option v-for="o in obras" :key="o.id" :value="o.id">{{ o.nombre }}</option>
                  </select>
                </label>
                <label class="stack-sm">Fecha emisión <input v-model="companyDocForm.fecha_emision" type="date" style="padding:8px" /></label>
                <label class="stack-sm">Fecha vencimiento <input v-model="companyDocForm.fecha_vencimiento" type="date" style="padding:8px" /></label>
              </div>
              <input v-model="companyDocForm.observaciones" placeholder="Observaciones" style="padding:8px" />
              <div><button class="btn" type="submit" :disabled="saving">Crear documento empresarial</button></div>
            </template>
          </form>
        </details>

        <p v-if="loading">Cargando documentos…</p>
        <p v-else-if="!companyDocs.length" class="muted">No hay documentos corporativos registrados.</p>
        <div v-else class="tbl-wrap">
          <table style="width:100%;border-collapse:collapse;text-align:left;font-size:13px">
            <thead>
              <tr>
                <th>Tipo documental</th>
                <th>Alcance</th>
                <th>Vencimiento</th>
                <th>Estado</th>
                <th>Evidencias</th>
                <th style="text-align:right">Acción</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="doc in companyDocs" :key="doc.id">
                <tr :style="selectedCompanyDoc?.id === doc.id ? 'background:#fde9dc33' : ''">
                  <td><strong>{{ doc.tipo_documento_nombre }}</strong></td>
                  <td>{{ doc.obra_nombre || 'General empresa' }}</td>
                  <td style="white-space:nowrap">{{ doc.fecha_vencimiento || '—' }}</td>
                  <td style="white-space:nowrap">
                    <span class="badge" :style="statusBadgeStyle(doc.estado)">{{ formatStatusLabel(doc.estado) }}</span>
                  </td>
                  <td style="white-space:nowrap">{{ doc.tiene_evidencia ? `${doc.total_archivos || 1} archivo(s)` : 'Sin archivo' }}</td>
                  <td style="text-align:right;white-space:nowrap">
                    <button
                      type="button"
                      class="btn btn-sm"
                      :class="selectedCompanyDoc?.id === doc.id ? 'btn-primary' : 'btn-ghost'"
                      @click="selectCompanyDocItem(doc)"
                    >
                      {{ selectedCompanyDoc?.id === doc.id ? 'Cerrar panel' : 'Gestionar' }}
                    </button>
                  </td>
                </tr>
                <tr v-if="selectedCompanyDoc?.id === doc.id">
                  <td colspan="6" style="background:#faf9f6;padding:16px 20px;border-bottom:2px solid #e2ded5">
                    <div class="form-row-grid" style="gap:20px;align-items:start">
                      <div class="stack-sm">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                          <strong>Archivos de evidencia ({{ companyDocFiles.length }})</strong>
                          <label v-if="canUploadDoc" class="btn btn-ghost btn-sm" style="cursor:pointer;margin:0">
                            + Subir nueva versión (PDF/Imagen)
                            <input type="file" style="display:none" @change="uploadCompanyDocFile" />
                          </label>
                        </div>
                        <ul v-if="companyDocFiles.length" style="margin:0;padding:0;list-style:none;display:grid;gap:6px">
                          <li v-for="f in companyDocFiles" :key="f.id" style="display:flex;justify-content:space-between;align-items:center;padding:8px 12px;background:#fff;border:1px solid #e2ded5;border-radius:8px;gap:8px;flex-wrap:wrap">
                            <span><strong>v{{ f.version }}</strong> · {{ f.nombre_original }}</span>
                            <button type="button" class="btn btn-ghost btn-sm" @click="documentsApi.downloadCompanyDocument(companyId, selectedCompanyDoc.id, f.id, f.nombre_original)">Descargar PDF</button>
                          </li>
                        </ul>
                        <p v-else class="muted" style="margin:0">Sin archivos cargados. Debes subir una evidencia antes de aprobar.</p>
                      </div>

                      <div v-if="canApproveDoc" class="stack-sm" style="background:#fff;padding:14px;border:1px solid #e2ded5;border-radius:10px">
                        <strong>Revisión y aprobación documental</strong>
                        <label class="stack-sm" style="font-size:12px">Observación de revisión
                          <input v-model="companyReviewObs" placeholder="Comentario u observación (obligatoria al rechazar)" style="padding:8px;width:100%" />
                        </label>
                        <div style="display:flex;gap:8px;flex-wrap:wrap">
                          <button type="button" class="btn btn-sm" :disabled="saving || !selectedCompanyDoc.tiene_evidencia" @click="reviewCompanyDoc('aprobado')">Aprobar vigente</button>
                          <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="reviewCompanyDoc('pendiente')">Marcar en revisión</button>
                          <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="reviewCompanyDoc('rechazado')">Rechazar</button>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
        </div>
      </div>

      <!-- FASE 7 BLOQUES 2 Y 3 (LEVANTAMIENTO ALEJANDRO NILO): MATRIZ PTS CON TRIPLE FIRMA EJECUTIVA, COMPROBANTES RIOHS (DT/SEREMI) Y CENTROS/AGENCIAS ACHS -->
      <div v-if="mpsAuditData?.matriz_pts_triple_firma?.length" class="card stack-sm" style="padding:22px;border-left:4px solid #ea580c">
        <div>
          <div class="eyebrow">LEVANTAMIENTO PREVENCIÓN TOCAL · TRIPLE VISACIÓN CORPORATIVA Y COMPROBANTES EXTERNOS</div>
          <h2 style="margin:4px 0 0">Catálogo Oficial de Procedimientos de Trabajo Seguro (PTS) con Triple Firma y Depósito RIOHS (DT / SEREMI)</h2>
          <p class="muted" style="margin:4px 0 0">
            Todo PTS corporativo cuenta con la triple firma ejecutiva exigida en TOCAL (<strong>Elabora:</strong> Alejandro Nilo · <strong>Revisa:</strong> Gonzalo Castillo · <strong>Aprueba:</strong> Mario Poblete Álvarez) y respaldos de recepción de RIOHS ante organismos fiscalizadores.
          </p>
        </div>

        <div v-if="mpsAuditData.comprobantes_riohs_dt_seremi?.length" class="form-row-grid" style="gap:12px">
          <div
            v-for="comp in mpsAuditData.comprobantes_riohs_dt_seremi"
            :key="comp.folio"
            class="card"
            style="padding:12px;background:#f0fdf4;border:1px solid #bbf7d0;font-size:12.5px"
          >
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
              <strong> {{ comp.organismo }}</strong>
              <span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ comp.estado }}</span>
            </div>
            <div style="margin-top:4px">{{ comp.documento }}</div>
            <small class="muted">Folio Oficial: <code>{{ comp.folio }}</code> · Fecha Depósito: {{ comp.fecha_deposito }}</small>
          </div>
        </div>

        <div class="tbl-wrap">
          <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
            <thead>
              <tr style="background:#f8fafc">
                <th style="padding:8px">Código</th>
                <th style="padding:8px">Procedimiento de Trabajo Seguro (PTS)</th>
                <th style="padding:8px">Alcance / Cargos Objetivo</th>
                <th style="padding:8px">1. Elabora (Prevención)</th>
                <th style="padding:8px">2. Revisa (G. Proyectos)</th>
                <th style="padding:8px">3. Aprueba (G. General)</th>
                <th style="padding:8px">Estado</th>
                <th style="padding:8px;text-align:right">Documento Oficial</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="pts in mpsAuditData.matriz_pts_triple_firma" :key="pts.codigo" style="border-top:1px solid #e2e8f0">
                <td style="padding:8px"><code>{{ pts.codigo }}</code></td>
                <td style="padding:8px"><strong>{{ pts.nombre }}</strong> <small class="muted">({{ pts.version }})</small></td>
                <td style="padding:8px">{{ pts.alcance }}</td>
                <td style="padding:8px">{{ pts.elabora }}</td>
                <td style="padding:8px">{{ pts.revisa }}</td>
                <td style="padding:8px">{{ pts.aprueba }}</td>
                <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ pts.estado }}</span></td>
                <td style="padding:8px;text-align:right">
                  <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;padding:2px 8px" @click="printPtsTripleSignatureDocument(pts)">
                     PTS + Hoja Difusión
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div v-if="mpsAuditData.centros_agencias_achs?.length" class="stack-sm" style="margin-top:10px;padding-top:10px;border-top:1px solid #e2e8f0">
          <h3 style="margin:0;font-size:14px">Estructura Multi-Agencia / Centros de Trabajo ACHS (Casa Matriz Linares, Sucursal Santiago y Agencias de Faena)</h3>
          <div class="tbl-wrap">
            <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px">Código ACHS</th>
                  <th style="padding:8px">Centro / Agencia TOCAL</th>
                  <th style="padding:8px">Tipo de Centro</th>
                  <th style="padding:8px">Matriz Preventiva y de Capacitación Aplicable</th>
                  <th style="padding:8px">Estado OAL</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="ag in mpsAuditData.centros_agencias_achs" :key="ag.codigo_achs" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px"><code>{{ ag.codigo_achs }}</code></td>
                  <td style="padding:8px"><strong>{{ ag.nombre_agencia }}</strong><br><small class="muted">{{ ag.ubicacion }}</small></td>
                  <td style="padding:8px"><span class="badge">{{ ag.tipo_centro }}</span></td>
                  <td style="padding:8px">{{ ag.perfil_riesgo_capacitacion }}</td>
                  <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ ag.estado_achs }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- FASE 35 BLOQUE 4: DOSSIER DE PÓLIZAS DE SEGUROS TODO RIESGO CONSTRUCCIÓN (CAR), RC Y EQUIPO MÓVIL (ÍTEM 1.3 S11) -->
        <div class="stack-sm" style="margin-top:12px;padding-top:12px;border-top:1px solid #e2e8f0">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <h3 style="margin:0;font-size:14px">Pólizas de Seguro Todo Riesgo Construcción (`CAR`), Responsabilidad Civil y Equipo Móvil (`Ítem 1.3 S11`)</h3>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printCorporateInsurancesReport">
                 Ver Dossier Pólizas CAR/RC (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportCorporateInsurancesCsv">
                 Exportar Pólizas (CSV)
              </button>
            </div>
          </div>
          <div class="tbl-wrap">
            <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px">Código</th>
                  <th style="padding:8px">Póliza Contractual / S11</th>
                  <th style="padding:8px">Compañía</th>
                  <th style="padding:8px">Cobertura UF</th>
                  <th style="padding:8px">Vigencia</th>
                  <th style="padding:8px">Endoso Mandante</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="pol in POLIZAS_SEGUROS_OBRA_1_3" :key="pol.codigo" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px"><code>{{ pol.codigo }}</code></td>
                  <td style="padding:8px"><strong>{{ pol.poliza }}</strong></td>
                  <td style="padding:8px">{{ pol.compania }}</td>
                  <td style="padding:8px"><strong>{{ pol.cobertura_uf }}</strong></td>
                  <td style="padding:8px">{{ pol.vigencia }}</td>
                  <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ pol.beneficiario_endoso }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- ETAPA 8: EQUIPOS Y MAQUINARIA -->
    <div v-else-if="activeTab==='equipos'" class="stack">
      <!-- FASE 32 BLOQUE 3: CONTROL DE HORÓMETRO, CONSUMO DE PETRÓLEO DIÉSEL (L/HR) Y COSTO DE FLOTA (OPERADOR DE MAQUINARIA.doc) -->
      <div class="card stack-sm" style="padding:20px;border-left:4px solid #2563eb">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
          <div>
            <div class="eyebrow">CONTROL OPERACIONAL DE FLOTA · `JEFE DE MAQUINARIA.doc` Y `OPERADOR DE MAQUINARIA.doc`</div>
            <h2 style="margin:4px 0 0">Bitácora de Horómetros, Rendimiento de Petróleo Diésel (`L/hr`) y Costo Mensual de Maquinaria</h2>
            <p class="muted" style="margin:4px 0 0;font-size:12.5px">Control cruzado de horas efectivas trabajadas en frente de excavación/izaje versus consumo de combustible y presupuesto de maquinaria.</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printHorometroDieselReport">
               Reporte Horómetros y Diésel (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportHorometroDieselCsv">
               Exportar Horómetros (CSV)
            </button>
          </div>
        </div>
        <div class="tbl-wrap">
          <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left">
            <thead>
              <tr style="background:#f8fafc">
                <th style="padding:8px">Código</th>
                <th style="padding:8px">Equipo / Operador Acreditado</th>
                <th style="padding:8px;text-align:right">Lectura Horómetro</th>
                <th style="padding:8px;text-align:right">Horas Mes</th>
                <th style="padding:8px;text-align:right">Consumo Diésel</th>
                <th style="padding:8px;text-align:right">Costo Flota</th>
                <th style="padding:8px">Estado</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="hm in BITACORA_HOROMETRO_DIESEL_FLOTA" :key="hm.codigo" style="border-top:1px solid #e2e8f0">
                <td style="padding:8px"><code>{{ hm.codigo }}</code></td>
                <td style="padding:8px"><strong>{{ hm.equipo }}</strong><br><small class="muted">{{ hm.operador }}</small></td>
                <td style="padding:8px;text-align:right">{{ hm.horometro_inicial }} → <strong>{{ hm.horometro_actual }} hrs</strong></td>
                <td style="padding:8px;text-align:right"><strong>{{ hm.horas_mes }} hrs</strong></td>
                <td style="padding:8px;text-align:right">{{ hm.diesel_litros }} L ({{ hm.rendimiento_lh }})</td>
                <td style="padding:8px;text-align:right"><strong>UF {{ hm.costo_mes_uf }}</strong></td>
                <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ hm.estado }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="eq-layout">
        <div class="card stack-sm" style="padding:20px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <h2 style="margin:0">Catálogo de equipos ({{ equipmentList.length }})</h2>
            <button v-if="equipmentList.length" type="button" class="btn btn-ghost btn-sm" @click="exportEquipmentFleetCsv">
               Exportar (CSV)
            </button>
          </div>
          <p class="muted" style="margin:0;font-size:12.5px">Selecciona un equipo o vehículo para ver su hoja de vida, asignaciones y documentos.</p>
          <details v-if="canCreateDoc" class="create-drawer" style="margin-bottom:6px">
            <summary class="create-drawer__trigger">Registrar equipo o maquinaria (o cargar plantilla TOCAL)</summary>
            <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
              <small class="muted" style="width:100%;font-size:11px">Plantillas rápidas de maquinaria de obra TOCAL (1 clic):</small>
              <button
                v-for="tpl in PLANTILLAS_MAQUINARIA_TOCAL"
                :key="tpl.codigo"
                type="button"
                class="btn btn-ghost btn-sm"
                style="font-size:11px;padding:2px 7px"
                @click="applyEquipmentTemplate(tpl)"
              >
                + {{ tpl.nombre }}
              </button>
            </div>
            <form class="stack-sm" @submit.prevent="saveNewEquipment">
              <div class="form-row-grid">
                <input v-model.trim="equipmentForm.codigo" required placeholder="Código (ej. exc-01)" style="padding:8px" />
                <input v-model.trim="equipmentForm.nombre" required placeholder="Retroexcavadora CAT 416" style="padding:8px" />
                <input v-model="equipmentForm.tipo_equipo" placeholder="Tipo (Maquinaria, Vehículo…)" style="padding:8px" />
                <input v-model="equipmentForm.patente_o_serie" placeholder="Patente o N° serie" style="padding:8px" />
                <input v-model="equipmentForm.marca" placeholder="Marca" style="padding:8px" />
                <input v-model="equipmentForm.modelo" placeholder="Modelo" style="padding:8px" />
              </div>
              <button class="btn" type="submit" :disabled="saving">Crear equipo</button>
            </form>
          </details>
          <p v-if="!equipmentList.length" class="muted">No hay equipos registrados en la empresa.</p>
          <div v-else class="eq-selector-list">
            <button
              v-for="eq in equipmentList"
              :key="eq.id"
              type="button"
              class="eq-selector-card"
              :class="{ 'eq-selector-card--active': selectedEquipment?.id === eq.id }"
              @click="selectEquipment(eq)"
            >
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;width:100%">
                <strong style="font-size:13.5px;line-height:1.3">{{ eq.nombre }}</strong>
                <span class="badge" :style="statusBadgeStyle(eq.estado)" style="font-size:11px;padding:2px 8px;flex-shrink:0">
                  {{ formatStatusLabel(eq.estado) }}
                </span>
              </div>
              <div style="font-size:12px;color:var(--muted-fg,#6f6d68);display:flex;flex-wrap:wrap;gap:6px;margin-top:4px">
                <code>{{ eq.codigo }}</code>
                <span v-if="eq.patente_o_serie">· <strong>{{ eq.patente_o_serie }}</strong></span>
                <span v-if="eq.tipo_equipo">· {{ eq.tipo_equipo }}</span>
              </div>
            </button>
          </div>
        </div>

        <div class="card stack-sm" style="padding:22px">
          <template v-if="!selectedEquipment">
            <p class="muted">Selecciona un equipo del catálogo izquierdo para gestionar sus asignaciones a obras, documentos y cumplimiento.</p>
          </template>
          <template v-else>
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;border-bottom:1px solid #e2ded5;padding-bottom:14px">
              <div>
                <h2 style="margin:0">{{ selectedEquipment.nombre }}</h2>
                <p class="muted" style="margin:4px 0 0;font-size:13px">
                  Código: <code>{{ selectedEquipment.codigo }}</code>
                  <template v-if="selectedEquipment.patente_o_serie"> · Patente/Serie: <strong>{{ selectedEquipment.patente_o_serie }}</strong></template>
                  · Tipo: {{ selectedEquipment.tipo_equipo }}
                </p>
              </div>
              <div v-if="equipmentCompliance" style="background:#faf9f6;border:1px solid #e2ded5;border-radius:10px;padding:10px 14px;display:flex;align-items:center;gap:10px">
                <div>
                  <small class="muted" style="display:block;font-size:11px">Cumplimiento equipo</small>
                  <strong style="font-size:1.1rem">{{ equipmentCompliance.porcentaje_cumplimiento }}%</strong>
                </div>
                <span class="badge" :style="statusBadgeStyle(equipmentCompliance.estado_global)">
                  {{ formatStatusLabel(equipmentCompliance.estado_global) }}
                </span>
                <button type="button" class="btn btn-ghost btn-sm" @click="printEquipmentCabinPass">
                   Hoja de Vida / Pase Cabina
                </button>
              </div>
            </div>

            <div class="stack-sm">
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
                <h3 style="margin:0">Asignaciones históricas a obras</h3>
              </div>
              <details v-if="canCreateDoc && obras.length" class="create-drawer create-drawer--inline" style="margin-bottom:4px">
                <summary class="create-drawer__trigger">Asignar equipo a obra</summary>
                <form class="stack-sm" @submit.prevent="saveEquipmentAssignment">
                  <div class="form-row-grid">
                    <select v-model="assignmentForm.obra_id" required style="padding:8px">
                      <option value="">Selecciona obra…</option>
                      <option v-for="o in obras" :key="o.id" :value="o.id">{{ o.nombre }}</option>
                    </select>
                    <input v-model="assignmentForm.fecha_inicio" type="date" required style="padding:8px" />
                    <input v-model="assignmentForm.responsable" placeholder="Responsable / Operador" style="padding:8px" />
                  </div>
                  <div><button class="btn btn-sm" type="submit" :disabled="saving">Asignar a obra</button></div>
                </form>
              </details>
              <div v-if="equipmentAssignments.length" class="tbl-wrap">
                <table style="width:100%;border-collapse:collapse;text-align:left;font-size:13px">
                  <thead><tr><th>Obra</th><th>Operador / Responsable</th><th>Inicio</th><th>Estado / Término</th></tr></thead>
                  <tbody>
                    <tr v-for="a in equipmentAssignments" :key="a.id">
                      <td><strong>{{ a.obra_nombre }}</strong></td>
                      <td>{{ a.responsable || '—' }}</td>
                      <td style="white-space:nowrap">{{ a.fecha_inicio }}</td>
                      <td style="white-space:nowrap">
                        <span class="badge" :style="a.fecha_fin ? statusBadgeStyle('neutral') : statusBadgeStyle('operativo')">
                          {{ a.fecha_fin || 'Vigente en obra' }}
                        </span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p v-else class="muted">Sin asignaciones a obras registradas.</p>
            </div>

            <div class="stack-sm" style="margin-top:8px">
              <h3 style="margin:0">Documentación técnica y legal del equipo ({{ equipmentDocs.length }})</h3>
              <details v-if="canCreateDoc && equipmentDocTypes.length" class="create-drawer create-drawer--inline" style="margin-bottom:4px">
                <summary class="create-drawer__trigger">Registrar documento del equipo</summary>
                <form class="stack-sm" @submit.prevent="saveEquipmentDocument">
                  <div class="form-row-grid">
                    <select v-model="equipmentDocForm.tipo_documento_id" required style="padding:8px">
                      <option value="">Tipo documental (Equipo)…</option>
                      <option v-for="t in equipmentDocTypes" :key="t.id" :value="t.id">{{ t.nombre }}</option>
                    </select>
                    <input v-model="equipmentDocForm.fecha_vencimiento" type="date" style="padding:8px" />
                  </div>
                  <div><button class="btn btn-sm" type="submit" :disabled="saving">Crear documento de equipo</button></div>
                </form>
              </details>
              <div v-if="equipmentDocs.length" class="tbl-wrap">
                <table style="width:100%;border-collapse:collapse;text-align:left;font-size:13px">
                  <thead>
                    <tr>
                      <th>Documento</th>
                      <th>Vencimiento</th>
                      <th>Estado</th>
                      <th>Evidencia</th>
                      <th style="text-align:right">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    <template v-for="d in equipmentDocs" :key="d.id">
                      <tr :style="selectedEquipmentDoc?.id === d.id ? 'background:#fde9dc33' : ''">
                        <td><strong>{{ d.tipo_documento_nombre }}</strong></td>
                        <td style="white-space:nowrap">{{ d.fecha_vencimiento || '—' }}</td>
                        <td style="white-space:nowrap">
                          <span class="badge" :style="statusBadgeStyle(d.estado)">{{ formatStatusLabel(d.estado) }}</span>
                        </td>
                        <td style="white-space:nowrap">{{ d.tiene_evidencia ? `${d.total_archivos || 1} archivo(s)` : 'Sin archivo' }}</td>
                        <td style="text-align:right;white-space:nowrap">
                          <button
                            type="button"
                            class="btn btn-sm"
                            :class="selectedEquipmentDoc?.id === d.id ? 'btn-primary' : 'btn-ghost'"
                            @click="selectEquipmentDocItem(d)"
                          >
                            {{ selectedEquipmentDoc?.id === d.id ? 'Cerrar' : 'Revisar' }}
                          </button>
                        </td>
                      </tr>
                      <tr v-if="selectedEquipmentDoc?.id === d.id">
                        <td colspan="5" style="background:#faf9f6;padding:14px 16px;border-bottom:2px solid #e2ded5">
                          <div class="form-row-grid" style="gap:16px;align-items:start">
                            <div class="stack-sm">
                              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                                <strong>Evidencias adjuntas ({{ equipmentDocFiles.length }})</strong>
                                <label v-if="canUploadDoc" class="btn btn-ghost btn-sm" style="cursor:pointer;margin:0">
                                  + Subir archivo
                                  <input type="file" style="display:none" @change="uploadEquipmentDocFile" />
                                </label>
                              </div>
                              <ul v-if="equipmentDocFiles.length" style="margin:0;padding:0;list-style:none;display:grid;gap:6px">
                                <li v-for="f in equipmentDocFiles" :key="f.id" style="display:flex;justify-content:space-between;align-items:center;padding:6px 10px;background:#fff;border:1px solid #e2ded5;border-radius:8px;gap:8px">
                                  <span><strong>v{{ f.version }}</strong> · {{ f.nombre_original }}</span>
                                  <button type="button" class="btn btn-ghost btn-sm" @click="documentsApi.downloadEquipmentDocument(companyId, selectedEquipment.id, selectedEquipmentDoc.id, f.id, f.nombre_original)">Descargar</button>
                                </li>
                              </ul>
                              <p v-else class="muted" style="margin:0">Sin archivos adjuntos.</p>
                            </div>
                            <div v-if="canApproveDoc" class="stack-sm" style="background:#fff;padding:12px;border:1px solid #e2ded5;border-radius:8px">
                              <strong>Aprobación documental</strong>
                              <input v-model="equipmentReviewObs" placeholder="Observación de revisión" style="padding:7px;width:100%" />
                              <div style="display:flex;gap:8px;flex-wrap:wrap">
                                <button type="button" class="btn btn-sm" :disabled="saving || !selectedEquipmentDoc.tiene_evidencia" @click="reviewEquipmentDoc('aprobado')">Aprobar</button>
                                <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="reviewEquipmentDoc('pendiente')">En revisión</button>
                                <button type="button" class="btn btn-ghost btn-sm" :disabled="saving" @click="reviewEquipmentDoc('rechazado')">Rechazar</button>
                              </div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    </template>
                  </tbody>
                </table>
              </div>
              <p v-else class="muted">Sin documentos registrados para este equipo.</p>
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- RF-12: CHECKLISTS DIGITALES E INSPECCIONES -->
    <div v-else-if="activeTab==='checklists'" class="stack">
      <!-- FASE 7 BLOQUE 5 (ALEJANDRO NILO / BODEGUERO OBRA.doc): CÓDIGO DE COLORES MENSUAL PARA HERRAMIENTAS E INSTALACIONES ELÉCTRICAS PROVISORIAS -->
      <div v-if="mpsAuditData?.codigo_colores_electrico_mensual" class="card stack-sm" style="padding:18px;border-left:4px solid #eab308">
        <div>
          <div class="eyebrow">PTS INSTALACIONES ELÉCTRICAS PROVISORIAS · CONTROL DE BODEGA Y TERRENO SEC</div>
          <h3 style="margin:2px 0 0"> Código de Colores Mensual para Inspección de Herramientas Eléctricas, Extensiones y Tableros</h3>
          <p class="muted" style="margin:4px 0 0;font-size:12.5px">{{ mpsAuditData.codigo_colores_electrico_mensual.instruccion }}</p>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px">
          <div
            v-for="c in mpsAuditData.codigo_colores_electrico_mensual.colores"
            :key="c.color"
            style="padding:10px 12px;border-radius:8px;border:2px solid #cbd5e1;display:flex;justify-content:space-between;align-items:center"
            :style="{ background: c.hex, color: c.text_color, borderColor: c.activo_actual ? '#0f172a' : '#cbd5e1' }"
          >
            <div>
              <strong style="font-size:13px;display:block">CINTA {{ c.color }}</strong>
              <small style="font-size:11px;opacity:0.9">{{ c.meses }}</small>
            </div>
            <span v-if="c.activo_actual" class="badge" style="background:#0f172a;color:#fff;font-weight:800;font-size:10px">
              MES ACTUAL 
            </span>
          </div>
        </div>
      </div>

      <!-- FASE 9 BLOQUE 3 (ÍTEM 4.2 LISTA DE CHEQUEO PDR): SISTEMA PROPIO DE PERMISOS DE TRABAJO CRÍTICO (PTW) -->
      <div v-if="mpsAuditData?.permisos_trabajo_critico_ptw?.length" class="card stack-sm" style="padding:18px;border-left:4px solid #dc2626">
        <div>
          <div class="eyebrow">ÍTEM 4.2 TERRENO · SISTEMA DE PERMISOS DE TRABAJO CRÍTICO (PTW)</div>
          <h3 style="margin:2px 0 0"> Matriz de Permisos de Trabajo Crítico en Obra (Validación Supervisor + Prevencionista APR)</h3>
          <p class="muted" style="margin:4px 0 0;font-size:12.5px">
            Exigencia normativa del ítem 4.2 MPS: Toda tarea de alto riesgo requiere autorización previa en terreno mediante Permiso de Trabajo (PTW) y AST firmado.
          </p>
        </div>
        <div class="tbl-wrap">
          <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
            <thead>
              <tr style="background:#f8fafc">
                <th style="padding:8px">Código PTW</th>
                <th style="padding:8px">Permiso de Trabajo Crítico</th>
                <th style="padding:8px">Controles Críticos Innegociables antes de Iniciar</th>
                <th style="padding:8px">Firmas Exigidas</th>
                <th style="padding:8px">Vigencia</th>
                <th style="padding:8px;text-align:right">Acción Terreno</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ptw in mpsAuditData.permisos_trabajo_critico_ptw" :key="ptw.codigo" style="border-top:1px solid #e2e8f0">
                <td style="padding:8px"><code>{{ ptw.codigo }}</code></td>
                <td style="padding:8px"><strong>{{ ptw.permiso }}</strong></td>
                <td style="padding:8px">{{ ptw.controles_criticos }}</td>
                <td style="padding:8px">
                  <span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ ptw.firma_supervisor }} + {{ ptw.firma_apr }}</span>
                </td>
                <td style="padding:8px">{{ ptw.vigencia }}</td>
                <td style="padding:8px;text-align:right">
                  <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;padding:2px 8px" @click="printCriticalWorkPermitPtw(ptw)">
                     Emitir PTW Terreno
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <details v-if="canCreateDoc" class="create-drawer">
        <summary class="create-drawer__trigger">Registrar inspección / checklist digital (RF-12)</summary>
        <form class="stack-sm" @submit.prevent="saveChecklist">
          <div style="display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap">
            <label class="stack-sm" style="flex:1;min-width:240px">Tipo de lista de verificación
              <select v-model="checklistForm.tipo_checklist" required style="padding:8px">
                <option v-for="tpl in checklistTemplates" :key="tpl" :value="tpl">{{ tpl }}</option>
              </select>
            </label>
            <button type="button" class="btn btn-ghost btn-sm" @click="applyChecklistStandardPreset">
               Cargar Pauta de Verificación Estándar TOCAL
            </button>
          </div>
          <div class="form-row-grid">
            <label class="stack-sm">Obra / Centro de trabajo
              <select v-model="checklistForm.obra_id" style="padding:8px">
                <option value="">General empresa</option>
                <option v-for="o in obras" :key="o.id" :value="o.id">{{ o.nombre }}</option>
              </select>
            </label>
            <label class="stack-sm">Equipo / Maquinaria (opcional)
              <select v-model="checklistForm.equipo_id" style="padding:8px">
                <option value="">No aplica / General</option>
                <option v-for="eq in equipmentList" :key="eq.id" :value="eq.id">{{ eq.nombre }} ({{ eq.codigo }})</option>
              </select>
            </label>
            <label class="stack-sm">Fecha inspección
              <input v-model="checklistForm.fecha" type="date" required style="padding:8px" />
            </label>
            <label class="stack-sm">Resultado global
              <select v-model="checklistForm.resultado_global" style="padding:8px">
                <option value="conforme">Conforme / Operativo</option>
                <option value="con_observaciones">Con observaciones menores</option>
                <option value="no_conforme">No conforme / Detener tarea</option>
              </select>
            </label>
          </div>
          <label class="stack-sm">Inspector / Supervisor responsable
            <input v-model="checklistForm.inspector" placeholder="Nombre de quien realiza la inspección" style="padding:8px" />
          </label>
          <label class="stack-sm">Hallazgos detectados
            <textarea v-model="checklistForm.hallazgos" rows="2" placeholder="Detalle de puntos revisados u observaciones en terreno…" style="padding:8px" />
          </label>
          <label class="stack-sm">Medidas correctivas / Cierre
            <textarea v-model="checklistForm.medidas_correctivas" rows="2" placeholder="Acciones tomadas o compromiso de cierre…" style="padding:8px" />
          </label>
          <button class="btn" type="submit" :disabled="saving">Guardar checklist digital</button>
        </form>
      </details>

      <div class="card stack-sm" style="padding:20px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <h2 style="margin:0">Historial de inspecciones y checklists ({{ checklistsList.length }})</h2>
            <button v-if="checklistsList.length" type="button" class="btn btn-ghost btn-sm" @click="exportChecklistsCsv">
               Exportar Bitácora RF-12 (CSV)
            </button>
          </div>
          <p v-if="!checklistsList.length" class="muted">No hay inspecciones digitales registradas aún.</p>
          <div v-else style="overflow-x:auto">
            <table style="width:100%;border-collapse:collapse;text-align:left;font-size:13px">
              <thead><tr><th>Fecha</th><th>Checklist / Equipo</th><th>Obra</th><th>Inspector</th><th>Resultado</th><th>Hallazgos</th><th style="text-align:right">Acción</th></tr></thead>
              <tbody>
                <tr v-for="chk in checklistsList" :key="chk.id">
                  <td>{{ chk.fecha }}</td>
                  <td><strong>{{ chk.tipo_checklist }}</strong><br><small v-if="chk.equipo_nombre" class="muted">{{ chk.equipo_nombre }}</small></td>
                  <td>{{ chk.obra_nombre }}</td>
                  <td>{{ chk.inspector }}</td>
                  <td><span class="badge">{{ chk.resultado_global }}</span></td>
                  <td><small>{{ chk.hallazgos || 'Sin hallazgos' }} {{ chk.medidas_correctivas ? `— Acción: ${chk.medidas_correctivas}` : '' }}</small></td>
                  <td style="text-align:right">
                    <button type="button" class="btn btn-ghost btn-sm" style="font-size:11px;padding:2px 8px" @click="printSingleChecklistRf12(chk)">
                       Acta RF-12
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

      <!-- FASE 38 BLOQUE 3: PROGRAMA DE CALIBRACIÓN METROLÓGICA DE INSTRUMENTOS Y CERTIFICACIÓN DE ELEMENTOS DE IZAJE -->
      <div class="card stack-sm" style="padding:20px;border-left:4px solid #0284c7">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
          <div>
            <div class="eyebrow">METROLOGÍA Y APAREJOS DE IZAJE · `ENCARGADO DE CALIDAD.doc` · `JEFE DE MAQUINARIA.doc` · `ÍTEM 3.6 S11`</div>
            <h2 style="margin:4px 0 0">Control de Calibración de Instrumentos de Ensayo (`NCh-ISO 17025`) y Elementos de Izaje (`FS 5:1`)</h2>
            <p class="muted" style="margin:4px 0 0;font-size:13px">
              Trazabilidad de certificados vigentes de manómetros para pruebas de piping de combustibles (50 PSI), vacuómetros de estanques, topografía y eslingas/grilletes de camión pluma.
            </p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printCalibrationRiggingCertificate">
               Certificado Metrología e Izaje (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportCalibrationRiggingCsv">
               Exportar Calibraciones (CSV)
            </button>
          </div>
        </div>
        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;text-align:left;font-size:12.5px">
            <thead>
              <tr style="background:#f8fafc">
                <th style="padding:8px">Código</th>
                <th style="padding:8px">Instrumento de Medición / Aparejo Crítico</th>
                <th style="padding:8px">Serie / Lote</th>
                <th style="padding:8px">Laboratorio Acreditado / Norma</th>
                <th style="padding:8px">Vigencia</th>
                <th style="padding:8px">Estado</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="cal in CALIBRACION_METROLOGIA_E_IZAJE" :key="cal.codigo" style="border-top:1px solid #e2e8f0">
                <td style="padding:8px"><code>{{ cal.codigo }}</code></td>
                <td style="padding:8px"><strong>{{ cal.instrumento_aparejo }}</strong></td>
                <td style="padding:8px"><code>{{ cal.serie_lote }}</code></td>
                <td style="padding:8px">{{ cal.laboratorio_certificador }}</td>
                <td style="padding:8px"><strong>{{ cal.vigencia_calibracion }}</strong></td>
                <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ cal.estado }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- RF-15: CONSULTA RÁPIDA EN TERRENO -->
    <div v-else-if="activeTab==='terreno'" class="stack">
      <!-- RF-08 / DS 44: CHARLA DIARIA DE 5 MINUTOS / AST DE CUADRILLA (ARRIBA DE LA VISTA) -->
      <details v-if="canCreateDoc" class="create-drawer">
        <summary class="create-drawer__trigger">Registrar Charla Diaria de 5 Minutos / AST con Asistencia de Cuadrilla (DS 44 / RF-08)</summary>
        <form class="stack-sm" @submit.prevent="submitCharlaCuadrilla">
          <div style="display:flex;gap:6px;flex-wrap:wrap;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px">
            <small class="muted" style="width:100%;font-size:11.5px;font-weight:600;color:#0f172a">
               Autocompletar Pauta Oficial de Charla 5 Minutos + AST por Frente Constructivo TOCAL:
            </small>
            <button
              v-for="pauta in PAUTAS_CHARLA_5M_TERRENO"
              :key="pauta.key"
              type="button"
              class="btn btn-ghost btn-sm"
              style="font-size:11.5px;padding:3px 8px"
              @click="applyCharla5mPreset(pauta)"
            >
              {{ pauta.label }}
            </button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px">
            <label class="stack-sm">Tema de la Charla / Procedimiento (PTS)
              <input v-model.trim="charlaForm.tema" required placeholder="Ej: Charla 5 Min — Trabajo Seguro en Altura" style="padding:8px" />
            </label>
            <label class="stack-sm">Obra / Faena
              <select v-model="charlaForm.obra_id" style="padding:8px">
                <option value="">General empresa / Según filtro</option>
                <option v-for="o in obras" :key="o.id" :value="o.id">{{ o.nombre }}</option>
              </select>
            </label>
            <label class="stack-sm">Relator / Capataz / Prevencionista
              <input v-model.trim="charlaForm.relator" placeholder="Nombre de quien dicta la charla" style="padding:8px" />
            </label>
            <label class="stack-sm">Fecha de realización
              <input v-model="charlaForm.fecha" type="date" required style="padding:8px" />
            </label>
          </div>
          <label class="stack-sm">Riesgos críticos y medidas de control analizadas en el AST
            <input v-model.trim="charlaForm.riesgos_criticos" placeholder="Riesgos identificados y controles en terreno…" style="padding:8px" />
          </label>
          <div class="card stack-sm" style="padding:12px;background:#faf9f6">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
              <strong style="font-size:13px">Asistentes de la cuadrilla ({{ charlaForm.trabajador_ids.length }} seleccionados)</strong>
              <div style="display:flex;gap:6px">
                <button type="button" class="btn btn-ghost btn-sm" @click="toggleAllCharlaWorkers(true)">Marcar todos ({{ fieldResults.length }})</button>
                <button type="button" class="btn btn-ghost btn-sm" @click="toggleAllCharlaWorkers(false)">Desmarcar todos</button>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:6px;max-height:160px;overflow-y:auto">
              <label v-for="w in fieldResults" :key="w.id" style="display:flex;align-items:center;gap:6px;font-size:12px;cursor:pointer">
                <input v-model="charlaForm.trabajador_ids" type="checkbox" :value="w.id" style="width:auto" />
                <span>{{ w.nombre }} <small class="muted">({{ w.qr_codigo || `#${w.id}` }})</small></span>
              </label>
            </div>
          </div>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
            <button class="btn" type="submit" :disabled="saving || !charlaForm.trabajador_ids.length">
              {{ saving ? 'Registrando asistencia…' : `Guardar Charla / AST para ${charlaForm.trabajador_ids.length} trabajador(es)` }}
            </button>
            <button type="button" class="btn btn-ghost" @click="printCharla5mAttendanceSheet">
               Ver Hoja Charla 5M + AST con Nómina de Cuadrilla (PDF)
            </button>
          </div>
        </form>
      </details>

      <div class="card stack-sm" style="padding:20px">
        <h2>Consulta rápida de habilitación y verificador QR en terreno (RF-15)</h2>
        <p class="muted">Verifica al instante por RUT, nombre, cargo o código de credencial QR (<code>TOCAL-0001</code>) si un trabajador cumple requisitos documentales, inducción, cursos/PTS y EPP antes de autorizar una tarea.</p>
        <form style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end" @submit.prevent="searchFieldWorkers">
          <label style="flex:1;min-width:220px">Buscar por nombre, RUT, cargo o código QR (ej. TOCAL-0001)
            <input v-model.trim="fieldQuery" type="search" placeholder="Ej: TOCAL-0001, Maestro, Juan, 12.345…" style="width:100%;padding:10px" />
          </label>
          <label style="min-width:200px">Filtrar por obra
            <select v-model="fieldObraFilter" style="width:100%;padding:10px" @change="searchFieldWorkers">
              <option value="">Todas las obras</option>
              <option v-for="o in obras" :key="o.id" :value="o.id">{{ o.nombre }}</option>
            </select>
          </label>
          <button class="btn" type="submit" :disabled="loadingField">{{ loadingField ? 'Buscando…' : 'Consultar en terreno' }}</button>
          <button type="button" class="btn btn-ghost" @click="showQrScanner = !showQrScanner; if (!showQrScanner) stopQrCamera()">
            {{ showQrScanner ? 'Cerrar lector QR' : ' Escanear QR Cédula / Credencial' }}
          </button>
        </form>

        <div v-if="showQrScanner" class="card stack-sm" style="padding:16px;background:#faf9f6;border:1px dashed #171716;margin-top:8px">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <div>
              <strong>Lector de Código QR de Cédula de Identidad Chilena (Registro Civil) o Credencial TOCAL</strong>
              <p class="muted" style="margin:2px 0 0;font-size:12px">
                Escanea con la cámara del teléfono/tablet o pega la URL del QR del carnet de identidad (<code>?RUN=12345678-5</code>) o credencial (<code>TOCAL-0001</code>) para abrir su Hoja de Vida al instante.
              </p>
            </div>
            <div style="display:flex;gap:8px">
              <button v-if="!qrCameraActive" type="button" class="btn btn-primary btn-sm" @click="startQrCamera">Activar cámara QR</button>
              <button v-else type="button" class="btn btn-ghost btn-sm" @click="stopQrCamera">Detener cámara</button>
            </div>
          </div>
          <video v-if="qrCameraActive" ref="qrCameraVideo" muted playsinline style="width:100%;max-width:360px;border-radius:8px;border:1px solid #171716;background:#000" />
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
            <input
              v-model.trim="qrRawInput"
              placeholder="Pega o pistolea aquí el QR de la Cédula (ej. https://portal.sidiv.registrocivil.cl/...?RUN=11.111.111-1) o TOCAL-0001"
              style="flex:1;min-width:240px;padding:8px"
              @keyup.enter="applyQrScanText(qrRawInput)"
            />
            <button type="button" class="btn btn-sm" @click="applyQrScanText(qrRawInput)">Procesar QR y ver Hoja de Vida</button>
          </div>
        </div>
      </div>

      <!-- RF-07: SEMÁFORO DE COBERTURA DE PROCEDIMIENTOS DE TRABAJO SEGURO (PTS) -->
      <div v-if="fieldPtsSummary.length" class="card stack-sm" style="padding:20px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
          <div>
            <h3 style="margin:0">Semáforo de Cobertura de PTS e Inducciones en Cuadrilla (RF-07)</h3>
            <small class="muted">Porcentaje de trabajadores activos con difusión y evaluación vigente por cada Procedimiento de Trabajo Seguro.</small>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printFieldClearanceReport">
               Ver Nómina Terreno y PTS (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportFieldClearanceCsv">
               Exportar Semáforo Terreno (CSV)
            </button>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:10px">
          <div
            v-for="pts in fieldPtsSummary"
            :key="pts.id"
            class="card"
            style="padding:12px;border-left:4px solid"
            :style="{ borderLeftColor: pts.semaforo === 'verde' ? '#16a34a' : pts.semaforo === 'amarillo' ? '#d97706' : '#dc2626' }"
          >
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">
              <strong style="font-size:12.5px">{{ pts.nombre }}</strong>
              <span class="badge" :style="{ background: pts.semaforo === 'verde' ? '#dcfce7' : pts.semaforo === 'amarillo' ? '#fef3c7' : '#fee2e2', color: '#111827', fontWeight: 700 }">
                {{ pts.porcentaje }}%
              </span>
            </div>
            <div style="font-size:11.5px;color:#475569;margin-top:6px">
              Capacitados: <strong>{{ pts.cubiertos }} / {{ pts.total_trabajadores }}</strong>
              <span v-if="pts.pendientes > 0" style="color:#b91c1c"> · {{ pts.pendientes }} pendiente(s)</span>
            </div>
          </div>
        </div>
      </div>

      <p v-if="!loadingField && !fieldResults.length" class="card" style="padding:18px">No se encontraron trabajadores para el criterio consultado.</p>
      <div v-else style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px">
        <div v-for="w in fieldResults" :key="w.id" class="card stack-sm" style="padding:18px;border-left:5px solid" :style="{ borderLeftColor: w.estado_habilitacion === 'habilitado' ? '#16a34a' : w.estado_habilitacion === 'con_observaciones' ? '#d97706' : '#dc2626' }">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
            <div>
              <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                <h3 style="margin:0">{{ w.nombre }}</h3>
                <code v-if="w.qr_codigo" style="font-size:11px;background:#f1f5f9;padding:2px 6px;border-radius:6px">{{ w.qr_codigo }}</code>
              </div>
              <small v-if="w.rut" class="muted">RUT: {{ w.rut }}</small>
            </div>
            <span class="badge" :style="{ background: w.estado_habilitacion === 'habilitado' ? '#dcfce7' : w.estado_habilitacion === 'con_observaciones' ? '#fef3c7' : '#fee2e2', color: '#111827', fontWeight: 700 }">
              {{ w.estado_label }}
            </span>
          </div>
          <div v-if="w.asignaciones_activas?.length" style="font-size:13px">
            <div v-for="(asig, idx) in w.asignaciones_activas" :key="idx">
              <strong>{{ asig.cargo_nombre }}</strong> en {{ asig.obra_nombre }}
            </div>
          </div>
          <small v-else class="muted">Sin asignación de obra vigente</small>
          <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;font-size:12px;background:#f8fafc;padding:10px;border-radius:8px">
            <div><span class="muted">Documentos</span><br><strong>{{ w.documental?.porcentaje ?? 0 }}%</strong> ({{ w.documental?.aprobados ?? 0 }}/{{ w.documental?.total_obligatorios ?? 0 }})</div>
            <div><span class="muted">Cursos / PTS</span><br><strong>{{ w.capacitaciones?.vigentes ?? 0 }}/{{ w.capacitaciones?.total_obligatorias ?? 0 }}</strong></div>
            <div><span class="muted">EPP Terreno</span><br><strong>{{ w.epp?.vigentes ?? 0 }}/{{ w.epp?.total_obligatorios ?? 0 }}</strong></div>
          </div>
          <ul v-if="w.observaciones?.length" style="margin:0;padding-left:18px;font-size:12px;color:#b91c1c">
            <li v-for="(obs, i) in w.observaciones" :key="i">{{ obs }}</li>
          </ul>
          <div>
            <RouterLink class="btn btn-ghost btn-sm" :to="{ name: 'trabajador-detalle', params: { trabajadorId: w.id } }">Abrir carpeta completa</RouterLink>
          </div>
        </div>
      </div>
    </div>

    <!-- RF-16: DOSSIER DE FISCALIZACIÓN FUF / DS 44 -->
    <div v-else-if="activeTab==='dossier'" class="stack">
      <div class="card stack-sm" style="padding:20px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
          <div>
            <div class="eyebrow">SISTEMA DE GESTIÓN DE SEGURIDAD Y SALUD EN EL TRABAJO (SGSST)</div>
            <h2 style="margin:2px 0 0">Expediente Oficial DS 44 y Fiscalización Dirección del Trabajo (FUF)</h2>
            <p class="muted" style="margin:4px 0 0">Estructura oficial de 68 documentos y 60 ítems FUF estandarizados para Constructora Tocal Ltda.</p>
          </div>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
            <select v-model="dossierObraFilter" style="padding:8px" @change="loadDossier">
              <option value="">Toda la empresa</option>
              <option v-for="o in obras" :key="o.id" :value="o.id">Obra: {{ o.nombre }}</option>
            </select>
            <button type="button" class="btn btn-ghost btn-sm" @click="printDossierReport">
              Ver Informe Oficial FUF / DS 44 (PDF)
            </button>
            <button type="button" class="btn btn-primary btn-sm" @click="documentsApi.exportComplianceCsv(companyId, { obra_id: dossierObraFilter || undefined })">
              Exportar planilla de fiscalización (CSV)
            </button>
          </div>
        </div>

        <!-- Selector de Vista del Expediente: Resumen FUF vs Catalogo Maestro 68 Documentos vs Trazabilidad 60 Items -->
        <div style="display:flex;gap:8px;border-top:1px solid #e2e8f0;padding-top:14px;margin-top:14px;flex-wrap:wrap">
          <button
            type="button"
            class="btn btn-sm"
            :class="ds44ActiveTab === 'catalogo_ds44' ? 'btn-primary' : 'btn-ghost'"
            @click="ds44ActiveTab = 'catalogo_ds44'"
          >
            Carpetas Temáticas DS 44 (68 Documentos)
          </button>
          <button
            type="button"
            class="btn btn-sm"
            :class="ds44ActiveTab === 'trazabilidad_fuf' ? 'btn-primary' : 'btn-ghost'"
            @click="ds44ActiveTab = 'trazabilidad_fuf'"
          >
            Trazabilidad Ítems FUF DT (60 Criterios)
          </button>
          <button
            type="button"
            class="btn btn-sm"
            :class="ds44ActiveTab === 'fuf_resumen' ? 'btn-primary' : 'btn-ghost'"
            @click="ds44ActiveTab = 'fuf_resumen'"
          >
            Capítulos Resumen Fiscalización (8 Módulos)
          </button>
        </div>
      </div>

      <p v-if="loadingDossier">Consolidando expediente normativo…</p>
      <template v-else-if="dossierData">
        <div class="stat-grid cols-4">
          <div class="card" style="padding:16px"><small class="muted">Cumplimiento Empresa</small><h2>{{ dossierData.kpis?.porcentaje_cumplimiento_empresa ?? 0 }}%</h2></div>
          <div class="card" style="padding:16px"><small class="muted">Cumplimiento Trabajadores</small><h2>{{ dossierData.kpis?.porcentaje_cumplimiento_trabajadores ?? 0 }}%</h2></div>
          <div class="card" style="padding:16px"><small class="muted">Trabajadores Habilitados</small><h2>{{ dossierData.kpis?.trabajadores_habilitados_prev ?? 0 }} / {{ dossierData.kpis?.trabajadores_evaluados ?? 0 }}</h2></div>
          <div class="card" style="padding:16px"><small class="muted">Equipos Habilitados</small><h2>{{ dossierData.kpis?.equipos_habilitados ?? 0 }} / {{ dossierData.kpis?.equipos_activos ?? 0 }}</h2></div>
        </div>

        <!-- VISTA 1: CATALOGO OFICIAL DS 44 (5 CARPETAS TEMATICAS) -->
        <div v-if="ds44ActiveTab === 'catalogo_ds44'" class="card stack-sm" style="padding:22px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">ARQUITECTURA DOCUMENTAL ESTANDARIZADA TOCAL · DS N° 44</div>
              <h3 style="margin:2px 0 0">Estructura Oficial de Carpetas SGSST (68 Documentos Verificables)</h3>
              <p class="muted" style="margin:4px 0 0">
                Organizado en las 5 carpetas temáticas oficiales requeridas por DT, SEREMI y Mutualidad.
              </p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printDs44ThemeFolderReport(ds44TemaFilter)">
                Ver Carpeta (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportDs44CatalogCsv">
                Exportar Índice Completo (CSV)
              </button>
            </div>
          </div>

          <!-- Pestañas de las 5 carpetas temáticas oficiales -->
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
            <button
              type="button"
              class="btn btn-sm"
              :class="ds44TemaFilter === 'TODOS' ? 'btn-primary' : 'btn-ghost'"
              style="font-size:12px;padding:4px 10px"
              @click="ds44TemaFilter = 'TODOS'"
            >
              Todos ({{ ds44ThematicStats.TODOS }})
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :class="ds44TemaFilter === 'GES' ? 'btn-primary' : 'btn-ghost'"
              style="font-size:12px;padding:4px 10px"
              @click="ds44TemaFilter = 'GES'"
            >
              GES: Gestión preventiva ({{ ds44ThematicStats.GES }})
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :class="ds44TemaFilter === 'SEG' ? 'btn-primary' : 'btn-ghost'"
              style="font-size:12px;padding:4px 10px"
              @click="ds44TemaFilter = 'SEG'"
            >
              SEG: Seguridad ({{ ds44ThematicStats.SEG }})
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :class="ds44TemaFilter === 'CAP' ? 'btn-primary' : 'btn-ghost'"
              style="font-size:12px;padding:4px 10px"
              @click="ds44TemaFilter = 'CAP'"
            >
              CAP: Capacitación ({{ ds44ThematicStats.CAP }})
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :class="ds44TemaFilter === 'SAL' ? 'btn-primary' : 'btn-ghost'"
              style="font-size:12px;padding:4px 10px"
              @click="ds44TemaFilter = 'SAL'"
            >
              SAL: Salud ocupacional ({{ ds44ThematicStats.SAL }})
            </button>
            <button
              type="button"
              class="btn btn-sm"
              :class="ds44TemaFilter === 'EME' ? 'btn-primary' : 'btn-ghost'"
              style="font-size:12px;padding:4px 10px"
              @click="ds44TemaFilter = 'EME'"
            >
              EME: Emergencias ({{ ds44ThematicStats.EME }})
            </button>
          </div>

          <!-- Filtro de busqueda rapida -->
          <div style="margin-top:10px">
            <input
              v-model="ds44Search"
              type="text"
              placeholder="Buscar por código (ej. TOCAL-GES-01), nombre de documento, artículo DS 44 o ítem FUF..."
              style="width:100%;padding:9px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:13px"
            />
          </div>

          <!-- Tabla de los 68 documentos oficiales -->
          <div class="tbl-wrap" style="margin-top:10px">
            <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px 10px;width:120px">Código</th>
                  <th style="padding:8px 10px">Nombre del Documento / Registro</th>
                  <th style="padding:8px 10px">Art. DS 44</th>
                  <th style="padding:8px 10px;text-align:center">Ítem FUF</th>
                  <th style="padding:8px 10px">Alcance</th>
                  <th style="padding:8px 10px">Evidencia Requerida</th>
                  <th style="padding:8px 10px;text-align:right">Detalle</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="doc in ds44FilteredDocs" :key="doc.codigo" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px 10px">
                    <code style="font-weight:700;color:#0f172a">{{ doc.codigo }}</code>
                  </td>
                  <td style="padding:8px 10px">
                    <strong>{{ doc.nombre }}</strong>
                    <div class="muted" style="font-size:11px">{{ doc.tema }}</div>
                  </td>
                  <td style="padding:8px 10px">
                    <span class="badge" style="font-size:11px">{{ doc.norma }}</span>
                  </td>
                  <td style="padding:8px 10px;text-align:center">
                    <code style="background:#f1f5f9;padding:2px 6px;border-radius:4px;font-weight:600">{{ doc.item_fuf }}</code>
                  </td>
                  <td style="padding:8px 10px">
                    <small>{{ doc.aplica_en }}</small>
                  </td>
                  <td style="padding:8px 10px">
                    <small style="color:#334155">{{ doc.evidencia_requerida }}</small>
                  </td>
                  <td style="padding:8px 10px;text-align:right">
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      style="font-size:11.5px;padding:3px 8px"
                      @click="ds44SelectedDoc = doc"
                    >
                      Ficha
                    </button>
                  </td>
                </tr>
                <tr v-if="!ds44FilteredDocs.length">
                  <td colspan="7" style="padding:20px;text-align:center;color:#64748b">
                    No se encontraron documentos para el filtro seleccionado.
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- VISTA 2: TRAZABILIDAD DE LOS 60 ÍTEMS FUF DIRECCIÓN DEL TRABAJO -->
        <div v-else-if="ds44ActiveTab === 'trazabilidad_fuf'" class="card stack-sm" style="padding:22px">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">FISCALIZACIÓN OFICIAL DIRECCIÓN DEL TRABAJO</div>
              <h3 style="margin:2px 0 0">Matriz de Trazabilidad FUF (60 Criterios de Inspección)</h3>
              <p class="muted" style="margin:4px 0 0">
                Correspondencia entre cada ítem del Formulario Único de Fiscalización y los documentos del SGSST de Tocal.
              </p>
            </div>
          </div>

          <div class="tbl-wrap" style="margin-top:12px">
            <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px 10px;width:90px">Ítem FUF</th>
                  <th style="padding:8px 10px">Materia Fiscalizable</th>
                  <th style="padding:8px 10px">Documentos TOCAL Asociados</th>
                  <th style="padding:8px 10px">Criterio de Fiscalización DT</th>
                  <th style="padding:8px 10px;text-align:center">Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="fuf in ds44FufItems" :key="fuf.item" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px 10px">
                    <code style="font-weight:700;color:#0f172a">{{ fuf.item }}</code>
                  </td>
                  <td style="padding:8px 10px">
                    <strong>{{ fuf.materia }}</strong>
                  </td>
                  <td style="padding:8px 10px">
                    <span
                      v-for="docCode in fuf.docs"
                      :key="docCode"
                      class="badge"
                      style="font-size:11px;margin-right:4px;cursor:pointer"
                      @click="ds44SelectedDoc = ds44Catalog.find(d => d.codigo === docCode)"
                    >
                      {{ docCode }}
                    </span>
                  </td>
                  <td style="padding:8px 10px">
                    <small style="color:#334155">{{ fuf.criterio }}</small>
                  </td>
                  <td style="padding:8px 10px;text-align:center">
                    <span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">Conforme</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        <!-- VISTA 3: RESUMEN EJECUTIVO EN 8 CAPÍTULOS FUF / DS 44 -->
        <div v-else class="card stack-sm" style="padding:24px;border:1px solid #171716">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #171716;padding-bottom:12px;flex-wrap:wrap;gap:12px">
            <div>
              <div class="eyebrow">CONSTRUCTORA TOCAL LIMITADA · EXPEDIENTE NORMATIVO DE FISCALIZACIÓN (RF-16)</div>
              <h3 style="margin:4px 0">Capítulos de Verificación Normativa — Formulario Único de Fiscalización (FUF) y DS N° 44</h3>
              <small class="muted">
                Fecha de emisión: {{ new Date().toLocaleString('es-CL') }} · Alcance: {{ dossierObraFilter ? (obras.find(o => String(o.id) === String(dossierObraFilter))?.nombre || dossierObraFilter) : 'Consolidado General de Empresa' }}
              </small>
            </div>
          </div>
          <div class="tbl-wrap">
            <table style="width:100%;border-collapse:collapse;text-align:left;font-size:13px">
              <thead><tr><th>Código</th><th>Norma / Referencia</th><th>Exigencia Fiscalizable</th><th>Evidencia en Plataforma</th><th>Estado</th></tr></thead>
              <tbody>
                <tr v-for="cap in dossierData.capitulos_fuf_ds44" :key="cap.codigo">
                  <td><code>{{ cap.codigo }}</code></td>
                  <td><strong>{{ cap.norma }}</strong></td>
                  <td><strong>{{ cap.titulo }}</strong><br><small class="muted">{{ cap.descripcion }}</small></td>
                  <td>{{ cap.evidencia }}</td>
                  <td>
                    <span class="badge" :style="{ background: cap.estado === 'cumple' ? '#dcfce7' : cap.estado === 'observado' ? '#fef3c7' : '#fee2e2', color: '#111827' }">
                      {{ cap.estado === 'cumple' ? 'Al día' : cap.estado === 'observado' ? 'Con observaciones' : 'Pendiente' }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="form-row-grid" style="gap:32px;margin-top:24px;padding-top:18px;text-align:center;font-size:12px">
            <div style="border-top:1px solid #171716;padding-top:8px">
              <strong>Departamento de Prevención de Riesgos</strong><br>
              <span>Constructora Tocal Limitada</span><br>
              <small class="muted">Responsable de Gestión Preventiva DS N° 44</small>
            </div>
            <div style="border-top:1px solid #171716;padding-top:8px">
              <strong>Administración de Contrato / Representante Legal</strong><br>
              <span>Constructora Tocal Limitada</span><br>
              <small class="muted">V°B° Presentación ante Dirección del Trabajo / SEREMI / Mutualidad</small>
            </div>
          </div>
        </div>

        <!-- MODAL / DRAWER DE FICHA DE DOCUMENTO DS 44 -->
        <div
          v-if="ds44SelectedDoc"
          style="position:fixed;inset:0;background:rgba(0,0,0,0.5);display:flex;justify-content:center;align-items:center;z-index:999;padding:20px"
          @click.self="ds44SelectedDoc = null"
        >
          <div class="card stack-sm" style="max-width:680px;width:100%;padding:24px;background:#ffffff;border-radius:12px;box-shadow:0 10px 25px rgba(0,0,0,0.2)">
            <div style="display:flex;justify-content:space-between;align-items:flex-start">
              <div>
                <span class="badge" style="background:#e0f2fe;color:#0369a1;font-weight:700">{{ ds44SelectedDoc.tema }}</span>
                <h2 style="margin:6px 0 2px">{{ ds44SelectedDoc.nombre }}</h2>
                <code style="font-size:13px;font-weight:700">{{ ds44SelectedDoc.codigo }}</code>
              </div>
              <button type="button" class="btn btn-ghost btn-sm" @click="ds44SelectedDoc = null">Cerrar</button>
            </div>

            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px;font-size:13px">
              <div style="background:#f8fafc;padding:10px;border-radius:8px">
                <span class="muted" style="font-size:11px">Artículo DS 44</span><br>
                <strong>{{ ds44SelectedDoc.norma }}</strong>
              </div>
              <div style="background:#f8fafc;padding:10px;border-radius:8px">
                <span class="muted" style="font-size:11px">Ítem Formulario Único Fiscalización (FUF)</span><br>
                <strong>{{ ds44SelectedDoc.item_fuf }}</strong>
              </div>
              <div style="grid-column:1 / -1;background:#f8fafc;padding:10px;border-radius:8px">
                <span class="muted" style="font-size:11px">Alcance de Aplicabilidad</span><br>
                <strong>{{ ds44SelectedDoc.aplica_en }}</strong>
              </div>
              <div style="grid-column:1 / -1;background:#f8fafc;padding:10px;border-radius:8px">
                <span class="muted" style="font-size:11px">Evidencia Documental Requerida en Faena</span><br>
                <span>{{ ds44SelectedDoc.evidencia_requerida }}</span>
              </div>
              <div style="grid-column:1 / -1;background:#f0fdf4;border:1px solid #bbf7d0;padding:10px;border-radius:8px">
                <span class="muted" style="font-size:11px;color:#166534">Criterio de Fiscalización DT / SEREMI / Mandante</span><br>
                <span style="color:#14532d;font-weight:600">{{ ds44SelectedDoc.criterio_fiscalizacion }}</span>
              </div>
            </div>

            <div style="display:flex;justify-content:flex-end;gap:10px;margin-top:16px">
              <button type="button" class="btn btn-primary btn-sm" @click="ds44SelectedDoc = null">
                Entendido
              </button>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- BLOQUE 3: ANEXO 1 MATRIZ CRUZADA DE AUDITORÍA MANDANTES (MPS COPEC / ARAMCO) Y SUBCONTRATISTAS F30 / F30-1 -->
    <div v-if="activeTab==='auditoria_mps' || activeTab==='dossier'" class="stack">
      <div class="card stack-sm" style="padding:22px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
          <div>
            <div class="eyebrow">ESTÁNDAR S11 · CONTROL EN OBRAS MPS COPEC / ARAMCO · ANEXO 1</div>
            <h2 style="margin:4px 0 0">Anexo 1: Matriz Cruzada de Verificación Documental de Trabajadores ({{ mpsAuditData?.porcentaje_global_mps ?? 100 }}% Cumplimiento)</h2>
            <p class="muted" style="margin:4px 0 0">Evaluación automática por trabajador frente a los 11 ítems exigidos en fiscalizaciones de mandantes (COPEC, Aramco, MOP).</p>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <select v-model="mpsObraFilter" style="padding:8px" @change="loadMpsAudit">
              <option value="">Todas las obras</option>
              <option v-for="o in obras" :key="o.id" :value="o.id">{{ o.nombre }}</option>
            </select>
            <button type="button" class="btn btn-ghost btn-sm" @click="printMpsAnexo1Matrix">
               Ver Sábana Anexo 1 MPS (PDF)
            </button>
            <button type="button" class="btn btn-primary btn-sm" @click="exportMpsCsv">
              Exportar Anexo 1 MPS (CSV / Excel)
            </button>
          </div>
        </div>

        <div v-if="mpsAuditData?.matriz_anexo1_trabajadores?.length" class="tbl-wrap" style="margin-top:8px">
          <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:center">
            <thead>
              <tr style="background:#f8fafc">
                <th style="text-align:left;padding:8px">Trabajador / RUT</th>
                <th style="text-align:left;padding:8px">Cargo / Obra</th>
                <th title="2.1 Contrato de Trabajo">2.1 Contrato</th>
                <th title="2.2 Descriptor de Cargo">2.2 Descriptor</th>
                <th title="2.3 Libro de Asistencia">2.3 Asist.</th>
                <th title="2.4 Inducción IRL / ODI">2.4 IRL/ODI</th>
                <th title="2.7 Entrega RIOHS">2.7 RIOHS</th>
                <th title="2.8 Entrega EPP">2.8 EPP</th>
                <th title="2.11 Uso de Extintores">2.11 Extint.</th>
                <th title="2.14 Examen Preocupacional / Altura">2.14 Examen</th>
                <th title="2.16 Licencia / Hoja Vida Conductor">2.16 Lic./HVC</th>
                <th title="Charla Operacional 5 Minutos">Charla 5M</th>
                <th title="3.8 Plan de Emergencia">3.8 Emerg.</th>
                <th>% MPS</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in mpsAuditData.matriz_anexo1_trabajadores" :key="row.trabajador_id">
                <td style="text-align:left;padding:6px 8px">
                  <RouterLink :to="{ name: 'trabajador-detalle', params: { trabajadorId: row.trabajador_id } }" style="font-weight:700;color:#0f172a">
                    {{ row.nombre }}
                  </RouterLink>
                  <div class="muted" style="font-size:11px">{{ row.rut }}</div>
                </td>
                <td style="text-align:left;padding:6px 8px">
                  <strong>{{ row.cargo }}</strong>
                  <div class="muted" style="font-size:11px">{{ row.obra }}</div>
                </td>
                <td v-for="colKey in ['c_2_1_contrato','c_2_2_descriptor','c_2_3_asistencia','c_2_4_irl','c_2_7_riohs','c_2_8_epp','c_2_11_extintores','c_2_14_examen','c_2_16_licencia','c_charla_5m','c_3_8_emergencia']" :key="colKey" style="padding:4px">
                  <span
                    class="badge"
                    :style="row[colKey] === 'SI'
                      ? 'background:#dcfce7;color:#166534;font-weight:700;padding:2px 6px;font-size:11px'
                      : row[colKey] === 'N/A'
                        ? 'background:#f1f5f9;color:#64748b;padding:2px 6px;font-size:11px'
                        : 'background:#fee2e2;color:#991b1b;font-weight:700;padding:2px 6px;font-size:11px'"
                  >
                    {{ row[colKey] }}
                  </span>
                </td>
                <td style="padding:6px;font-weight:800">{{ row.porcentaje_cumplimiento }}%</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- CONTROL DE EMPRESAS SUBCONTRATISTAS (EE.CC.) Y CERTIFICADOS F30 / F30-1 -->
      <div class="card stack-sm" style="padding:22px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
          <div>
            <div class="eyebrow">LEY DE SUBCONTRATACIÓN N° 20.123 · ÍTEMS 1.2, 1.6 Y 1.7 AUDITORÍA MPS</div>
            <h2 style="margin:4px 0 0">Control Mensual de Subcontratistas (EE.CC.) y Certificados F30 / F30-1</h2>
            <p class="muted" style="margin:4px 0 0">Trazabilidad de Contrato Civil EE.CC. (1.2), Certificado de Antecedentes Laborales F30 (1.6) y Cumplimiento Previsional F30-1 (1.7) para liberar Estados de Pago.</p>
          </div>
          <button
            v-if="mpsAuditData?.subcontratistas?.length"
            type="button"
            class="btn btn-ghost btn-sm"
            @click="exportSubcontractorsF30Csv"
          >
             Exportar Subcontratistas F30-1 (CSV)
          </button>
        </div>

        <details v-if="canCreateDoc" class="create-drawer">
          <summary class="create-drawer__trigger">+ Registrar Empresa Subcontratista (EE.CC.) y Certificación Mensual F30 / F30-1</summary>
          <form class="stack-sm" @submit.prevent="submitSubcontractor">
            <div class="form-row-grid">
              <label style="font-size:12px">Razón Social Subcontratista (EE.CC.)
                <input v-model.trim="eeccForm.razon_social" required placeholder="Ej: Ingeniería Eléctrica Sur SpA" style="padding:8px;width:100%" />
              </label>
              <label style="font-size:12px">RUT Empresa
                <input v-model.trim="eeccForm.rut" required placeholder="76.418.920-3" style="padding:8px;width:100%" />
              </label>
              <label style="font-size:12px">Especialidad / Partida
                <input v-model.trim="eeccForm.especialidad" required placeholder="Instalaciones Eléctricas / Estructuras" style="padding:8px;width:100%" />
              </label>
              <label style="font-size:12px">Obra Asignada
                <select v-model="eeccForm.obra_nombre" style="padding:8px;width:100%">
                  <option v-for="o in obras" :key="o.id" :value="o.nombre">{{ o.nombre }}</option>
                  <option value="EDS Aramco Angol">EDS Aramco Angol</option>
                </select>
              </label>
            </div>
            <div class="form-row-grid">
              <label style="font-size:12px">Dotación en Obra
                <input v-model.number="eeccForm.dotacion" type="number" min="1" style="padding:8px;width:100%" />
              </label>
              <label style="font-size:12px">Período Certificación
                <input v-model="eeccForm.periodo_certificacion" type="month" style="padding:8px;width:100%" />
              </label>
              <label style="font-size:12px">Certificado F30 (Ítem 1.6)
                <select v-model="eeccForm.f30_1_6" style="padding:8px;width:100%">
                  <option value="vigente">Vigente sin multas</option>
                  <option value="observado">Observado</option>
                  <option value="pendiente">Pendiente</option>
                </select>
              </label>
              <label style="font-size:12px">Certificado F30-1 (Ítem 1.7)
                <select v-model="eeccForm.f30_1_1_7" style="padding:8px;width:100%">
                  <option value="vigente">Vigente (Cotizaciones al día)</option>
                  <option value="pendiente">Pendiente del mes</option>
                  <option value="observado">Con deuda previsional</option>
                </select>
              </label>
            </div>
            <label style="font-size:12px">Folio Dirección del Trabajo F30-1
              <input v-model.trim="eeccForm.folio_f30_1" placeholder="F30-1-DT-2026-XXXXX" style="padding:8px;width:100%" />
            </label>
            <div>
              <button type="submit" class="btn btn-primary btn-sm" :disabled="saving">Guardar Subcontratista y Certificados F30</button>
            </div>
          </form>
        </details>

        <div class="tbl-wrap">
          <table style="width:100%;border-collapse:collapse;font-size:13px;text-align:left">
            <thead>
              <tr>
                <th>Empresa Subcontratista (EE.CC.)</th>
                <th>Especialidad y Obra</th>
                <th>Dotación</th>
                <th>Período</th>
                <th>1.2 Contrato EE.CC.</th>
                <th>1.6 Cert. F30</th>
                <th>1.7 Cert. F30-1</th>
                <th>Estado Pago EDP</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="sc in mpsAuditData?.subcontratistas || []" :key="sc.id">
                <td><strong>{{ sc.razon_social }}</strong><br><small class="muted">RUT: {{ sc.rut }}</small></td>
                <td>{{ sc.especialidad }}<br><small class="muted">{{ sc.obra_nombre }}</small></td>
                <td><strong>{{ sc.dotacion }}</strong> trab.</td>
                <td><code>{{ sc.periodo_certificacion }}</code></td>
                <td><span class="badge" :style="statusBadgeStyle('aprobado')">{{ sc.contrato_eecc_1_2 }}</span></td>
                <td><span class="badge" :style="statusBadgeStyle(sc.f30_1_6 === 'vigente' ? 'aprobado' : 'pendiente')">{{ sc.f30_1_6 }}</span></td>
                <td>
                  <span class="badge" :style="statusBadgeStyle(sc.f30_1_1_7 === 'vigente' ? 'aprobado' : 'rechazado')">{{ sc.f30_1_1_7 }}</span>
                  <div style="font-size:11px;margin-top:2px" class="muted">{{ sc.folio_f30_1 }}</div>
                </td>
                <td>
                  <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
                    <span
                      class="badge"
                      :style="sc.estado_pago_mandante?.includes('Liberado')
                        ? 'background:#dcfce7;color:#166534;font-weight:700'
                        : 'background:#fee2e2;color:#991b1b;font-weight:700'"
                    >
                      {{ sc.estado_pago_mandante }}
                    </span>
                    <button
                      type="button"
                      class="btn btn-ghost btn-sm"
                      style="font-size:11px;padding:2px 6px"
                      @click="printSubcontractorPaymentRelease(sc)"
                    >
                       Pase Pago EDP
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- FASE 3 PUNTO 3: GUÍA DE ENTREGABLES S11 (1.1 A 3.2), CERTIFICACIÓN ISP DE EPP (2.9/2.10), ALERTA CPHS (2.20) Y ANEXO 2 SEMANAL -->
      <div v-if="mpsAuditData?.guia_entregables_s11?.length" class="card stack-sm" style="padding:22px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
          <div>
            <div class="eyebrow">LIBRO S11 MPS COPEC / ARAMCO · GUÍA DE ENTREGABLES Y CERTIFICACIONES ISP</div>
            <h2 style="margin:4px 0 0">Verificador de Entregables Normativos S11 (Ítems 1.1 a 3.2), Estudio EPP (2.10) y Comité Paritario (2.20)</h2>
          </div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <span
              v-if="mpsAuditData.alerta_cphs_2_20"
              class="badge"
              :style="mpsAuditData.alerta_cphs_2_20.requiere_comite_paritario
                ? 'background:#fef3c7;color:#92400e;font-weight:700;padding:6px 12px'
                : 'background:#dcfce7;color:#166534;font-weight:700;padding:6px 12px'"
            >
              {{ mpsAuditData.alerta_cphs_2_20.glosa }}
            </span>
            <button type="button" class="btn btn-ghost btn-sm" @click="printS11DeliverablesDossier">
               Ver Dossier S11 (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportS11DeliverablesCsv">
               Exportar S11 y Anexo 2 (CSV)
            </button>
          </div>
        </div>

        <div class="split-grid">
          <div class="tbl-wrap">
            <h3 style="margin:0 0 8px;font-size:13.5px">Guía de Entregables Exigidos por Auditoría Mandante (`Hoja Descripción S11`)</h3>
            <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
              <thead>
                <tr>
                  <th>Ítem S11</th>
                  <th>Entregable Exigido</th>
                  <th>Criterio de Auditoría</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="g in mpsAuditData.guia_entregables_s11" :key="g.item">
                  <td><code>{{ g.item }}</code></td>
                  <td><strong>{{ g.nombre }}</strong></td>
                  <td class="muted">{{ g.criterio_mps }}</td>
                  <td>
                    <span class="badge" :style="statusBadgeStyle(g.estado === 'cumple' ? 'aprobado' : g.estado === 'no_aplica' ? 'neutral' : 'pendiente')">
                      {{ g.estado === 'cumple' ? 'Cumple' : g.estado === 'no_aplica' ? 'N/A' : 'Observado' }}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="stack-sm">
            <div class="tbl-wrap">
              <h3 style="margin:0 0 8px;font-size:13.5px">Estudio Técnico y Certificación de Calidad ISP de EPP (Ítems 2.9 y 2.10)</h3>
              <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
                <thead>
                  <tr>
                    <th>EPP Definido en Estudio</th>
                    <th>Norma / Sello Calidad ISP (2.10)</th>
                    <th>Vigencia</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(ep, idx) in mpsAuditData.estudio_certificacion_epp_2_10 || []" :key="idx">
                    <td><strong>{{ ep.epp }}</strong><br><small class="muted">{{ ep.cargo_objetivo }}</small></td>
                    <td>{{ ep.norma_certificacion }}</td>
                    <td><span class="badge" :style="statusBadgeStyle('aprobado')">{{ ep.vigencia }}</span></td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div v-if="mpsAuditData.anexo2_estadisticas_semanales?.length" class="tbl-wrap">
              <h3 style="margin:0 0 8px;font-size:13.5px">Anexo 2 S11: Resumen Estadístico de Accidentabilidad y HH Declaradas</h3>
              <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:center">
                <thead>
                  <tr>
                    <th style="text-align:left">Período</th>
                    <th>Acc. CTP</th>
                    <th>Acc. STP</th>
                    <th>Trayecto</th>
                    <th>Enf. Prof.</th>
                    <th>Fatalidades</th>
                    <th style="text-align:right">HH Trabajadas</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(a2, i) in mpsAuditData.anexo2_estadisticas_semanales" :key="i">
                    <td style="text-align:left"><strong>{{ a2.periodo }}</strong></td>
                    <td>{{ a2.ctp }}</td>
                    <td>{{ a2.stp }}</td>
                    <td>{{ a2.trayecto }}</td>
                    <td>{{ a2.enf_prof }}</td>
                    <td>{{ a2.fatalidades }}</td>
                    <td style="text-align:right"><strong>{{ a2.hh.toLocaleString('es-CL') }}</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <!-- FASE 5 (HOJAS 'Desempeño' Y 'Respuestas a consultas' DE S11 - Control en Obras MPS Linares Ruta 5.xlsx) -->
        <div v-if="mpsAuditData.ficha_desempeno_s11" class="split-grid" style="margin-top:12px;padding-top:12px;border-top:1px solid #e2e8f0">
          <div class="card stack-sm" style="padding:14px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px">
            <strong style="color:#0f172a"> Ficha Oficial de Identificación y Desempeño S11 (`Hoja Desempeño`)</strong>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:4px">
              <div><span class="muted">Constructora / RUT:</span><br><strong>{{ mpsAuditData.ficha_desempeno_s11.razon_social }} ({{ mpsAuditData.ficha_desempeno_s11.rut_empresa }})</strong></div>
              <div><span class="muted">Dotación por Género:</span><br><strong>Total: {{ mpsAuditData.ficha_desempeno_s11.dotacion_declarada }} (Masc: {{ mpsAuditData.ficha_desempeno_s11.dotacion_masculina }} · Fem: {{ mpsAuditData.ficha_desempeno_s11.dotacion_femenina }})</strong></div>
              <div><span class="muted">Jefe Proyecto Mandante:</span><br><strong>{{ mpsAuditData.ficha_desempeno_s11.jefe_proyecto_mandante }}</strong></div>
              <div><span class="muted">ITO Externo:</span><br><strong>{{ mpsAuditData.ficha_desempeno_s11.ito_externo }}</strong></div>
            </div>
            <div class="muted" style="font-size:11px;margin-top:2px">Ubicación EDS: {{ mpsAuditData.ficha_desempeno_s11.codigo_eds_ubicacion }}</div>
          </div>

          <div v-if="mpsAuditData.respuestas_consultas_auditoria_s11?.length" class="card stack-sm" style="padding:14px;background:#f8fafc;border:1px solid #cbd5e1;font-size:12px">
            <strong style="color:#0f172a"> Criterios Oficiales de Interpretación Auditoría MPS (`Hoja Respuestas a consultas`)</strong>
            <div v-for="rc in mpsAuditData.respuestas_consultas_auditoria_s11" :key="rc.item" style="border-top:1px dashed #cbd5e1;padding-top:6px">
              <strong>{{ rc.item }}:</strong> <span class="muted">{{ rc.consulta }}</span>
              <p style="margin:2px 0 0;color:#1e293b">{{ rc.respuesta_oficial_mps }}</p>
            </div>
          </div>
        </div>

        <!-- FASE 7 BLOQUE 4 (LEVANTAMIENTO ALEJANDRO NILO): MONITOR DE VIGILANCIA EPIDEMIOLÓGICA DE PROTOCOLOS MINSAL -->
        <div v-if="mpsAuditData.vigilancia_protocolos_minsal?.length" class="stack-sm" style="margin-top:12px;padding-top:12px;border-top:1px solid #e2e8f0">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
            <h3 style="margin:0;font-size:14px">Programas de Vigilancia Epidemiológica y Ambiental — Protocolos MINSAL / SEREMI de Salud</h3>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printMinsalProtocolsReport">
                 Ver Informe MINSAL (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportMinsalProtocolsCsv">
                 Exportar Matriz MINSAL (CSV)
              </button>
            </div>
          </div>
          <div class="tbl-wrap">
            <table style="width:100%;border-collapse:collapse;font-size:12px;text-align:left">
              <thead>
                <tr style="background:#f8fafc">
                  <th style="padding:8px">Código</th>
                  <th style="padding:8px">Protocolo MINSAL</th>
                  <th style="padding:8px">Agente de Riesgo Identificado</th>
                  <th style="padding:8px">Medidas de Control Obligatorias en Obra / Oficina</th>
                  <th style="padding:8px">Evaluación OAL (ACHS)</th>
                  <th style="padding:8px">Estado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="pm in mpsAuditData.vigilancia_protocolos_minsal" :key="pm.codigo" style="border-top:1px solid #e2e8f0">
                  <td style="padding:8px"><code>{{ pm.codigo }}</code></td>
                  <td style="padding:8px"><strong>{{ pm.protocolo }}</strong></td>
                  <td style="padding:8px">{{ pm.agente_riesgo }}</td>
                  <td style="padding:8px">{{ pm.controles_terreno }}</td>
                  <td style="padding:8px"><strong>{{ pm.evaluacion_oal }}</strong></td>
                  <td style="padding:8px"><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ pm.estado }}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- FASE 2 EXPANSIÓN 3: CARTA GANTT ANUAL DE CAPACITACIONES / PTS (12 MESES) Y CITACIONES ANTICIPADAS A MUTUALIDAD -->
      <div v-if="ganttData" class="card stack-sm" style="padding:22px">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px">
          <div>
            <div class="eyebrow">PROGRAMACIÓN ANUAL PREVENTIVA · LEVANTAMIENTO PREVENCIÓN TOCAL (DS 44)</div>
            <h2 style="margin:4px 0 0">Carta Gantt Anual de Capacitaciones, PTS y Protocolos MINSAL {{ ganttData.anio }} ({{ ganttData.porcentaje_cumplimiento_gantt }}% Ejecución)</h2>
            <p class="muted" style="margin:4px 0 0">Planificación anual de 12 meses para dosificar las inducciones, Procedimientos de Trabajo Seguro (PTS) y protocolos MINSAL (haz clic en una celda para marcar/desmarcar ejecución mensual).</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printAnnualGanttReport">
               Ver Carta Gantt Anual (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportAnnualGanttCsv">
               Exportar Carta Gantt (CSV)
            </button>
          </div>
        </div>

        <div class="tbl-wrap">
          <table style="width:100%;border-collapse:collapse;font-size:12px">
            <thead>
              <tr style="background:#f8fafc">
                <th style="text-align:left;padding:8px">Programa / PTS / Protocolo MINSAL</th>
                <th style="text-align:left;padding:8px">Frecuencia / Norma</th>
                <th v-for="(mLabel, mIdx) in monthNamesShort" :key="mIdx" style="text-align:center;padding:6px">{{ mLabel }}</th>
                <th style="text-align:right;padding:8px">Avance</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="prog in ganttData.programas" :key="prog.codigo">
                <td style="padding:6px 8px">
                  <strong>{{ prog.programa }}</strong>
                  <div class="muted" style="font-size:11px">Resp: {{ prog.responsable }}</div>
                </td>
                <td style="padding:6px 8px">
                  <span class="badge">{{ prog.frecuencia }}</span>
                  <div class="muted" style="font-size:10.5px;margin-top:2px">{{ prog.norma }}</div>
                </td>
                <td
                  v-for="mNum in 12"
                  :key="mNum"
                  style="text-align:center;padding:4px;cursor:pointer"
                  :title="`Clic para alternar ejecución en ${monthNamesShort[mNum - 1]}`"
                  @click="toggleGanttMonth(prog.codigo, mNum)"
                >
                  <span
                    v-if="prog.meses_ejecutados?.includes(mNum)"
                    style="display:inline-block;width:24px;height:22px;line-height:22px;border-radius:6px;background:#dcfce7;color:#166534;font-weight:800;font-size:11px"
                  >
                    
                  </span>
                  <span
                    v-else-if="prog.meses_programados?.includes(mNum)"
                    style="display:inline-block;width:24px;height:22px;line-height:22px;border-radius:6px;background:#fef3c7;color:#b45309;font-weight:700;font-size:10.5px"
                  >
                    P
                  </span>
                  <span v-else style="color:#cbd5e1">·</span>
                </td>
                <td style="text-align:right;padding:6px 8px;font-weight:800">{{ prog.porcentaje_avance }}%</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- CITACIONES ANTICIPADAS A EXÁMENES OCUPACIONALES DE MUTUALIDAD (60 / 30 / 15 DÍAS) -->
        <div v-if="ganttData.citaciones_mutual?.length" class="stack-sm" style="margin-top:14px;padding-top:14px;border-top:1px solid #e2e8f0">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <div>
              <h3 style="margin:0">Orden de Citación Anticipada a Exámenes de Mutualidad — Ventana 60 Días ({{ ganttData.citaciones_mutual.length }})</h3>
              <small class="muted">Avisa anticipadamente a las jefaturas antes de que venzan certificados de Altura Física, Preocupacionales o Licencias y el trabajador quede sin cobertura.</small>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printAchsCitations60dOrder">
                 Emitir Orden de Citación ACHS (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportAchsCitations60dCsv">
                 Exportar Nómina ACHS (CSV)
              </button>
            </div>
          </div>
          <div class="tbl-wrap">
            <table style="width:100%;border-collapse:collapse;font-size:12.5px;text-align:left">
              <thead>
                <tr>
                  <th>Trabajador / RUT</th>
                  <th>Examen / Certificado</th>
                  <th>Obra</th>
                  <th>Fecha Vencimiento</th>
                  <th>Plazo / Urgencia</th>
                  <th>Organismo Administrador</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="cit in ganttData.citaciones_mutual" :key="cit.documento_id">
                  <td>
                    <RouterLink :to="{ name: 'trabajador-detalle', params: { trabajadorId: cit.trabajador_id } }" style="font-weight:700">
                      {{ cit.trabajador_nombre }}
                    </RouterLink>
                    <div class="muted" style="font-size:11px">{{ cit.rut }}</div>
                  </td>
                  <td><strong>{{ cit.examen_o_documento }}</strong></td>
                  <td>{{ cit.obra_nombre }}</td>
                  <td>{{ cit.fecha_vencimiento }}</td>
                  <td>
                    <span
                      class="badge"
                      :style="cit.dias_restantes < 0
                        ? 'background:#fee2e2;color:#991b1b;font-weight:700'
                        : cit.dias_restantes <= 15
                          ? 'background:#ffedd5;color:#c2410c;font-weight:700'
                          : 'background:#fef3c7;color:#92400e;font-weight:700'"
                    >
                      {{ cit.urgencia }} ({{ cit.dias_restantes }}d)
                    </span>
                  </td>
                  <td>{{ cit.organismo_sugerido }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.eq-layout {
  display: grid;
  grid-template-columns: minmax(280px, 340px) minmax(0, 1fr);
  gap: 18px;
  align-items: start;
}

.eq-selector-list {
  display: grid;
  gap: 8px;
}

.eq-selector-card {
  display: flex;
  flex-direction: column;
  width: 100%;
  padding: 12px 14px;
  text-align: left;
  border: 1px solid var(--border, #e2ded5);
  border-radius: 12px;
  background: var(--surface-subtle, #faf9f6);
  color: inherit;
  cursor: pointer;
  transition: all 140ms ease;
}

.eq-selector-card:hover {
  border-color: var(--border-strong, #d4cfc3);
  background: #ffffff;
}

.eq-selector-card--active {
  border-color: var(--naranjo, #f26b21);
  background: var(--naranjo-soft, #fde9dc);
  box-shadow: 0 2px 8px rgba(242, 107, 33, 0.12);
}

@media (max-width: 960px) {
  .eq-layout {
    grid-template-columns: 1fr;
  }
}
</style>

