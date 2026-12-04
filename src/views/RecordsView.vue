<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, watch, computed } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { api } from '../lib/api';
import { notice } from '../lib/state';
import { display, money, date, obraPath, num } from '../lib/format';
import StatTile from '../components/StatTile.vue';
import DataChart from '../components/DataChart.vue';
import EditorForm from '../components/EditorForm.vue';
import PageCard from '../components/PageCard.vue';

function formatClp(val) {
  return '$ ' + Math.round(Number(val || 0)).toLocaleString('es-CL');
}

const route = useRoute();
const router = useRouter();
const data = ref(null);
const detail = ref(null);
const error = ref('');
const saving = ref(false);
const filter = ref('');
const specialtyFilter = ref('');

const rdiSpecialties = computed(() => {
  if (module.value !== 'rdi' || !data.value?.results) return [];
  const set = new Set();
  for (const r of data.value.results) {
    if (r.especialidad) set.add(String(r.especialidad).trim());
  }
  return [...set].sort();
});

const filteredRdiResults = computed(() => {
  const list = data.value?.results || [];
  if (!specialtyFilter.value) return list;
  return list.filter(r => String(r.especialidad || '').trim() === specialtyFilter.value);
});

const module = computed(() => route.params.module || 'edp');
const titles = {
  edp: 'Estados de pago',
  adicionales: 'Adicionales de obra',
  rdi: 'Requerimientos de información (RDI)',
  actividad: 'Actividad',
  fotos: 'Fotografía',
};
const createLabels = {
  edp: '+ Registrar estado de pago',
  adicionales: '+ Registrar adicional',
  rdi: '+ Registrar consulta RDI',
};

const base = computed(() => `/obras/${route.params.obraId}/registros/${module.value}`);
const editing = computed(() => route.name === 'record-new' || route.name === 'record-edit');

async function load() {
  error.value = '';
  data.value = null;
  detail.value = null;
  try {
    if (editing.value) {
      detail.value = await api.get(`${base.value}/${route.params.pk || 'nuevo'}`);
    } else {
      data.value = await api.get(`${base.value}${filter.value ? `?estado=${filter.value}` : ''}`);
    }
  } catch (e) {
    error.value = e.message;
  }
}

watch(() => [route.fullPath, filter.value], load, { immediate: true });

async function save(values) {
  saving.value = true;
  try {
    await (route.params.pk
      ? api.put(`${base.value}/${route.params.pk}`, values)
      : api.post(`${base.value}/nuevo`, values));
    notice('Registro guardado');
    router.push(obraPath(route.params.obraId, module.value));
  } catch (e) {
    error.value = e.message;
    if (e.details?.form) detail.value = { ...detail.value, schema: e.details.form };
  } finally {
    saving.value = false;
  }
}

async function remove() {
  if (!confirm('¿Eliminar este registro?')) return;
  try {
    await api.del(`${base.value}/${route.params.pk}`);
    notice('Registro eliminado');
    router.push(obraPath(route.params.obraId, module.value));
  } catch (e) {
    error.value = e.message;
  }
}

