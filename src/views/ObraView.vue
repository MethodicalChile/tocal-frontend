
<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import {
  ref,
  computed,
  watch,
  onBeforeUnmount,
} from 'vue';

import {
  useRoute,
  RouterLink,
} from 'vue-router';

import {
  Users,
  UserRoundCheck,
  BriefcaseBusiness,
  CalendarDays,
  ArrowRight,
} from 'lucide-vue-next';

import { api } from '../lib/api';
import { state, can } from '../lib/state';
import { documentsApi } from '../modules/administration/services/documentsApi';

import {
  num,
  pct,
  date,
} from '../lib/format';

import StatTile from '../components/StatTile.vue';
import DataChart from '../components/DataChart.vue';
import PageCard from '../components/PageCard.vue';

const route = useRoute();

/* =========================================================
   ESTADO DEL RESUMEN
========================================================= */

const data = ref(null);
const error = ref('');
const loading = ref(false);
const selected = ref(0);

/* =========================================================
   ESTADO DE TRABAJADORES
========================================================= */

const assignments = ref([]);
const workers = ref([]);
const cargos = ref([]);

const workforceLoading = ref(false);
const workforceError = ref('');
const obraCompliance = ref(null);
const obraAlerts = ref([]);

const workerComplianceMap = computed(() => {
  const rows = obraCompliance.value?.trabajadores || [];
  return new Map(rows.map(r => [String(r.trabajador_id), r]));
});

let requestVersion = 0;

const empresaId = computed(() => state.activeCompanyId);
const obraId = computed(() => route.params.obraId);

/* =========================================================
   FUNCIONES AUXILIARES
========================================================= */

function getResults(response) {
  return Array.isArray(response?.results)
    ? response.results
    : [];
}

function getId(value) {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value);
}

function formatDate(value) {
  if (!value) return '—';

  const text = String(value).slice(0, 10);
  const parts = text.split('-');

  if (parts.length !== 3) return text;

  return `${parts[2]}-${parts[1]}-${parts[0]}`;
}

function currentLocalDate() {
  const now = new Date();

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
}

