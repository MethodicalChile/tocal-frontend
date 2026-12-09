<script setup>
// Registrar o editar un documento de ventas; a la derecha, consulta por RUT y calculadora de EDP.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import DetailMenu from '@/components/app/DetailMenu.vue';
import { ArrowLeft, Printer, Search } from '@lucide/vue';
import { api } from '../lib/api';
import { notice, state } from '../lib/state';
import { clp, fechaHoy, num } from '../lib/format';
import { printLogoSvg, PRINT_LOGO_CSS } from '@/components/brand/printLogo';
import { renderInPdfViewer } from '@/lib/pdfViewer';
import EditorForm from '../components/EditorForm.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import NumberInput from '@/components/app/NumberInput.vue';
import { Label } from '@/components/ui/label';

const route = useRoute();
const router = useRouter();
const form = ref(null);
const detail = ref(null);
const error = ref('');
const saving = ref(false);
const confirmDelete = ref(false);

const lookupRut = ref('');
const lookupFecha = ref('');
const lookupInfo = ref('');
const lookupBusy = ref(false);

const calcUf = ref(null);
const calcUfDia = ref(null);

const isEdit = computed(() => Boolean(route.params.pk));
const base = computed(() => '/ventas/documentos/' + (route.params.pk || 'nuevo'));

async function load() {
  error.value = '';
  confirmDelete.value = false;
  try {
    detail.value = await api.get(base.value);
    const ufDia = detail.value?.schema?.fields?.find(f => f.name === 'uf_dia')?.value;
    if (ufDia) calcUfDia.value = Number(ufDia);
  } catch (e) {
    error.value = e.message;
  }
}
watch(() => route.fullPath, load, { immediate: true });

async function handleLookup() {
  if (!lookupRut.value && !lookupFecha.value) return;
  lookupBusy.value = true;
  lookupInfo.value = '';
  try {
    const params = new URLSearchParams({
      ...(lookupRut.value ? { rut: lookupRut.value } : {}),
      ...(lookupFecha.value ? { fecha: lookupFecha.value } : {}),
    });
    const res = await api.get('/ventas/consulta?' + params.toString());
    const patch = {};
    if (lookupRut.value) patch.rut_cliente = lookupRut.value;
    if (res.razon_social && !form.value?.values?.razon_social) patch.razon_social = res.razon_social;
    if (res.rubro) patch.rubro = res.rubro;
    if (lookupFecha.value) patch.fecha = lookupFecha.value;
    if (res.uf_dia) {
      patch.uf_dia = res.uf_dia;
      calcUfDia.value = Number(res.uf_dia);
    }
    form.value?.setValues(patch);
    const parts = [];
    if (res.razon_social) parts.push(res.razon_social);
    if (res.uf_dia) parts.push(`UF del día ${clp(res.uf_dia)}`);
    lookupInfo.value = parts.length ? `Completado: ${parts.join(' · ')}` : 'Sin coincidencias previas.';
  } catch (e) {
    lookupInfo.value = e.message;
  } finally {
    lookupBusy.value = false;
  }
}

// Retención y anticipo del contrato de la obra; sin datos, 5 % y 10 % de referencia.
const contrato = ref({ retencionPct: 5, anticipoPct: 10, obra: '' });
async function loadContrato(nombreObra) {
  const o = (state.obras || []).find(x => x.nombre === nombreObra);
  if (!o) {
    contrato.value = { retencionPct: 5, anticipoPct: 10, obra: '' };
    return;
  }
  try {
    const p = (await api.get(`/obras/${o.id}/registros/edp`))?.payments || {};
    contrato.value = {
      retencionPct: p.cursado && p.retencion_uf ? Math.round((p.retencion_uf / p.cursado) * 1000) / 10 : 5,
      anticipoPct: p.contrato && p.anticipo != null ? Math.round((p.anticipo / p.contrato) * 1000) / 10 : 10,
      obra: o.nombre,
    };
  } catch {
    contrato.value = { retencionPct: 5, anticipoPct: 10, obra: '' };
  }
}
const obraDoc = computed(() => form.value?.values?.obra || detail.value?.schema?.fields?.find(f => f.name === 'obra')?.value || '');
watch(obraDoc, v => loadContrato(v), { immediate: true });
const pctTxt = v => `${num(v, 1)} %`;

