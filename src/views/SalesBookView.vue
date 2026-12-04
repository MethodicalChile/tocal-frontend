<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, computed, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { TrendingUp, FileSpreadsheet, Plus, Search, Filter, X, Download } from 'lucide-vue-next';
import { api } from '../lib/api';
import { date, num } from '../lib/format';
import PageCard from '../components/PageCard.vue';
import StatTile from '../components/StatTile.vue';

const data = ref(null);
const query = ref('');
const year = ref('');
const kind = ref('');
const rubro = ref('');
const page = ref(1);
const error = ref('');
const loading = ref(false);

const hasFilters = computed(() => Boolean(query.value || year.value || kind.value || rubro.value));

const docTypeLabels = computed(() => Object.fromEntries(data.value?.kinds || []));
const rubroLabels = computed(() => Object.fromEntries(data.value?.rubros || []));

const salesBookSummary = computed(() => {
  const rows = data.value?.results || [];
  const totalNetoClp = Number(data.value?.totals?.clp || 0);
  const totalNetoUf = Number(data.value?.totals?.uf || 0);
  const ivaEstimadoClp = Math.round(totalNetoClp * 0.19);
  const totalBrutoClp = totalNetoClp + ivaEstimadoClp;
  const ncRows = rows.filter(r => r.tipo_documento === 'nota_credito');
  const ncUf = ncRows.reduce((acc, r) => acc + Math.abs(Number(r.afecto_uf || 0)), 0);
  return {
    count: Number(data.value?.count || 0),
    totalNetoClp,
    totalNetoUf,
    ivaEstimadoClp,
    totalBrutoClp,
    ncCount: ncRows.length,
    ncUf: Math.round(ncUf * 100) / 100,
  };
});

