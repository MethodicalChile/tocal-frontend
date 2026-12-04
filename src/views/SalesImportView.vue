<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, computed } from 'vue';
import { RouterLink } from 'vue-router';
import { FileSpreadsheet, Upload } from 'lucide-vue-next';
import { api } from '../lib/api';
import PageCard from '../components/PageCard.vue';

const file = ref(null);
const error = ref('');
const rawErrors = ref([]);
const result = ref(null);
const saving = ref(false);

const COLUMNAS_OFICIALES_BD_VENTAS = [
  { col: 'A (1)', nombre: 'RUT', ejemplo: '99.520.000-7', regla: 'RUT del cliente/mandante con guión y DV' },
  { col: 'B (2)', nombre: 'RAZÓN SOCIAL', ejemplo: 'COMPAÑÍA DE PETRÓLEOS DE CHILE COPEC S.A.', regla: 'Nombre legal del receptor del DTE' },
  { col: 'C (3)', nombre: 'RUBRO', ejemplo: 'EDS / Comercial / Industrial', regla: 'Línea de negocio constructiva TOCAL' },
  { col: 'D (4)', nombre: 'OBRA', ejemplo: 'Pronto Copec Linares Ruta 5', regla: 'Nombre de la faena o centro de costo' },
  { col: 'E (5)', nombre: 'TIPO DOC', ejemplo: 'Factura electrónica / NC / Exenta', regla: 'DTE 33 (Afecta), DTE 34 (Exenta) o DTE 61 (NC)' },
  { col: 'F (6)', nombre: 'N° DOC', ejemplo: '1842', regla: 'Folio numérico SII único por tipo y RUT' },
  { col: 'G (7)', nombre: 'FECHA', ejemplo: '2026-11-25', regla: 'Fecha de emisión SII (AAAA-MM-DD o DD-MM-AAAA)' },
  { col: 'H (8)', nombre: 'AFECTO', ejemplo: '115350000', regla: 'Monto Neto en $ CLP (negativo si es Nota de Crédito)' },
  { col: 'I (9)', nombre: 'IVA', ejemplo: '21916500', regla: '19% IVA Débito Fiscal en $ CLP (0 si es Exenta)' },
  { col: 'J (10)', nombre: 'TOTAL', ejemplo: '137266500', regla: 'Suma Total Bruta (Afecto + IVA)' },
  { col: 'K (11)', nombre: 'UF DÍA', ejemplo: '38450,00', regla: 'Valor UF del día de emisión para conversión automática' },
];

function downloadSampleCsvTemplate() {
  const header = ['RUT', 'RAZON SOCIAL', 'RUBRO', 'OBRA', 'TIPO DOC', 'NUMERO', 'FECHA', 'AFECTO', 'IVA', 'TOTAL', 'UF DIA'];
  const sampleRows = [
    ['99.520.000-7', 'COMPAÑÍA DE PETRÓLEOS DE CHILE COPEC S.A.', 'EDS', 'Pronto Copec Linares', 'Factura electrónica', '2105', '2026-11-15', '115350000', '21916500', '137266500', '38450'],
    ['76.349.890-8', 'ESMAX DISTRIBUCIÓN SPA (ARAMCO)', 'EDS', 'EDS Aramco Angol', 'Factura electrónica', '2106', '2026-11-20', '96125000', '18263750', '114388750', '38450'],
  ];
  const csv = [header.join(';'), ...sampleRows.map(r => r.join(';'))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'plantilla_referencia_BD_VENTAS_TOCAL.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function printSalesImportSpecGuide() {
  const win = window.open('', '_blank', 'width=900,height=820');
  if (!win) return;
  const rowsHtml = COLUMNAS_OFICIALES_BD_VENTAS.map(c => `<tr>
    <td><code>${c.col}</code></td>
    <td><strong>${c.nombre}</strong></td>
    <td><code>${c.ejemplo}</code></td>
    <td>${c.regla}</td>
  </tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Especificación Técnica Hoja BD — Importación Libro de Ventas TOCAL</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 28px; font-size: 12px; }
  h1 { font-size: 15.5px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 14px; }
  th, td { border: 1px solid #94a3b8; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · ESPECIFICACIÓN TÉCNICA DE LAS 11 COLUMNAS — HOJA BD (VENTAS 2021-2025.xlsx)</h1>
  <div class="sub">Guía Operativa para Contabilidad y Facturación SII / Ondac · Importación Masiva de Facturas Afectas, Exentas y Notas de Crédito</div>
  <table>
    <thead><tr><th>Columna Excel</th><th>Campo en Hoja BD</th><th>Ejemplo Real TOCAL</th><th>Regla de Validación Tributaria</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body></html>`));
  win.document.close();
  win.focus();
}

const parsedRowErrors = computed(() => {
  const rows = [];
  for (const msg of rawErrors.value) {
    const match = String(msg).match(/^Fila (\d+):\s*(.*)$/s);
    if (match) {
      rows.push({ row: match[1], detail: match[2] });
    }
  }
  return rows;
});