// Calculadora: retención y amortización de anticipo del contrato e IVA 19 % sobre el EDP en UF.
const calc = computed(() => {
  const ufMonto = Number(calcUf.value || 0);
  const ufDia = Number(calcUfDia.value || 0);
  const r2 = n => Math.round(n * 100) / 100;
  const retencion = r2(ufMonto * (contrato.value.retencionPct / 100));
  const anticipo = r2(ufMonto * (contrato.value.anticipoPct / 100));
  const liquido = Math.max(0, r2(ufMonto - retencion - anticipo));
  const neto = Math.round(ufMonto * ufDia);
  const iva = Math.round(neto * 0.19);
  return { ufMonto, ufDia, retencion, anticipo, liquido, neto, iva, total: neto + iva, ready: ufMonto > 0 && ufDia > 0 };
});

function applyCalc(useLiquido) {
  if (!calc.value.ready) return;
  const targetUf = useLiquido ? calc.value.liquido : calc.value.ufMonto;
  form.value?.setValues({ afecto: Math.round(targetUf * calc.value.ufDia), uf_dia: calc.value.ufDia });
  lookupInfo.value = `Afecto ${clp(Math.round(targetUf * calc.value.ufDia))} (${num(targetUf, 2)} UF) pasado al formulario.`;
}

