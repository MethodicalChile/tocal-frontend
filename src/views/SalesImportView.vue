<script setup>
// Importar planilla: archivo → vista previa (validada en el navegador) → confirmar. La API valida todo o nada.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowLeft, Check, Download, FileSpreadsheet, Upload } from '@lucide/vue';
import { api } from '../lib/api';
import { num, clp, fecha } from '../lib/format';
import { COLUMNAS_BD, leerPlanilla, revisarEncabezado, validarFilas } from '../lib/planilla';
import { registrarEvento } from '@/maquetas/flujos';
import { cn } from '@/lib/utils';
import PageHeader from '@/components/app/PageHeader.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

const MAX_MB = 20;
const STEPS = ['Archivo', 'Vista previa', 'Confirmar'];

// Estructura de la hoja BD que espera el importador (sin datos de ejemplo).
const COLUMNS = [
  ['A', 'RUT CLIENTE', 'RUT del cliente con guion y dígito verificador'],
  ['B', 'RAZON SOCIAL', 'Nombre legal del receptor del DTE'],
  ['C', 'TIPO OBRA', 'Comercial, Educacional, Energía, Industrial, Otros o Urbanización'],
  ['D', 'OBRA', 'Nombre de la faena; puede ir vacía'],
  ['E', 'TIPO DOCUMENTO', 'Factura, factura electrónica, NC o exenta (también "EXCENTA")'],
  ['F', 'Nº DOCUMENTO', 'Folio SII, único por tipo y RUT'],
  ['G', 'FECHA', 'Fecha de Excel, AAAA-MM-DD o DD-MM-AAAA'],
  ['H', 'AFECTO', 'Neto en $, negativo si es nota de crédito'],
  ['I', 'IVA', 'AFECTO*0,19; 0 si es exenta'],
  ['J', 'TOTAL', 'AFECTO+IVA'],
  ['K', 'UF DIA', 'Valor de la UF el día del documento'],
  ['L-N', 'AFECTO UF, IVA UF, TOTAL UF', 'Fórmulas del Excel: se recalculan con la UF del día'],
];

const step = ref(0);
const file = ref(null);
const dragging = ref(false);
const confirmed = ref(false);
const error = ref('');
const rawErrors = ref([]);
const result = ref(null);
const saving = ref(false);

// Vista previa: filas leídas y validadas en el navegador.
const preview = ref(null); // { hoja, rows: [{ fila, doc, errores }] }
const reading = ref(false);
const readError = ref('');
const soloErrores = ref(false);
const rubros = ref([]);
api.get('/ventas').then(d => { rubros.value = d?.rubros || []; }).catch(() => {});
const malas = computed(() => (preview.value?.rows || []).filter(r => r.errores.length));
const buenas = computed(() => (preview.value?.rows || []).filter(r => !r.errores.length));
const visibles = computed(() => (soloErrores.value ? malas.value : preview.value?.rows || []));
const TIPO_LABEL = { factura: 'Factura', nota_credito: 'Nota de crédito', exenta: 'Exenta' };
const totalUf = computed(() => buenas.value.reduce((t, r) => t + (Number(r.doc.afecto_uf) || 0), 0));

async function leer() {
  reading.value = true;
  readError.value = '';
  preview.value = null;
  try {
    const { hoja, encabezado, filas } = await leerPlanilla(file.value);
    preview.value = { hoja, formato: revisarEncabezado(encabezado), rows: validarFilas(filas, { rubros: rubros.value }) };
    soloErrores.value = malas.value.length > 0;
  } catch (e) {
    readError.value = e.message || 'No fue posible leer la planilla.';
  } finally {
    reading.value = false;
  }
}

const fileError = computed(() => {
  if (!file.value) return '';
  if (!/\.xlsx$/i.test(file.value.name)) return 'El archivo debe ser .xlsx.';
  if (file.value.size > MAX_MB * 1024 * 1024) return `El archivo supera ${MAX_MB} MB.`;
  return '';
});
const fileSize = computed(() => (file.value ? `${num(file.value.size / 1024 / 1024, 1)} MB` : ''));

const rowErrors = computed(() =>
  rawErrors.value
    .map(msg => String(msg).match(/^Fila (\d+):\s*(.*)$/s))
    .filter(Boolean)
    .map(m => ({ row: m[1], detail: m[2] })),
);

function pick(f) {
  file.value = f || null;
  preview.value = null;
  confirmed.value = false;
  result.value = null;
  error.value = '';
  rawErrors.value = [];
}
function onDrop(e) {
  dragging.value = false;
  pick(e.dataTransfer?.files?.[0]);
}

