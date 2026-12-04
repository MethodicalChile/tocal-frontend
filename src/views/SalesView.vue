<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, computed, watch } from 'vue';
import { useRoute, RouterLink } from 'vue-router';
import {
  TrendingUp,
  Clock,
  Activity,
  FileText,
  Receipt,
  Users,
  Building2,
  BookOpen,
  FileSpreadsheet,
  Plus,
  Calendar,
} from 'lucide-vue-next';
import { api } from '../lib/api';
import { num } from '../lib/format';
import StatTile from '../components/StatTile.vue';
import DataChart from '../components/DataChart.vue';
import PageCard from '../components/PageCard.vue';

const route = useRoute();
const data = ref(null);
const loading = ref(true);
const error = ref('');
const year = ref('');
const rubro = ref('');
const currency = ref('uf'); // 'uf' | 'clp'

const ov = computed(() => data.value?.overview || {});

const totalRetencionesPorLiberarUf = computed(() => {
  const obras = data.value?.backlog_comercial?.obras || [];
  const sumUf = obras.reduce((acc, ob) => acc + Number(ob.cursado_edp_uf || 0) * 0.05, 0);
  return Math.round(sumUf * 100) / 100;
});

function exportBacklogComercialCsv() {
  const obras = data.value?.backlog_comercial?.obras || [];
  if (!obras.length) return;
  const lines = [
    'Obra;Mandante;Contrato_Base_UF;Adicionales_Aprob_UF;Total_Vigente_UF;Cursado_EDP_UF;Retencion_5_Acum_UF;Backlog_Por_Facturar_UF;Porcentaje_Facturado',
  ];
  for (const ob of obras) {
    const ret5 = (Number(ob.cursado_edp_uf || 0) * 0.05).toFixed(2);
    lines.push([
      String(ob.obra_nombre || '').replace(/;/g, ','),
      String(ob.mandante || '').replace(/;/g, ','),
      Number(ob.contrato_base_uf || 0).toFixed(2),
      Number(ob.adicionales_aprobados_uf || 0).toFixed(2),
      Number(ob.contrato_total_uf || 0).toFixed(2),
      Number(ob.cursado_edp_uf || 0).toFixed(2),
      ret5,
      Number(ob.saldo_por_facturar_uf || 0).toFixed(2),
      `${ob.pct_facturado || 0}%`,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backlog_comercial_y_retenciones_tocal_${data.value?.year || '2026'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printBacklogAndRetentionsReport() {
  const bc = data.value?.backlog_comercial;
  const obras = bc?.obras || [];
  if (!obras.length) return;
  const win = window.open('', '_blank', 'width=1020,height=840');
  if (!win) return;
  const rowsHtml = obras.map(ob => `<tr>
    <td><strong>${ob.obra_nombre}</strong></td>
    <td>${ob.mandante}</td>
    <td style="text-align:right">UF ${num(ob.contrato_base_uf)}</td>
    <td style="text-align:right">UF ${num(ob.adicionales_aprobados_uf)}</td>
    <td style="text-align:right"><strong>UF ${num(ob.contrato_total_uf)}</strong></td>
    <td style="text-align:right">UF ${num(ob.cursado_edp_uf)}</td>
    <td style="text-align:right"><strong>UF ${num((ob.cursado_edp_uf || 0) * 0.05, 2)}</strong></td>
    <td style="text-align:right"><strong>UF ${num(ob.saldo_por_facturar_uf)}</strong></td>
    <td style="text-align:right">${ob.pct_facturado}%</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Informe Ejecutivo de Cartera Comercial, Backlog y Fondo de Retenciones 5% — TOCAL</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · INFORME DE CARTERA COMERCIAL, BACKLOG POR FACTURAR Y FONDO DE RETENCIONES (5%)</h1>
  <div class="sub">Total Contratado: UF ${num(bc.total_contratado_uf)} · Cursado EDP: UF ${num(bc.total_facturado_uf)} · Retenciones 5% por Liberar: UF ${num(totalRetencionesPorLiberarUf.value, 2)} · Backlog por Facturar: UF ${num(bc.total_por_facturar_uf)}</div>
  <table>
    <thead><tr><th>Obra / Proyecto</th><th>Mandante</th><th style="text-align:right">Contrato Base</th><th style="text-align:right">Adicionales</th><th style="text-align:right">Total Vigente</th><th style="text-align:right">Cursado EDP</th><th style="text-align:right">Retención 5%</th><th style="text-align:right">Backlog UF</th><th style="text-align:right">% Fact.</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Gerencia de Proyectos</strong><br>Gonzalo Castillo · Control EDP</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Liberación Garantías y Retenciones 5%</div>
    <div><strong>Gerencia General TOCAL</strong><br>Don Julio Robert Maturana · Directorio</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const BOLETAS_GARANTIA_POLIZAS = [
  { codigo: 'BG-2026-01', obra: 'EDS Aramco Angol', mandante: 'ESMAX / ARAMCO', tipo_garantia: 'Restitución de Anticipo (10%)', entidad_emisora: 'Banco Santander', monto_uf: 2950, fecha_vencimiento: '2026-12-30', hito_devolucion: 'Contra amortización 100% del anticipo en EDP', estado: 'Vigente · En Amortización' },
  { codigo: 'BG-2026-02', obra: 'EDS Aramco Angol', mandante: 'ESMAX / ARAMCO', tipo_garantia: 'Fiel Cumplimiento de Contrato (FCC 5%)', entidad_emisora: 'Banco de Chile', monto_uf: 1475, fecha_vencimiento: '2027-02-15', hito_devolucion: 'Contra Acta Recepción Provisoria + F30-1 Final', estado: 'Lista para Solicitar Canje' },
  { codigo: 'POL-2026-03', obra: 'Pronto Copec Linares Ruta 5', mandante: 'COPEC S.A.', tipo_garantia: 'Correcta Ejecución de Obra / Post-Venta (3%)', entidad_emisora: 'Cía. Seguros Continental', monto_uf: 885, fecha_vencimiento: '2027-06-30', hito_devolucion: 'Recepción Definitiva (12 meses sin observaciones)', estado: 'Vigente Post-Venta' },
  { codigo: 'BG-2026-04', obra: 'Strip Center Doña Ignacia Maule', mandante: 'Inmob. Doña Ignacia', tipo_garantia: 'Fiel Cumplimiento y Obligaciones Laborales', entidad_emisora: 'BancoEstado', monto_uf: 1315, fecha_vencimiento: '2027-01-20', hito_devolucion: 'Recepción Municipal DOM + Carpeta TOP', estado: 'Vigente en Obra' },
];

function exportGuaranteeBondsCsv() {
  const lines = ['Codigo_Instrumento;Obra;Mandante;Tipo_Caución_Garantia;Banco_o_Aseguradora;Monto_UF;Fecha_Vencimiento;Condicion_Liberacion;Estado'];
  for (const b of BOLETAS_GARANTIA_POLIZAS) {
    lines.push([
      b.codigo,
      b.obra.replace(/;/g, ','),
      b.mandante.replace(/;/g, ','),
      b.tipo_garantia.replace(/;/g, ','),
      b.entidad_emisora.replace(/;/g, ','),
      b.monto_uf,
      b.fecha_vencimiento,
      b.hito_devolucion.replace(/;/g, ','),
      b.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `boletas_garantia_y_polizas_uf_tocal_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printGuaranteeBondsReport() {
  const win = window.open('', '_blank', 'width=980,height=840');
  if (!win) return;
  const totalUf = BOLETAS_GARANTIA_POLIZAS.reduce((acc, b) => acc + b.monto_uf, 0);
  const rowsHtml = BOLETAS_GARANTIA_POLIZAS.map(b => `<tr>
    <td><code>${b.codigo}</code></td>
    <td><strong>${b.obra}</strong><br><small>${b.mandante}</small></td>
    <td><strong>${b.tipo_garantia}</strong><br><small>${b.entidad_emisora}</small></td>
    <td style="text-align:right"><strong>UF ${b.monto_uf.toLocaleString('es-CL')}</strong></td>
    <td>${b.fecha_vencimiento}</td>
    <td>${b.hito_devolucion}</td>
    <td><strong>${b.estado}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Control de Boletas de Garantía Bancarias y Pólizas en UF — Constructora Tocal Ltda.</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CONTROL DE BOLETAS DE GARANTÍA BANCARIAS, PÓLIZAS Y LÍNEA DE CRÉDITO (TOTAL: UF ${totalUf.toLocaleString('es-CL')})</h1>
  <div class="sub">Gestión de Tesorería para Liberación de Cupos Bancarios (Anticipo, Fiel Cumplimiento y Buena Ejecución Post-Venta) · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código</th><th>Obra / Mandante</th><th>Tipo Caución / Emisor</th><th style="text-align:right">Monto UF</th><th>Vencimiento</th><th>Hito de Devolución / Canje</th><th>Estado</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Custodia Bancaria y Pólizas</div>
    <div><strong>Gerencia de Proyectos TOCAL</strong><br>Gonzalo Castillo · Actas de Recepción</div>
    <div><strong>Representante Legal Empleador</strong><br>Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const CICLO_COBRO_DSO_MANDANTES = [
  { mandante: 'COPEC S.A.', rubro: 'Estaciones de Servicio (EDS)', dias_aprobacion_ito: '5 días hábiles', dias_emision_hes_oc: '3 días hábiles', dias_pago_factura_sii: '18 días corridos', dso_total_dias: '26 días (Óptimo Ley 21.131 (Conforme) )', riesgo_credito: 'AAA · Sin Mora' },
  { mandante: 'ESMAX DISTRIBUCIÓN SPA (ARAMCO)', rubro: 'Estaciones de Servicio (EDS)', dias_aprobacion_ito: '6 días hábiles', dias_emision_hes_oc: '4 días hábiles', dias_pago_factura_sii: '20 días corridos', dso_total_dias: '30 días (En Plazo Legal (Conforme) )', riesgo_credito: 'AAA · Sin Mora' },
  { mandante: 'Inmobiliarias Comerciales / Strip Centers', rubro: 'Retail y Habilitación Comercial', dias_aprobacion_ito: '7 días hábiles', dias_emision_hes_oc: '4 días hábiles', dias_pago_factura_sii: '22 días corridos', dso_total_dias: '33 días (Controlado)', riesgo_credito: 'AA · Con Garantía' },
];

function exportDsoByMandanteCsv() {
  const lines = ['Mandante_Cliente;Rubro;Dias_Aprobacion_ITO;Dias_Emision_HES_OC;Dias_Pago_SII;Ciclo_Total_DSO;Clasificacion_Riesgo'];
  for (const d of CICLO_COBRO_DSO_MANDANTES) {
    lines.push([
      d.mandante.replace(/;/g, ','),
      d.rubro.replace(/;/g, ','),
      d.dias_aprobacion_ito,
      d.dias_emision_hes_oc,
      d.dias_pago_factura_sii,
      d.dso_total_dias,
      d.riesgo_credito,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ciclo_dso_facturacion_y_recaudacion_mandantes_tocal.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printDsoByMandanteReport() {
  const win = window.open('', '_blank', 'width=940,height=780');
  if (!win) return;
  const rowsHtml = CICLO_COBRO_DSO_MANDANTES.map(d => `<tr>
    <td><strong>${d.mandante}</strong><br><small>${d.rubro}</small></td>
    <td style="text-align:center">${d.dias_aprobacion_ito}</td>
    <td style="text-align:center">${d.dias_emision_hes_oc}</td>
    <td style="text-align:center">${d.dias_pago_factura_sii}</td>
    <td><strong>${d.dso_total_dias}</strong></td>
    <td>${d.riesgo_credito}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Velocidad de Conversión de Avance a Caja (Ciclo DSO por Mandante) — TOCAL</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · VELOCIDAD DE CONVERSIÓN DE AVANCE A CAJA (CICLO DSO POR MANDANTE)</h1>
  <div class="sub">Tiempos Promedio: Presentación EDP a ITO → Emisión HES / OC → Factura Electrónica SII → Abono en Cuenta Corriente</div>
  <table>
    <thead><tr><th>Mandante / Rubro</th><th style="text-align:center">Revisión ITO</th><th style="text-align:center">Emisión HES/OC</th><th style="text-align:center">Pago Factura SII</th><th>Ciclo Total (DSO)</th><th>Solvencia</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body></html>`));
  win.document.close();
  win.focus();
}

function moneyVal(obj) {
  if (!obj) return '—';
  if (typeof obj === 'string' || typeof obj === 'number') return String(obj);
  return currency.value === 'clp' ? (obj.clp ?? '—') : (obj.uf ?? '—');
}

const PIPELINE_LICITACIONES_OFICINA_TECNICA = [
  { codigo_lic: 'LIC-2026-08', proyecto_licitacion: 'Remodelación Integral EDS Copec Ruta 5 Sur — San Carlos', mandante: 'COPEC S.A.', monto_oferta_uf: 14850, costo_directo_78_uf: 11583, gg_9_uf: 1336.5, utilidad_13_uf: 1930.5, etapa_funnel: 'Adjudicada · En Traspaso a Ppto. Objetivo Ondac (Conforme) ' },
  { codigo_lic: 'LIC-2026-09', proyecto_licitacion: 'Construcción Nueva EDS Aramco + Tienda Stop — Los Ángeles', mandante: 'Esmax Red / Aramco', monto_oferta_uf: 19200, costo_directo_78_uf: 14976, gg_9_uf: 1728, utilidad_13_uf: 2496, etapa_funnel: 'Oferta Económica Presentada · Evaluación Mandante' },
  { codigo_lic: 'LIC-2026-10', proyecto_licitacion: 'Normalización Tanques Doble Pared y Marquesina Shell — Curicó', mandante: 'ENEX S.A.', monto_oferta_uf: 11400, costo_directo_78_uf: 8892, gg_9_uf: 1026, utilidad_13_uf: 1482, etapa_funnel: 'En Estudio Cubicaciones y Serie Consultas Oficina Técnica' },
];

function exportTendersPipelineCsv() {
  const lines = ['Codigo_Licitacion;Proyecto_en_Estudio;Mandante;Oferta_Neta_UF;Costo_Directo_Objetivo_78Pct_UF;Gastos_Generales_9Pct_UF;Utilidad_Esperada_13Pct_UF;Etapa_Comercial'];
  for (const l of PIPELINE_LICITACIONES_OFICINA_TECNICA) {
    lines.push([
      l.codigo_lic,
      l.proyecto_licitacion.replace(/;/g, ','),
      l.mandante,
      l.monto_oferta_uf,
      l.costo_directo_78_uf,
      l.gg_9_uf,
      l.utilidad_13_uf,
      l.etapa_funnel,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'pipeline_licitaciones_y_propuestas_oficina_tecnica_tocal.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function printTendersPipelineReport() {
  const win = window.open('', '_blank', 'width=960,height=800');
  if (!win) return;
  const rowsHtml = PIPELINE_LICITACIONES_OFICINA_TECNICA.map(l => `<tr>
    <td><code>${l.codigo_lic}</code></td>
    <td><strong>${l.proyecto_licitacion}</strong><br><small>${l.mandante}</small></td>
    <td style="text-align:right"><strong>UF ${l.monto_oferta_uf.toLocaleString('es-CL')}</strong></td>
    <td style="text-align:right">UF ${l.costo_directo_78_uf.toLocaleString('es-CL')}</td>
    <td style="text-align:right">UF ${l.gg_9_uf.toLocaleString('es-CL')}</td>
    <td style="text-align:right;color:#166534;font-weight:700">UF ${l.utilidad_13_uf.toLocaleString('es-CL')}</td>
    <td><strong>${l.etapa_funnel}</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Comité de Licitaciones, Estudio de Propuestas y Traspaso a Ondac — Constructora Tocal Ltda.</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · PIPELINE DE LICITACIONES PRIVADAS, ESTUDIO DE PROPUESTAS Y TRASPASO A ONDAC</h1>
  <div class="sub">Descriptor Oficial: <code>ENCARGADO DE OFICINA TECNICA.doc</code> · Estructura Meta: Costo Directo 78% · Gastos Generales 9% · Utilidad 13%</div>
  <table>
    <thead><tr><th>Código</th><th>Licitación / Mandante</th><th style="text-align:right">Oferta Neta UF</th><th style="text-align:right">Costo Directo (78%)</th><th style="text-align:right">GG (9%)</th><th style="text-align:right">Utilidad (13%)</th><th>Estado / Traspaso Ondac</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Oficina Técnica</strong><br>Cubicaciones y Estudio de Propuestas</div>
    <div><strong>Gerente de Proyectos TOCAL</strong><br>Gonzalo Castillo</div>
    <div><strong>Gerente General TOCAL</strong><br>Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const params = new URLSearchParams({
      ...(year.value ? { anio: year.value } : {}),
      ...(rubro.value ? { rubro: rubro.value } : {}),
    });
    const res = await api.get('/ventas?' + params.toString());
    data.value = res;
    if (!year.value && res?.year) {
      year.value = res.year;
    }
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

watch(() => [route.path, year.value, rubro.value], load, { immediate: true });
</script>

<template>
  <div class="stack">
    <!-- CABECERA Y CONTROLES DE MONEDA / FILTROS -->
    <div class="page-heading" style="margin-bottom:4px">
      <div class="page-heading__titles">
        <div class="eyebrow">Control Comercial y Facturación</div>
        <h1 class="page-title display">Ventas {{ data?.year || '' }}</h1>
        <p class="page-description">
          Facturación neta de Constructora Tocal Limitada · Las notas de crédito restan automáticamente.
        </p>
      </div>

      <div class="page-actions">
        <!-- Selector UF / Pesos -->
        <div class="segmented" role="group" aria-label="Moneda de las cifras">
          <button
            type="button"
            class="segmented__item"
            :class="{ 'is-active': currency === 'uf' }"
            :aria-pressed="currency === 'uf'"
            @click="currency = 'uf'"
          >
            UF
          </button>
          <button
            type="button"
            class="segmented__item"
            :class="{ 'is-active': currency === 'clp' }"
            :aria-pressed="currency === 'clp'"
            @click="currency = 'clp'"
          >
            Pesos ($)
          </button>
        </div>

        <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px">
          <span>Año</span>
          <select v-model="year" style="min-width:96px">
            <option v-for="y in data?.years || []" :key="y" :value="y">{{ y }}</option>
          </select>
        </label>

        <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px">
          <span>Rubro</span>
          <select v-model="rubro" style="min-width:150px">
            <option value="">Todos los rubros</option>
            <option v-for="[key, label] in data?.rubros || []" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>

        <RouterLink class="btn btn-ghost" to="/ventas/documentos">
          <BookOpen :size="16" />
          <span>Libro de ventas</span>
        </RouterLink>
        <RouterLink class="btn btn-ghost" to="/ventas/importar">
          <FileSpreadsheet :size="16" />
          <span>Importar XLSX</span>
        </RouterLink>
        <RouterLink class="btn btn-primary" to="/ventas/documentos/nuevo">
          <Plus :size="16" />
          <span>Registrar documento</span>
        </RouterLink>
      </div>
    </div>

    <p v-if="error" class="notice bad" role="alert">{{ error }}</p>
    <p v-else-if="loading && !data">Cargando estadísticas comerciales…</p>

    <template v-if="data">
      <!-- FILA 1: KPIS PRINCIPALES (FACTURADO, MISMO PERIODO ANTERIOR, PROYECCIÓN ANUAL) -->
      <div class="exec-kpi-grid" style="grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr))">
        <StatTile
          :label="`Facturado ${data.year}`"
          :value="moneyVal(ov.total)"
          focal
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--orange">
              <TrendingUp :size="20" />
            </span>
          </template>
          <template #hint>
            <span style="display:inline-flex;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>{{ moneyVal(ov.total_alt) }}</strong>
              <span>·</span>
              <span style="display:inline-flex;align-items:center;gap:4px">
                <Calendar :size="12" /> Corte al {{ ov.cutoff }}
              </span>
            </span>
          </template>
        </StatTile>

        <StatTile
          :label="ov.previous_label || `Mismo periodo ${data.year - 1}`"
          :value="moneyVal(ov.previous)"
          :hint="ov.previous_hint"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--blue">
              <Clock :size="20" />
            </span>
          </template>
          <template #hint>
            <span v-if="ov.variation" :class="ov.variation_tone === 'ok' ? 'kpi-trend kpi-trend--up' : 'kpi-trend kpi-trend--bad'">
              {{ ov.variation_tone === 'ok' ? '▲' : '▼' }} {{ ov.variation }} variación · {{ ov.previous_hint }}
            </span>
            <span v-else>{{ ov.previous_hint || 'Sin ventas para comparar' }}</span>
          </template>
        </StatTile>

        <StatTile
          label="Proyección anual"
          :value="moneyVal(ov.projection)"
          :hint="`Promedio mensual ${moneyVal(ov.average)} en ${ov.months_text || 'el año'}`"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--amber">
              <Activity :size="20" />
            </span>
          </template>
        </StatTile>
      </div>

      <!-- FILA 2: KPIS SECUNDARIOS (DOCUMENTOS, NOTAS DE CRÉDITO, CLIENTES, OBRAS) -->
      <div class="exec-kpi-grid">
        <StatTile
          label="Documentos emitidos"
          :value="num(ov.documents ?? data.sales?.documents)"
          :hint="ov.documents_hint"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--blue">
              <FileText :size="20" />
            </span>
          </template>
        </StatTile>

        <StatTile
          label="Notas de crédito"
          :value="moneyVal(ov.credits)"
          :hint="ov.credits_hint"
          :tone="ov.credits_tone"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--red">
              <Receipt :size="20" />
            </span>
          </template>
        </StatTile>

        <StatTile
          label="Clientes facturados"
          :value="num(ov.clients_count ?? data.sales?.clients_count)"
          :hint="ov.top_client ? `Principal: ${ov.top_client}` : `Sin clientes en ${data.year}`"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--orange">
              <Users :size="20" />
            </span>
          </template>
        </StatTile>

        <StatTile
          label="Obras facturadas"
          :value="num(ov.works_count ?? data.sales?.works_count)"
          :hint="`Ticket medio ${ov.ticket || '—'} por factura`"
        >
          <template #icon>
            <span class="kpi-icon kpi-icon--amber">
              <Building2 :size="20" />
            </span>
          </template>
        </StatTile>
      </div>

      <!-- FILA 3: VENTAS POR MES + PARTICIPACIÓN POR RUBRO -->
      <div class="grid-aside" style="grid-template-columns: minmax(0, 1.6fr) minmax(320px, 1fr)">
        <PageCard title="Ventas por mes" :description="ov.monthly_description || `Evolución comparativa en ${currency.toUpperCase()}`">
          <DataChart type="monthly" :data="data.monthly" :currency="currency" :height="320" />
        </PageCard>

        <PageCard title="Por rubro" :description="ov.sectors_description || `Participación sobre lo facturado en ${data.year}`">
          <template v-if="ov.sectors?.length">
            <DataChart type="share" :data="data.share" :currency="currency" :height="185" />
            <ul style="list-style:none;padding:0;margin:12px 0 0;display:grid;gap:10px">
              <li v-for="s in ov.sectors" :key="s.key" style="display:grid;gap:4px">
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:0.8rem">
                  <span style="display:inline-flex;align-items:center;gap:6px;font-weight:650">
                    <i :class="`dot dot-${s.key}`"></i>
                    {{ s.name }}
                    <small class="muted">{{ s.pct }}</small>
                  </span>
                  <strong>{{ moneyVal(s.amount) }}</strong>
                </div>
                <div class="progress-track" style="height:6px">
                  <div class="progress-fill" :style="{ width: `${s.width}%` }"></div>
                </div>
              </li>
            </ul>
          </template>
          <p v-else class="muted">Sin ventas registradas en este año.</p>
        </PageCard>
      </div>

      <!-- FILA 4: HISTÓRICO ANUAL Y RUBROS APILADOS -->
      <div class="grid-2">
        <PageCard title="Ventas por año" description="Serie histórica completa; el año seleccionado se destaca en naranjo">
          <DataChart type="annual" :data="data.annual" :currency="currency" :height="280" />
        </PageCard>

        <PageCard title="Rubros por año" description="Últimos 6 años apilados según especialidad">
          <DataChart type="sector" :data="data.sector" :currency="currency" :height="280" />
        </PageCard>
      </div>

      <!-- FILA 5: RANKING DE PRINCIPALES CLIENTES Y OBRAS FACTURADAS -->
      <div class="grid-2">
        <PageCard title="Principales clientes" :description="ov.clients_description">
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th class="text-center">Docs.</th>
                  <th class="text-right">Neto</th>
                  <th>Participación</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="c in ov.clients || []" :key="c.rut + c.name">
                  <td>
                    <strong style="display:block">{{ c.name }}</strong>
                    <small class="muted">{{ c.rut }}</small>
                  </td>
                  <td class="text-center">{{ c.documents }}</td>
                  <td class="text-right"><strong>{{ moneyVal(c.amount) }}</strong></td>
                  <td style="min-width:130px">
                    <div style="display:flex;align-items:center;gap:8px">
                      <div class="progress-track" style="flex:1;height:6px">
                        <div class="progress-fill" :style="{ width: `${c.width}%` }"></div>
                      </div>
                      <span style="font-size:0.75rem;font-weight:650;min-width:42px;text-align:right">{{ c.pct }}</span>
                    </div>
                  </td>
                </tr>
                <tr v-if="!ov.clients?.length">
                  <td colspan="4" class="muted">Sin ventas registradas en {{ data.year }}.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="ov.more_clients" class="muted" style="margin-top:10px;font-size:0.78rem">
            Y {{ ov.more_clients }} cliente(s) más en el libro de ventas.
          </p>
        </PageCard>

        <PageCard title="Obras facturadas" :description="ov.works_description">
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Obra</th>
                  <th>Cliente</th>
                  <th class="text-center">Docs.</th>
                  <th class="text-right">Neto</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="w in ov.works || []" :key="w.name + w.client">
                  <td><strong>{{ w.name }}</strong></td>
                  <td class="muted">{{ w.client }}</td>
                  <td class="text-center">{{ w.documents }}</td>
                  <td class="text-right"><strong>{{ moneyVal(w.amount) }}</strong></td>
                </tr>
                <tr v-if="!ov.works?.length">
                  <td colspan="4" class="muted">Sin obras facturadas en {{ data.year }}.</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="ov.more_works" class="muted" style="margin-top:10px;font-size:0.78rem">
            Y {{ ov.more_works }} obra(s) más en el libro de ventas.
          </p>
        </PageCard>
      </div>

      <!-- FASE 9 BLOQUE 4 (DASHBOARD VENTAS TOCAL 2026 REV01.xlsx): DESEMPEÑO TRIMESTRAL Q1-Q4 -->
      <PageCard
        v-if="data.quarters?.length"
        :title="`Concentración Trimestral de Facturación ${data.year} (Q1 – Q4)`"
        description="Evolución por trimestre comercial en UF, Pesos ($) y volumen de documentos emitidos"
      >
        <div class="stat-grid cols-4">
          <div
            v-for="q in data.quarters"
            :key="q.quarter"
            class="card"
            style="padding:14px;border-top:3px solid #ea580c"
          >
            <div style="display:flex;justify-content:space-between;align-items:center">
              <strong style="font-size:0.9rem;color:#0f172a">{{ q.label }}</strong>
              <span class="badge">{{ q.documents }} docs</span>
            </div>
            <div style="font-size:1.25rem;font-weight:800;margin-top:6px;color:#ea580c">
              UF {{ num(q.uf) }}
            </div>
            <small class="muted">$ {{ num(q.clp) }} CLP</small>
          </div>
        </div>
      </PageCard>

      <!-- FASE 5 Y FASE 15 (DASHBOARD VENTAS TOCAL 2026 REV01.xlsx): BACKLOG COMERCIAL CONTRATADO VS. FACTURADO EDP EN UF Y RETENCIONES 5% POR LIBERAR -->
      <PageCard
        v-if="data.backlog_comercial?.obras?.length"
        title="Backlog Comercial, Flujo Proyectado y Fondo de Retenciones (5%) por Obra"
        description="Cruce ejecutivo entre el monto total contratado (incluyendo adicionales aprobados), lo cursado en Estados de Pago, el Fondo de Retenciones 5% por liberar en Recepción Final y el saldo por facturar"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printBacklogAndRetentionsReport">
              Informe Cartera y Retenciones 5% (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportBacklogComercialCsv">
              Exportar Backlog y Retenciones (CSV)
            </button>
          </div>
        </template>
        <div class="stat-grid cols-4" style="margin-bottom:16px">
          <StatTile
            label="Total Cartera Contratada"
            :value="`UF ${num(data.backlog_comercial.total_contratado_uf)}`"
            hint="Contratos base + adicionales aprobados"
          />
          <StatTile
            label="Total Cursado / Facturado EDP"
            :value="`UF ${num(data.backlog_comercial.total_facturado_uf)}`"
            hint="Estados de pago aprobados y facturados"
            tone="ok"
          />
          <StatTile
            label="Fondo Retenciones 5% por Liberar"
            :value="`UF ${num(totalRetencionesPorLiberarUf, 2)}`"
            hint="Garantía retenida liberable contra Recepción DOM/SEC"
            tone="warn"
          />
          <StatTile
            label="Backlog Pendiente por Facturar"
            :value="`UF ${num(data.backlog_comercial.total_por_facturar_uf)}`"
            hint="Flujo futuro disponible en contratos vigentes"
            focal
          />
        </div>
        <div class="tbl-wrap">
          <table class="tbl">
            <thead>
              <tr>
                <th>Obra / Proyecto</th>
                <th>Mandante</th>
                <th class="text-right">Contrato Base (UF)</th>
                <th class="text-right">Adicionales Aprob. (UF)</th>
                <th class="text-right">Total Vigente (UF)</th>
                <th class="text-right">Cursado EDP (UF)</th>
                <th class="text-right">Retención 5% (UF)</th>
                <th class="text-right">Backlog por Facturar (UF)</th>
                <th>% Facturado</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="ob in data.backlog_comercial.obras" :key="ob.obra_id">
                <td><strong>{{ ob.obra_nombre }}</strong></td>
                <td class="muted">{{ ob.mandante }}</td>
                <td class="text-right">UF {{ num(ob.contrato_base_uf) }}</td>
                <td class="text-right">UF {{ num(ob.adicionales_aprobados_uf) }}</td>
                <td class="text-right"><strong>UF {{ num(ob.contrato_total_uf) }}</strong></td>
                <td class="text-right" style="color:#15803d;font-weight:700">UF {{ num(ob.cursado_edp_uf) }}</td>
                <td class="text-right" style="color:#b45309;font-weight:700">UF {{ num((ob.cursado_edp_uf || 0) * 0.05, 2) }}</td>
                <td class="text-right" style="color:#ea580c;font-weight:800">UF {{ num(ob.saldo_por_facturar_uf) }}</td>
                <td style="min-width:120px">
                  <div style="display:flex;align-items:center;gap:8px">
                    <div class="progress-track" style="flex:1;height:6px">
                      <div class="progress-fill" :style="{ width: `${Math.min(100, ob.pct_facturado)}%` }"></div>
                    </div>
                    <span style="font-size:0.75rem;font-weight:700">{{ ob.pct_facturado }}%</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <!-- FASE 30 BLOQUE 1: CONTROL DE BOLETAS DE GARANTÍA BANCARIAS, PÓLIZAS EN UF Y POST-VENTA -->
      <PageCard
        title="Custodia de Boletas de Garantía Bancarias, Pólizas de Seguro y Liberación de Línea de Crédito (UF)"
        description="Seguimiento de cauciones entregadas a mandantes por Anticipo, Fiel Cumplimiento de Contrato (FCC) y Correcta Ejecución de Obra / Post-Venta"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printGuaranteeBondsReport">
              Informe Boletas de Garantía (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportGuaranteeBondsCsv">
              Exportar Garantías (CSV)
            </button>
          </div>
        </template>
        <div class="tbl-wrap">
          <table class="tbl" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Código</th>
                <th>Obra / Mandante</th>
                <th>Tipo de Garantía / Emisor</th>
                <th class="text-right">Monto Caución</th>
                <th>Vencimiento</th>
                <th>Hito de Devolución / Canje</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="bg in BOLETAS_GARANTIA_POLIZAS" :key="bg.codigo">
                <td><code>{{ bg.codigo }}</code></td>
                <td><strong>{{ bg.obra }}</strong><br><small class="muted">{{ bg.mandante }}</small></td>
                <td><strong>{{ bg.tipo_garantia }}</strong><br><small class="muted">{{ bg.entidad_emisora }}</small></td>
                <td class="text-right"><strong>UF {{ num(bg.monto_uf) }}</strong></td>
                <td>{{ bg.fecha_vencimiento }}</td>
                <td class="muted">{{ bg.hito_devolucion }}</td>
                <td><span class="badge" style="background:#fef3c7;color:#b45309;font-weight:700">{{ bg.estado }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <!-- FASE 36 BLOQUE 4: VELOCIDAD DE CONVERSIÓN DE AVANCE A CAJA (CICLO DSO POR MANDANTE) -->
      <PageCard
        title="Velocidad de Conversión de Avance a Caja (`Ciclo DSO: Revisión ITO → HES/OC → Factura SII → Pago Bancario`)"
        description="Monitoreo de tiempos reales de aprobación de Estados de Pago y abono en cuenta corriente por mandante (Ley N° 21.131)"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printDsoByMandanteReport">
              Informe Ciclo DSO Mandantes (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportDsoByMandanteCsv">
              Exportar DSO (CSV)
            </button>
          </div>
        </template>
        <div class="tbl-wrap">
          <table class="tbl" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Mandante / Cliente Principal</th>
                <th class="text-center">1. Revisión ITO</th>
                <th class="text-center">2. Emisión HES / OC</th>
                <th class="text-center">3. Pago Factura SII</th>
                <th>Ciclo Total (`DSO`)</th>
                <th>Clasificación Solvencia</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="dso in CICLO_COBRO_DSO_MANDANTES" :key="dso.mandante">
                <td><strong>{{ dso.mandante }}</strong><br><small class="muted">{{ dso.rubro }}</small></td>
                <td class="text-center">{{ dso.dias_aprobacion_ito }}</td>
                <td class="text-center">{{ dso.dias_emision_hes_oc }}</td>
                <td class="text-center">{{ dso.dias_pago_factura_sii }}</td>
                <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ dso.dso_total_dias }}</span></td>
                <td><strong>{{ dso.riesgo_credito }}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <!-- FASE 39 BLOQUE 1: PIPELINE DE LICITACIONES PRIVADAS, ESTUDIO DE PROPUESTAS Y TRASPASO A PRESUPUESTO OBJETIVO ONDAC -->
      <PageCard
        title="Pipeline de Licitaciones Privadas, Estudio de Propuestas y Traspaso a `Presupuesto Objetivo Ondac` (`ENCARGADO DE OFICINA TECNICA.doc`)"
        description="Seguimiento comercial de ofertas en estudio para COPEC, Esmax/Aramco y ENEX, desglosando Costo Directo Objetivo (78%), Gastos Generales (9%) y Utilidad Esperada (13%)"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printTendersPipelineReport">
              Acta Comité Licitaciones (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportTendersPipelineCsv">
              Exportar Pipeline (CSV)
            </button>
          </div>
        </template>
        <div class="tbl-wrap">
          <table class="tbl" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Código</th>
                <th>Licitación / Proyecto en Estudio</th>
                <th class="text-right">Oferta Neta UF</th>
                <th class="text-right">Costo Directo (`78%`)</th>
                <th class="text-right">Gastos Grales. (`9%`)</th>
                <th class="text-right">Utilidad (`13%`)</th>
                <th>Estado Comercial / Traspaso `Ondac`</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="lic in PIPELINE_LICITACIONES_OFICINA_TECNICA" :key="lic.codigo_lic">
                <td><code>{{ lic.codigo_lic }}</code></td>
                <td><strong>{{ lic.proyecto_licitacion }}</strong><br><small class="muted">{{ lic.mandante }}</small></td>
                <td class="text-right"><strong>UF {{ num(lic.monto_oferta_uf) }}</strong></td>
                <td class="text-right">UF {{ num(lic.costo_directo_78_uf) }}</td>
                <td class="text-right">UF {{ num(lic.gg_9_uf, 1) }}</td>
                <td class="text-right" style="color:#166534;font-weight:700">UF {{ num(lic.utilidad_13_uf, 1) }}</td>
                <td>
                  <span
                    class="badge"
                    :style="lic.etapa_funnel.includes(' (Conforme) ') ? 'background:#dcfce7;color:#166534;font-weight:700' : 'background:#e0f2fe;color:#0369a1;font-weight:700'"
                  >
                    {{ lic.etapa_funnel }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>
    </template>
  </div>
</template>