function printProforma() {
  const b = calc.value;
  if (!b.ready) return;
  const v = form.value?.values || {};
  const esc = s => String(s ?? '—').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const row = (label, ufv, clpv) => `<tr><td>${label}</td><td class="r">${ufv}</td><td class="r">${clpv}</td></tr>`;
  const win = window.open('', '_blank', 'width=880,height=840');
  if (!win) return;
  win.document.write(renderInPdfViewer(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Proforma de estado de pago</title>
<style>body{font-family:Arial,sans-serif;color:#1a1a1a;margin:28px;font-size:12px}h1{font-size:15px;margin:0 0 4px}p{color:#3a3936}table{width:100%;border-collapse:collapse;margin-bottom:14px}th,td{border:1px solid #8a877f;padding:7px 9px;text-align:left}th{background:#f3f1ec}.r{text-align:right}${PRINT_LOGO_CSS}\x3c/style>\x3c/head><body>
${printLogoSvg()}
<h1>Constructora Tocal Ltda. · Proforma de estado de pago</h1>
<p>Emitida el ${fechaHoy()} · UF aplicada ${clp(b.ufDia)}</p>
<table><tr><th>Cliente</th><td>${esc(v.razon_social)}</td><th>RUT</th><td>${esc(v.rut_cliente)}</td></tr><tr><th>Obra</th><td colspan="3">${esc(v.obra)}</td></tr></table>
<table><thead><tr><th>Concepto</th><th class="r">UF</th><th class="r">CLP</th></tr></thead><tbody>
${row('Avance bruto aprobado del período', num(b.ufMonto, 2), clp(b.neto))}
${row(`Retención de garantía (${pctTxt(contrato.value.retencionPct)})`, '-' + num(b.retencion, 2), '-' + clp(Math.round(b.retencion * b.ufDia)))}
${row(`Amortización de anticipo (${pctTxt(contrato.value.anticipoPct)})`, '-' + num(b.anticipo, 2), '-' + clp(Math.round(b.anticipo * b.ufDia)))}
${row('IVA (19 %)', '—', clp(b.iva))}
${row('Total bruto factura', '—', clp(b.total))}
</tbody></table></body></html>`));
  win.document.close();
  win.focus();
}

async function save(values) {
  saving.value = true;
  error.value = '';
  try {
    await (isEdit.value ? api.put(base.value, values) : api.post(base.value, values));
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
  if (!confirmDelete.value) {
    confirmDelete.value = true;
    return;
  }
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
  <div class="flex flex-col gap-6">
    <PageHeader :title="isEdit ? 'Editar documento' : 'Registrar documento'" meta="Libro de ventas">
      <template #actions>
        <Button as-child variant="ghost">
          <RouterLink to="/ventas/documentos">
            <ArrowLeft aria-hidden="true" />
            Volver al libro
          </RouterLink>
        </Button>
        <DetailMenu
          v-if="isEdit"
          label="Documento de venta"
          :archive-key="`venta:${route.params.pk}`"
          :export-name="`venta-${route.params.pk}`"
          :duplicate="() => router.push('/ventas/documentos/nuevo')"
        />
      </template>
    </PageHeader>

    <ErrorState v-if="error && detail" :message="error" @retry="load" />

    <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section aria-labelledby="venta-datos" class="flex min-w-0 flex-col gap-4">
        <h2 id="venta-datos" class="text-base font-semibold text-fg">Datos del documento</h2>
        <EditorForm
          v-if="detail"
          ref="form"
          form-id="venta-form"
          :schema="detail.schema"
          :disabled="detail.editable === false"
          :saving="saving"
          :allow-delete="isEdit"
          @submit="save"
          @delete="remove"
        />
        <TocalLoader v-else variante="bloque" texto="Cargando documento de venta" texto-error="No se pudo cargar el documento de venta" :error="error" volver alto="320px" @reintentar="load" />
        <p v-if="confirmDelete" role="alert" class="text-sm text-bad">Presiona Eliminar otra vez para confirmar.</p>
      </section>

      <aside class="flex flex-col gap-8 lg:border-l lg:border-border lg:pl-6">
        <section aria-labelledby="venta-consulta" class="flex flex-col gap-3">
          <div class="flex flex-col gap-1">
            <h2 id="venta-consulta" class="text-sm font-semibold text-fg">Consultar cliente y UF</h2>
            <p class="text-xs text-muted-foreground">Busca la razón social usada antes con ese RUT y la UF de la fecha de emisión.</p>
          </div>
          <form class="flex flex-col gap-3" @submit.prevent="handleLookup">
            <div class="flex flex-col gap-1.5">
              <Label for="venta-lookup-rut">RUT cliente</Label>
              <Input id="venta-lookup-rut" v-model="lookupRut" class="font-mono" placeholder="12.345.678-9" />
            </div>
            <div class="flex flex-col gap-1.5">
              <Label for="venta-lookup-fecha">Fecha de emisión</Label>
              <Input id="venta-lookup-fecha" v-model="lookupFecha" type="date" />
            </div>
            <Button type="button" variant="outline" :disabled="lookupBusy || (!lookupRut && !lookupFecha)" @click="handleLookup">
              <Search aria-hidden="true" />
              Consultar
            </Button>
          </form>
          <p v-if="lookupInfo" role="status" class="text-xs text-fg-2">{{ lookupInfo }}</p>
        </section>

        <section aria-labelledby="venta-calc" class="flex flex-col gap-3 border-t border-border pt-6">
          <div class="flex flex-col gap-1">
            <h2 id="venta-calc" class="text-sm font-semibold text-fg">Calculadora de estado de pago</h2>
            <p class="text-xs text-muted-foreground">
              Convierte un EDP aprobado en UF a pesos con la retención ({{ pctTxt(contrato.retencionPct) }}) y el anticipo ({{ pctTxt(contrato.anticipoPct) }})
              {{ contrato.obra ? `del contrato de ${contrato.obra}` : 'de referencia' }}, más IVA 19 %.
            </p>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div class="flex flex-col gap-1.5">
              <Label for="venta-calc-uf">EDP (UF)</Label>
              <NumberInput id="venta-calc-uf" v-model="calcUf" :decimals="2" />
            </div>
            <div class="flex flex-col gap-1.5">
              <Label for="venta-calc-dia">UF del día</Label>
              <NumberInput id="venta-calc-dia" v-model="calcUfDia" :decimals="2" />
            </div>
          </div>
          <dl v-if="calc.ready" class="flex flex-col text-sm">
            <div v-for="[label, value] in [
              ['Neto', clp(calc.neto)],
              ['IVA 19 %', clp(calc.iva)],
              ['Total bruto', clp(calc.total)],
              [`Retención ${pctTxt(contrato.retencionPct)}`, `${num(calc.retencion, 2)} UF`],
              [`Anticipo ${pctTxt(contrato.anticipoPct)}`, `${num(calc.anticipo, 2)} UF`],
              ['Líquido', `${num(calc.liquido, 2)} UF`],
            ]" :key="label" class="flex justify-between gap-3 border-b border-border py-1.5">
              <dt class="text-muted-foreground">{{ label }}</dt>
              <dd class="font-mono tabular-nums text-fg">{{ value }}</dd>
            </div>
          </dl>
          <p v-else class="text-xs text-muted-foreground">Ingresa el monto en UF y la UF del día.</p>
          <div class="flex flex-col gap-2">
            <Button variant="outline" size="sm" :disabled="!calc.ready || !detail" @click="applyCalc(false)">Usar monto bruto como afecto</Button>
            <Button variant="ghost" size="sm" :disabled="!calc.ready || !detail" @click="applyCalc(true)">Usar líquido como afecto</Button>
            <Button variant="ghost" size="sm" :disabled="!calc.ready" @click="printProforma">
              <Printer aria-hidden="true" />
              Imprimir proforma
            </Button>
          </div>
        </section>
      </aside>
    </div>
  </div>
</template>