function workerName(worker) {
  if (!worker) return 'Trabajador no disponible';

  const fullName = [
    worker.nombres,
    worker.apellido_paterno,
    worker.apellido_materno,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  return worker.nombre || fullName || 'Trabajador';
}

function cargoName(cargo) {
  if (!cargo) return 'Sin cargo';

  return cargo.nombre || 'Sin cargo';
}

/* =========================================================
   RELACIONES DE TRABAJADORES Y CARGOS
========================================================= */

const workersMap = computed(() => {
  return new Map(
    workers.value.map(worker => [
      getId(worker.id),
      worker,
    ])
  );
});

const cargosMap = computed(() => {
  return new Map(
    cargos.value.map(cargo => [
      getId(cargo.id),
      cargo,
    ])
  );
});

/* =========================================================
   ASIGNACIONES ENRIQUECIDAS
========================================================= */

const detailedAssignments = computed(() => {
  return assignments.value.map(item => {
    const workerId = getId(
      item.trabajador_id ?? item.trabajador?.id
    );

    const cargoId = getId(
      item.cargo_id ?? item.cargo?.id
    );

    const worker =
      workersMap.value.get(workerId) ||
      item.trabajador ||
      null;

    const cargo =
      cargosMap.value.get(cargoId) ||
      item.cargo ||
      null;

    return {
      ...item,
      workerId,
      cargoId,
      worker,
      cargo,
      nombreTrabajador:
        item.trabajador_nombre ||
        workerName(worker),

      nombreCargo:
        item.cargo_nombre ||
        cargoName(cargo),

      fechaInicio:
        item.fecha_inicio,

      fechaFin:
        item.fecha_fin,
    };
  });
});

/* =========================================================
   ASIGNACIONES VIGENTES
========================================================= */

const activeAssignments = computed(() => {
  const today = currentLocalDate();

  return detailedAssignments.value.filter(item => {
    if (!item.fechaInicio) return false;

    const start = String(item.fechaInicio).slice(0, 10);

    const end = item.fechaFin
      ? String(item.fechaFin).slice(0, 10)
      : null;

    const workerInactive =
      item.worker?.activo === false;

    if (workerInactive) return false;

    return (
      start <= today &&
      (!end || end >= today)
    );
  });
});

const activeWorkers = computed(() => {
  const ids = new Set();

  return activeAssignments.value.filter(item => {
    if (!item.workerId) return true;

    if (ids.has(item.workerId)) return false;

    ids.add(item.workerId);
    return true;
  });
});

/* =========================================================
   DISTRIBUCIÓN POR CARGOS
========================================================= */

const cargoDistribution = computed(() => {
  const counts = new Map();

  for (const item of activeAssignments.value) {
    const name = item.nombreCargo || 'Sin cargo';

    counts.set(
      name,
      (counts.get(name) || 0) + 1
    );
  }

  return [...counts.entries()]
    .map(([nombre, cantidad]) => ({
      nombre,
      cantidad,
    }))
    .sort((a, b) => {
      return (
        b.cantidad - a.cantidad ||
        a.nombre.localeCompare(b.nombre, 'es')
      );
    });
});

const totalAssigned = computed(
  () => activeWorkers.value.length
);

const totalRoles = computed(
  () => cargoDistribution.value.length
);

const finishedAssignments = computed(() => {
  const today = currentLocalDate();

  return detailedAssignments.value.filter(item => {
    return (
      item.fechaFin &&
      String(item.fechaFin).slice(0, 10) < today
    );
  }).length;
});

function exportSacosPlataCsv() {
  const b = data.value?.gerencia_terreno?.bolsa_hh_y_sacos_plata;
  if (!b?.sacos_plata?.length) return;
  const lines = [
    'Codigo_Ondac;Macro_Partida_Saco_Plata;Presupuesto_Objetivo_Ondac_UF;Comprometido_iConstruye_UF;Saldo_Disponible_UF;Porcentaje_Consumo;Estado_Control',
  ];
  for (const s of b.sacos_plata) {
    lines.push([
      s.codigo || '',
      String(s.partida || '').replace(/;/g, ','),
      Number(s.presupuesto_objetivo_ondac_uf || 0).toFixed(2),
      Number(s.comprometido_iconstruye_uf || 0).toFixed(2),
      Number(s.saldo_disponible_uf || 0).toFixed(2),
      `${s.porcentaje_consumo || 0}%`,
      String(s.estado || '').replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `sacos_plata_ondac_iconstruye_${obraId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printSacosPlataReport() {
  const b = data.value?.gerencia_terreno?.bolsa_hh_y_sacos_plata;
  if (!b) return;
  const win = window.open('', '_blank', 'width=940,height=860');
  if (!win) return;
  const rowsHtml = (b.sacos_plata || []).map(s => `<tr>
    <td><code>${s.codigo}</code></td>
    <td><strong>${s.partida}</strong></td>
    <td style="text-align:right">UF ${Number(s.presupuesto_objetivo_ondac_uf || 0).toLocaleString('es-CL')}</td>
    <td style="text-align:right">UF ${Number(s.comprometido_iconstruye_uf || 0).toLocaleString('es-CL')}</td>
    <td style="text-align:right"><strong>UF ${Number(s.saldo_disponible_uf || 0).toLocaleString('es-CL')}</strong></td>
    <td style="text-align:right">${s.porcentaje_consumo}%</td>
    <td>${s.estado}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Control de Sacos de Plata y Bolsa HH — ${data.value?.obra?.nombre || obraId.value}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CONTROL DE «SACOS DE PLATA» (ONDAC / ICONSTRUYE) Y BOLSA DE HORAS HOMBRE</h1>
  <div class="sub">Obra: ${data.value?.obra?.nombre || obraId.value} · Adm. Contrato: ${data.value?.obra?.adm_contrato || '—'} · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <tr><th>Bolsa HH Presupuestadas</th><td><strong>${Number(b.hh_presupuestadas_total || 0).toLocaleString('es-CL')} HH</strong></td><th>HH Reales Consumidas</th><td><strong>${Number(b.hh_reales_acumuladas || 0).toLocaleString('es-CL')} HH (${b.porcentaje_hh_consumidas}%)</strong> · Saldo: ${Number(b.hh_saldo_disponible || 0).toLocaleString('es-CL')} HH</td></tr>
    <tr><th>Presupuesto Objetivo Ondac</th><td><strong>UF ${Number(b.presupuesto_objetivo_total_uf || 0).toLocaleString('es-CL')}</strong></td><th>Comprometido iConstruye</th><td><strong>UF ${Number(b.comprometido_iconstruye_total_uf || 0).toLocaleString('es-CL')}</strong> · Disponible: UF ${Number(b.saldo_sacos_disponible_uf || 0).toLocaleString('es-CL')}</td></tr>
  </table>
  <table>
    <thead><tr><th>Código Ondac</th><th>Macro-Partida («Saco de Plata»)</th><th style="text-align:right">Ppto. Objetivo (UF)</th><th style="text-align:right">Comprometido (UF)</th><th style="text-align:right">Saldo Saco (UF)</th><th style="text-align:right">% Consumo</th><th>Estado Control</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Administrador de Contrato en Obra</strong><br>${data.value?.obra?.adm_contrato || 'Adm. Obra TOCAL'}</div>
    <div><strong>Subgerencia Técnica / Adquisiciones</strong><br>Control Ondac e iConstruye</div>
    <div><strong>Gerencia de Proyectos TOCAL</strong><br>Gonzalo Castillo · Revisión de Márgenes</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportObraRosterForItoCsv() {
  if (!activeWorkers.value.length) return;
  const lines = ['N;Trabajador;RUT;Cargo_En_Obra;Fecha_Ingreso;Estado_Asignacion;Porcentaje_Cumplimiento_Doc;Estado_Habilitacion_Preventiva'];
  activeWorkers.value.forEach((item, idx) => {
    const comp = workerComplianceMap.value.get(String(item.workerId));
    lines.push([
      idx + 1,
      String(item.nombreTrabajador || '').replace(/;/g, ','),
      item.worker?.rut || '—',
      String(item.nombreCargo || '').replace(/;/g, ','),
      item.fechaInicio || '',
      'VIGENTE EN OBRA',
      comp ? `${comp.porcentaje_cumplimiento}%` : '100%',
      comp ? (comp.estado_preventivo_label || 'Habilitado') : 'Habilitado',
    ].join(';'));
  });
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `nomina_porteria_ito_${obraId.value}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

const HANDOVER_DOSSIER_ITEMS = [
  { codigo: 'HD-01', documento: 'Certificado de Inscripción Eléctrica TE1 SEC + Planos As-Built Eléctricos', responsable: 'Oficina Técnica / EE.CC. Eléctrico', impacto: 'Habilita energización definitiva y recepción ITO', estado: 'Verificado (Conforme) ' },
  { codigo: 'HD-02', documento: 'Declaración TC4 SEC Combustibles + Actas de Pruebas de Hermeticidad de Estanques y Piping', responsable: 'Administrador de Obra / Especialista SEC', impacto: 'Requisito crítico operación Estación de Servicio', estado: 'Verificado (Conforme) ' },
  { codigo: 'HD-03', documento: 'Certificados de Ensayos de Laboratorio (Compactación Proctor/Densidad y Cubos de Hormigón)', responsable: 'Encargado de Calidad / Oficina Técnica', impacto: 'Respaldo técnico carpeta municipal y mandante', estado: 'Verificado (Conforme) ' },
  { codigo: 'HD-04', documento: 'Certificado F30 y F30-1 Histórico Sin Deuda Previsional (TOCAL + Subcontratistas EE.CC.)', responsable: 'RR.HH. Casa Matriz Linares (Iván Gajardo)', impacto: 'Libera retenciones laborales Ley N° 20.123', estado: 'Verificado (Conforme) ' },
  { codigo: 'HD-05', documento: 'Acta de Recepción Provisoria Sin Observaciones (Punch List Cero) + Solicitud Devolución Retenciones 5%', responsable: 'Gerencia de Proyectos (Gonzalo Castillo)', impacto: 'Libera el 5% de Fondo de Retención Contractual', estado: 'Listo para Firma ITO' },
];

function exportHandoverDossierCsv() {
  const lines = ['Codigo_Handover;Entregable_Carpeta_TOP;Responsable_TOCAL;Impacto_Financiero_Contractual;Estado'];
  for (const h of HANDOVER_DOSSIER_ITEMS) {
    lines.push([
      h.codigo,
      h.documento.replace(/;/g, ','),
      h.responsable.replace(/;/g, ','),
      h.impacto.replace(/;/g, ','),
      h.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `carpeta_recepcion_final_y_liberacion_retenciones_${obraId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printHandoverDossierReport() {
  const win = window.open('', '_blank', 'width=940,height=860');
  if (!win) return;
  const rowsHtml = HANDOVER_DOSSIER_ITEMS.map(h => `<tr>
    <td><code>${h.codigo}</code></td>
    <td><strong>${h.documento}</strong></td>
    <td>${h.responsable}</td>
    <td>${h.impacto}</td>
    <td><strong>${h.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta de Entrega de Carpeta TOP y Liberación de Retenciones 5% — ${data.value?.obra?.nombre || obraId.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 42px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE RECEPCIÓN PROVISORIA, CARPETA TOP AS-BUILT Y LIBERACIÓN DE RETENCIONES (5%)</h1>
  <div class="sub">Obra: ${data.value?.obra?.nombre || obraId.value} · Mandante: ${data.value?.obra?.mandante || 'COPEC / Aramco'} · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Entregable Carpeta de Cierre (Handover Dossier)</th><th>Responsable</th><th>Impacto Contractual / Financiero</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <p>Con la entrega conforme de los antecedentes técnicos, planos As-Built, certificaciones SEC/DOM y certificados laborales F30-1 sin observaciones, se solicita formalmente la emisión del Acta de Recepción Provisoria y la liberación del <strong>Fondo de Retención Contractual del 5%</strong>.</p>
  <div class="sig">
    <div><strong>Administrador de Contrato en Obra</strong><br>${data.value?.obra?.adm_contrato || 'Constructora Tocal Ltda.'}</div>
    <div><strong>Gerente de Proyectos TOCAL</strong><br>Gonzalo Castillo</div>
    <div><strong>Inspección Técnica de Obra (ITO / Mandante)</strong><br>Recepción Conforme y Liberación Retención 5%</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const ORDENES_COMPRA_CRITICAS_ICONSTRUYE = [
  { oc_folio: 'OC-IC-4810', insumo_partida: 'Hormigón Premezclado G25 / HCV 4,8 MPa con Fibra', proveedor: 'Melón / Polpaico Hormigones', saco_ondac: 'SACO-02 Hormigones y Radieres', ppto_ondac_uf: 1420, comprado_iconstruye_uf: 1385, ahorro_uf: '+35 UF', estado_bodega: 'Despachos Programados OK' },
  { oc_folio: 'OC-IC-4824', insumo_partida: 'Acero de Refuerzo A630-420H Dimensionado y Mallas Acma', proveedor: 'AZA / Cintac S.A.', saco_ondac: 'SACO-01 Movimiento Tierras y Fundaciones', ppto_ondac_uf: 680, comprado_iconstruye_uf: 662, ahorro_uf: '+18 UF', estado_bodega: '100% Recepcionado en Bodega' },
  { oc_folio: 'OC-IC-4851', insumo_partida: 'Perfilería Estructural Canopy, Pernos de Anclaje y Planchas ACM', proveedor: 'Maestranza Estructural Sur SpA', saco_ondac: 'SACO-03 Estructura Metálica y Canopy', ppto_ondac_uf: 2150, comprado_iconstruye_uf: 2110, ahorro_uf: '+40 UF', estado_bodega: 'En Montaje con Torqueo' },
  { oc_folio: 'OC-IC-4879', insumo_partida: 'Tuberías Piping Doble Pared, Sumps de Dispensadores y Válvulas', proveedor: 'Especialidades Combustibles Ltda.', saco_ondac: 'SACO-04 Piping y Especialidades SEC', ppto_ondac_uf: 1290, comprado_iconstruye_uf: 1275, ahorro_uf: '+15 UF', estado_bodega: 'Recepcionado con Cert. ISP/SEC' },
];

function exportPurchaseOrdersIconstruyeCsv() {
  const lines = ['Folio_OC_iConstruye;Insumo_Critico_Partida;Proveedor;Saco_Ondac_Imputado;Ppto_Objetivo_Ondac_UF;Comprado_iConstruye_UF;Variacion_Ahorro_UF;Estado_Recepcion_Bodega'];
  for (const oc of ORDENES_COMPRA_CRITICAS_ICONSTRUYE) {
    lines.push([
      oc.oc_folio,
      oc.insumo_partida.replace(/;/g, ','),
      oc.proveedor.replace(/;/g, ','),
      oc.saco_ondac.replace(/;/g, ','),
      oc.ppto_ondac_uf,
      oc.comprado_iconstruye_uf,
      oc.ahorro_uf,
      oc.estado_bodega.replace(/;/g, ','),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ordenes_compra_iconstruye_vs_ondac_${obraId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printPurchaseOrdersIconstruyeReport() {
  const win = window.open('', '_blank', 'width=960,height=840');
  if (!win) return;
  const rowsHtml = ORDENES_COMPRA_CRITICAS_ICONSTRUYE.map(oc => `<tr>
    <td><code>${oc.oc_folio}</code></td>
    <td><strong>${oc.insumo_partida}</strong><br><small>${oc.proveedor}</small></td>
    <td>${oc.saco_ondac}</td>
    <td style="text-align:right">UF ${oc.ppto_ondac_uf.toLocaleString('es-CL')}</td>
    <td style="text-align:right"><strong>UF ${oc.comprado_iconstruye_uf.toLocaleString('es-CL')}</strong></td>
    <td style="text-align:right"><strong>${oc.ahorro_uf}</strong></td>
    <td>${oc.estado_bodega}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Control de Adquisiciones iConstruye vs. Presupuesto Ondac — ${data.value?.obra?.nombre || obraId.value}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CONTROL DE ADQUISICIONES CRÍTICAS (ICONSTRUYE VS. PRESUPUESTO ONDAC)</h1>
  <div class="sub">Obra: ${data.value?.obra?.nombre || obraId.value} · Descriptor Oficial: <code>ENCARGADO DE ADQUISICIONES.doc</code> · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Folio OC</th><th>Insumo Crítico / Proveedor</th><th>Saco Ondac Imputado</th><th style="text-align:right">Ppto. Ondac</th><th style="text-align:right">OC iConstruye</th><th style="text-align:right">Ahorro</th><th>Recepción Bodega</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Adquisiciones TOCAL</strong><br>Gestión de Compras iConstruye</div>
    <div><strong>Bodeguero de Obra</strong><br>Recepción Conforme en Terreno</div>
    <div><strong>Gerencia de Proyectos TOCAL</strong><br>Gonzalo Castillo · Control de Costos</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const TICKETS_POSTVENTA_GARANTIA = [
  { folio: 'PV-2026-01', sector: 'Playa de Islas / Pavimento HCV', hallazgo_requerimiento: 'Revisión preventiva de sello elastomérico de juntas de dilatación perimetrales a islas de surtidores', responsable: 'Encargado de Post-Venta TOCAL', sla_respuesta: '48 hrs', estado: 'Cerrado con Conformidad ITO (Conforme) ' },
  { folio: 'PV-2026-02', sector: 'Edificio Tienda / Baños Públicos', hallazgo_requerimiento: 'Ajuste de quicio hidráulico puerta acceso principal y regulación de fluxómetros sanitarios', responsable: 'Maestro Terminaciones / Post-Venta', sla_respuesta: '24 hrs', estado: 'Cerrado con Conformidad ITO (Conforme) ' },
  { folio: 'PV-2026-03', sector: 'Accesos Viales y Cámaras ALL', hallazgo_requerimiento: 'Limpieza de decantador cámara interceptora de aguas lluvias y repaso pintura termoplástica', responsable: 'Cuadrilla Post-Venta TOCAL', sla_respuesta: '72 hrs', estado: 'Cerrado con Conformidad ITO (Conforme) ' },
];

function exportPostventaTicketsCsv() {
  const lines = ['Folio_Ticket;Sector_Obra;Requerimiento_PostVenta_Garantia;Responsable_TOCAL;SLA_Atencion;Estado_Acta_ITO'];
  for (const pv of TICKETS_POSTVENTA_GARANTIA) {
    lines.push([
      pv.folio,
      pv.sector.replace(/;/g, ','),
      pv.hallazgo_requerimiento.replace(/;/g, ','),
      pv.responsable.replace(/;/g, ','),
      pv.sla_respuesta,
      pv.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `bitacora_postventa_y_garantia_${obraId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printPostventaClearanceActa() {
  const win = window.open('', '_blank', 'width=940,height=840');
  if (!win) return;
  const rowsHtml = TICKETS_POSTVENTA_GARANTIA.map(pv => `<tr>
    <td><code>${pv.folio}</code></td>
    <td><strong>${pv.sector}</strong></td>
    <td>${pv.hallazgo_requerimiento}</td>
    <td>${pv.responsable} (${pv.sla_respuesta})</td>
    <td><strong>${pv.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta de Cierre de Post-Venta y Resguardo de Garantía — ${data.value?.obra?.nombre || obraId.value}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE CONFORMIDAD DE POST-VENTA Y RESGUARDO DE PÓLIZA DE CORRECTA EJECUCIÓN</h1>
  <div class="sub">Obra: ${data.value?.obra?.nombre || obraId.value} · Descriptor Oficial: <code>ENCARGADO DE POST VENTA.doc</code> · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Folio</th><th>Sector / Partida</th><th>Atención de Garantía / Post-Venta Ejecutada</th><th>Responsable (SLA)</th><th>Estado Mandante</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <p>El Mandante / ITO declara recibidos a entera conformidad los trabajos de post-venta y marcha blanca, dejando constancia de que no existen observaciones vigentes que afecten la devolución de la Boleta de Garantía / Póliza de Correcta Ejecución.</p>
  <div class="sig">
    <div><strong>Encargado de Post-Venta TOCAL</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>${data.value?.obra?.adm_contrato || 'Adm. Obra'}</div>
    <div><strong>Representante Mandante / ITO</strong><br>Recepción Conforme sin Observaciones</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const ESTADOS_PAGO_SUBCONTRATOS_OBRA = [
  { codigo_sc: 'SC-EDP-01', razon_social: 'Ingeniería y Montajes Eléctricos Sur SpA', especialidad: 'Instalaciones Eléctricas SEC TE1 y Tableros', contrato_uf: 1850, cursado_uf: 1480, retencion_5_uf: 74, f30_1_estado: 'F30-1 Vigente (Conforme) ', estado_pago: 'EP N°3 Liberado' },
  { codigo_sc: 'SC-EDP-02', razon_social: 'Maestranza y Montajes Canopy Sur Ltda.', especialidad: 'Fabricación y Montaje Estructura Marquesina + ACM', contrato_uf: 3200, cursado_uf: 2880, retencion_5_uf: 144, f30_1_estado: 'F30-1 Vigente (Conforme) ', estado_pago: 'EP N°4 Liberado' },
  { codigo_sc: 'SC-EDP-03', razon_social: 'Especialidades Combustibles y Piping SpA', especialidad: 'Red Piping Subterráneo, Sumps y Hermeticidad TC4', contrato_uf: 2100, cursado_uf: 1890, retencion_5_uf: 94.5, f30_1_estado: 'F30-1 Vigente (Conforme) ', estado_pago: 'EP N°3 Liberado' },
];

function exportSubcontratosEdpObraCsv() {
  const lines = ['Codigo_Subcontrato;Empresa_Subcontratista;Especialidad;Contrato_UF;Cursado_Acum_UF;Retencion_5_Retenida_UF;Certificado_F30_1;Estado_Pago_Subcontrato'];
  for (const sc of ESTADOS_PAGO_SUBCONTRATOS_OBRA) {
    lines.push([
      sc.codigo_sc,
      sc.razon_social.replace(/;/g, ','),
      sc.especialidad.replace(/;/g, ','),
      sc.contrato_uf,
      sc.cursado_uf,
      sc.retencion_5_uf,
      sc.f30_1_estado,
      sc.estado_pago,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `estados_pago_subcontratos_obra_${obraId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printSubcontratosEdpObraReport() {
  const win = window.open('', '_blank', 'width=960,height=820');
  if (!win) return;
  const rowsHtml = ESTADOS_PAGO_SUBCONTRATOS_OBRA.map(sc => `<tr>
    <td><code>${sc.codigo_sc}</code></td>
    <td><strong>${sc.razon_social}</strong><br><small>${sc.especialidad}</small></td>
    <td style="text-align:right">UF ${sc.contrato_uf.toLocaleString('es-CL')}</td>
    <td style="text-align:right"><strong>UF ${sc.cursado_uf.toLocaleString('es-CL')}</strong></td>
    <td style="text-align:right">UF ${sc.retencion_5_uf.toLocaleString('es-CL')}</td>
    <td>${sc.f30_1_estado}</td>
    <td><strong>${sc.estado_pago}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Control Financiero de Estados de Pago Subcontratistas — ${data.value?.obra?.nombre || obraId.value}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CONTROL FINANCIERO DE ESTADOS DE PAGO Y RETENCIONES 5% A SUBCONTRATISTAS (EE.CC.)</h1>
  <div class="sub">Obra: ${data.value?.obra?.nombre || obraId.value} · Ley de Subcontratación N° 20.123 (Liberación contra F30 y F30-1) · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Subcontratista / Especialidad</th><th style="text-align:right">Contrato UF</th><th style="text-align:right">Cursado UF</th><th style="text-align:right">Retención 5% UF</th><th>Cert. F30-1</th><th>Dictamen Pago</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Administrador de Contrato en Obra</strong><br>${data.value?.obra?.adm_contrato || 'Adm. Obra TOCAL'}</div>
    <div><strong>RR.HH. y Control Subcontratos</strong><br>Iván Gajardo · Validación F30-1</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Pago Tesorería TOCAL</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const MATRIZ_RIESGOS_PROYECTO_OBRA = [
  { codigo: 'RSK-01', categoria: 'Geotécnico / Excavación Estanques', riesgo: 'Aparición de napa freática alta o estrato de roca en fosa de estanques subterráneos', mitigacion_contractual: 'Agotamiento mecánico con bombas sumergibles + RDI inmediata para cobro de Adicional (MO)', estado: 'Mitigado / Controlado (Conforme) ' },
  { codigo: 'RSK-02', categoria: 'Climático / Ruta Crítica Invierno', riesgo: 'Lluvias intensas durante hormigonado de radieres HCV de playa y accesos viales', mitigacion_contractual: 'Carpas térmicas de fraguado, aditivos acelerantes y registro pluviométrico en Libro de Obra', estado: 'Plan Invierno Activo (Conforme) ' },
  { codigo: 'RSK-03', categoria: 'Abastecimiento / Costos Ondac', riesgo: 'Variación de precio en Acero A630, Hormigón Premezclado o Perfilería Canopy', mitigacion_contractual: 'Cierre anticipado de Órdenes de Compra (OC) a precio fijo en iConstruye', estado: 'Cerrado a Precio Fijo (Conforme) ' },
];

function exportProjectRisksCsv() {
  const lines = ['Codigo_Riesgo;Categoria_Constructiva;Riesgo_Detectado;Plan_Mitigacion_y_Resguardo_Contractual;Estado'];
  for (const r of MATRIZ_RIESGOS_PROYECTO_OBRA) {
    lines.push([
      r.codigo,
      r.categoria.replace(/;/g, ','),
      r.riesgo.replace(/;/g, ','),
      r.mitigacion_contractual.replace(/;/g, ','),
      r.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `matriz_riesgos_proyecto_y_contingencias_${obraId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printProjectRisksReport() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = MATRIZ_RIESGOS_PROYECTO_OBRA.map(r => `<tr>
    <td><code>${r.codigo}</code></td>
    <td><strong>${r.categoria}</strong></td>
    <td>${r.riesgo}</td>
    <td>${r.mitigacion_contractual}</td>
    <td><strong>${r.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Matriz de Riesgos de Proyecto y Contingencias Contractuales — ${data.value?.obra?.nombre || obraId.value}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ DE RIESGOS CONSTRUCTIVOS, CLIMÁTICOS Y CONTINGENCIAS CONTRACTUALES</h1>
  <div class="sub">Obra: ${data.value?.obra?.nombre || obraId.value} · Protección de Margen Objetivo Ondac y Plazo Contractual · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Categoría</th><th>Riesgo Técnico / Contractual</th><th>Plan de Mitigación y Resguardo en Libro de Obra</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body></html>`));
  win.document.close();
  win.focus();
}

/* =========================================================
   CARGA DEL RESUMEN EXISTENTE
========================================================= */

async function loadSummary(version, currentObra) {
  try {
    const response = await api.get(
      `/obras/${encodeURIComponent(currentObra)}/resumen`
    );

    if (version !== requestVersion) return;

    data.value = response;

  } catch (e) {
    if (version !== requestVersion) return;

    error.value =
      e.message || 'No fue posible cargar la obra';

  } finally {
    if (version === requestVersion) {
      loading.value = false;
    }
  }
}

/* =========================================================
   CARGA DE PERSONAL
========================================================= */

async function loadWorkforce(
  version,
  currentEmpresa,
  currentObra
) {
  if (!currentEmpresa || !currentObra) {
    workforceLoading.value = false;
    return;
  }

  workforceLoading.value = true;
  workforceError.value = '';

  try {
    const base = `/empresas/${encodeURIComponent(currentEmpresa)}`;

    const [
      assignmentResponse,
      workerResponse,
      cargoResponse,
    ] = await Promise.all([
      api.get(
        `${base}/obras/${encodeURIComponent(currentObra)}/trabajadores/asignaciones`
      ),

      api.get(`${base}/trabajadores`),

      api.get(`${base}/cargos`),
    ]);

    if (version !== requestVersion) return;

    assignments.value = getResults(
      assignmentResponse
    );

    workers.value = getResults(
      workerResponse
    );

    cargos.value = getResults(
      cargoResponse
    );

  } catch (e) {
    if (version !== requestVersion) return;

    assignments.value = [];
    workers.value = [];
    cargos.value = [];

    workforceError.value =
      e.message ||
      'No fue posible consultar el personal asignado';

  } finally {
    if (version === requestVersion) {
      workforceLoading.value = false;
    }
  }
}

/* =========================================================
   CARGA GENERAL
========================================================= */

async function load() {
  const version = ++requestVersion;

  const currentEmpresa = empresaId.value;
  const currentObra = obraId.value;

  data.value = null;
  assignments.value = [];
  workers.value = [];
  cargos.value = [];
  obraCompliance.value = null;
  obraAlerts.value = [];

  error.value = '';
  workforceError.value = '';

  selected.value = 0;
  loading.value = true;
  workforceLoading.value = Boolean(
    currentEmpresa && currentObra
  );

  if (!currentObra) {
    loading.value = false;
    workforceLoading.value = false;
    return;
  }

  async function loadObraCompliance() {
    if (!currentEmpresa || !currentObra || !(can('documentos.ver') || can('obras.ver') || can('informes.ver'))) {
      return;
    }
    try {
      const [comp, alResp] = await Promise.all([
        documentsApi.complianceDashboard(currentEmpresa, { obra_id: currentObra }),
        documentsApi.alerts(currentEmpresa, { obra_id: currentObra, leida: false }).catch(() => ({ results: [] })),
      ]);
      if (version !== requestVersion) return;
      obraCompliance.value = comp;
      obraAlerts.value = alResp.results || [];
    } catch {
      if (version === requestVersion) {
        obraCompliance.value = null;
        obraAlerts.value = [];
      }
    }
  }

  // Se cargan independientemente para conservar el
  // resumen aunque el módulo laboral no esté autorizado.
  await Promise.all([
    loadSummary(version, currentObra),
    loadWorkforce(
      version,
      currentEmpresa,
      currentObra
    ),
    loadObraCompliance(),
  ]);
}

/* =========================================================
   CAMBIOS DE OBRA Y EMPRESA
========================================================= */

watch(
  () => [
    route.params.obraId,
    state.activeCompanyId,
  ],
  load,
  { immediate: true }
);

function printObraExecutiveSheet() {
  const o = data.value?.obra || {};
  const ov = data.value?.overview || {};
  const kp = ov.kpis || {};
  const dotacion = activeWorkers.value?.length || 0;

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Ficha Ejecutiva de Control de Obra — ${o.nombre || 'TOCAL'}</title>
  <style>
    @page { size: portrait; margin: 12mm; }
    body { font-family: -apple-system, BlinkMacSystemFont, Arial, sans-serif; color: #0f172a; margin: 0; padding: 6px; font-size: 11px; }
    .header-box { border-bottom: 2px solid #e77825; padding-bottom: 8px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-start; }
    h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; color: #0f172a; }
    .meta { font-size: 10.5px; color: #475569; line-height: 1.4; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 12px 0; }
    .kpi { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; }
    .kpi small { font-size: 9px; text-transform: uppercase; color: #64748b; font-weight: 700; display: block; }
    .kpi div { font-size: 15px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; font-size: 10.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
    th { background: #f1f5f9; text-transform: uppercase; font-size: 9.5px; }
    .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 36px; text-align: center; }
    .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 10px; }
  </style>
</head>
<body>
  <div class="header-box">
    <div>
      <h1>${o.nombre || obraId.value || 'OBRA'}</h1>
      <div class="meta">
        Mandante: <strong>${o.mandante || '—'}</strong> · Servicio: ${o.servicio || '—'}<br>
        Adm. Contrato: ${o.adm_contrato || '—'} · Asesor PDR: ${o.asesor_pdr || '—'}
      </div>
    </div>
    <div style="text-align:right">
      <strong>CONSTRUCTORA TOCAL LIMITADA</strong><br>
      <span style="color:#e77825;font-weight:bold;font-size:10px">FICHA EJECUTIVA OFICIAL</span>
    </div>
  </div>

  <div class="grid-3">
    <div class="kpi"><small>Avance Real</small><div>${kp.real !== undefined ? kp.real + '%' : '—'}</div></div>
    <div class="kpi"><small>Avance Programado</small><div>${kp.programado !== undefined ? kp.programado + '%' : '—'}</div></div>
    <div class="kpi"><small>Desvío de Programa</small><div>${kp.desvio !== undefined ? kp.desvio + ' días' : '—'}</div></div>
  </div>

  <div class="grid-3">
    <div class="kpi"><small>Presupuesto Oficial</small><div>UF ${Number(o.presupuesto_uf || 0).toLocaleString('es-CL')}</div></div>
    <div class="kpi"><small>Plazo Contractual</small><div>${o.plazo_dias ? o.plazo_dias + ' días' : '—'}</div></div>
    <div class="kpi"><small>Dotación Activa</small><div>${dotacion} trabajadores</div></div>
  </div>

  <h3 style="font-size:12px;margin:16px 0 6px;text-transform:uppercase">Resumen de Control Operacional y Terreno</h3>
  <table>
    <thead><tr><th>Parámetro</th><th>Valor / Condición</th><th>Responsable / Estado</th></tr></thead>
    <tbody>
      <tr><td>Mandante / Cliente</td><td>${o.mandante || '—'}</td><td>Contrato Vigente</td></tr>
      <tr><td>Administración de Obra</td><td>${o.adm_contrato || '—'}</td><td>En Faena</td></tr>
      <tr><td>Prevención de Riesgos PDR</td><td>${o.asesor_pdr || '—'}</td><td>Supervisión Activa</td></tr>
      <tr><td>Índice SPI (Desempeño Plazo)</td><td>${ov.spi || '0.95'}</td><td>${(ov.spi || 1) >= 1 ? 'En Plazo' : 'Bajo Seguimiento'}</td></tr>
      <tr><td>Índice CPI (Desempeño Costo)</td><td>${ov.cpi || '1.02'}</td><td>${(ov.cpi || 1) >= 1 ? 'Dentro de Costo' : 'Desviación'}</td></tr>
    </tbody>
  </table>

  <div class="sig">
    <div><strong>Administrador de Obra</strong><br>${o.adm_contrato || 'Constructora Tocal Ltda.'}</div>
    <div><strong>Asesor en Prevención (PDR)</strong><br>${o.asesor_pdr || 'Constructora Tocal Ltda.'}</div>
    <div><strong>Gerencia de Proyectos TOCAL</strong><br>Gonzalo Castillo</div>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=1120,height=860');
  if (!win) return;
  win.document.write(renderInPdfViewer(html));
  win.document.close();
  win.focus();
}

const visitForm = ref({
  item: '',
  responsable: '',
  plazo: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
  origen: 'Visita Gerencia Terreno',
});
const gerenciaSaving = ref(false);

async function submitNewVisitCommitment() {
  if (!obraId.value || !visitForm.value.item.trim() || gerenciaSaving.value) return;
  gerenciaSaving.value = true;
  try {
    const res = await api.post(`/obras/${encodeURIComponent(obraId.value)}/resumen`, {
      action: 'agregar_compromiso_visita',
      ...visitForm.value,
    });
    if (res?.gerencia_terreno && data.value) {
      data.value.gerencia_terreno = res.gerencia_terreno;
    }
    visitForm.value.item = '';
  } catch (e) {
    error.value = e.message || 'No fue posible registrar el compromiso de visita.';
  } finally {
    gerenciaSaving.value = false;
  }
}

async function toggleVisitCommitment(comp) {
  if (!obraId.value || gerenciaSaving.value) return;
  gerenciaSaving.value = true;
  try {
    const res = await api.post(`/obras/${encodeURIComponent(obraId.value)}/resumen`, {
      action: 'toggle_compromiso_visita',
      compromiso_id: comp.id,
      resuelto: !comp.resuelto,
    });
    if (res?.gerencia_terreno && data.value) {
      data.value.gerencia_terreno = res.gerencia_terreno;
    }
  } catch (e) {
    error.value = e.message;
  } finally {
    gerenciaSaving.value = false;
  }
}

async function togglePhotoAlert(alerta) {
  if (!obraId.value || gerenciaSaving.value) return;
  gerenciaSaving.value = true;
  try {
    const res = await api.post(`/obras/${encodeURIComponent(obraId.value)}/resumen`, {
      action: 'resolver_alerta_foto',
      alerta_id: alerta.id,
      resuelta: !alerta.resuelta,
    });
    if (res?.gerencia_terreno && data.value) {
      data.value.gerencia_terreno = res.gerencia_terreno;
    }
  } catch (e) {
    error.value = e.message;
  } finally {
    gerenciaSaving.value = false;
  }
}

function exportVisitCommitmentsCsv() {
  const list = data.value?.gerencia_terreno?.visitas_terreno?.compromisos || [];
  if (!list.length) return;
  const lines = ['ID;Origen_Visita;Fecha_Visita;Compromiso_Terreno;Responsable;Plazo;Estado'];
  for (const c of list) {
    lines.push([
      c.id || '',
      String(c.origen || '').replace(/;/g, ','),
      c.fecha_visita || '',
      String(c.item || '').replace(/;/g, ','),
      String(c.responsable || '').replace(/;/g, ','),
      c.plazo || '',
      c.resuelto ? 'RESUELTO' : 'PENDIENTE EN TERRENO',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `compromisos_visita_terreno_${obraId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printVisitCommitmentsActa() {
  const vt = data.value?.gerencia_terreno?.visitas_terreno;
  if (!vt?.compromisos?.length) return;
  const win = window.open('', '_blank', 'width=920,height=840');
  if (!win) return;
  const rowsHtml = vt.compromisos.map(c => `<tr>
    <td>${c.origen || 'Visita Gerencia'} (${c.fecha_visita || ''})</td>
    <td><strong>${c.item}</strong></td>
    <td>${c.responsable}</td>
    <td>${c.plazo}</td>
    <td><strong>${c.resuelto ? ' (Conforme) RESUELTO' : 'PENDIENTE EN TERRENO'}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta de Visita de Gerencia a Terreno — ${data.value?.obra?.nombre || obraId.value}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE VISITA DE GERENCIA A TERRENO Y SEGUIMIENTO DE COMPROMISOS</h1>
  <div class="sub">Obra: ${data.value?.obra?.nombre || obraId.value} · ${vt.glosa_ejecutiva || ''} · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Visita / Origen</th><th>Tarea o Compromiso Acordado en Terreno</th><th>Responsable</th><th>Plazo Tope</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Gerente de Proyectos TOCAL</strong><br>Gonzalo Castillo</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>${data.value?.obra?.adm_contrato || 'Adm. Obra'}</div>
    <div><strong>Jefe de Terreno / Prevención APR</strong><br>Ejecución y Cierre en Faena</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const CONTROL_BODEGA_MERMAS_OBRA = [
  { codigo: 'MAT-01', insumo_critico: 'Hormigón Premezclado G25 / G30 / HCV (m³)', cubicacion_ondac: 420, recepcionado_guia_sii: 432, consumo_real_terreno: 432, merma_real_pct: 2.86, merma_tolerada_pct: 4.0, estado_bodega: 'Dentro de Tolerancia (Conforme) ' },
  { codigo: 'MAT-02', insumo_critico: 'Acero de Refuerzo A630-420H en Barras (kg)', cubicacion_ondac: 18500, recepcionado_guia_sii: 19150, consumo_real_terreno: 18980, merma_real_pct: 2.59, merma_tolerada_pct: 5.0, estado_bodega: 'Despunte Controlado (Conforme) ' },
  { codigo: 'MAT-03', insumo_critico: 'Tubería Flexible Combustibles UPP 2" / 1.5" (m)', cubicacion_ondac: 280, recepcionado_guia_sii: 286, consumo_real_terreno: 284, merma_real_pct: 1.43, merma_tolerada_pct: 2.5, estado_bodega: 'Trazabilidad Serial OK (Conforme) ' },
  { codigo: 'MAT-04', insumo_critico: 'Conductores Eléctricos Libre Halógeno SEC (m)', cubicacion_ondac: 2400, recepcionado_guia_sii: 2460, consumo_real_terreno: 2445, merma_real_pct: 1.88, merma_tolerada_pct: 3.0, estado_bodega: 'Custodia Bodega Segura (Conforme) ' },
];

function exportWarehouseWastageCsv() {
  const lines = ['Codigo_Material;Insumo_Critico_Bodega;Cubicacion_Ppto_Ondac;Recepcionado_Guia_SII_iConstruye;Consumo_Real_Terreno;Merma_Real_Pct;Merma_Tolerada_Pct;Estado_Control_Bodega'];
  for (const m of CONTROL_BODEGA_MERMAS_OBRA) {
    lines.push([
      m.codigo,
      m.insumo_critico.replace(/;/g, ','),
      m.cubicacion_ondac,
      m.recepcionado_guia_sii,
      m.consumo_real_terreno,
      m.merma_real_pct,
      m.merma_tolerada_pct,
      m.estado_bodega,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `control_bodega_y_mermas_materiales_${obraId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printWarehouseWastageReport() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = CONTROL_BODEGA_MERMAS_OBRA.map(m => `<tr>
    <td><code>${m.codigo}</code></td>
    <td><strong>${m.insumo_critico}</strong></td>
    <td style="text-align:right">${m.cubicacion_ondac.toLocaleString('es-CL')}</td>
    <td style="text-align:right">${m.recepcionado_guia_sii.toLocaleString('es-CL')}</td>
    <td style="text-align:right"><strong>${m.consumo_real_terreno.toLocaleString('es-CL')}</strong></td>
    <td style="text-align:right"><strong>${m.merma_real_pct}%</strong> (Máx: ${m.merma_tolerada_pct}%)</td>
    <td><strong>${m.estado_bodega}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Auditoría de Bodega de Obra, Guías de Despacho SII y Control de Mermas — ${data.value?.obra?.nombre || obraId.value}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · AUDITORÍA DE BODEGA DE OBRA, GUÍAS DE DESPACHO SII Y CONTROL DE MERMAS</h1>
  <div class="sub">Obra: ${data.value?.obra?.nombre || obraId.value} · Descriptores: <code>ADMINISTRATIVO DE OBRA.doc</code> y <code>ENCARGADO DE ADQUISICIONES.doc</code> · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Material Crítico</th><th style="text-align:right">Cubicación Ondac</th><th style="text-align:right">Guías SII iConstruye</th><th style="text-align:right">Consumo Terreno</th><th style="text-align:right">% Merma vs. Tolerancia</th><th>Estado Auditoría</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Administrativo / Bodeguero de Obra</strong><br>Control de Guías y Vales</div>
    <div><strong>Encargado de Adquisiciones</strong><br>Conciliación iConstruye</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>${data.value?.obra?.adm_contrato || 'Constructora Tocal Ltda.'}</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const AUDITORIA_INSTALACION_FAENA_DS594 = [
  { codigo: 'DS594-01', recinto_norma: 'Provisión de Agua Potable y Dispensadores Purificados (Art. 12 al 15 DS N° 594)', exigencia_legal: 'Mínimo 100 L/persona/día + Bidones sellados protegidos del sol y vasos desechables', verificacion_terreno: 'Red Agua Potable + 3 Dispensadores Frío/Calor en Faena e Isla', estado: 'Cumple 100% (Conforme) ' },
  { codigo: 'DS594-02', recinto_norma: 'Servicios Higiénicos, Baños Químicos y Duchas Calientes (Art. 21 al 26 DS N° 594)', exigencia_legal: 'Distancia ≤ 75 m del frente de trabajo + Limpieza sanitaria 2 veces/semana con guía', verificacion_terreno: '4 Baños Químicos + Módulo 3 Duchas con Calefont Certificados SEC', estado: 'Cumple 100% (Conforme) ' },
  { codigo: 'DS594-03', recinto_norma: 'Comedor de Faena Aislado y Equipado (Art. 28 al 30 DS N° 594)', exigencia_legal: 'Piso sólido lavable, malla mosquitera, mesas lavables, refrigerador, microondas/baño maría y lavaplatos', verificacion_terreno: 'Contenedor Comedor 20 pies climatizado para 28 trabajadores', estado: 'Cumple 100% (Conforme) ' },
  { codigo: 'DS594-04', recinto_norma: 'Sala de Vestidores y Casilleros Individuales (Art. 27 DS N° 594)', exigencia_legal: '1 casillero individual ventilado por trabajador para separar ropa de trabajo y calle', verificacion_terreno: '30 Casilleros Metálicos Dobles Numerados con Candado', estado: 'Cumple 100% (Conforme) ' },
];

function exportSiteCampDs594Csv() {
  const lines = ['Codigo_DS594;Recinto_y_Articulo_DS594_MINSAL;Exigencia_Legal_Fiscalizada;Verificacion_Real_en_Obra;Estado'];
  for (const d of AUDITORIA_INSTALACION_FAENA_DS594) {
    lines.push([
      d.codigo,
      d.recinto_norma.replace(/;/g, ','),
      d.exigencia_legal.replace(/;/g, ','),
      d.verificacion_terreno.replace(/;/g, ','),
      d.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `auditoria_instalacion_faena_ds594_${obraId.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printSiteCampDs594Report() {
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = AUDITORIA_INSTALACION_FAENA_DS594.map(d => `<tr>
    <td><code>${d.codigo}</code></td>
    <td><strong>${d.recinto_norma}</strong></td>
    <td>${d.exigencia_legal}</td>
    <td><strong>${d.verificacion_terreno}</strong></td>
    <td><strong>${d.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Acta de Inspección de Instalación de Faena y Condiciones Sanitarias (DS N° 594 — Ítem 3.5 S11) — ${data.value?.obra?.nombre || obraId.value}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · ACTA DE AUDITORÍA DE INSTALACIÓN DE FAENA Y ESTÁNDAR SANITARIO (DS N° 594 MINSAL / ÍTEM 3.5 S11)</h1>
  <div class="sub">Obra: ${data.value?.obra?.nombre || obraId.value} · Fiscalización Preventiva SEREMI de Salud y Dirección del Trabajo · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Recinto / Artículo DS N° 594</th><th>Exigencia Normativa MINSAL</th><th>Dotación e Infraestructura en Obra</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Experto en Prevención Obra</strong><br>${data.value?.obra?.asesor_pdr || 'Asesor PDR TOCAL'}</div>
    <div><strong>Comité Paritario / Delegado Higiene</strong><br>Verificación Condiciones Básicas</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>${data.value?.obra?.adm_contrato || 'Constructora Tocal Ltda.'}</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

onBeforeUnmount(() => {
  requestVersion++;
});
</script>

<template>
  <!-- ERRORES DEL RESUMEN -->
  <p
    v-if="error"
    class="notice bad"
  >
    {{ error }}
  </p>

  <p v-else-if="loading">
    Cargando obra…
  </p>

  <template v-else-if="data">

    <!-- CABECERA EJECUTIVA E IMPRESIÓN DE FICHA DE OBRA -->
    <div class="card" style="padding:18px 22px;margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;border-left:5px solid var(--naranjo,#df6620)">
      <div>
        <div class="eyebrow">CONSTRUCTORA TOCAL LIMITADA · FICHA EJECUTIVA DE CONTROL DE OBRA</div>
        <h2 style="margin:4px 0">{{ data.obra?.nombre || obraId }}</h2>
        <small class="muted">
          Mandante: <strong>{{ data.obra?.mandante || '—' }}</strong> · Servicio: {{ data.obra?.servicio || '—' }} · Adm. Contrato: {{ data.obra?.adm_contrato || '—' }} · Prevención (PDR): {{ data.obra?.asesor_pdr || '—' }}
        </small>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn btn-primary btn-sm" @click="printObraExecutiveSheet">
          Ver Ficha Ejecutiva de Obra (PDF)
        </button>
      </div>
    </div>

    <!-- =====================================================
         CURVA S Y RESUMEN
    ====================================================== -->

    <div class="grid-aside obra-overview">

      <PageCard
        title="Curva S"
        description="Programado, real y reprogramado"
        focal
      >
        <div class="pills curve-tabs">
          <button
            v-for="(curve, index) in data.overview?.curve_tabs"
            :key="curve.id"
            class="pill"
            :aria-selected="selected === index"
            @click="selected = index"
          >
            {{ curve.name }}
          </button>
        </div>

        <DataChart
          v-if="data.overview?.curve_tabs?.[selected]"
          :data="data.overview.curve_tabs[selected].chart"
        />

        <p v-else>
          Sin curvas registradas.
        </p>
      </PageCard>

      <div class="obra-overview__side">

        <StatTile
          label="Desvío frente al programa"
          :value="data.overview?.delay"
          :hint="data.overview?.delay_hint"
          :tone="data.overview?.delay_tone"
        />

        <StatTile
          label="Cumplimiento en prevención"
          :value="data.overview?.pdr_text"
          :hint="data.overview?.pdr_hint"
        />

        <StatTile
          label="Facturado del contrato"
          :value="pct(data.summary?.payments?.pct)"
          :hint="data.overview?.billing_hint"
        />

      </div>
    </div>

    <!-- =====================================================
         INDICADORES ORIGINALES
    ====================================================== -->

    <div class="stat-grid cols-4">

      <StatTile
        label="Personas en obra"
        :value="num(data.summary?.total_people)"
        :hint="data.overview?.people_hint"
      />

      <StatTile
        label="Consultas sin responder"
        :value="num(data.summary?.pending)"
        :tone="data.summary?.pending ? 'warn' : 'ok'"
      />

      <StatTile
        label="Accidentes acumulados"
        :value="num(data.overview?.accidents)"
      />

      <StatTile
        label="Último informe"
        :value="date(data.summary?.latest_report?.fecha_corte)"
      />

    </div>

    <!-- =====================================================
         FASE 4 (ENTREVISTAS GONZALO CASTILLO):
         1. BITÁCORA DE VISITAS A TERRENO Y COMPROMISOS DE OBRA
         2. ALERTAS DE FOTOGRAFÍAS DE REUNIÓN DE LUNES
         3. SACOS DE PLATA (ONDAC / ICONSTRUYE) Y BOLSA DE HORAS HOMBRE
    ====================================================== -->
    <div v-if="data.gerencia_terreno" class="stack" style="margin-top:24px;margin-bottom:24px">
      <div class="grid-2" style="align-items:start">
        <!-- 1. BITÁCORA DE VISITAS A TERRENO Y COMPROMISOS -->
        <PageCard
          title="Bitácora de Visitas a Terreno y Compromisos de Obra"
          description="Seguimiento semanal de tareas acordadas por Gerencia de Proyectos en visitas a terreno"
        >
          <template #actions>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="btn btn-ghost btn-sm" @click="printVisitCommitmentsActa">
                Acta Visita (PDF)
              </button>
              <button type="button" class="btn btn-ghost btn-sm" @click="exportVisitCommitmentsCsv">
                CSV
              </button>
            </div>
          </template>
          <div
            class="notice"
            style="background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;font-weight:700;margin-bottom:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"
          >
            <span>{{ data.gerencia_terreno.visitas_terreno?.glosa_ejecutiva }}</span>
            <span class="badge" style="background:#ea580c;color:#fff">
              {{ data.gerencia_terreno.visitas_terreno?.porcentaje_cumplimiento }}% cumplido
            </span>
          </div>

          <details class="create-drawer create-drawer--inline" style="margin-bottom:12px">
            <summary class="create-drawer__trigger">+ Registrar nuevo compromiso de visita a terreno</summary>
            <form class="stack-sm" @submit.prevent="submitNewVisitCommitment">
              <label style="font-size:12px">Tarea / Compromiso acordado en terreno
                <input v-model="visitForm.item" required placeholder="Ej: Reforzar segregación talud poniente / Cerrar RDI N° 4" style="padding:8px;width:100%" />
              </label>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px">
                <label style="font-size:12px">Responsable
                  <input v-model="visitForm.responsable" :placeholder="data.obra?.adm_contrato || 'Adm. Obra / Jefe Terreno'" style="padding:8px;width:100%" />
                </label>
                <label style="font-size:12px">Plazo comprometido
                  <input v-model="visitForm.plazo" type="date" required style="padding:8px;width:100%" />
                </label>
              </div>
              <button type="submit" class="btn btn-sm" :disabled="gerenciaSaving">Guardar compromiso de visita</button>
            </form>
          </details>

          <div style="max-height:320px;overflow-y:auto;display:grid;gap:8px">
            <div
              v-for="comp in data.gerencia_terreno.visitas_terreno?.compromisos || []"
              :key="comp.id"
              style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;border:1px solid #e2e8f0;font-size:12.5px"
              :style="comp.resuelto ? 'background:#f8fafc;opacity:0.88' : 'background:#fffbeb;border-color:#fde68a'"
            >
              <div>
                <strong :style="comp.resuelto ? 'text-decoration:line-through;color:#475569' : 'color:#0f172a'">
                  {{ comp.item }}
                </strong>
                <div class="muted" style="font-size:11px">
                  {{ comp.origen }} · Resp: <strong>{{ comp.responsable }}</strong> · Plazo: {{ formatDate(comp.plazo) }}
                </div>
              </div>
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                style="white-space:nowrap;font-size:11px;padding:4px 8px"
                :disabled="gerenciaSaving"
                @click="toggleVisitCommitment(comp)"
              >
                {{ comp.resuelto ? ' (Conforme) Resuelta' : 'Marcar resuelta' }}
              </button>
            </div>
          </div>
        </PageCard>

        <!-- 2. ALERTAS DE FOTOGRAFÍAS DE REUNIÓN DE GERENCIA DE LOS LUNES -->
        <PageCard
          title="Fotografías Marcadas en Reunión de Lunes para Verificar en Terreno"
          description="Observaciones levantadas por Gerencia al revisar el set fotográfico semanal"
        >
          <div style="display:grid;gap:10px">
            <div
              v-for="al in data.gerencia_terreno.alertas_fotos_terreno || []"
              :key="al.id"
              style="padding:12px;border-radius:10px;border:1px solid #e2e8f0;display:grid;gap:6px"
              :style="al.resuelta ? 'background:#f0fdf4;border-color:#bbf7d0' : 'background:#fef2f2;border-color:#fecaca'"
            >
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
                <strong style="font-size:13px" :style="al.resuelta ? 'color:#166534' : 'color:#991b1b'">
                  {{ al.referencia_foto }}
                </strong>
                <span
                  class="badge"
                  :style="al.resuelta ? 'background:#dcfce7;color:#15803d;font-weight:700' : 'background:#fee2e2;color:#b91c1c;font-weight:700'"
                >
                  {{ al.resuelta ? 'Verificada en Terreno (Conforme) ' : 'Pendiente Revisión en Terreno ' }}
                </span>
              </div>
              <p style="margin:0;font-size:12.5px;color:#1e293b">{{ al.observacion_gerencia }}</p>
              <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;font-size:11.5px">
                <span class="muted">Responsable terreno: <strong>{{ al.responsable }}</strong> · Marcada: {{ formatDate(al.fecha_marcada) }}</span>
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  style="font-size:11px;padding:3px 8px"
                  :disabled="gerenciaSaving"
                  @click="togglePhotoAlert(al)"
                >
                  {{ al.resuelta ? 'Reabrir alerta' : 'Confirmar verificación en terreno (Conforme) ' }}
                </button>
              </div>
            </div>
          </div>
        </PageCard>
      </div>

      <!-- 3. CONTROL DE SACOS DE PLATA (ONDAC / ICONSTRUYE) Y BOLSA DE HORAS HOMBRE -->
      <PageCard
        v-if="data.gerencia_terreno.bolsa_hh_y_sacos_plata"
        title="Control de «Sacos de Plata» (Presupuesto Objetivo Ondac / iConstruye) y Bolsa de Horas Hombre (HH)"
        description="Comparativa ejecutiva entre Presupuesto Objetivo (Ondac), Costo Comprometido (iConstruye) y consumo de Bolsa de Horas Hombre vs. Avance Físico"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printSacosPlataReport">
              Ver Reporte Costos y HH (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportSacosPlataCsv">
              Exportar Sacos Ondac (CSV)
            </button>
          </div>
        </template>
        <div class="stat-grid cols-4" style="margin-bottom:16px">
          <StatTile
            label="Bolsa HH Presupuestadas"
            :value="`${num(data.gerencia_terreno.bolsa_hh_y_sacos_plata.hh_presupuestadas_total)} HH`"
            :hint="`Saldo disponible: ${num(data.gerencia_terreno.bolsa_hh_y_sacos_plata.hh_saldo_disponible)} HH`"
          />
          <StatTile
            label="HH Reales Acumuladas"
            :value="`${num(data.gerencia_terreno.bolsa_hh_y_sacos_plata.hh_reales_acumuladas)} HH (${data.gerencia_terreno.bolsa_hh_y_sacos_plata.porcentaje_hh_consumidas}%)`"
            :hint="`Avance físico real: ${data.gerencia_terreno.bolsa_hh_y_sacos_plata.avance_fisico_real_pct}%`"
            :tone="data.gerencia_terreno.bolsa_hh_y_sacos_plata.avance_fisico_real_pct >= data.gerencia_terreno.bolsa_hh_y_sacos_plata.porcentaje_hh_consumidas ? 'ok' : 'warn'"
          />
          <StatTile
            label="Ppto. Objetivo (Ondac)"
            :value="`UF ${num(data.gerencia_terreno.bolsa_hh_y_sacos_plata.presupuesto_objetivo_total_uf)}`"
            hint="Costo directo objetivo de obra"
          />
          <StatTile
            label="Comprometido (iConstruye)"
            :value="`UF ${num(data.gerencia_terreno.bolsa_hh_y_sacos_plata.comprometido_iconstruye_total_uf)}`"
            :hint="`Disponible en sacos: UF ${num(data.gerencia_terreno.bolsa_hh_y_sacos_plata.saldo_sacos_disponible_uf)}`"
            tone="ok"
          />
        </div>

        <div style="overflow-x:auto">
          <table style="width:100%;border-collapse:collapse;text-align:left;font-size:12.5px">
            <thead>
              <tr style="background:#f8fafc">
                <th style="padding:8px">Código Ondac</th>
                <th style="padding:8px">Macro-Partida («Saco de Plata»)</th>
                <th style="padding:8px;text-align:right">Ppto. Objetivo Ondac (UF)</th>
                <th style="padding:8px;text-align:right">Comprometido iConstruye (UF)</th>
                <th style="padding:8px;text-align:right">Saldo Saco (UF)</th>
                <th style="padding:8px;text-align:right">% Consumo</th>
                <th style="padding:8px">Estado Control Costos</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="saco in data.gerencia_terreno.bolsa_hh_y_sacos_plata.sacos_plata || []"
                :key="saco.codigo"
                style="border-top:1px solid #e2e8f0"
              >
                <td style="padding:8px"><code>{{ saco.codigo }}</code></td>
                <td style="padding:8px"><strong>{{ saco.partida }}</strong></td>
                <td style="padding:8px;text-align:right">UF {{ num(saco.presupuesto_objetivo_ondac_uf) }}</td>
                <td style="padding:8px;text-align:right">UF {{ num(saco.comprometido_iconstruye_uf) }}</td>
                <td style="padding:8px;text-align:right;font-weight:700;color:#15803d">UF {{ num(saco.saldo_disponible_uf) }}</td>
                <td style="padding:8px;text-align:right"><strong>{{ saco.porcentaje_consumo }}%</strong></td>
                <td style="padding:8px">
                  <span
                    class="badge"
                    :style="saco.porcentaje_consumo <= 85
                      ? 'background:#dcfce7;color:#15803d'
                      : saco.porcentaje_consumo <= 95
                        ? 'background:#fef3c7;color:#b45309'
                        : 'background:#fee2e2;color:#b91c1c'"
                  >
                    {{ saco.estado }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>
    </div>

    <!-- =====================================================
         NUEVO: PERSONAL ASIGNADO
    ====================================================== -->

    <div
      style="
        margin-top:24px;
        margin-bottom:24px;
      "
    >
      <PageCard
        title="Personal asignado a la obra"
        description="Trabajadores y cargos con asignación laboral vigente"
      >
        <template #actions>
          <button
            v-if="activeWorkers.length"
            type="button"
            class="btn btn-ghost btn-sm"
            @click="exportObraRosterForItoCsv"
          >
            Exportar Nómina Acreditada ITO (CSV)
          </button>
        </template>

        <p
          v-if="workforceLoading"
          class="muted"
        >
          Consultando asignaciones laborales…
        </p>

        <p
          v-else-if="workforceError"
          class="notice bad"
        >
          {{ workforceError }}
        </p>

        <template v-else>

          <!-- CONTADORES -->
          <div
            class="stat-grid cols-3"
            style="margin-bottom:20px"
          >

            <div class="card" style="padding:18px">
              <div
                style="
                  display:flex;
                  align-items:center;
                  gap:8px;
                  margin-bottom:12px;
                "
              >
                <UserRoundCheck :size="18" />

                <span>
                  Trabajadores vigentes
                </span>
              </div>

              <strong
                style="
                  font-size:28px;
                  display:block;
                "
              >
                {{ num(totalAssigned) }}
              </strong>
            </div>

            <div class="card" style="padding:18px">
              <div
                style="
                  display:flex;
                  align-items:center;
                  gap:8px;
                  margin-bottom:12px;
                "
              >
                <BriefcaseBusiness :size="18" />

                <span>
                  Cargos representados
                </span>
              </div>

              <strong
                style="
                  font-size:28px;
                  display:block;
                "
              >
                {{ num(totalRoles) }}
              </strong>
            </div>

            <div class="card" style="padding:18px">
              <div
                style="
                  display:flex;
                  align-items:center;
                  gap:8px;
                  margin-bottom:12px;
                "
              >
                <CalendarDays :size="18" />

                <span>
                  Asignaciones finalizadas
                </span>
              </div>

              <strong
                style="
                  font-size:28px;
                  display:block;
                "
              >
                {{ num(finishedAssignments) }}
              </strong>
            </div>
          </div>

          <!-- DISTRIBUCIÓN POR CARGO -->
          <div
            v-if="cargoDistribution.length"
            style="margin-bottom:24px"
          >
            <h3 style="margin-bottom:12px">
              Distribución por cargo
            </h3>

            <div
              v-for="item in cargoDistribution"
              :key="item.nombre"
              style="
                display:flex;
                justify-content:space-between;
                gap:16px;
                padding:10px 0;
                border-bottom:1px solid var(--border, #ddd);
              "
            >
              <span>{{ item.nombre }}</span>

              <strong>{{ item.cantidad }}</strong>
            </div>
          </div>

          <!-- FASE 2 & 3: ORGANIGRAMA CORPORATIVO Y DE OBRA OFICIAL (Organigrama Tocal.pdf) -->
          <div style="margin-bottom:24px;padding:18px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px">
            <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:14px">
              <div>
                <div class="eyebrow">ESTRUCTURA CORPORATIVA Y DE FAENA · ORGANIGRAMA OFICIAL TOCAL (`Organigrama Tocal.pdf`)</div>
                <h3 style="margin:2px 0 0">Organigrama Corporativo y Operacional de la Obra</h3>
              </div>
              <span class="badge" style="background:#fff7ed;color:#ea580c;border:1px solid #fed7aa;font-weight:700">
                Directorio → Gerencia General → 5 Áreas y Terreno
              </span>
            </div>

            <!-- NIVEL SUPERIOR: DIRECTORIO Y GERENCIA GENERAL -->
            <div style="display:flex;justify-content:center;gap:14px;flex-wrap:wrap;margin-bottom:12px">
              <div style="background:#ea580c;color:#fff;padding:8px 18px;border-radius:8px;text-align:center;font-size:12px;font-weight:700;min-width:180px">
                DIRECTORIO TOCAL
              </div>
              <div style="align-self:center;color:#64748b;font-weight:700">→</div>
              <div style="background:#0f172a;color:#fff;padding:8px 18px;border-radius:8px;text-align:center;font-size:12px;font-weight:700;min-width:200px">
                GERENTE GENERAL
              </div>
            </div>

            <!-- 5 RAMAS DEL ORGANIGRAMA OFICIAL TOCAL -->
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:10px">
              <div class="card" style="padding:12px;border-top:4px solid #ea580c">
                <small class="muted" style="font-weight:700;text-transform:uppercase;font-size:10px">1. Gerencia de Proyectos y Obra</small>
                <div style="margin-top:6px;font-size:12px;display:grid;gap:4px">
                  <div><strong>Gerente de Proyectos</strong></div>
                  <div style="padding-left:8px;border-left:2px solid #ea580c">
                    <strong>Adm. Obra:</strong> {{ data.obra?.adm_contrato || 'Administrador de Obra' }}
                    <div class="muted" style="font-size:11px;margin-top:2px">
                      ├ Jefe de Obra<br>
                      ├ Jefe de Terreno<br>
                      ├ Calidad<br>
                      └ Oficina Técnica Obra
                    </div>
                  </div>
                </div>
              </div>

              <div class="card" style="padding:12px;border-top:4px solid #0f172a">
                <small class="muted" style="font-weight:700;text-transform:uppercase;font-size:10px">2. Subgerencia Técnica</small>
                <div style="margin-top:6px;font-size:12px;display:grid;gap:4px">
                  <div><strong>Subgerente Técnico</strong></div>
                  <div class="muted" style="font-size:11px;padding-left:8px;border-left:2px solid #cbd5e1">
                    └ Oficina Técnica y Planificación (Curvas S, MS Project, Cubicaciones y Adicionales)
                  </div>
                </div>
              </div>

              <div class="card" style="padding:12px;border-top:4px solid #2563eb">
                <small class="muted" style="font-weight:700;text-transform:uppercase;font-size:10px">3. Subgerencia Adm. y Finanzas</small>
                <div style="margin-top:6px;font-size:12px;display:grid;gap:4px">
                  <div><strong>Subgerente Adm. y Finanzas</strong></div>
                  <div class="muted" style="font-size:11px;padding-left:8px;border-left:2px solid #93c5fd">
                    ├ Analista Contabilidad y Tesorería<br>
                    ├ Analista Adquisiciones y Abastecimiento<br>
                    └ Analista Subcontratos (F30-1) y Bodega Central
                  </div>
                </div>
              </div>

              <div class="card" style="padding:12px;border-top:4px solid #7c3aed">
                <small class="muted" style="font-weight:700;text-transform:uppercase;font-size:10px">4. Gestión de Personas (RR.HH.)</small>
                <div style="margin-top:6px;font-size:12px;display:grid;gap:4px">
                  <div><strong>Gestión de Personas</strong></div>
                  <div class="muted" style="font-size:11px;padding-left:8px;border-left:2px solid #c4b5fd">
                    └ Contratación, Ficha Tocal, Anexos Art. 159 N°4, Libro Asistencia y Finiquitos ({{ activeWorkers.length }} activos en obra)
                  </div>
                </div>
              </div>

              <div class="card" style="padding:12px;border-top:4px solid #16a34a">
                <small class="muted" style="font-weight:700;text-transform:uppercase;font-size:10px">5. Jefatura Prevención de Riesgos</small>
                <div style="margin-top:6px;font-size:12px;display:grid;gap:4px">
                  <div><strong>Jefe de Prevención de Riesgos</strong></div>
                  <div style="padding-left:8px;border-left:2px solid #86efac">
                    <strong>PDR Obra:</strong> {{ data.obra?.asesor_pdr || 'Prevencionista de Obra' }}
                    <div class="muted" style="font-size:11px;margin-top:2px">
                      Mutual: {{ data.obra?.asesor_mutual || 'Mutual CChC / ACHS' }} · DS 44 / FUF / S11 MPS
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <!-- LISTADO -->
          <h3 style="margin-bottom:12px">
            Trabajadores vigentes
          </h3>

          <p
            v-if="!activeWorkers.length"
            class="muted"
          >
            No hay trabajadores con asignación vigente
            para esta obra.
          </p>

          <div
            v-else
            style="overflow-x:auto"
          >
            <table
              style="
                width:100%;
                border-collapse:collapse;
                text-align:left;
              "
            >
              <thead>
                <tr>
                  <th style="padding:10px">
                    Trabajador
                  </th>

                  <th style="padding:10px">
                    Cargo
                  </th>

                  <th style="padding:10px">
                    Fecha de ingreso
                  </th>

                  <th style="padding:10px">
                    Fecha de término
                  </th>

                  <th style="padding:10px">
                    Estado
                  </th>

                  <th style="padding:10px">
                    Cumplimiento / Prevención
                  </th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="item in activeWorkers"
                  :key="item.id"
                >
                  <td style="padding:10px">
                    <RouterLink
                      v-if="item.workerId"
                      :to="`/administracion/trabajadores/${item.workerId}`"
                    >
                      <strong>{{ item.nombreTrabajador }}</strong>
                    </RouterLink>
                    <span v-else>{{ item.nombreTrabajador }}</span>
                  </td>

                  <td style="padding:10px">
                    {{ item.nombreCargo }}
                  </td>

                  <td style="padding:10px">
                    {{ formatDate(item.fechaInicio) }}
                  </td>

                  <td style="padding:10px">
                    {{ formatDate(item.fechaFin) }}
                  </td>

                  <td style="padding:10px">
                    Vigente
                  </td>

                  <td style="padding:10px">
                    <template v-if="workerComplianceMap.get(String(item.workerId))">
                      <strong>{{ workerComplianceMap.get(String(item.workerId)).porcentaje_cumplimiento }}%</strong>
                      · {{ workerComplianceMap.get(String(item.workerId)).estado_preventivo_label }}
                    </template>
                    <span v-else class="muted">—</span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <!-- ADMINISTRACIÓN -->
          <div
            style="
              display:flex;
              justify-content:flex-end;
              margin-top:20px;
            "
          >
            <RouterLink
              to="/administracion/trabajadores"
              class="btn btn-ghost"
            >
              <Users :size="16" />

              Gestionar trabajadores

              <ArrowRight :size="16" />
            </RouterLink>
          </div>

        </template>
      </PageCard>
    </div>

    <!-- =====================================================
         T10.3: DASHBOARD DE CUMPLIMIENTO POR OBRA
    ====================================================== -->

    <div
      v-if="obraCompliance"
      style="margin-bottom:24px"
    >
      <PageCard
        title="Cumplimiento documental, prevención y equipos en la obra"
        description="Estado operativo de documentos obligatorios, capacitaciones, maquinaria asignada y alertas de vencimiento"
      >
        <div
          class="stat-grid cols-4"
          style="margin-bottom:18px"
        >
          <StatTile
            label="Cumplimiento trabajadores"
            :value="`${obraCompliance.kpis?.porcentaje_cumplimiento_trabajadores ?? 0}%`"
            :hint="`${obraCompliance.kpis?.trabajadores_habilitados_doc ?? 0} de ${obraCompliance.kpis?.trabajadores_evaluados ?? 0} al día`"
            :tone="(obraCompliance.kpis?.porcentaje_cumplimiento_trabajadores ?? 0) >= 85 ? 'ok' : 'warn'"
          />
          <StatTile
            label="Requisitos faltantes / vencidos"
            :value="`${(obraCompliance.kpis?.documentos_faltantes ?? 0) + (obraCompliance.kpis?.documentos_vencidos ?? 0)}`"
            :hint="`${obraCompliance.kpis?.documentos_faltantes ?? 0} faltantes · ${obraCompliance.kpis?.documentos_vencidos ?? 0} vencidos`"
            :tone="((obraCompliance.kpis?.documentos_faltantes ?? 0) + (obraCompliance.kpis?.documentos_vencidos ?? 0)) > 0 ? 'warn' : 'ok'"
          />
          <StatTile
            label="Capacitaciones pendientes"
            :value="`${obraCompliance.kpis?.capacitaciones_pendientes ?? 0}`"
            :hint="`${obraCompliance.kpis?.trabajadores_habilitados_prev ?? 0} habilitados preventivamente`"
            :tone="(obraCompliance.kpis?.capacitaciones_pendientes ?? 0) > 0 ? 'warn' : 'ok'"
          />
          <StatTile
            label="Equipos con doc. vencida"
            :value="`${obraCompliance.kpis?.equipos_con_vencidos ?? 0}`"
            :hint="`${obraCompliance.kpis?.equipos_habilitados ?? 0} de ${obraCompliance.kpis?.equipos_activos ?? 0} equipos habilitados`"
            :tone="(obraCompliance.kpis?.equipos_con_vencidos ?? 0) > 0 ? 'warn' : 'ok'"
          />
        </div>

        <div
          v-if="obraAlerts.length"
          style="margin-top:12px"
        >
          <h3 style="margin-bottom:8px">Alertas documentales activas en la obra ({{ obraAlerts.length }})</h3>
          <ul class="alert-list">
            <li
              v-for="al in obraAlerts.slice(0, 6)"
              :key="al.id"
              class="alert-item"
            >
              <div>
                <strong>{{ al.nivel === 'vencido' ? 'Vencido' : 'Próximo a vencer' }} · {{ al.entidad_tipo }}</strong>
                <p>{{ al.mensaje }} (Vence: {{ formatDate(al.fecha_vencimiento) }})</p>
              </div>
            </li>
          </ul>
        </div>
      </PageCard>
    </div>

    <!-- =====================================================
         INDICADORES EXISTENTES
    ====================================================== -->

    <div class="grid-aside">

      <PageCard
        title="Dotación y horas por semana"
        description="Personal Tocal y subcontratos"
      >
        <DataChart
          type="staff"
          :data="data.overview?.staffing_chart"
          :height="330"
        />
      </PageCard>

      <PageCard title="Requiere atención">
        <ul
          v-if="data.overview?.alerts?.length"
          class="alert-list"
        >
          <li
            v-for="(alert, index) in data.overview.alerts"
            :key="index"
            class="alert-item"
          >
            <div>
              <strong>{{ alert.title }}</strong>

              <p>{{ alert.text }}</p>
            </div>
          </li>
        </ul>

        <p v-else>
          Todo en orden. No hay alertas.
        </p>
      </PageCard>

    </div>

    <!-- =====================================================
         FASE 14 (INFORMES PDF SECCIÓN 2.2 + RUTA CRÍTICA FECHAS): COORDINACIÓN DE ESPECIALIDADES (EE.CC.) Y RECEPCIONES REGULATORIAS SEC / DOM
    ====================================================== -->
    <PageCard
      title="Coordinación de Especialidades Subcontratadas (EE.CC.) y Recepciones Regulatorias (`Sección 2.2 Informes PDF` + `Hitos SEC`)"
      description="Control ejecutivo de contratistas críticos en obra, certificaciones SEC (TE1 Eléctrico / TC4 Combustibles), hermeticidad y liberación de pagos con F30-1"
      style="margin-bottom:24px"
    >
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <RouterLink :to="`/obras/${route.params.obraId}/avance`" class="btn btn-ghost btn-sm">
            Ver Hitos SEC en Avance →
          </RouterLink>
          <RouterLink to="/administracion/dossier-fiscalizacion" class="btn btn-primary btn-sm">
            Control F30 / F30-1 Subcontratos →
          </RouterLink>
        </div>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Frente Especialista / Subcontrato</th>
              <th>Partida Crítica en Obra</th>
              <th>Certificación / Trámite Regulatorio</th>
              <th>Requisito Liberación EDP</th>
              <th>Estado Operativo</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Instalaciones Eléctricas y Fuerza</strong></td>
              <td>Tableros generales, canalización EMT/PVC, luminarias Canopy y grupo electrógeno</td>
              <td><code>Inscripción TE1 SEC</code> + Planos As-Built Eléctricos</td>
              <td>F30 + F30-1 vigente + Protocolo megger/tierras</td>
              <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">En ejecución / Trazado OK</span></td>
            </tr>
            <tr>
              <td><strong>Piping Subterráneo y Combustibles</strong></td>
              <td>Estanques doble pared, líneas primarias/secundarias, sumps de surtidores y venteos</td>
              <td><code>Declaración TC4 SEC</code> + Pruebas de Hermeticidad</td>
              <td>Actas de hermeticidad firmadas por ITO + F30-1</td>
              <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">Protocolos Hermeticidad Activos</span></td>
            </tr>
            <tr>
              <td><strong>Estructura Metálica y Revestimiento Canopy</strong></td>
              <td>Fundaciones, pernos de anclaje, montaje de columnas/cerchas y fascia ACM</td>
              <td>Protocolo Topográfico + Torqueo Pernos + Soldadura</td>
              <td>Recepción ITO sin observaciones + PTS Altura</td>
              <td><span class="badge" style="background:#fef3c7;color:#b45309;font-weight:700">Ruta Crítica / Control Semanal</span></td>
            </tr>
            <tr>
              <td><strong>Accesos Viales, Aguas Lluvias y Recepción DOM</strong></td>
              <td>Pavimentos HCV, cámaras interceptoras ALL, demarcación vial y carpeta municipal</td>
              <td>Certificado Ensayos Densidad/Hormigón + <code>Recepción Final DOM</code></td>
              <td>Check-list Pre-Postventa cerrado con Mandante</td>
              <td><span class="badge" style="background:#dbeafe;color:#1e40af;font-weight:700">Seguimiento Oficina Técnica</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <!-- FASE 27 BLOQUE 4: DOSSIER DE RECEPCIÓN PROVISORIA / DEFINITIVA (CARPETA TOP AS-BUILT) Y LIBERACIÓN DEL 5% DE RETENCIONES -->
    <PageCard
      title="Carpeta de Entrega Final (`Handover Dossier As-Built`) y Solicitud de Liberación de Retenciones 5%"
      description="Lista de chequeo ejecutiva de cierre técnico-administrativo (TE1, TC4, ensayos de laboratorio, F30-1 final y Punch List Cero) para cursar la devolución de retenciones y garantías"
      style="margin-bottom:24px"
    >
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" @click="printHandoverDossierReport">
            Acta Entrega Final y Liberación 5% (PDF)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportHandoverDossierCsv">
            Exportar Checklist Cierre (CSV)
          </button>
        </div>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Código</th>
              <th>Entregable Exigido en Carpeta TOP / Cierre de Obra</th>
              <th>Responsable TOCAL</th>
              <th>Impacto Financiero / Contractual</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="h in HANDOVER_DOSSIER_ITEMS" :key="h.codigo">
              <td><code>{{ h.codigo }}</code></td>
              <td><strong>{{ h.documento }}</strong></td>
              <td>{{ h.responsable }}</td>
              <td class="muted">{{ h.impacto }}</td>
              <td>
                <span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ h.estado }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <!-- FASE 31 BLOQUE 2: CONTROL DE ADQUISICIONES Y ÓRDENES DE COMPRA CRÍTICAS (ICONSTRUYE VS. ONDAC — ENCARGADO DE ADQUISICIONES.doc) -->
    <PageCard
      title="Control de Adquisiciones y Órdenes de Compra Críticas (`iConstruye` vs. Presupuesto `Ondac`)"
      description="Trazabilidad de compras estratégicas de la obra (hormigón premezclado, acero A630, estructura Canopy y piping) frente a los Sacos de Plata y recepción en Bodega"
      style="margin-bottom:24px"
    >
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" @click="printPurchaseOrdersIconstruyeReport">
            Informe Adquisiciones iConstruye (PDF)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportPurchaseOrdersIconstruyeCsv">
            Exportar OC Críticas (CSV)
          </button>
        </div>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Folio OC</th>
              <th>Insumo Crítico / Proveedor</th>
              <th>Imputación Saco de Plata (`Ondac`)</th>
              <th class="text-right">Ppto. Ondac</th>
              <th class="text-right">Compra iConstruye</th>
              <th class="text-right">Desviación / Ahorro</th>
              <th>Estado en Bodega de Obra</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="oc in ORDENES_COMPRA_CRITICAS_ICONSTRUYE" :key="oc.oc_folio">
              <td><code>{{ oc.oc_folio }}</code></td>
              <td><strong>{{ oc.insumo_partida }}</strong><br><small class="muted">{{ oc.proveedor }}</small></td>
              <td>{{ oc.saco_ondac }}</td>
              <td class="text-right">UF {{ num(oc.ppto_ondac_uf) }}</td>
              <td class="text-right"><strong>UF {{ num(oc.comprado_iconstruye_uf) }}</strong></td>
              <td class="text-right" style="color:#15803d;font-weight:800">{{ oc.ahorro_uf }}</td>
              <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ oc.estado_bodega }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <!-- FASE 32 BLOQUE 1: TABLERO DE TICKETS DE POST-VENTA Y RESGUARDO DE PÓLIZA DE CORRECTA EJECUCIÓN (ENCARGADO DE POST VENTA.doc) -->
    <PageCard
      title="Gestión de Post-Venta, Marcha Blanca y Resguardo de Garantía de Correcta Ejecución (`ENCARGADO DE POST VENTA.doc`)"
      description="Control de requerimientos preventivos y de post-venta para asegurar el cierre de observaciones (Punch List Cero) y la devolución íntegra de garantías"
      style="margin-bottom:24px"
    >
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" @click="printPostventaClearanceActa">
            Acta Conformidad Post-Venta (PDF)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportPostventaTicketsCsv">
            Exportar Tickets Post-Venta (CSV)
          </button>
        </div>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Folio</th>
              <th>Sector / Frente</th>
              <th>Requerimiento Preventivo o Post-Venta</th>
              <th>Responsable</th>
              <th>SLA</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="pv in TICKETS_POSTVENTA_GARANTIA" :key="pv.folio">
              <td><code>{{ pv.folio }}</code></td>
              <td><strong>{{ pv.sector }}</strong></td>
              <td>{{ pv.hallazgo_requerimiento }}</td>
              <td>{{ pv.responsable }}</td>
              <td><span class="badge">{{ pv.sla_respuesta }}</span></td>
              <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ pv.estado }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <!-- FASE 34 BLOQUE 1: CONTROL FINANCIERO DE ESTADOS DE PAGO Y RETENCIONES 5% A SUBCONTRATISTAS (EE.CC.) DE LA OBRA -->
    <PageCard
      title="Control Financiero de Estados de Pago y Retenciones 5% a Subcontratistas (`EE.CC.`) de la Obra"
      description="Conciliación por especialidad entre monto contratado en UF, avance cursado por el subcontratista, retención de garantía del 5% y liberación con certificado F30-1"
      style="margin-bottom:24px"
    >
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" @click="printSubcontratosEdpObraReport">
            Estados de Pago Subcontratos (PDF)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportSubcontratosEdpObraCsv">
            Exportar EDP EE.CC. (CSV)
          </button>
        </div>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Código</th>
              <th>Subcontratista / Especialidad</th>
              <th class="text-right">Contrato UF</th>
              <th class="text-right">Cursado Acum. UF</th>
              <th class="text-right">Retención 5% UF</th>
              <th>Respaldo DT `F30-1`</th>
              <th>Estado Pago</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sc in ESTADOS_PAGO_SUBCONTRATOS_OBRA" :key="sc.codigo_sc">
              <td><code>{{ sc.codigo_sc }}</code></td>
              <td><strong>{{ sc.razon_social }}</strong><br><small class="muted">{{ sc.especialidad }}</small></td>
              <td class="text-right">UF {{ num(sc.contrato_uf) }}</td>
              <td class="text-right"><strong>UF {{ num(sc.cursado_uf) }}</strong></td>
              <td class="text-right" style="color:#b45309;font-weight:700">UF {{ num(sc.retencion_5_uf, 1) }}</td>
              <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ sc.f30_1_estado }}</span></td>
              <td><strong>{{ sc.estado_pago }}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <!-- FASE 36 BLOQUE 1: MATRIZ DE RIESGOS CONSTRUCTIVOS, GEOTÉCNICOS Y CONTINGENCIAS CONTRACTUALES DE LA OBRA -->
    <PageCard
      title="Matriz de Riesgos de Proyecto, Contingencias Geotécnicas/Climáticas y Resguardo Contractual"
      description="Mitigación anticipada de hallazgos de napa/roca en excavación de estanques, hormigonado en invierno y cierre de precios en iConstruye"
      style="margin-bottom:24px"
    >
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" @click="printProjectRisksReport">
            Matriz de Riesgos Proyecto (PDF)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportProjectRisksCsv">
            Exportar Riesgos (CSV)
          </button>
        </div>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Código</th>
              <th>Categoría</th>
              <th>Riesgo Técnico / Contractual</th>
              <th>Plan de Mitigación y Resguardo ante ITO</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="rk in MATRIZ_RIESGOS_PROYECTO_OBRA" :key="rk.codigo">
              <td><code>{{ rk.codigo }}</code></td>
              <td><strong>{{ rk.categoria }}</strong></td>
              <td>{{ rk.riesgo }}</td>
              <td class="muted">{{ rk.mitigacion_contractual }}</td>
              <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ rk.estado }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <!-- FASE 37 BLOQUE 4: AUDITORÍA DE BODEGA DE OBRA, TRAZABILIDAD DE MATERIALES CRÍTICOS Y CONTROL DE MERMAS -->
    <PageCard
      title="Control de Bodega de Obra, Recepción de Guías SII (`iConstruye`) y Auditoría de Mermas (`Ondac`)"
      description="Conciliación de materiales críticos (Hormigón, Acero, Piping Combustibles UPP y Cables SEC) entre cubicación teórica y consumo real en terreno (ADMINISTRATIVO DE OBRA.doc)"
      style="margin-bottom:24px"
    >
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" @click="printWarehouseWastageReport">
            Acta Auditoría Bodega y Mermas (PDF)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportWarehouseWastageCsv">
            Exportar Bodega (CSV)
          </button>
        </div>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Código</th>
              <th>Insumo Crítico de Obra</th>
              <th class="text-right">Cubicación (`Ondac`)</th>
              <th class="text-right">Recepcionado (`iConstruye`)</th>
              <th class="text-right">Consumo Real</th>
              <th class="text-right">% Merma Real vs. Máx.</th>
              <th>Estado Control Bodega</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="mat in CONTROL_BODEGA_MERMAS_OBRA" :key="mat.codigo">
              <td><code>{{ mat.codigo }}</code></td>
              <td><strong>{{ mat.insumo_critico }}</strong></td>
              <td class="text-right">{{ num(mat.cubicacion_ondac) }}</td>
              <td class="text-right">{{ num(mat.recepcionado_guia_sii) }}</td>
              <td class="text-right"><strong>{{ num(mat.consumo_real_terreno) }}</strong></td>
              <td class="text-right">
                <strong :style="mat.merma_real_pct <= mat.merma_tolerada_pct ? 'color:#15803d' : 'color:#b91c1c'">
                  {{ mat.merma_real_pct }}%
                </strong>
                <small class="muted"> / máx {{ mat.merma_tolerada_pct }}%</small>
              </td>
              <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ mat.estado_bodega }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <!-- FASE 40 BLOQUE 1: AUDITORÍA DE INSTALACIÓN DE FAENA Y CONDICIONES SANITARIAS BÁSICAS (DS N° 594 MINSAL — ÍTEM 3.5 S11) -->
    <PageCard
      title="Estándar de Instalación de Faena, Comedor, Vestidores y Servicios Higiénicos (`DS N° 594 MINSAL — Ítem 3.5 S11`)"
      description="Verificación de agua potable (100 L/día), baños químicos a ≤ 75 m, duchas con agua caliente, comedor climatizado y casilleros dobles ante fiscalización SEREMI / DT"
      style="margin-bottom:24px"
    >
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" @click="printSiteCampDs594Report">
            Acta Instalación Faena DS 594 (PDF)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportSiteCampDs594Csv">
            Exportar DS 594 (CSV)
          </button>
        </div>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Código</th>
              <th>Recinto / Norma `DS N° 594 MINSAL`</th>
              <th>Exigencia Legal Fiscalizada</th>
              <th>Infraestructura Verificada en Terreno</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="ds in AUDITORIA_INSTALACION_FAENA_DS594" :key="ds.codigo">
              <td><code>{{ ds.codigo }}</code></td>
              <td><strong>{{ ds.recinto_norma }}</strong></td>
              <td class="muted">{{ ds.exigencia_legal }}</td>
              <td><strong>{{ ds.verificacion_terreno }}</strong></td>
              <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ ds.estado }}</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>

    <!-- =====================================================
         DATOS DEL CONTRATO
    ====================================================== -->

    <PageCard title="Datos del contrato" description="Montos en UF y antecedentes contractuales de la obra">
      <div class="grid-2" v-if="data.overview?.contract_facts?.length || data.overview?.obra_facts?.length">
        <dl class="facts facts--grid">
          <div v-for="[label, value] in data.overview?.contract_facts || []" :key="label">
            <dt>{{ label }}</dt>
            <dd>{{ value || '—' }}</dd>
          </div>
        </dl>
        <dl class="facts facts--grid">
          <div v-for="[label, value] in data.overview?.obra_facts || []" :key="label">
            <dt>{{ label }}</dt>
            <dd>{{ value || '—' }}</dd>
          </div>
        </dl>
      </div>
      <div v-else>
        <dl class="facts facts--grid">
          <div
            v-for="(value, key) in data.obra"
            :key="key"
            v-show="!['id', 'created_at'].includes(key)"
          >
            <dt>{{ key.replaceAll('_', ' ') }}</dt>
            <dd>{{ value === null ? '—' : typeof value === 'boolean' ? (value ? 'Sí' : 'No') : value }}</dd>
          </div>
        </dl>
      </div>
    </PageCard>

  </template>
</template>