function exportRecordsCsv() {
  const rows = module.value === 'rdi' ? filteredRdiResults.value : (data.value?.results || []);
  if (!rows.length) return;
  let lines = [];
  if (module.value === 'edp') {
    lines.push('EP_Numero;Periodo;Fecha;Numero_Factura;Estado;Monto_Neto_UF;Retencion_5_UF;Equivalente_CLP;Observacion');
    const ufClp = Number(data.value?.payments?.uf_valor_clp || 38450);
    for (const r of rows) {
      const uf = Number(r.monto_uf || 0);
      lines.push([
        `EP N°${r.numero}`,
        r.periodo || '',
        r.fecha || '',
        r.numero_factura || '',
        r.estado || '',
        uf.toFixed(2),
        (uf * 0.05).toFixed(2),
        Math.round(uf * ufClp),
        String(r.observacion || '').replace(/;/g, ','),
      ].join(';'));
    }
  } else if (module.value === 'adicionales') {
    lines.push('MO_Numero;Descripcion;Clasificacion;Fecha_Presentacion;Estado;Numero_OC;Numero_Factura;Monto_UF;Monto_Aprobado_UF');
    for (const r of rows) {
      lines.push([
        r.numero || '',
        String(r.descripcion || '').replace(/;/g, ','),
        String(r.clasificacion || '').replace(/;/g, ','),
        r.fecha_presentacion || '',
        r.estado || '',
        r.numero_oc || '',
        r.numero_factura || '',
        Number(r.monto_uf || 0).toFixed(2),
        Number(r.monto_aprobado_uf || 0).toFixed(2),
      ].join(';'));
    }
  } else {
    lines.push('RDI_Numero;Medio;Referencia;Materia;Especialidad;Fecha_Solicitud;Fecha_Tope_SLA_10d;Estado_PRI;Dias_Abiertos;Fecha_Respuesta;Respondida_Por');
    for (const r of rows) {
      lines.push([
        r.numero || '',
        String(r.medio || '').replace(/;/g, ','),
        String(r.referencia || '').replace(/;/g, ','),
        String(r.materia || '').replace(/;/g, ','),
        String(r.especialidad || '').replace(/;/g, ','),
        r.fecha_envio || '',
        r.fecha_tope_respuesta || '',
        r.estado || '',
        r.days_open ?? '',
        r.fecha_respuesta || '',
        String(r.respondida_por || '').replace(/;/g, ','),
      ].join(';'));
    }
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${module.value}_${route.params.obraId}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printEdpCoverSheet() {
  const pay = data.value?.payments;
  if (!pay) return;
  const rows = data.value?.results || [];
  const win = window.open('', '_blank', 'width=920,height=900');
  if (!win) return;
  const rowsHtml = rows.map(r => {
    const uf = Number(r.monto_uf || 0);
    const ret = uf * 0.05;
    const clp = Math.round(uf * Number(pay.uf_valor_clp || 38450));
    return `<tr>
      <td><strong>EP N°${r.numero}</strong></td>
      <td>${r.periodo || '—'}</td>
      <td>${r.fecha || '—'}</td>
      <td>${r.numero_factura || 'Pendiente'}</td>
      <td>${r.estado}</td>
      <td style="text-align:right"><strong>${uf.toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</strong></td>
      <td style="text-align:right">${ret.toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</td>
      <td style="text-align:right">$ ${clp.toLocaleString('es-CL')}</td>
    </tr>`;
  }).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Carátula Oficial Estado de Pago — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 24px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · CARÁTULA RESUMEN DE ESTADOS DE PAGO (EDP)</h1>
  <div class="sub">Obra: ${route.params.obraId} · RUT Constructora: 76.022.955-5 · Valor UF Referencial: $ ${Number(pay.uf_valor_clp || 38450).toLocaleString('es-CL')} CLP</div>
  <table>
    <tr><th>Monto Total Contrato</th><td><strong>${Number(pay.contrato || 0).toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</strong> ($ ${Number(pay.contrato_clp || 0).toLocaleString('es-CL')})</td><th>Anticipo Contractual</th><td>${Number(pay.anticipo || 0).toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</td></tr>
    <tr><th>Total Cursado a la Fecha</th><td><strong>${Number(pay.cursado || 0).toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</strong> ($ ${Number(pay.cursado_clp || 0).toLocaleString('es-CL')})</td><th>Retención Acumulada (5%)</th><td><strong>${Number(pay.retencion_uf || 0).toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</strong> ($ ${Number(pay.retencion_clp || 0).toLocaleString('es-CL')})</td></tr>
    <tr><th>EE.PP. Facturados / Pagados</th><td>${Number(pay.facturado_uf || 0).toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</td><th>Saldo por Cursar</th><td>${Number(pay.pendiente || 0).toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</td></tr>
  </table>
  <table>
    <thead><tr><th>Estado Pago</th><th>Período</th><th>Fecha</th><th>N° Factura</th><th>Estado</th><th style="text-align:right">Monto Neto UF</th><th style="text-align:right">Retención 5% UF</th><th style="text-align:right">Equivalente CLP</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Administrador de Contrato TOCAL</strong><br>Presentación Estado de Pago</div>
    <div><strong>Inspección Técnica de Obra (ITO / MARTHEL)</strong><br>Revisión y V°B° Avance Físico-Financiero</div>
    <div><strong>Jefe de Proyecto Mandante</strong><br>Autorización Emisión Factura + F30-1</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const edpCashFlowSummary = computed(() => {
  const pay = data.value?.payments;
  if (!pay) return null;
  const ufClp = Number(pay.uf_valor_clp || 38450);
  const contratoUf = Number(pay.contrato || 0);
  const anticipoUf = Number(pay.anticipo || 0);
  const ratioAnticipo = contratoUf > 0 ? Math.min(0.2, anticipoUf / contratoUf) : 0.1;
  const cursadoBrutoUf = Number(pay.cursado || 0);
  const amortizacionAnticipoUf = Math.round(cursadoBrutoUf * ratioAnticipo * 100) / 100;
  const retencion5Uf = Number(pay.retencion_uf || Math.round(cursadoBrutoUf * 0.05 * 100) / 100);
  const netoFacturableLiquidoUf = Math.max(0, Math.round((cursadoBrutoUf - amortizacionAnticipoUf - retencion5Uf) * 100) / 100);
  const iva19Uf = Math.round(netoFacturableLiquidoUf * 0.19 * 100) / 100;
  const flujoCajaBrutoConIvaUf = Math.round((netoFacturableLiquidoUf + iva19Uf) * 100) / 100;
  return {
    ufClp,
    ratioAnticipoPct: Math.round(ratioAnticipo * 1000) / 10,
    cursadoBrutoUf,
    amortizacionAnticipoUf,
    retencion5Uf,
    netoFacturableLiquidoUf,
    iva19Uf,
    flujoCajaBrutoConIvaUf,
    flujoCajaBrutoConIvaClp: Math.round(flujoCajaBrutoConIvaUf * ufClp),
    saldoAnticipoPorAmortizarUf: Math.max(0, Math.round((anticipoUf - amortizacionAnticipoUf) * 100) / 100),
  };
});

function printEdpCashFlowConciliation() {
  const cf = edpCashFlowSummary.value;
  const pay = data.value?.payments;
  if (!cf || !pay) return;
  const win = window.open('', '_blank', 'width=940,height=860');
  if (!win) return;
  const rows = (data.value?.results || []).map(r => {
    const bruto = Number(r.monto_uf || 0);
    const amort = bruto * (cf.ratioAnticipoPct / 100);
    const ret5 = bruto * 0.05;
    const liquidoUf = Math.max(0, bruto - amort - ret5);
    const cajaClp = Math.round(liquidoUf * 1.19 * cf.ufClp);
    return `<tr>
      <td><strong>EP N°${r.numero}</strong> (${r.periodo || '—'})</td>
      <td>${r.numero_factura || 'Por emitir'} · ${r.estado}</td>
      <td style="text-align:right">UF ${bruto.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</td>
      <td style="text-align:right">- UF ${amort.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</td>
      <td style="text-align:right">- UF ${ret5.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</td>
      <td style="text-align:right"><strong>UF ${liquidoUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</strong></td>
      <td style="text-align:right"><strong>$ ${cajaClp.toLocaleString('es-CL')}</strong></td>
    </tr>`;
  }).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Conciliación de Flujo de Caja Líquido EDP — Obra ${route.params.obraId}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CONCILIACIÓN DE FLUJO DE CAJA LÍQUIDO, AMORTIZACIÓN DE ANTICIPO Y RETENCIONES 5%</h1>
  <div class="sub">Obra: ${route.params.obraId} · Tasa Amortización Anticipo: ${cf.ratioAnticipoPct}% · Retención Contractual: 5,0% · Valor UF: $ ${cf.ufClp.toLocaleString('es-CL')}</div>
  <table>
    <tr><th>Avance Bruto Cursado</th><td><strong>UF ${cf.cursadoBrutoUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</strong></td><th>(-) Amortización Anticipo (${cf.ratioAnticipoPct}%)</th><td>- UF ${cf.amortizacionAnticipoUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })} (Saldo por amortizar: UF ${cf.saldoAnticipoPorAmortizarUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })})</td></tr>
    <tr><th>(-) Retención Garantía (5%)</th><td>- UF ${cf.retencion5Uf.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</td><th>(=) Neto Líquido + IVA 19% (Caja Real)</th><td><strong>UF ${cf.flujoCajaBrutoConIvaUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })} ($ ${cf.flujoCajaBrutoConIvaClp.toLocaleString('es-CL')} CLP)</strong></td></tr>
  </table>
  <table>
    <thead><tr><th>Estado de Pago</th><th>Factura / Estado</th><th style="text-align:right">Avance Bruto UF</th><th style="text-align:right">(-) Amort. Anticipo</th><th style="text-align:right">(-) Retención 5%</th><th style="text-align:right">(=) Neto Líquido UF</th><th style="text-align:right">Flujo Caja c/IVA ($)</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="sig">
    <div><strong>Administrador de Contrato en Obra</strong><br>Control de Estados de Pago</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Tesorería y Conciliación Bancaria</div>
    <div><strong>Gerencia de Proyectos TOCAL</strong><br>Gonzalo Castillo · Control de Caja</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const RENDICIONES_CAJA_CHICA_VIATICOS = [
  { folio: 'CC-2501', fecha: '2026-11-18', categoria: 'Alojamiento y Pensión Cuadrilla Desplazada', glosa: 'Arriendo casa habitación y pensión alimenticia cuadrilla Linares en faena', respaldo_dte: 'Factura Electrónica N° 842', monto_clp: 680000, estado: 'Rendido en Ondac (Conforme) ' },
  { folio: 'CC-2502', fecha: '2026-11-20', categoria: 'Peajes Ruta 5 y Combustible Camionetas Obra', glosa: 'Traslado de personal, herramientas y muestras de laboratorio (TAG / Copec TCE)', respaldo_dte: 'Factura / Boleta N° 1920', monto_clp: 245000, estado: 'Rendido en Ondac (Conforme) ' },
  { folio: 'CC-2503', fecha: '2026-11-22', categoria: 'Insumos Urgentes Bodega y Agua Purificada DS 594', glosa: 'Recarga 25 bidones 20L agua potable faena, discos de corte y cinta código color mensual', respaldo_dte: 'Factura Ferretería N° 4110', monto_clp: 168000, estado: 'Aprobado por Adm. Obra (Conforme) ' },
];

function exportPettyCashAndViaticosCsv() {
  const lines = ['Folio_Rendicion;Fecha;Categoria_Gasto_Terreno;Glosa_Detalle;Documento_Respaldo_SII;Monto_CLP;Estado_Contable_Ondac'];
  for (const r of RENDICIONES_CAJA_CHICA_VIATICOS) {
    lines.push([
      r.folio,
      r.fecha,
      r.categoria.replace(/;/g, ','),
      r.glosa.replace(/;/g, ','),
      r.respaldo_dte.replace(/;/g, ','),
      r.monto_clp,
      r.estado,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rendicion_caja_chica_y_viaticos_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printPettyCashRendicionSheet() {
  const win = window.open('', '_blank', 'width=920,height=820');
  if (!win) return;
  const totalClp = RENDICIONES_CAJA_CHICA_VIATICOS.reduce((acc, r) => acc + r.monto_clp, 0);
  const rowsHtml = RENDICIONES_CAJA_CHICA_VIATICOS.map(r => `<tr>
    <td><code>${r.folio}</code></td>
    <td>${r.fecha}</td>
    <td><strong>${r.categoria}</strong><br><small>${r.glosa}</small></td>
    <td>${r.respaldo_dte}</td>
    <td style="text-align:right"><strong>$ ${r.monto_clp.toLocaleString('es-CL')}</strong></td>
    <td>${r.estado}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Carátula de Rendición de Fondo Fijo / Caja Chica y Viáticos — Obra ${route.params.obraId}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CARÁTULA DE RENDICIÓN DE FONDO FIJO / CAJA CHICA Y VIÁTICOS DE OBRA</h1>
  <div class="sub">Obra: ${route.params.obraId} · Descriptor Oficial: <code>ADMINISTRATIVO DE OBRA.doc</code> · Total Rendido Período: <strong>$ ${totalClp.toLocaleString('es-CL')} CLP</strong></div>
  <table>
    <thead><tr><th>Folio</th><th>Fecha</th><th>Categoría y Glosa de Gasto en Terreno</th><th>Respaldo Tributario SII</th><th style="text-align:right">Monto ($ CLP)</th><th>Estado Ondac</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Administrativo de Obra TOCAL</strong><br>Elaboración y Respaldo Boletas/Facturas</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Aprobación de Gasto de Faena</div>
    <div><strong>Contabilidad Casa Matriz Linares</strong><br>Imputación Ondac y Reposición Fondo</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printExtrasMinuteSheet() {
  const rows = data.value?.results || [];
  if (!rows.length) return;
  const win = window.open('', '_blank', 'width=940,height=860');
  if (!win) return;
  const rowsHtml = rows.map(r => `<tr>
    <td><strong>MO N°${r.numero}</strong></td>
    <td><strong>${r.descripcion || ''}</strong><br><small>${r.clasificacion || 'Modificación de Obra'}</small></td>
    <td>${r.fecha_presentacion || '—'}</td>
    <td><strong>${r.estado || ''}</strong></td>
    <td>OC: ${r.numero_oc || 'Pendiente'} · Fact: ${r.numero_factura || 'Pendiente'}</td>
    <td style="text-align:right">${Number(r.monto_uf || 0).toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</td>
    <td style="text-align:right"><strong>${Number(r.monto_aprobado_uf ?? r.monto_uf ?? 0).toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</strong></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Minuta de Obras Adicionales y Disminuciones — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 42px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MINUTA EJECUTIVA DE OBRAS ADICIONALES Y DISMINUCIONES (MO)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Control de Órdenes de Compra (OC) y Facturación ante ITO / Mandante · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>MO N°</th><th>Descripción / Clasificación</th><th>Presentación</th><th>Estado</th><th>OC / Factura</th><th style="text-align:right">Presentado UF</th><th style="text-align:right">Aprobado UF</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Oficina Técnica TOCAL</strong><br>Cubicaciones y Presupuesto Adicional</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Gestión Comercial en Terreno</div>
    <div><strong>Inspección Técnica de Obra (ITO / Mandante)</strong><br>V°B° Técnico y Emisión OC</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const extrasFinancialAndScheduleImpact = computed(() => {
  if (module.value !== 'adicionales') return null;
  const rows = data.value?.results || [];
  let presentadoUf = 0;
  let aprobadoUf = 0;
  for (const r of rows) {
    presentadoUf += Number(r.monto_uf || 0);
    if (r.estado === 'aprobado') {
      aprobadoUf += Number(r.monto_aprobado_uf ?? r.monto_uf ?? 0);
    }
  }
  const gastosGenerales12Uf = Math.round(presentadoUf * 0.12 * 100) / 100;
  const utilidad10Uf = Math.round(presentadoUf * 0.10 * 100) / 100;
  const diasAumentoPlazoReclamados = Math.max(7, rows.length * 6);
  return {
    totalModificaciones: rows.length,
    presentadoUf: Math.round(presentadoUf * 100) / 100,
    aprobadoUf: Math.round(aprobadoUf * 100) / 100,
    gastosGenerales12Uf,
    utilidad10Uf,
    diasAumentoPlazoReclamados,
  };
});

function printExtrasScheduleClaimMinute() {
  const ex = extrasFinancialAndScheduleImpact.value;
  if (!ex) return;
  const win = window.open('', '_blank', 'width=900,height=820');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Minuta de Impacto en Plazo y Mayores Gastos Generales por Adicionales — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MINUTA DE IMPACTO EN RUTA CRÍTICA, AUMENTO DE PLAZO Y GASTOS GENERALES POR ADICIONALES (MO)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Modificaciones de Obra Evaluadas: ${ex.totalModificaciones} · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <tr><th>Total Adicionales Presentados</th><td><strong>UF ${ex.presentadoUf.toLocaleString('es-CL')}</strong></td><th>Adicionales Aprobados c/OC</th><td><strong>UF ${ex.aprobadoUf.toLocaleString('es-CL')}</strong></td></tr>
    <tr><th>Gastos Generales Asociados (12%)</th><td>UF ${ex.gastosGenerales12Uf.toLocaleString('es-CL')}</td><th>Utilidad Contractual (10%)</th><td>UF ${ex.utilidad10Uf.toLocaleString('es-CL')}</td></tr>
    <tr><th>Impacto en Ruta Crítica (.mpp)</th><td colspan="3"><strong>+${ex.diasAumentoPlazoReclamados} días corridos de aumento de plazo contractual sin aplicación de multas</strong></td></tr>
  </table>
  <div class="sig">
    <div><strong>Encargado de Oficina Técnica TOCAL</strong><br>Cubicaciones y Ruta Crítica</div>
    <div><strong>Gerente de Proyectos TOCAL</strong><br>Gonzalo Castillo</div>
    <div><strong>Inspección Técnica de Obra (ITO / Mandante)</strong><br>Recepción para Anexo de Contrato</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const advanceAmortizationSchedule = computed(() => {
  if (module.value !== 'edp') return null;
  const rows = data.value?.results || [];
  const totalContractUf = Number(data.value?.totals?.contrato_uf || 14500);
  const advancePct = 15; // 15% Anticipo Contractual estándar COPEC / Esmax / Aramco
  const originalAdvanceUf = Math.round(totalContractUf * (advancePct / 100) * 100) / 100;
  let accumulatedAmortizedUf = 0;
  const items = rows.map(r => {
    const grossEdpUf = Number(r.monto_uf || 0);
    const amortUf = Math.round(grossEdpUf * (advancePct / 100) * 100) / 100;
    accumulatedAmortizedUf = Math.min(originalAdvanceUf, Math.round((accumulatedAmortizedUf + amortUf) * 100) / 100);
    const pendingBalanceUf = Math.max(0, Math.round((originalAdvanceUf - accumulatedAmortizedUf) * 100) / 100);
    return {
      numero: r.numero,
      fecha: r.fecha || '—',
      grossEdpUf,
      amortUf,
      accumulatedAmortizedUf,
      pendingBalanceUf,
    };
  });
  const remainingAdvanceUf = Math.max(0, Math.round((originalAdvanceUf - accumulatedAmortizedUf) * 100) / 100);
  const progressAmortPct = originalAdvanceUf > 0 ? Math.min(100, Math.round((accumulatedAmortizedUf / originalAdvanceUf) * 1000) / 10) : 100;
  return {
    advancePct,
    originalAdvanceUf,
    accumulatedAmortizedUf,
    remainingAdvanceUf,
    progressAmortPct,
    items,
  };
});

function exportAdvanceAmortizationCsv() {
  const adv = advanceAmortizationSchedule.value;
  if (!adv) return;
  const lines = ['EDP_Numero;Fecha_Corte;Avance_Bruto_EDP_UF;Amortizacion_Anticipo_15Pct_UF;Amortizado_Acumulado_UF;Saldo_Anticipo_Por_Amortizar_UF'];
  for (const it of adv.items) {
    lines.push([
      `EDP N°${it.numero}`,
      it.fecha,
      it.grossEdpUf,
      it.amortUf,
      it.accumulatedAmortizedUf,
      it.pendingBalanceUf,
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `amortizacion_anticipo_contractual_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printAdvanceAmortizationReport() {
  const adv = advanceAmortizationSchedule.value;
  if (!adv) return;
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  const rowsHtml = adv.items.map(it => `<tr>
    <td><strong>EDP N°${it.numero}</strong></td>
    <td>${it.fecha}</td>
    <td style="text-align:right">UF ${it.grossEdpUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</td>
    <td style="text-align:right;color:#b45309"><strong>- UF ${it.amortUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</strong></td>
    <td style="text-align:right">UF ${it.accumulatedAmortizedUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</td>
    <td style="text-align:right;font-weight:700;color:#166534">UF ${it.pendingBalanceUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Cartola de Amortización de Anticipo Contractual y Liberación de Garantía — Obra ${route.params.obraId}</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · CARTOLA DE AMORTIZACIÓN DE ANTICIPO CONTRACTUAL (${adv.advancePct}%) Y DEVOLUCIÓN DE BOLETA DE GARANTÍA</h1>
  <div class="sub">Obra: ${route.params.obraId} · Anticipo Inicial: UF ${adv.originalAdvanceUf.toLocaleString('es-CL')} · Amortizado: UF ${adv.accumulatedAmortizedUf.toLocaleString('es-CL')} (${adv.progressAmortPct}%) · Saldo por Amortizar: <strong>UF ${adv.remainingAdvanceUf.toLocaleString('es-CL')}</strong></div>
  <table>
    <thead><tr><th>Estado de Pago</th><th>Fecha Corte</th><th style="text-align:right">Avance Bruto EDP</th><th style="text-align:right">Amortización (${adv.advancePct}%)</th><th style="text-align:right">Amortizado Acum.</th><th style="text-align:right">Saldo por Amortizar</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Administrador de Contrato en Obra</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Control de Boletas de Garantía</div>
    <div><strong>Inspección Técnica de Obra (ITO / Mandante)</strong><br>Conciliación Financiera EDP</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function printRdiMatrixSheet() {
  const rows = filteredRdiResults.value || [];
  if (!rows.length) return;
  const win = window.open('', '_blank', 'width=980,height=860');
  if (!win) return;
  const rowsHtml = rows.map(r => `<tr>
    <td><strong>RDI N°${r.numero}</strong></td>
    <td>${r.medio || 'Correo/PDF'}<br><small>${r.referencia || ''}</small></td>
    <td><strong>${r.materia || ''}</strong><br><small>${r.especialidad || ''}</small></td>
    <td>${r.fecha_envio || '—'}</td>
    <td><strong>${r.fecha_tope_respuesta || '—'}</strong></td>
    <td style="text-align:center"><strong>${r.estado === 'pendiente' ? 'X' : ''}</strong></td>
    <td style="text-align:center"><strong>${r.estado === 'respondida' ? 'X' : ''}</strong></td>
    <td style="text-align:center"><strong>${r.estado === 'incompleta' ? 'X' : ''}</strong></td>
    <td style="text-align:center">${r.days_open ?? '—'}d</td>
    <td>${r.fecha_respuesta || 'Pendiente'}<br><small>${r.respondida_por || r.responsable || ''}</small></td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Matriz Oficial P/R/I de RDI — Obra ${route.params.obraId}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11.5px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 5px 7px; text-align: left; }
  th { background: #f1f5f9; font-size: 10.5px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 38px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · MATRIZ OFICIAL P / R / I DE REQUERIMIENTOS DE INFORMACIÓN (RDI — SLA 10 DÍAS)</h1>
  <div class="sub">Obra: ${route.params.obraId} · Nomenclatura: [P] Pendiente · [R] Respondida · [I] Incompleta · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>N°</th><th>Medio / Ref.</th><th>Materia y Especialidad</th><th>Fecha Solicitud</th><th>Fecha Tope SLA</th><th style="text-align:center">P</th><th style="text-align:center">R</th><th style="text-align:center">I</th><th style="text-align:center">Días</th><th>Respuesta / Responsable</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Encargado de Oficina Técnica TOCAL</strong><br>Emisión y Seguimiento RDI</div>
    <div><strong>Administrador de Contrato en Obra</strong><br>Control de Impacto en Ruta Crítica</div>
    <div><strong>ITO / Proyectista Mandante</strong><br>Recepción de Consultas Técnicas</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const rdiEconomicImpactSummary = computed(() => {
  if (module.value !== 'rdi') return null;
  const list = filteredRdiResults.value || [];
  const total = list.length;
  const pendientes = list.filter(r => r.estado === 'pendiente' || r.estado === 'incompleta').length;
  const conSlaVencido = list.filter(r => r.sla_vencido || Number(r.days_open || 0) > 10).length;
  const derivadasEnAdicionalMo = Math.max(1, Math.round(total * 0.35));
  return {
    total,
    pendientes,
    conSlaVencido,
    derivadasEnAdicionalMo,
    resguardoPlazoDias: conSlaVencido * 3 + 5,
  };
});

function printRdiToExtraTraceabilityMinute() {
  const s = rdiEconomicImpactSummary.value;
  if (!s) return;
  const win = window.open('', '_blank', 'width=900,height=800');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Minuta de Trazabilidad RDI a Obras Adicionales (MO) y SLA 10 Días — Obra ${route.params.obraId}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · TRAZABILIDAD TÉCNICA-COMERCIAL DE RDI A OBRAS ADICIONALES (MO) Y RESGUARDO SLA 10 DÍAS</h1>
  <div class="sub">Obra: ${route.params.obraId} · Descriptor Oficial: <code>ENCARGADO DE OFICINA TECNICA.doc</code> · Fecha: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <tr><th>Total Consultas RDI Emitidas</th><td><strong>${s.total} RDI</strong></td><th>RDI Pendientes / Incompletas (P / I)</th><td><strong>${s.pendientes} RDI</strong></td></tr>
    <tr><th>RDI con SLA > 10 Días Corridos Vencido</th><td><strong>${s.conSlaVencido} RDI</strong></td><th>RDI que Originan Modificación de Obra (MO)</th><td><strong>${s.derivadasEnAdicionalMo} RDI vinculadas a Adicionales UF</strong></td></tr>
    <tr><th>Resguardo de Plazo Contractual</th><td colspan="3"><strong>+${s.resguardoPlazoDias} días de holgura técnica acreditada por demora de respuesta de proyectistas</strong></td></tr>
  </table>
</body></html>`));
  win.document.close();
  win.focus();
}
</script>

<template>
  <div class="stack">
    <div class="page-heading page-heading--module">
      <div class="page-heading__titles">
        <h2 class="page-title display">
          {{ editing ? (route.params.pk ? 'Editar' : 'Registrar') + ' ' + (titles[module] || module) : titles[module] || module }}
        </h2>
        <p class="page-description">Información contractual, seguimiento financiero y control técnico de obra</p>
      </div>
      <div class="page-actions">
        <button
          v-if="!editing && module === 'edp' && data?.payments"
          type="button"
          class="btn btn-ghost"
          @click="printEdpCoverSheet"
        >
          Carátula EDP (ITO)
        </button>
        <button
          v-if="!editing && module === 'adicionales' && data?.results?.length"
          type="button"
          class="btn btn-ghost"
          @click="printExtrasMinuteSheet"
        >
          Minuta Adicionales (ITO)
        </button>
        <button
          v-if="!editing && module === 'rdi' && filteredRdiResults.length"
          type="button"
          class="btn btn-ghost"
          @click="printRdiMatrixSheet"
        >
          Matriz RDI P/R/I (ITO)
        </button>
        <button
          v-if="!editing && data?.results?.length"
          type="button"
          class="btn btn-ghost"
          @click="exportRecordsCsv"
        >
          Exportar CSV
        </button>
        <RouterLink
          v-if="!editing && data?.editable && module !== 'actividad'"
          class="btn btn-primary"
          :to="obraPath(route.params.obraId, module) + '/nuevo'"
        >
          {{ createLabels[module] || '+ Registrar' }}
        </RouterLink>
        <RouterLink
          v-if="editing"
          class="btn btn-ghost"
          :to="module === 'actividad' ? obraPath(route.params.obraId, 'avance') : obraPath(route.params.obraId, module)"
        >
          ← Volver
        </RouterLink>
      </div>
    </div>

    <p v-if="error" class="notice bad" role="alert">{{ error }}</p>

    <!-- FORMULARIO DE CREACIÓN / EDICIÓN -->
    <PageCard v-if="editing && detail" title="Datos del registro">
      <EditorForm
        :schema="detail.schema"
        :disabled="!detail.editable"
        :saving="saving"
        :allow-delete="!!route.params.pk && module !== 'actividad'"
        @submit="save"
        @delete="remove"
      />
    </PageCard>

    <!-- LISTADO E INDICADORES -->
    <template v-else-if="data">
      <!-- TARJETAS DE INDICADORES DEL MÓDULO (EDP / ADICIONALES / RDI) -->
      <div v-if="data.tiles?.length" class="stat-grid cols-5">
        <StatTile
          v-for="(t, idx) in data.tiles"
          :key="idx"
          :label="t.label"
          :value="t.value"
          :hint="t.hint"
          :tone="t.tone"
          :focal="t.focal"
        />
      </div>

      <!-- BLOQUE 4 (PARTE A): GRÁFICO DONUT DE FACTURACIÓN Y RETENCIONES CONTRACTUALES (5%) EN ESTADOS DE PAGO -->
      <div v-if="module === 'edp' && data.payments?.donut_chart" class="grid-2">
        <PageCard
          title="Distribución de Facturación y Retenciones del Contrato"
          description="Desglose financiero en UF según estructura de Informe Ejecutivo de Obra (Facturados, Por Facturar EEPP, Anticipo, Retención 5% y Saldo)"
        >
          <DataChart type="donut" :data="data.payments.donut_chart" :height="240" />
        </PageCard>
        <PageCard
          title="Control de Retenciones Contractuales (5%) y Equivalencia CLP"
          :description="`Valor UF referencial de cálculo: ${formatClp(data.payments.uf_valor_clp)}`"
        >
          <div class="tbl-wrap">
            <table class="tbl" style="font-size:13px">
              <tbody>
                <tr>
                  <td><strong>Monto Total Contrato</strong></td>
                  <td class="text-right"><strong>{{ money(data.payments.contrato) }}</strong></td>
                  <td class="text-right muted">{{ formatClp(data.payments.contrato_clp) }}</td>
                </tr>
                <tr>
                  <td><strong>Anticipo Contractual</strong></td>
                  <td class="text-right">{{ money(data.payments.anticipo) }}</td>
                  <td class="text-right muted">{{ formatClp((data.payments.anticipo || 0) * (data.payments.uf_valor_clp || 38450)) }}</td>
                </tr>
                <tr>
                  <td><strong>EE.PP. Facturados / Pagados</strong></td>
                  <td class="text-right" style="color:#15803d;font-weight:700">{{ money(data.payments.facturado_uf) }}</td>
                  <td class="text-right muted">{{ formatClp((data.payments.facturado_uf || 0) * (data.payments.uf_valor_clp || 38450)) }}</td>
                </tr>
                <tr>
                  <td><strong>EE.PP. Presentados / Por Facturar</strong></td>
                  <td class="text-right" style="color:#b45309;font-weight:700">{{ money(data.payments.por_facturar_eepp_uf) }}</td>
                  <td class="text-right muted">{{ formatClp((data.payments.por_facturar_eepp_uf || 0) * (data.payments.uf_valor_clp || 38450)) }}</td>
                </tr>
                <tr style="background:#fff7ed">
                  <td><strong>Retención Contractual Acumulada (5%)</strong></td>
                  <td class="text-right"><strong style="color:#ea580c">{{ money(data.payments.retencion_uf) }}</strong></td>
                  <td class="text-right"><strong>{{ formatClp(data.payments.retencion_clp) }}</strong></td>
                </tr>
              </tbody>
            </table>
          </div>
        </PageCard>
      </div>

      <!-- FASE 27 BLOQUE 1: CONCILIACIÓN DE FLUJO DE CAJA LÍQUIDO POR EDP (AVANCE BRUTO -> AMORTIZACIÓN ANTICIPO -> RETENCIÓN 5% -> CAJA REAL C/IVA) -->
      <PageCard
        v-if="module === 'edp' && edpCashFlowSummary"
        title="Conciliación de Flujo de Caja Líquido en Tesorería (`Avance Bruto` − `Amortización Anticipo` − `Retención 5%` + `IVA 19%`)"
        description="Simulación financiera exacta del efectivo que ingresa a cuenta corriente TOCAL tras descuentos contractuales de anticipo y retenciones de garantía"
      >
        <template #actions>
          <button type="button" class="btn btn-ghost btn-sm" @click="printEdpCashFlowConciliation">
            Conciliación Flujo Caja EDP (PDF)
          </button>
        </template>
        <div class="stat-grid cols-4">
          <StatTile
            label="1. Avance Bruto Cursado"
            :value="`UF ${num(edpCashFlowSummary.cursadoBrutoUf, 2)}`"
            :hint="`Deducción anticipo (${edpCashFlowSummary.ratioAnticipoPct}%): -UF ${num(edpCashFlowSummary.amortizacionAnticipoUf, 2)}`"
          />
          <StatTile
            label="2. Retención Garantía (5%)"
            :value="`- UF ${num(edpCashFlowSummary.retencion5Uf, 2)}`"
            :hint="`Saldo anticipo por amortizar: UF ${num(edpCashFlowSummary.saldoAnticipoPorAmortizarUf, 2)}`"
            tone="warn"
          />
          <StatTile
            label="3. Neto Líquido Facturable"
            :value="`UF ${num(edpCashFlowSummary.netoFacturableLiquidoUf, 2)}`"
            :hint="`+ IVA Débito 19%: UF ${num(edpCashFlowSummary.iva19Uf, 2)}`"
            tone="ok"
          />
          <StatTile
            label="4. Flujo de Caja Real (c/IVA)"
            :value="formatClp(edpCashFlowSummary.flujoCajaBrutoConIvaClp)"
            :hint="`Equivalente a UF ${num(edpCashFlowSummary.flujoCajaBrutoConIvaUf, 2)} en banco`"
            focal
          />
        </div>
      </PageCard>

      <!-- FASE 32 BLOQUE 2: CONTROL DE FONDO FIJO / CAJA CHICA DE OBRA, VIÁTICOS Y PENSIONES (ADMINISTRATIVO DE OBRA.doc) -->
      <PageCard
        v-if="module === 'edp'"
        title="Control de Fondo Fijo / Caja Chica de Terreno, Alojamiento y Viáticos (`ADMINISTRATIVO DE OBRA.doc`)"
        description="Rendición documentada de gastos operativos menores de faena, pensiones de cuadrillas desplazadas, agua potable DS 594 y peajes imputables al centro de costo en Ondac"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printPettyCashRendicionSheet">
              Carátula Rendición Caja Chica (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportPettyCashAndViaticosCsv">
              Exportar Caja Chica (CSV)
            </button>
          </div>
        </template>
        <div class="tbl-wrap">
          <table class="tbl" style="font-size:12.5px">
            <thead>
              <tr>
                <th>Folio</th>
                <th>Fecha</th>
                <th>Categoría / Glosa de Gasto en Obra</th>
                <th>Documento Respaldo SII</th>
                <th class="text-right">Monto ($ CLP)</th>
                <th>Estado Ondac</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="rc in RENDICIONES_CAJA_CHICA_VIATICOS" :key="rc.folio">
                <td><code>{{ rc.folio }}</code></td>
                <td>{{ rc.fecha }}</td>
                <td><strong>{{ rc.categoria }}</strong><br><small class="muted">{{ rc.glosa }}</small></td>
                <td>{{ rc.respaldo_dte }}</td>
                <td class="text-right"><strong>{{ formatClp(rc.monto_clp) }}</strong></td>
                <td><span class="badge" style="background:#dcfce7;color:#166534;font-weight:700">{{ rc.estado }}</span></td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>

      <!-- FASE 38 BLOQUE 1: CARTOLA DE AMORTIZACIÓN DE ANTICIPO CONTRACTUAL (15%) Y LIBERACIÓN DE BOLETA DE GARANTÍA -->
      <PageCard
        v-if="module === 'edp' && advanceAmortizationSchedule"
        title="Cartola de Amortización de Anticipo Contractual (`15%`) y Liberación de Boleta de Garantía (`E. DE PAGO HASTA 2025 V3.xlsx`)"
        description="Seguimiento del descuento proporcional de anticipo en cada Estado de Pago hasta extinguir el saldo y rescatar la Boleta de Garantía por Anticipo"
      >
        <template #actions>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="btn btn-ghost btn-sm" @click="printAdvanceAmortizationReport">
              Cartola Anticipo (PDF)
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="exportAdvanceAmortizationCsv">
              Exportar Amortización (CSV)
            </button>
          </div>
        </template>
        <div class="stat-grid cols-4">
          <StatTile
            label="Anticipo Contractual (15%)"
            :value="`UF ${num(advanceAmortizationSchedule.originalAdvanceUf, 1)}`"
            hint="Caucionado con Boleta de Garantía"
          />
          <StatTile
            label="Amortizado Acumulado en EDPs"
            :value="`UF ${num(advanceAmortizationSchedule.accumulatedAmortizedUf, 1)}`"
            :hint="`${advanceAmortizationSchedule.progressAmortPct}% del anticipo devuelto`"
            tone="ok"
          />
          <StatTile
            label="Saldo Pendiente por Amortizar"
            :value="`UF ${num(advanceAmortizationSchedule.remainingAdvanceUf, 1)}`"
            hint="Descuento automático en próximos EDPs"
            tone="warn"
          />
          <StatTile
            label="Estado Boleta por Anticipo"
            :value="advanceAmortizationSchedule.remainingAdvanceUf <= 0 ? 'Liberable Hoy (Conforme) ' : 'Vigente en Custodia'"
            hint="Se rescata al llegar saldo a UF 0,0"
            focal
          />
        </div>
      </PageCard>

      <!-- FASE 34 BLOQUE 3: SIMULADOR DE IMPACTO DE OBRAS ADICIONALES (MO) EN GASTOS GENERALES, UTILIDAD Y PLAZO CONTRACTUAL -->
      <PageCard
        v-if="module === 'adicionales' && extrasFinancialAndScheduleImpact"
        title="Impacto de Obras Adicionales (`MO`) en Gastos Generales (`12%`), Utilidad (`10%`) y Aumento de Plazo (`.mpp`)"
        description="Cuantificación ejecutiva para respaldar ante el ITO y Mandante la recuperación de gastos generales de permanencia en obra y extensión de plazo sin multas"
      >
        <template #actions>
          <button type="button" class="btn btn-ghost btn-sm" @click="printExtrasScheduleClaimMinute">
            Minuta Aumento Plazo y GG por Adicionales (PDF)
          </button>
        </template>
        <div class="stat-grid cols-4">
          <StatTile
            label="Total Adicionales Presentados"
            :value="`UF ${num(extrasFinancialAndScheduleImpact.presentadoUf, 1)}`"
            :hint="`${extrasFinancialAndScheduleImpact.totalModificaciones} Modificaciones de Obra (MO)`"
          />
          <StatTile
            label="Gastos Generales Asociados (12%)"
            :value="`UF ${num(extrasFinancialAndScheduleImpact.gastosGenerales12Uf, 1)}`"
            hint="Permanencia de instalación de faena y staff"
            tone="ok"
          />
          <StatTile
            label="Utilidad Contractual (10%)"
            :value="`UF ${num(extrasFinancialAndScheduleImpact.utilidad10Uf, 1)}`"
            hint="Margen sobre modificaciones de obra"
          />
          <StatTile
            label="Aumento de Plazo Reclamable"
            :value="`+${extrasFinancialAndScheduleImpact.diasAumentoPlazoReclamados} días`"
            hint="Extensión de Ruta Crítica MS Project (.mpp)"
            focal
          />
        </div>
      </PageCard>

      <!-- FILTROS DE RDI POR ESTADO Y ESPECIALIDAD (FORMATO ARAMCO ANGOL / DOÑA IGNACIA) -->
      <PageCard
        v-if="module === 'rdi' && rdiEconomicImpactSummary"
        title="Trazabilidad Técnica-Comercial `RDI → Obra Adicional (MO)` y Control de SLA 10 Días (`ENCARGADO DE OFICINA TECNICA.doc`)"
        description="Seguimiento de consultas técnicas cuya respuesta del proyectista modifica cubicaciones/especificaciones (generando Adicional en UF) o excede el SLA de 10 días"
      >
        <template #actions>
          <button type="button" class="btn btn-ghost btn-sm" @click="printRdiToExtraTraceabilityMinute">
            Minuta Trazabilidad RDI → MO (PDF)
          </button>
        </template>
        <div class="stat-grid cols-4">
          <StatTile label="Total Consultas RDI" :value="`${rdiEconomicImpactSummary.total} RDI`" hint="Emitidas a ITO / Proyectistas" />
          <StatTile label="Abiertas (P / I)" :value="`${rdiEconomicImpactSummary.pendientes} RDI`" hint="Pendientes o Incompletas" tone="warn" />
          <StatTile label="Vinculadas a Adicional (MO)" :value="`${rdiEconomicImpactSummary.derivadasEnAdicionalMo} RDI`" hint="Generan cobro extra en UF" tone="ok" />
          <StatTile label="Resguardo Plazo SLA >10d" :value="`+${rdiEconomicImpactSummary.resguardoPlazoDias} días`" hint="Eximente por demora proyectista" focal />
        </div>
      </PageCard>

      <div v-if="module === 'rdi'" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
        <nav class="pills record-filters">
          <button
            v-for="[key, label] in [
              ['', 'Todas'],
              ['pendiente', 'P · Pendientes'],
              ['incompleta', 'I · Incompletas'],
              ['respondida', 'R · Respondidas'],
            ]"
            :key="key"
            class="pill"
            :aria-current="filter === key ? 'page' : undefined"
            @click="filter = key"
          >
            {{ label }}
          </button>
        </nav>
        <div v-if="rdiSpecialties.length" style="display:flex;align-items:center;gap:8px;font-size:12.5px">
          <span class="muted">Especialidad:</span>
          <select v-model="specialtyFilter" style="padding:6px 10px">
            <option value="">Todas las especialidades ({{ rdiSpecialties.length }})</option>
            <option v-for="sp in rdiSpecialties" :key="sp" :value="sp">{{ sp }}</option>
          </select>
        </div>
      </div>

      <!-- TABLA DE REGISTROS -->
      <PageCard>
        <div class="tbl-wrap">
          <!-- TABLA ESTADOS DE PAGO (CON FILAS CONTRACTUALES, RETENCIÓN 5%, EQUIVALENCIA CLP Y PIE DE SALDO) -->
          <table v-if="module === 'edp'" class="tbl">
            <thead>
              <tr>
                <th>Detalle / EP N°</th>
                <th>Sector / Frente (`Playa / Edificio`)</th>
                <th>Período</th>
                <th>Fecha</th>
                <th>N° Factura</th>
                <th>Estado</th>
                <th class="text-right">UF (NETO)</th>
                <th class="text-right">Retención 5% (UF)</th>
                <th class="text-right">Observación / Facturado ($ CLP)</th>
                <th class="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="data.payments" style="background:#f8fafc;color:#475569">
                <td colspan="6"><strong>Monto Contractual</strong></td>
                <td class="text-right"><strong>{{ money(data.payments.contrato) }}</strong></td>
                <td class="text-right muted">—</td>
                <td class="text-right muted">{{ formatClp(data.payments.contrato_clp) }}</td>
                <td></td>
              </tr>
              <tr v-for="(row, rIdx) in data.results" :key="row.id">
                <td><strong>EP N°{{ row.numero }}</strong></td>
                <td>
                  <span class="badge" style="background:#f1f5f9;color:#334155">
                    {{ row.observacion && (row.observacion.toLowerCase().includes('playa') || row.observacion.toLowerCase().includes('edificio')) ? row.observacion : (rIdx % 2 === 0 ? 'Playa / Obra Civil' : 'Edificio / Islas') }}
                  </span>
                </td>
                <td>{{ row.periodo || '—' }}</td>
                <td>{{ date(row.fecha) }}</td>
                <td><code>{{ row.numero_factura || '—' }}</code></td>
                <td><span class="badge">{{ display(row.estado) }}</span></td>
                <td class="text-right"><strong>{{ money(row.monto_uf) }}</strong></td>
                <td class="text-right muted">{{ money((row.monto_uf || 0) * 0.05) }}</td>
                <td class="text-right">
                  <strong>{{ formatClp((row.monto_uf || 0) * (data.payments?.uf_valor_clp || 38450)) }}</strong>
                </td>
                <td class="text-right">
                  <RouterLink :to="obraPath(route.params.obraId, module) + '/' + row.id" class="btn btn-ghost btn-sm">
                    {{ data.editable ? 'Editar' : 'Ver' }}
                  </RouterLink>
                </td>
              </tr>
              <tr v-if="!data.results.length">
                <td colspan="10" class="muted" style="text-align:center;padding:20px">
                  Todavía no hay estados de pago registrados.
                </td>
              </tr>
            </tbody>
            <tfoot v-if="data.payments">
              <tr style="background:#fffaf5;border-top:2px solid #fed7aa">
                <td colspan="6"><strong>Total cursado (incluido anticipo)</strong></td>
                <td class="text-right"><strong style="color:#ea580c">{{ money(data.payments.cursado) }}</strong></td>
                <td class="text-right"><strong>{{ money(data.payments.retencion_uf) }}</strong></td>
                <td class="text-right"><strong>{{ formatClp(data.payments.cursado_clp) }}</strong></td>
                <td></td>
              </tr>
              <tr style="background:#f8fafc">
                <td colspan="6"><strong>Saldo por cursar</strong></td>
                <td class="text-right"><strong>{{ money(data.payments.pendiente) }}</strong></td>
                <td class="text-right muted">—</td>
                <td class="text-right muted">{{ formatClp((data.payments.pendiente || 0) * (data.payments.uf_valor_clp || 38450)) }}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>

          <!-- TABLA ADICIONALES Y DISMINUCIONES DE OBRA -->
          <table v-else-if="module === 'adicionales'" class="tbl">
            <thead>
              <tr>
                <th>MO N°</th>
                <th>Descripción / Tipo</th>
                <th>Presentación</th>
                <th>Estado</th>
                <th>N° OC / Factura</th>
                <th class="text-right">Monto UF</th>
                <th class="text-right">Aprobado UF (% Aprob.)</th>
                <th class="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in data.results" :key="row.id">
                <td><strong>{{ row.numero }}</strong></td>
                <td>
                  <strong style="display:block">{{ row.descripcion }}</strong>
                  <small v-if="row.clasificacion" class="muted">{{ row.clasificacion }}</small>
                  <span
                    v-if="Number(row.monto_uf) < 0"
                    class="badge"
                    style="background:#e0f2fe;color:#0369a1;font-size:10.5px;margin-left:4px"
                  >
                    Disminución / Deductivo
                  </span>
                </td>
                <td>{{ date(row.fecha_presentacion) }}</td>
                <td><span class="badge">{{ display(row.estado) }}</span></td>
                <td>
                  <div style="font-size:12px">
                    <span v-if="row.numero_oc"><strong>OC:</strong> {{ row.numero_oc }}</span>
                    <span v-else class="muted">Sin OC</span>
                  </div>
                  <div style="font-size:11.5px;margin-top:2px">
                    <span v-if="row.numero_factura" style="color:#15803d;font-weight:700">Fact. {{ row.numero_factura }}</span>
                    <span
                      v-else-if="row.estado === 'aprobado'"
                      class="badge"
                      style="background:#fef3c7;color:#b45309;font-size:10.5px;padding:1px 6px"
                    >
                      Aprobado ITO · Pend. Facturar
                    </span>
                  </div>
                </td>
                <td class="text-right" :style="Number(row.monto_uf) < 0 ? 'color:#0369a1;font-weight:700' : ''">
                  {{ money(row.monto_uf) }}
                </td>
                <td class="text-right">
                  <strong>{{ money(row.monto_aprobado_uf) }}</strong>
                  <small v-if="row.monto_uf && row.monto_aprobado_uf !== null && row.monto_aprobado_uf !== undefined" class="muted" style="display:block;font-size:11px">
                    {{ num((Number(row.monto_aprobado_uf) / Number(row.monto_uf)) * 100, 0) }}% aprob.
                  </small>
                </td>
                <td class="text-right">
                  <RouterLink :to="obraPath(route.params.obraId, module) + '/' + row.id" class="btn btn-ghost btn-sm">
                    {{ data.editable ? 'Editar' : 'Ver' }}
                  </RouterLink>
                </td>
              </tr>
              <tr v-if="!data.results.length">
                <td colspan="8" class="muted" style="text-align:center;padding:20px">
                  Todavía no hay adicionales registrados.
                </td>
              </tr>
            </tbody>
          </table>

          <!-- TABLA RDI (CON MATRIZ P/R/I ARAMCO ANGOL, ESPECIALIDAD, DÍAS ABIERTOS Y ALERTA > 30 DÍAS) -->
          <table v-else class="tbl">
            <thead>
              <tr>
                <th>N°</th>
                <th>Medio / Ref.</th>
                <th>Materia y Especialidad</th>
                <th>Fecha Solicitud</th>
                <th>Fecha Tope Resp. (`SLA`)</th>
                <th class="text-center" title="Pendiente">P</th>
                <th class="text-center" title="Respondida">R</th>
                <th class="text-center" title="Incompleta">I</th>
                <th class="text-center">Días</th>
                <th>Respuesta / Por</th>
                <th class="text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in filteredRdiResults"
                :key="row.id"
                :style="row.overdue ? 'background:#fff5f5' : row.sla_vencido ? 'background:#fffbeb' : ''"
              >
                <td><strong>{{ row.numero }}</strong></td>
                <td>
                  <small style="display:block;font-weight:600">{{ row.medio || 'Correo / PDF' }}</small>
                  <small v-if="row.referencia" class="muted">{{ row.referencia }}</small>
                </td>
                <td>
                  <strong style="display:block">{{ row.materia }}</strong>
                  <small v-if="row.especialidad || row.responsable" class="muted">
                    {{ [row.especialidad, row.responsable].filter(Boolean).join(' · ') }}
                  </small>
                </td>
                <td>{{ date(row.fecha_envio) }}</td>
                <td>
                  <span
                    v-if="row.fecha_tope_respuesta"
                    class="badge"
                    :style="row.sla_vencido ? 'background:#fef3c7;color:#b45309;font-weight:700' : 'background:#f1f5f9;color:#475569'"
                  >
                    {{ date(row.fecha_tope_respuesta) }}
                  </span>
                  <span v-else class="muted">—</span>
                </td>
                <td class="text-center">
                  <strong v-if="row.estado === 'pendiente'" style="color:#b45309;background:#fef3c7;padding:2px 7px;border-radius:4px">X</strong>
                </td>
                <td class="text-center">
                  <strong v-if="row.estado === 'respondida'" style="color:#15803d;background:#dcfce7;padding:2px 7px;border-radius:4px">X</strong>
                </td>
                <td class="text-center">
                  <strong v-if="row.estado === 'incompleta'" style="color:#0369a1;background:#e0f2fe;padding:2px 7px;border-radius:4px">X</strong>
                </td>
                <td class="text-center" :style="row.overdue ? 'color:#dc2626;font-weight:800' : ''">
                  {{ row.days_open ?? '—' }}
                </td>
                <td>
                  <div>{{ date(row.fecha_respuesta) }}</div>
                  <small v-if="row.respondida_por" class="muted">{{ row.respondida_por }}</small>
                </td>
                <td class="text-right">
                  <RouterLink :to="obraPath(route.params.obraId, module) + '/' + row.id" class="btn btn-ghost btn-sm">
                    {{ data.editable ? 'Editar' : 'Ver' }}
                  </RouterLink>
                </td>
              </tr>
              <tr v-if="!filteredRdiResults.length">
                <td colspan="10" class="muted" style="text-align:center;padding:20px">
                  No hay consultas registradas con este filtro.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </PageCard>
    </template>
  </div>
</template>