async function upload() {
  if (!file.value) return;
  const fd = new FormData();
  fd.append('archivo', file.value);
  saving.value = true;
  error.value = '';
  rawErrors.value = [];
  result.value = null;
  try {
    result.value = await api.post('/ventas/importar', fd);
  } catch (e) {
    error.value = e.message;
    if (Array.isArray(e.details?.error)) {
      rawErrors.value = e.details.error;
    }
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="stack">
    <div class="page-heading">
      <div class="page-heading__titles">
        <div class="eyebrow">Carga Masiva de Facturación</div>
        <h1 class="page-title display">Importar planilla</h1>
        <p class="page-description">Carga o actualiza documentos desde la planilla oficial DASHBOARD VENTAS (.xlsx)</p>
      </div>
      <RouterLink class="btn btn-ghost" to="/ventas/documentos">← Libro de ventas</RouterLink>
    </div>

    <p v-if="error" class="notice bad" role="alert">{{ error }}</p>
    <p
      v-if="result"
      class="notice"
      style="background:#dcfce7;border:1px solid #86efac;color:#15803d"
    >
      Importación completada exitosamente: <strong>{{ result.new }}</strong> documentos nuevos y
      <strong>{{ result.updated }}</strong> actualizados.
    </p>

    <div class="grid-aside">
      <PageCard title="Seleccionar archivo Excel (.xlsx)" description="Tamaño máximo permitido: 20 MB">
        <form class="stack" @submit.prevent="upload">
          <label
            for="xlsx"
            style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:32px 20px;border:2px dashed #cbd5e1;border-radius:14px;background:#f8fafc;cursor:pointer;text-align:center"
          >
            <FileSpreadsheet :size="32" style="color:#ea580c" />
            <strong style="font-size:0.95rem;color:#0f172a">
              {{ file ? file.name : 'Haz clic o arrastra tu planilla .xlsx aquí' }}
            </strong>
            <span class="muted" style="font-size:0.8rem">
              Archivo .xlsx de hasta 20 MB con la hoja BD
            </span>
            <input
              id="xlsx"
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              required
              style="margin-top:6px"
              @change="file = $event.target.files[0]"
            />
          </label>

          <div style="display:flex;justify-content:flex-end;gap:10px">
            <RouterLink to="/ventas/documentos" class="btn btn-ghost">Cancelar</RouterLink>
            <button class="btn btn-primary" :disabled="!file || saving">
              <Upload :size="16" />
              <span>{{ saving ? 'Importando…' : 'Importar documentos' }}</span>
            </button>
          </div>
        </form>

        <!-- TABLA DE ERRORES POR FILA -->
        <div v-if="parsedRowErrors.length" style="margin-top:20px">
          <h3 style="margin-bottom:6px;color:#dc2626">Filas con errores ({{ parsedRowErrors.length }})</h3>
          <p class="muted" style="margin-bottom:10px;font-size:0.82rem">
            No se guardó ningún documento. Corrige estas filas en la planilla y vuelve a importarla.
          </p>
          <div class="tbl-wrap">
            <table class="tbl">
              <thead>
                <tr>
                  <th>Fila</th>
                  <th>Problema detectado</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="e in parsedRowErrors" :key="e.row">
                  <td><strong>{{ e.row }}</strong></td>
                  <td>{{ e.detail }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </PageCard>

      <PageCard title="Cómo preparar la planilla" focal>
        <ol style="margin:0;padding-left:18px;display:grid;gap:10px;font-size:0.84rem;line-height:1.5;color:#334155">
          <li>
            <strong>Usa la planilla DASHBOARD VENTAS.</strong> Se lee automáticamente la hoja <code>BD</code> desde la fila 2.
          </li>
          <li>
            <strong>Respeta el orden de columnas:</strong> RUT, razón social, rubro, obra, tipo de documento, número, fecha, afecto, IVA, total y UF del día.
          </li>
          <li>
            <strong>Tipos válidos:</strong> Factura, Factura electrónica, NC y Exenta. Las notas de crédito quedan en negativo.
          </li>
          <li>
            <strong>Todo o nada:</strong> si una fila tiene errores no se guarda nada. Los documentos que ya existen (mismo tipo, número y RUT) se actualizan sin duplicarse.
          </li>
        </ol>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid #e2e8f0">
          <button type="button" class="btn btn-ghost btn-sm" @click="downloadSampleCsvTemplate">
            <FileSpreadsheet :size="14" />
            <span>Descargar ejemplo de estructura `Hoja BD` (CSV)</span>
          </button>
        </div>
      </PageCard>
    </div>

    <PageCard
      title="Estructura Oficial de las 11 Columnas — Hoja `BD` (`VENTAS 2021-2025.xlsx`)"
      description="Especificación exacta del libro histórico de facturación de Constructora Tocal Limitada para importación masiva sin errores"
    >
      <template #actions>
        <button type="button" class="btn btn-ghost btn-sm" @click="printSalesImportSpecGuide">
          Ver Guía Hoja BD (PDF)
        </button>
      </template>
      <div class="tbl-wrap">
        <table class="tbl" style="font-size:12.5px">
          <thead>
            <tr>
              <th>Columna Excel</th>
              <th>Campo en Hoja `BD`</th>
              <th>Ejemplo Real TOCAL</th>
              <th>Regla de Validación</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="col in COLUMNAS_OFICIALES_BD_VENTAS" :key="col.col">
              <td><code>{{ col.col }}</code></td>
              <td><strong>{{ col.nombre }}</strong></td>
              <td><code>{{ col.ejemplo }}</code></td>
              <td class="muted">{{ col.regla }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </PageCard>
  </div>
</template>