function go(i) {
  if (i > 0 && (!file.value || fileError.value)) return;
  if (i > 1 && !canConfirm.value) return;
  step.value = i;
  if (i === 1 && !preview.value) leer();
}
const canConfirm = computed(() => Boolean(preview.value?.rows.length) && !malas.value.length);

function downloadTemplate() {
  // Los mismos encabezados de la hoja BD del dashboard de ventas.
  const header = COLUMNAS_BD;
  const blob = new Blob(['﻿' + header.join(';') + '\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'plantilla_hoja_bd_ventas.csv';
  a.click();
  URL.revokeObjectURL(url);
}

async function upload() {
  if (!file.value || fileError.value) return;
  const fd = new FormData();
  fd.append('archivo', file.value);
  saving.value = true;
  error.value = '';
  rawErrors.value = [];
  result.value = null;
  try {
    result.value = await api.post('/ventas/importar', fd);
    registrarEvento(`Planilla de ventas importada: ${result.value?.new ?? 0} nuevos y ${result.value?.updated ?? 0} actualizados`, { detalle: file.value.name, to: '/ventas/documentos', dominio: 'finanzas' });
  } catch (e) {
    error.value = e.message;
    if (Array.isArray(e.details?.error)) rawErrors.value = e.details.error;
  } finally {
    saving.value = false;
  }
}

function restart() {
  pick(null);
  confirmed.value = false;
  step.value = 0;
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Importar planilla" meta="Carga o actualiza documentos desde la hoja BD de la planilla de ventas (.xlsx)">
      <template #actions>
        <Button as-child variant="ghost">
          <RouterLink to="/ventas/documentos">
            <ArrowLeft aria-hidden="true" />
            Libro de ventas
          </RouterLink>
        </Button>
      </template>
    </PageHeader>

    <nav aria-label="Pasos de la importación">
      <ol class="flex flex-wrap items-center gap-x-2 gap-y-2 text-sm">
        <li v-for="(label, i) in STEPS" :key="label" class="flex items-center gap-2">
          <button
            type="button"
            :aria-current="step === i ? 'step' : undefined"
            :disabled="(i > 0 && (!file || !!fileError)) || (i > 1 && !canConfirm)"
            :class="cn(
              'flex h-8 items-center gap-2 rounded-md px-2 transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-50',
              step === i ? 'font-medium text-fg' : 'text-muted-foreground hover:text-fg',
            )"
            @click="go(i)"
          >
            <span
              :class="cn(
                'flex size-5 items-center justify-center rounded-full border text-xs tabular-nums',
                step === i ? 'border-primary bg-primary text-primary-foreground' : step > i ? 'border-border-strong text-fg' : 'border-border',
              )"
            >
              <Check v-if="step > i" class="size-3" aria-hidden="true" />
              <template v-else>{{ i + 1 }}</template>
            </span>
            {{ label }}
          </button>
          <span v-if="i < STEPS.length - 1" class="h-px w-6 bg-border" aria-hidden="true" />
        </li>
      </ol>
    </nav>

    <!-- Paso 1: archivo -->
    <section v-if="step === 0" aria-labelledby="imp-archivo" class="flex max-w-2xl flex-col gap-4">
      <h2 id="imp-archivo" class="text-base font-semibold text-fg">Selecciona la planilla</h2>
      <label
        for="xlsx"
        :class="cn(
          'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-5 py-10 text-center transition-colors duration-100',
          dragging ? 'border-primary bg-surface-2' : 'border-border-strong bg-surface-2 hover:bg-muted',
        )"
        @dragover.prevent="dragging = true"
        @dragleave="dragging = false"
        @drop.prevent="onDrop"
      >
        <FileSpreadsheet class="size-6 text-muted-foreground" aria-hidden="true" />
        <span class="text-sm font-medium text-fg">{{ file ? file.name : 'Arrastra el archivo .xlsx o haz clic para elegirlo' }}</span>
        <span class="text-xs text-muted-foreground">{{ file ? fileSize : `Hasta ${MAX_MB} MB, con la hoja BD desde la fila 2` }}</span>
        <input
          id="xlsx"
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          class="sr-only"
          @change="pick($event.target.files[0])"
        />
      </label>
      <p v-if="fileError" role="alert" class="text-sm text-bad">{{ fileError }}</p>
      <div class="flex justify-end gap-2">
        <Button :disabled="!file || !!fileError" @click="go(1)">Continuar</Button>
      </div>
    </section>

    <!-- Paso 2: vista previa con validación por fila -->
    <section v-else-if="step === 1" aria-labelledby="imp-preview" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="imp-preview" class="text-base font-semibold text-fg">Vista previa de {{ file?.name }}</h2>
        <Button variant="ghost" size="sm" @click="downloadTemplate">
          <Download aria-hidden="true" />
          Plantilla CSV
        </Button>
      </div>

      <TocalLoader v-if="reading" variante="bloque" texto="Leyendo la planilla" />
      <p v-else-if="readError" role="alert" class="notice notice-bad">{{ readError }}</p>

      <template v-else-if="preview">
        <div class="dom-finanzas flex flex-col gap-2 rounded-lg border border-border bg-card p-4" data-testid="import-resumen">
          <p class="text-sm text-fg">
            Hoja <span class="font-mono">{{ preview.hoja }}</span>: <span class="font-medium tabular-nums">{{ preview.rows.length }}</span> filas,
            <span class="font-medium tabular-nums text-ok">{{ buenas.length }} válidas</span> y
            <span class="font-medium tabular-nums" :class="malas.length ? 'text-bad' : 'text-fg'">{{ malas.length }} con errores</span>.
            <template v-if="buenas.length"> Suman <span class="font-mono tabular-nums">UF {{ num(totalUf, 2) }}</span> afectas.</template>
          </p>
          <p class="text-xs" :class="preview.formato.formato === 'distinto' ? 'text-bad' : 'text-muted-foreground'" data-testid="import-formato">
            <template v-if="preview.formato.formato === 'bd'">Encabezados de la hoja BD de la planilla de ventas reconocidos.</template>
            <template v-else-if="preview.formato.formato === 'compatible'">Encabezados compatibles con la hoja BD.</template>
            <template v-else>Los encabezados no calzan con la hoja BD; se leen por posición, revisa la vista previa. {{ preview.formato.diferencias.slice(0, 3).join(' ') }}</template>
          </p>
          <div class="flex h-2 w-full overflow-hidden rounded-full bg-muted" role="img" :aria-label="`${buenas.length} filas válidas y ${malas.length} con errores`">
            <span class="h-full bg-ok transition-[width] duration-220" :style="{ width: `${(buenas.length / (preview.rows.length || 1)) * 100}%` }" />
            <span class="h-full bg-bad transition-[width] duration-220" :style="{ width: `${(malas.length / (preview.rows.length || 1)) * 100}%` }" />
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <Checkbox id="imp-solo-err" v-model="soloErrores" :disabled="!malas.length" />
            <Label for="imp-solo-err">Mostrar solo filas con errores</Label>
          </div>
          <Button variant="outline" size="sm" :pending="reading" @click="leer">Volver a leer</Button>
        </div>

        <div class="max-h-[28rem] overflow-auto rounded-lg border border-border bg-card">
          <table class="w-full text-sm" data-testid="import-preview">
            <caption class="sr-only">Filas de la planilla con su validación</caption>
            <thead class="sticky top-0 bg-surface-2 text-left text-xs font-medium text-muted-foreground">
              <tr>
                <th scope="col" class="h-9 px-3">Fila</th>
                <th scope="col" class="h-9 px-3">Estado</th>
                <th scope="col" class="h-9 px-3">Cliente</th>
                <th scope="col" class="h-9 px-3">Documento</th>
                <th scope="col" class="h-9 px-3">Fecha</th>
                <th scope="col" class="h-9 px-3 text-right">Afecto</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in visibles"
                :key="r.fila"
                class="border-t border-border align-top"
                :class="r.errores.length ? 'bg-surface-2' : ''"
                :data-fila="r.fila"
                :data-estado="r.errores.length ? 'error' : 'ok'"
              >
                <td class="h-9 px-3 py-2 font-mono tabular-nums">{{ r.fila }}</td>
                <td class="px-3 py-2">
                  <span v-if="!r.errores.length" class="inline-flex items-center gap-1 text-xs text-ok"><Check class="size-3" aria-hidden="true" />Válida</span>
                  <ul v-else class="flex flex-col gap-0.5 text-xs text-bad">
                    <li v-for="e in r.errores" :key="e">{{ e }}</li>
                  </ul>
                </td>
                <td class="px-3 py-2">
                  <span class="block text-fg">{{ r.doc.razon_social || '—' }}</span>
                  <span class="block font-mono text-xs text-muted-foreground">{{ r.doc.rut_cliente || '—' }}</span>
                </td>
                <td class="px-3 py-2 text-fg-2">{{ TIPO_LABEL[r.doc.tipo_documento] || '—' }} <span class="font-mono tabular-nums">{{ r.doc.numero }}</span></td>
                <td class="px-3 py-2 font-mono tabular-nums">{{ r.doc.fecha ? fecha(r.doc.fecha) : '—' }}</td>
                <td class="px-3 py-2 text-right font-mono tabular-nums">{{ r.doc.afecto != null ? clp(r.doc.afecto) : '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-if="!preview.rows.length" class="text-sm text-muted-foreground">La hoja no tiene filas con datos desde la fila 2.</p>
        <p v-else-if="malas.length" role="alert" class="text-sm text-bad">Corrige las {{ malas.length }} filas marcadas en la planilla y vuelve a elegir el archivo. La importación es todo o nada.</p>

        <details class="text-sm text-fg-2">
          <summary class="cursor-pointer text-fg">Columnas que espera la hoja BD</summary>
          <ul class="mt-2 grid gap-1 sm:grid-cols-2">
            <li v-for="[col, name, rule] in COLUMNS" :key="col"><span class="font-mono">{{ col }}</span> · <span class="font-medium text-fg">{{ name }}</span>: {{ rule }}</li>
          </ul>
        </details>
      </template>

      <div class="flex justify-between gap-2">
        <Button variant="ghost" @click="go(0)">Atrás</Button>
        <Button :disabled="!canConfirm" @click="confirmed = true; go(2)">Continuar con {{ buenas.length }} filas</Button>
      </div>
    </section>

    <!-- Paso 3: confirmar -->
    <section v-else aria-labelledby="imp-confirmar" class="flex max-w-2xl flex-col gap-4">
      <h2 id="imp-confirmar" class="text-base font-semibold text-fg">Confirmar importación</h2>
      <dl class="flex flex-col text-sm">
        <div class="flex justify-between gap-3 border-b border-border py-2">
          <dt class="text-muted-foreground">Archivo</dt>
          <dd class="truncate text-fg">{{ file?.name }}</dd>
        </div>
        <div class="flex justify-between gap-3 border-b border-border py-2">
          <dt class="text-muted-foreground">Tamaño</dt>
          <dd class="font-mono tabular-nums text-fg">{{ fileSize }}</dd>
        </div>
        <div v-if="preview" class="flex justify-between gap-3 border-b border-border py-2">
          <dt class="text-muted-foreground">Documentos</dt>
          <dd class="font-mono tabular-nums text-fg">{{ buenas.length }} · UF {{ num(totalUf, 2) }}</dd>
        </div>
      </dl>
      <p class="text-sm text-fg-2">
        Es todo o nada: si una fila tiene errores no se guarda ningún documento. Los que ya existen (mismo tipo, número y RUT)
        se actualizan sin duplicarse.
      </p>

      <p v-if="error && !rowErrors.length" role="alert" class="notice notice-bad">{{ error }}</p>
      <p v-if="result" role="status" class="notice notice-ok">
        Importación terminada: <span class="font-mono tabular-nums">{{ result.new ?? 0 }}</span> documentos nuevos y
        <span class="font-mono tabular-nums">{{ result.updated ?? 0 }}</span> actualizados.
      </p>

      <div v-if="rowErrors.length" class="flex flex-col gap-2">
        <h3 class="text-sm font-semibold text-bad">Filas con errores ({{ rowErrors.length }})</h3>
        <p class="text-sm text-muted-foreground">No se guardó ningún documento. Corrige estas filas y vuelve a importar.</p>
        <div class="overflow-x-auto rounded-lg border border-border bg-card">
          <table class="w-full text-sm">
            <thead class="bg-surface-2 text-left text-xs font-medium text-muted-foreground">
              <tr><th scope="col" class="h-9 w-16 px-3">Fila</th><th scope="col" class="h-9 px-3">Problema</th></tr>
            </thead>
            <tbody>
              <tr v-for="e in rowErrors" :key="e.row" class="border-t border-border">
                <td class="h-9 px-3 font-mono tabular-nums">{{ e.row }}</td>
                <td class="px-3 py-2">{{ e.detail }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="flex justify-between gap-2">
        <Button variant="ghost" :disabled="saving" @click="go(1)">Atrás</Button>
        <div class="flex gap-2">
          <Button v-if="result" variant="outline" @click="restart">Importar otra</Button>
          <Button v-if="result" as-child>
            <RouterLink to="/ventas/documentos">Ver libro de ventas</RouterLink>
          </Button>
          <Button v-else :pending="saving" @click="upload">
            <Upload v-if="!saving" aria-hidden="true" />
            Importar documentos
          </Button>
        </div>
      </div>
    </section>
  </div>
</template>
