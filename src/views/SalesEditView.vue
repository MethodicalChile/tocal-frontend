<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, watch, computed } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { api } from '../lib/api';
import { notice } from '../lib/state';
import EditorForm from '../components/EditorForm.vue';
import PageCard from '../components/PageCard.vue';

const route = useRoute();
const router = useRouter();
const detail = ref(null);
const error = ref('');
const saving = ref(false);
const lookupRut = ref('');
const lookupFecha = ref('');
const lookupInfo = ref('');
const calcEdpUf = ref(1000);
const calcUfDia = ref(38450);

const CLIENTES_FRECUENTES_TOCAL = [
  {
    key: 'copec',
    label: 'COPEC S.A.',
    rut: '99.520.000-7',
    razon_social: 'COMPAÑÍA DE PETRÓLEOS DE CHILE COPEC S.A.',
    rubro: 'eds',
  },
  {
    key: 'aramco',
    label: 'ARAMCO / ESMAX',
    rut: '76.349.890-8',
    razon_social: 'ESMAX DISTRIBUCIÓN SPA (ARAMCO)',
    rubro: 'eds',
  },
  {
    key: 'dona_ignacia',
    label: 'Inmob. Doña Ignacia',
    rut: '76.812.450-1',
    razon_social: 'INMOBILIARIA E INVERSIONES DOÑA IGNACIA SPA',
    rubro: 'comercial',
  },
  {
    key: 'mop',
    label: 'Dirección de Vialidad MOP',
    rut: '61.202.000-0',
    razon_social: 'DIRECCIÓN DE VIALIDAD - MINISTERIO DE OBRAS PÚBLICAS',
    rubro: 'vialidad',
  },
];

const edpCalcBreakdown = computed(() => {
  const uf = Number(calcEdpUf.value || 0);
  const ufVal = Number(calcUfDia.value || 38450);
  const brutoEdpUf = Math.round(uf * 100) / 100;
  const retencion5Uf = Math.round(brutoEdpUf * 0.05 * 100) / 100;
  const amortizacion10Uf = Math.round(brutoEdpUf * 0.10 * 100) / 100;
  const liquidoFacturarUf = Math.max(0, Math.round((brutoEdpUf - retencion5Uf - amortizacion10Uf) * 100) / 100);
  const netoClp = Math.round(brutoEdpUf * ufVal);
  const iva19Clp = Math.round(netoClp * 0.19);
  const totalBrutoClp = netoClp + iva19Clp;
  return {
    brutoEdpUf,
    retencion5Uf,
    amortizacion10Uf,
    liquidoFacturarUf,
    netoClp,
    iva19Clp,
    totalBrutoClp,
  };
});

function applyClientPreset(c) {
  lookupRut.value = c.rut;
  if (detail.value?.schema?.fields) {
    for (const field of detail.value.schema.fields) {
      if (field.name === 'rut_cliente') field.value = c.rut;
      if (field.name === 'razon_social') field.value = c.razon_social;
      if (field.name === 'rubro' && c.rubro) field.value = c.rubro;
    }
  }
  lookupInfo.value = `Cliente frecuente aplicado: ${c.razon_social} (${c.rut})`;
}

function applyCalcToForm(useLiquido = false) {
  const targetUf = useLiquido ? edpCalcBreakdown.value.liquidoFacturarUf : edpCalcBreakdown.value.brutoEdpUf;
  const targetClp = Math.round(targetUf * Number(calcUfDia.value || 38450));
  if (detail.value?.schema?.fields) {
    for (const field of detail.value.schema.fields) {
      if (field.name === 'afecto') field.value = targetClp;
      if (field.name === 'uf_dia') field.value = Number(calcUfDia.value || 38450);
    }
  }
  lookupInfo.value = `Monto transferido al formulario: $ ${targetClp.toLocaleString('es-CL')} CLP (${targetUf.toLocaleString('es-CL')} UF a UF $${Number(calcUfDia.value || 38450).toLocaleString('es-CL')})`;
}