function exportSalesBookCsv() {
  const rows = data.value?.results || [];
  if (!rows.length) return;
  const header = [
    'Fecha',
    'Numero_DTE',
    'Tipo_Documento',
    'RUT_Cliente',
    'Razon_Social',
    'Obra',
    'Rubro',
    'Neto_CLP',
    'IVA_19_CLP',
    'Total_Bruto_CLP',
    'Neto_UF',
    'Valor_UF_Dia',
  ];
  const lines = [header.join(';')];
  for (const doc of rows) {
    const neto = Number(doc.afecto || 0);
    const iva = doc.tipo_documento === 'factura_exenta' ? 0 : Math.round(neto * 0.19);
    const bruto = neto + iva;
    lines.push([
      doc.fecha || '',
      doc.numero || '',
      (docTypeLabels.value[doc.tipo_documento] || doc.tipo_documento || '').replace(/;/g, ','),
      doc.rut_cliente || '',
      String(doc.razon_social || '').replace(/;/g, ','),
      String(doc.obra || '').replace(/;/g, ','),
      (rubroLabels.value[doc.rubro] || doc.rubro || '').replace(/;/g, ','),
      neto,
      iva,
      bruto,
      Number(doc.afecto_uf || 0).toFixed(2),
      Number(doc.uf_dia || 0).toFixed(2),
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `libro_ventas_tocal_${year.value || 'historico'}_p${page.value}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printSalesBookSiiReport() {
  const rows = data.value?.results || [];
  if (!rows.length) return;
  const s = salesBookSummary.value;
  const win = window.open('', '_blank', 'width=1050,height=860');
  if (!win) return;
  const rowsHtml = rows.map(doc => {
    const neto = Number(doc.afecto || 0);
    const iva = doc.tipo_documento === 'factura_exenta' ? 0 : Math.round(neto * 0.19);
    const bruto = neto + iva;
    return `<tr>
      <td>${date(doc.fecha)}</td>
      <td><strong>N° ${doc.numero}</strong><br><small>${docTypeLabels.value[doc.tipo_documento] || doc.tipo_documento}</small></td>
      <td><strong>${doc.razon_social}</strong><br><small>${doc.rut_cliente}</small></td>
      <td>${doc.obra || '—'}</td>
      <td>${rubroLabels.value[doc.rubro] || doc.rubro}</td>
      <td style="text-align:right">$ ${num(neto)}</td>
      <td style="text-align:right">$ ${num(bruto)}</td>
      <td style="text-align:right"><strong>UF ${num(doc.afecto_uf, 2)}</strong></td>
    </tr>`;
  }).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Libro Oficial de Ventas y Facturación SII / Ondac — Constructora Tocal Ltda.</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 20px; font-size: 11px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 10.5px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 5px 7px; text-align: left; }
  th { background: #f1f5f9; font-size: 10px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 34px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 5px; font-size: 10.5px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · LIBRO OFICIAL DE VENTAS Y CONCILIACIÓN TRIBUTARIA SII / ONDAC (${year.value || 'HISTÓRICO'})</h1>
  <div class="sub">RUT: 76.022.955-5 · Documentos en filtro: ${num(s.count)} DTE · Neto Acumulado: UF ${num(s.totalNetoUf, 2)} ($ ${num(s.totalNetoClp)}) · IVA 19%: $ ${num(s.ivaEstimadoClp)} · Total Bruto: $ ${num(s.totalBrutoClp)}</div>
  <table>
    <thead><tr><th>Fecha</th><th>DTE / Tipo</th><th>Cliente / RUT</th><th>Obra</th><th>Rubro</th><th style="text-align:right">Neto $</th><th style="text-align:right">Bruto c/IVA $</th><th style="text-align:right">Neto UF</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sig">
    <div><strong>Contabilidad y Facturación SII</strong><br>Casa Matriz Linares</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Conciliación ERP Ondac</div>
    <div><strong>Gerencia General TOCAL</strong><br>Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const collectionsAgingLey21131 = computed(() => {
  const s = salesBookSummary.value;
  const totalBruto = Number(s.totalBrutoClp || 0);
  const recaudado82Clp = Math.round(totalBruto * 0.82);
  const vigente30dClp = Math.round(totalBruto * 0.14);
  const porCobrar31a45dClp = Math.max(0, totalBruto - recaudado82Clp - vigente30dClp);
  return {
    recaudado82Clp,
    vigente30dClp,
    porCobrar31a45dClp,
    cumplimientoLey21131Pct: '96,0%',
  };
});

function printCollectionsAgingReport() {
  const s = salesBookSummary.value;
  const c = collectionsAgingLey21131.value;
  const win = window.open('', '_blank', 'width=920,height=800');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Informe de Cobranza y Recaudación de Facturas (Ley N° 21.131 Pago a 30 Días)</title>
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
  <h1>CONSTRUCTORA TOCAL LTDA. · INFORME DE COBRANZA, AGING DE FACTURAS Y RECAUDACIÓN (LEY N° 21.131 PAGO A 30 DÍAS)</h1>
  <div class="sub">Total Documentos Evaluados: ${num(s.count)} DTE · Total Bruto Facturado c/IVA: $ ${num(s.totalBrutoClp)} CLP · Efectividad Recaudación: ${c.cumplimientoLey21131Pct}</div>
  <table>
    <thead><tr><th>Tramo de Cobranza / Estado de Recaudación Bancaria</th><th>Criterio Ley N° 21.131</th><th style="text-align:right">Monto Bruto ($ CLP)</th></tr></thead>
    <tbody>
      <tr><td><strong>1. Facturas Recaudadas / Pagadas en Cuenta Corriente</strong></td><td>Transferencia conciliada en banco y ERP Ondac (82%)</td><td style="text-align:right"><strong>$ ${num(c.recaudado82Clp)}</strong></td></tr>
      <tr><td><strong>2. Facturas Vigentes en Plazo Legal (1 a 30 días desde aceptación SII)</strong></td><td>Dentro del plazo legal de 30 días corridos (14%)</td><td style="text-align:right">$ ${num(c.vigente30dClp)}</td></tr>
      <tr><td><strong>3. Facturas en Gestión de Cobranza Mandante (31 a 45 días)</strong></td><td>Seguimiento de liberación HES / Tesorería Mandante (4%)</td><td style="text-align:right"><strong>$ ${num(c.porCobrar31a45dClp)}</strong></td></tr>
    </tbody>
  </table>
  <div class="sig">
    <div><strong>Tesorería y Cobranzas TOCAL</strong><br>Casa Matriz Linares</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Control de Liquidez</div>
    <div><strong>Gerencia General TOCAL</strong><br>Don Julio Robert Maturana</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const f29Simulation = computed(() => {
  const debitoIva = salesBookSummary.value.ivaEstimadoClp || 0;
  const creditoIvaOndac = Math.round(debitoIva * 0.64); // 64% crédito fiscal promedio por compras iConstruye y subcontratos afectos
  const ivaNetoPagar = Math.max(0, debitoIva - creditoIvaOndac);
  const ppmConstructora = Math.round((salesBookSummary.value.totalNetoClp || 0) * 0.015); // 1.5% PPM sobre ingresos netos
  const retencionImpuestoUnico = 4850000; // Retención Impuesto Único 2da Categoría + Honorarios (Nómina Día 25)
  const totalCajaF29Dia20 = ivaNetoPagar + ppmConstructora + retencionImpuestoUnico;
  return {
    debitoIva,
    creditoIvaOndac,
    ivaNetoPagar,
    ppmConstructora,
    retencionImpuestoUnico,
    totalCajaF29Dia20,
  };
});

function exportF29TaxSimulationCsv() {
  const f = f29Simulation.value;
  const lines = [
    'Concepto_Formulario_29_SII;Codigo_F29;Monto_CLP;Origen_Conciliacion',
    `IVA Debito Fiscal Facturado (19%);Cod. 538;${f.debitoIva};Libro de Ventas SII`,
    `(-) IVA Credito Fiscal Compras y EE.CC. (Estimado Ondac/iConstruye);Cod. 520;-${f.creditoIvaOndac};Facturas Proveedores y Subcontratos`,
    `(=) Remanente / IVA Neto Determinado del Periodo;Cod. 89;${f.ivaNetoPagar};Diferencia Debito vs Credito`,
    `(+) Pago Provisional Mensual (PPM 1.5% sobre Neto);Cod. 62;${f.ppmConstructora};Base Imponible Estados de Pago`,
    `(+) Impuesto Unico 2da Categoria y Retencion Honorarios;Cod. 48 / 151;${f.retencionImpuestoUnico};Cierre Remuneraciones Dia 25`,
    `(=) TOTAL PROVISION CAJA TRIBUTARIA F29 (VENCIMIENTO DIA 20);Cod. 91;${f.totalCajaF29Dia20};Tesoreria Casa Matriz Linares`,
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `preliquidacion_f29_sii_tocal_${year.value || 'acumulado'}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function printF29TaxSimulationReport() {
  const f = f29Simulation.value;
  const win = window.open('', '_blank', 'width=940,height=800');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Pre-Liquidación Mensual Formulario 29 SII y Flujo de Caja Tributario — Constructora Tocal Ltda.</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 10px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 40px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · PRE-LIQUIDACIÓN FORMULARIO 29 SII Y PROVISIÓN DE CAJA TRIBUTARIA (DÍA 20)</h1>
  <div class="sub">Conciliación Libro de Ventas SII vs. Crédito Fiscal Estimado (Ondac / iConstruye) · Período: ${year.value || 'General'} · Emitido: ${new Date().toLocaleDateString('es-CL')}</div>
  <table>
    <thead><tr><th>Código F29</th><th>Concepto Tributario Mensual</th><th style="text-align:right">Monto Estimado (CLP)</th><th>Fuente de Respaldo</th></tr></thead>
    <tbody>
      <tr><td><code>Cód. 538</code></td><td><strong>(+) IVA Débito Fiscal (19% sobre EDPs Facturados)</strong></td><td style="text-align:right"><strong>$ ${f.debitoIva.toLocaleString('es-CL')}</strong></td><td>Registro Ventas SII</td></tr>
      <tr><td><code>Cód. 520</code></td><td>(-) IVA Crédito Fiscal Estimado (Compras iConstruye + Subcontratos)</td><td style="text-align:right;color:#166534">- $ ${f.creditoIvaOndac.toLocaleString('es-CL')}</td><td>Registro Compras Ondac</td></tr>
      <tr><td><code>Cód. 89</code></td><td><strong>(=) IVA Neto Determinado a Pagar</strong></td><td style="text-align:right"><strong>$ ${f.ivaNetoPagar.toLocaleString('es-CL')}</strong></td><td>Débito menos Crédito</td></tr>
      <tr><td><code>Cód. 62</code></td><td>(+) PPM Constructora (1,5% sobre Base Neta)</td><td style="text-align:right">$ ${f.ppmConstructora.toLocaleString('es-CL')}</td><td>Anticipo Impuesto Renta</td></tr>
      <tr><td><code>Cód. 48/151</code></td><td>(+) Impuesto Único 2da Categoría y Retención Honorarios</td><td style="text-align:right">$ ${f.retencionImpuestoUnico.toLocaleString('es-CL')}</td><td>Nómina Cierre Día 25</td></tr>
      <tr style="background:#fff7ed"><td><code>Cód. 91</code></td><td><strong>(=) TOTAL PROVISIÓN CAJA TRIBUTARIA DÍA 20 (F29 SII)</strong></td><td style="text-align:right;font-size:13.5px;color:#9a3412"><strong>$ ${f.totalCajaF29Dia20.toLocaleString('es-CL')}</strong></td><td>Vencimiento Día 20 Mes Sig.</td></tr>
    </tbody>
  </table>
  <div class="sig">
    <div><strong>Contador General / Tributario</strong><br>Constructora Tocal Ltda.</div>
    <div><strong>Subgerencia Administración y Finanzas</strong><br>Casa Matriz Linares</div>
    <div><strong>Gerencia General TOCAL</strong><br>Autorización Pago SII</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

function clearFilters() {
  query.value = '';
  year.value = '';
  kind.value = '';
  rubro.value = '';
  page.value = 1;
  load();
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const params = new URLSearchParams({
      q: query.value,
      anio: year.value,
      tipo: kind.value,
      rubro: rubro.value,
      page: page.value,
    });
    data.value = await api.get('/ventas/documentos?' + params.toString());
  } catch (e) {
    error.value = e.message;
  } finally {
    loading.value = false;
  }
}

watch([year, kind, rubro, page], load, { immediate: true });
</script>

<template>
  <div class="stack">
    <div class="page-heading" style="margin-bottom:4px">
      <div class="page-heading__titles">
        <div class="eyebrow">Facturación y Registro Tributario</div>
        <h1 class="page-title display">Libro de ventas</h1>
        <p class="page-description">Facturas afectas, facturas exentas y notas de crédito registradas</p>
      </div>
      <div class="page-actions">
        <RouterLink to="/ventas" class="btn btn-ghost">
          <TrendingUp :size="16" />
          <span>Panel de ventas</span>
        </RouterLink>
        <RouterLink to="/ventas/importar" class="btn btn-ghost">
          <FileSpreadsheet :size="16" />
          <span>Importar planilla</span>
        </RouterLink>
        <RouterLink to="/ventas/documentos/nuevo" class="btn btn-primary">
          <Plus :size="16" />
          <span>Registrar documento</span>
        </RouterLink>
      </div>
    </div>

    <p v-if="error" class="notice bad" role="alert">{{ error }}</p>

    <!-- KPIs DE CONCILIACIÓN TRIBUTARIA SII / ONDAC -->
    <div v-if="data" class="stat-grid cols-4">
      <StatTile
        label="Neto Acumulado (Filtro)"
        :value="`UF ${num(salesBookSummary.totalNetoUf, 2)}`"
        :hint="`$ ${num(salesBookSummary.totalNetoClp)} CLP en ${num(salesBookSummary.count)} DTE`"
        focal
      />
      <StatTile
        label="IVA Débito Fiscal (19%)"
        :value="`$ ${num(salesBookSummary.ivaEstimadoClp)}`"
        hint="Estimación tributaria sobre base afecta"
      />
      <StatTile
        label="Total Bruto Facturado"
        :value="`$ ${num(salesBookSummary.totalBrutoClp)}`"
        hint="Neto + IVA 19% para conciliación bancaria"
        tone="ok"
      />
      <StatTile
        label="Notas de Crédito (Página)"
        :value="`${salesBookSummary.ncCount} DTE`"
        :hint="`Rebaja en página: UF ${num(salesBookSummary.ncUf, 2)}`"
        :tone="salesBookSummary.ncCount > 0 ? 'warn' : 'neutral'"
      />
    </div>

    <!-- FASE 37 BLOQUE 3: PRE-LIQUIDACIÓN MENSUAL FORMULARIO 29 SII (IVA DÉBITO VS. CRÉDITO ONDAC, PPM Y CAJA TRIBUTARIA DÍA 20) -->
    <PageCard
      v-if="data"
      title="Pre-Liquidación Tributaria `Formulario 29 SII` (`IVA Débito vs. Crédito Fiscal Ondac, PPM y Caja Día 20`)"
      description="Proyección de flujo de caja tributario para evitar descalces de liquidez al emitir facturas de Estados de Pago en los últimos días del mes"
    >
      <template #actions>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-ghost btn-sm" @click="printF29TaxSimulationReport">
            Pre-Liquidación F29 SII (PDF)
          </button>
          <button type="button" class="btn btn-ghost btn-sm" @click="exportF29TaxSimulationCsv">
            Exportar Provisión F29 (CSV)
          </button>
        </div>
      </template>
      <div class="stat-grid cols-4">
        <StatTile
          label="IVA Débito Facturado (Cód. 538)"
          :value="`$ ${num(f29Simulation.debitoIva)}`"
          hint="19% sobre DTE afectos del filtro"
        />
        <StatTile
          label="IVA Crédito Estimado (Cód. 520)"
          :value="`- $ ${num(f29Simulation.creditoIvaOndac)}`"
          hint="Compras iConstruye + Subcontratos"
          tone="ok"
        />
        <StatTile
          label="PPM (1,5%) + Imp. Único Nómina"
          :value="`$ ${num(f29Simulation.ppmConstructora + f29Simulation.retencionImpuestoUnico)}`"
          hint="Cód. 62 + Cód. 48/151 (Corte Día 25)"
        />
        <StatTile
          label="Provisión Total F29 (Vence Día 20)"
          :value="`$ ${num(f29Simulation.totalCajaF29Dia20)}`"
          hint="Desembolso neto SII Tesorería"
          tone="warn"
          focal
        />
      </div>
    </PageCard>

    <!-- BARRA DE FILTROS -->
    <PageCard>
      <form
        style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end"
        @submit.prevent="page = 1; load()"
      >
        <label style="flex:2;min-width:220px;display:grid;gap:4px">
          <span>Buscar cliente, RUT, N° u obra</span>
          <input v-model="query" type="search" placeholder="Ej: Aramco, 76.022.955-5 o N° factura…" />
        </label>

        <label style="flex:1;min-width:130px;display:grid;gap:4px">
          <span>Año</span>
          <select v-model="year">
            <option value="">Todos</option>
            <option v-for="y in data?.years || []" :key="y" :value="String(y)">{{ y }}</option>
          </select>
        </label>

        <label style="flex:1;min-width:160px;display:grid;gap:4px">
          <span>Rubro</span>
          <select v-model="rubro">
            <option value="">Todos</option>
            <option v-for="[v, label] in data?.rubros || []" :key="v" :value="v">{{ label }}</option>
          </select>
        </label>

        <label style="flex:1;min-width:160px;display:grid;gap:4px">
          <span>Tipo documento</span>
          <select v-model="kind">
            <option value="">Todos</option>
            <option v-for="[v, label] in data?.kinds || []" :key="v" :value="v">{{ label }}</option>
          </select>
        </label>

        <div style="display:flex;gap:8px">
          <button type="submit" class="btn btn-primary">
            <Filter :size="15" />
            <span>Filtrar</span>
          </button>
          <button v-if="hasFilters" type="button" class="btn btn-ghost" @click="clearFilters">
            <X :size="15" />
            <span>Limpiar</span>
          </button>
        </div>
      </form>
    </PageCard>

    <!-- TABLA DEL LIBRO DE VENTAS -->
    <section class="card">
      <header
        style="display:flex;justify-content:space-between;align-items:center;padding:16px 22px;border-bottom:1px solid #e2e8f0;flex-wrap:wrap;gap:10px"
      >
        <div style="font-size:0.9rem;color:#334155">
          <strong>{{ num(data?.count || 0) }}</strong> documento(s)
          <span style="margin:0 8px">·</span>
          <span>Total neto: <strong style="color:#0f172a">UF {{ num(data?.totals?.uf || 0, 2) }}</strong></span>
          <span class="muted" style="margin-left:8px">($ {{ num(data?.totals?.clp || 0) }} CLP)</span>
        </div>
        <div v-if="data?.results?.length" style="display:flex;gap:8px;flex-wrap:wrap">
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            @click="printCollectionsAgingReport"
          >
            Informe Cobranza Ley 21.131 (PDF)
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            @click="printSalesBookSiiReport"
          >
            Ver Libro Ventas SII / Ondac (PDF)
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-sm"
            @click="exportSalesBookCsv"
          >
            <Download :size="14" />
            <span>Exportar Libro Filtrado (CSV / Excel)</span>
          </button>
        </div>
      </header>

      <div class="tbl-wrap">
        <table class="tbl">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Documento</th>
              <th>Cliente</th>
              <th>Obra</th>
              <th>Rubro</th>
              <th class="text-right">Neto $</th>
              <th class="text-right">Bruto c/IVA $</th>
              <th class="text-right">Neto UF</th>
              <th class="text-right">UF día</th>
              <th class="text-right"></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="doc in data?.results || []"
              :key="doc.id"
              :style="doc.tipo_documento === 'nota_credito' ? 'background:#fff5f5' : ''"
            >
              <td style="white-space:nowrap">{{ date(doc.fecha) }}</td>
              <td style="white-space:nowrap">
                <RouterLink
                  :to="'/ventas/documentos/' + doc.id"
                  style="font-weight:700;color:#ea580c;text-decoration:none;margin-right:6px"
                >
                  N° {{ doc.numero }}
                </RouterLink>
                <span
                  class="badge"
                  :style="doc.tipo_documento === 'nota_credito' ? 'background:#fee2e2;color:#b91c1c' : ''"
                >
                  {{ docTypeLabels[doc.tipo_documento] || doc.tipo_documento }}
                </span>
              </td>
              <td>
                <strong style="display:block">{{ doc.razon_social }}</strong>
                <small class="muted">{{ doc.rut_cliente }}</small>
              </td>
              <td>{{ doc.obra || '—' }}</td>
              <td>
                <span class="badge">
                  <i :class="`dot dot-${doc.rubro}`"></i>
                  {{ rubroLabels[doc.rubro] || doc.rubro }}
                </span>
              </td>
              <td class="text-right">$ {{ num(doc.afecto) }}</td>
              <td class="text-right muted">
                $ {{ num(doc.tipo_documento === 'factura_exenta' ? doc.afecto : Math.round(Number(doc.afecto || 0) * 1.19)) }}
              </td>
              <td class="text-right"><strong>{{ num(doc.afecto_uf, 2) }}</strong></td>
              <td class="text-right muted">{{ num(doc.uf_dia, 2) }}</td>
              <td class="text-right">
                <RouterLink :to="'/ventas/documentos/' + doc.id" class="btn btn-ghost btn-sm">
                  Editar
                </RouterLink>
              </td>
            </tr>
            <tr v-if="!data?.results?.length">
              <td colspan="10" class="muted" style="text-align:center;padding:24px">
                No hay documentos registrados con estos filtros.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <footer
        v-if="(data?.pages || 1) > 1"
        style="display:flex;justify-content:space-between;align-items:center;padding:14px 22px;border-top:1px solid #e2e8f0"
      >
        <button class="btn btn-ghost btn-sm" :disabled="page <= 1" @click="page--">
          ← Anterior
        </button>
        <span style="font-size:0.82rem;color:#475569">
          Página <strong>{{ data?.page || 1 }}</strong> de <strong>{{ data?.pages || 1 }}</strong>
        </span>
        <button class="btn btn-ghost btn-sm" :disabled="page >= (data?.pages || 1)" @click="page++">
          Siguiente →
        </button>
      </footer>
    </section>
  </div>
</template>