function printEdpProformaForIto() {
  const b = edpCalcBreakdown.value;
  const fields = detail.value?.schema?.fields || [];
  const getVal = name => fields.find(f => f.name === name)?.value || '';
  const razon = getVal('razon_social') || 'COMPAÑÍA DE PETRÓLEOS DE CHILE COPEC S.A. / ARAMCO';
  const rutCli = getVal('rut_cliente') || lookupRut.value || '99.520.000-7';
  const obraNom = getVal('obra') || 'Obra en Ejecución TOCAL';
  const win = window.open('', '_blank', 'width=880,height=840');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Proforma de Facturación Estado de Pago (ITO / Mandante)</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 7px 9px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
  .sig { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: 44px; text-align: center; }
  .sig div { border-top: 1px solid #0f172a; padding-top: 6px; font-size: 11px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · PROFORMA DE FACTURACIÓN DE ESTADO DE PAGO (SOLICITUD DE HES / OC ANTE ITO)</h1>
  <div class="sub">Emisor: CONSTRUCTORA TOCAL LTDA. · RUT: 76.022.955-5 · Fecha Emisión Proforma: ${new Date().toLocaleDateString('es-CL')} · Valor UF aplicado: $ ${Number(calcUfDia.value || 38450).toLocaleString('es-CL')}</div>
  <table>
    <tr><th>Mandante / Cliente</th><td><strong>${razon}</strong></td><th>RUT Mandante</th><td>${rutCli}</td></tr>
    <tr><th>Obra / Proyecto</th><td><strong>${obraNom}</strong></td><th>Respaldo Laboral</th><td><strong>Certificado F30 y F30-1 Vigentes Adjuntos</strong></td></tr>
  </table>
  <table>
    <thead><tr><th>Concepto Estado de Pago</th><th style="text-align:right">Monto en UF</th><th style="text-align:right">Equivalente en Pesos ($ CLP)</th></tr></thead>
    <tbody>
      <tr><td><strong>1. Avance Físico Bruto Aprobado del Período</strong></td><td style="text-align:right"><strong>${b.brutoEdpUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</strong></td><td style="text-align:right">$ ${b.netoClp.toLocaleString('es-CL')}</td></tr>
      <tr><td>2. (-) Retención Contractual de Garantía (5,0%)</td><td style="text-align:right">- ${b.retencion5Uf.toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</td><td style="text-align:right">- $ ${Math.round(b.retencion5Uf * Number(calcUfDia.value || 38450)).toLocaleString('es-CL')}</td></tr>
      <tr><td>3. (-) Amortización Proporcional de Anticipo (10,0%)</td><td style="text-align:right">- ${b.amortizacion10Uf.toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</td><td style="text-align:right">- $ ${Math.round(b.amortizacion10Uf * Number(calcUfDia.value || 38450)).toLocaleString('es-CL')}</td></tr>
      <tr><td><strong>4. Monto Neto Afecto Facturable</strong></td><td style="text-align:right"><strong>${b.brutoEdpUf.toLocaleString('es-CL', { minimumFractionDigits: 2 })} UF</strong></td><td style="text-align:right"><strong>$ ${b.netoClp.toLocaleString('es-CL')}</strong></td></tr>
      <tr><td>5. (+) IVA Débito Fiscal (19%)</td><td style="text-align:right">—</td><td style="text-align:right">$ ${b.iva19Clp.toLocaleString('es-CL')}</td></tr>
      <tr><td><strong>TOTAL BRUTO FACTURA ELECTRÓNICA DTE (SII)</strong></td><td style="text-align:right">—</td><td style="text-align:right"><strong style="font-size:13.5px">$ ${b.totalBrutoClp.toLocaleString('es-CL')} CLP</strong></td></tr>
    </tbody>
  </table>
  <p>Se solicita validación de montos y emisión de HES / Orden de Compra para proceder a la emisión de la Factura Electrónica en el SII sin diferencias de cambio UF.</p>
  <div class="sig">
    <div><strong>Administrador de Obra TOCAL</strong><br>Presentación Avance Físico</div>
    <div><strong>Facturación y Finanzas TOCAL</strong><br>Casa Matriz Linares</div>
    <div><strong>V°B° ITO / Mandante</strong><br>Conformidad para Facturar en SII</div>
  </div>
</body></html>`));
  win.document.close();
  win.focus();
}

const base = computed(() => '/ventas/documentos/' + (route.params.pk || 'nuevo'));

async function load() {
  error.value = '';
  try {
    detail.value = await api.get(base.value);
  } catch (e) {
    error.value = e.message;
  }
}

watch(() => route.fullPath, load, { immediate: true });

async function handleLookup() {
  if (!lookupRut.value && !lookupFecha.value) return;
  lookupInfo.value = '';
  try {
    const params = new URLSearchParams({
      ...(lookupRut.value ? { rut: lookupRut.value } : {}),
      ...(lookupFecha.value ? { fecha: lookupFecha.value } : {}),
    });
    const res = await api.get('/ventas/consulta?' + params.toString());
    if (detail.value?.schema?.fields) {
      for (const field of detail.value.schema.fields) {
        if (res.razon_social && field.name === 'razon_social' && !field.value) {
          field.value = res.razon_social;
        }
        if (res.rubro && field.name === 'rubro') {
          field.value = res.rubro;
        }
        if (res.uf_dia && field.name === 'uf_dia') {
          field.value = res.uf_dia;
        }
      }
    }
    const parts = [];
    if (res.razon_social) parts.push(`Cliente: ${res.razon_social}`);
    if (res.uf_dia) parts.push(`UF sugerida: ${res.uf_dia}`);
    lookupInfo.value = parts.length ? parts.join(' · ') : 'Sin coincidencias previas.';
  } catch (e) {
    lookupInfo.value = e.message;
  }
}

async function save(values) {
  saving.value = true;
  error.value = '';
  try {
    await (route.params.pk ? api.put(base.value, values) : api.post(base.value, values));
    notice('Documento guardado');
    router.push('/ventas/documentos');
  } catch (e) {
    error.value = e.message;
    if (e.details?.form) detail.value = { ...detail.value, schema: e.details.form };
  } finally {
    saving.value = false;
  }
}

async function remove() {
  if (!confirm('¿Eliminar documento de ventas?')) return;
  try {
    await api.del(base.value);
    notice('Documento eliminado');
    router.push('/ventas/documentos');
  } catch (e) {
    error.value = e.message;
  }
}
</script>

<template>
  <div class="stack">
    <div class="page-heading">
      <div class="page-heading__titles">
        <div class="eyebrow">Libro de ventas Tocal</div>
        <h1 class="page-title display">{{ route.params.pk ? 'Editar documento' : 'Registrar documento' }}</h1>
        <p class="page-description">Registra facturas afectas, exentas o notas de crédito con cálculo automático en UF</p>
      </div>
      <RouterLink to="/ventas/documentos" class="btn btn-ghost">← Volver al libro</RouterLink>
    </div>

    <p v-if="error" class="notice bad" role="alert">{{ error }}</p>

    <!-- ASISTENTE RÁPIDO DE CONSULTA DE CLIENTE Y UF -->
    <PageCard
      v-if="!route.params.pk"
      title="Autocompletar cliente frecuente y valor UF"
      description="Consulta la razón social histórica por RUT y la UF del día de emisión"
    >
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        <small class="muted">Mandantes frecuentes TOCAL (1 clic):</small>
        <button
          v-for="c in CLIENTES_FRECUENTES_TOCAL"
          :key="c.key"
          type="button"
          class="btn btn-ghost btn-sm"
          @click="applyClientPreset(c)"
        >
          {{ c.label }}
        </button>
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">
        <label style="flex:1;min-width:180px;display:grid;gap:4px">
          <span>RUT Cliente</span>
          <input v-model="lookupRut" placeholder="Ej: 76.022.955-5" />
        </label>
        <label style="flex:1;min-width:180px;display:grid;gap:4px">
          <span>Fecha de emisión</span>
          <input v-model="lookupFecha" type="date" />
        </label>
        <button type="button" class="btn btn-ghost" @click="handleLookup">
          Consultar RUT / UF
        </button>
      </div>
      <p v-if="lookupInfo" class="muted" style="margin-top:8px;font-size:0.82rem">{{ lookupInfo }}</p>
    </PageCard>

    <!-- CALCULADORA DE ESTADO DE PAGO (UF ↔ CLP, RETENCIÓN 5%, AMORTIZACIÓN ANTICIPO E IVA 19%) -->
    <PageCard
      title="Calculadora de Facturación de Estado de Pago (EDP en UF ↔ CLP)"
      description="Convierte el Estado de Pago aprobado en UF a pesos chilenos según la UF del día y revisa Retención 5%, Anticipo 10% e IVA 19%"
    >
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;align-items:end">
        <label style="display:grid;gap:4px">
          <span>Monto EDP Aprobado (UF)</span>
          <input v-model.number="calcEdpUf" type="number" step="0.01" min="0" />
        </label>
        <label style="display:grid;gap:4px">
          <span>Valor UF del Día ($ CLP)</span>
          <input v-model.number="calcUfDia" type="number" step="0.01" min="1" />
        </label>
        <div style="padding:10px 12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;font-size:0.8rem">
          <span class="muted">Neto Afecto Directo:</span>
          <strong style="display:block;font-size:1rem;color:#0f172a">$ {{ edpCalcBreakdown.netoClp.toLocaleString('es-CL') }} CLP</strong>
          <small class="muted">IVA 19%: $ {{ edpCalcBreakdown.iva19Clp.toLocaleString('es-CL') }} · Bruto: $ {{ edpCalcBreakdown.totalBrutoClp.toLocaleString('es-CL') }}</small>
        </div>
        <div style="padding:10px 12px;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;font-size:0.8rem">
          <span class="muted">Deducciones Contractuales EDP:</span>
          <strong style="display:block;color:#b45309">Retención 5%: {{ edpCalcBreakdown.retencion5Uf }} UF</strong>
          <small class="muted">Amort. Anticipo (10%): {{ edpCalcBreakdown.amortizacion10Uf }} UF · Líquido: {{ edpCalcBreakdown.liquidoFacturarUf }} UF</small>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
        <button type="button" class="btn btn-primary btn-sm" @click="applyCalcToForm(false)">
          Pasar Monto Bruto EDP ($ {{ edpCalcBreakdown.netoClp.toLocaleString('es-CL') }}) al Formulario
        </button>
        <button type="button" class="btn btn-ghost btn-sm" @click="applyCalcToForm(true)">
          Pasar Líquido tras Retención/Anticipo ({{ edpCalcBreakdown.liquidoFacturarUf }} UF) al Formulario
        </button>
        <button type="button" class="btn btn-ghost btn-sm" @click="printEdpProformaForIto">
          Emitir Proforma EDP + Respaldo F30-1 para ITO (PDF)
        </button>
      </div>
    </PageCard>

    <PageCard v-if="detail" title="Datos del documento">
      <EditorForm
        :schema="detail.schema"
        :saving="saving"
        :allow-delete="!!route.params.pk"
        @submit="save"
        @delete="remove"
      />
    </PageCard>
  </div>
</template>
