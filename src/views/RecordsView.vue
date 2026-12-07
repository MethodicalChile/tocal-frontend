<script setup>
// Registros por esquema (EDP, adicionales, RDI…): DataTable y Sheet para crear o editar; /nuevo y /:pk van en página completa.
// Endpoints: GET/POST/PUT/DELETE /obras/:id/registros/:module[/:pk].
import TocalLoader from '@/components/brand/TocalLoader.vue';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, ref, watch } from 'vue';
import AnimatedNumber from '@/components/app/AnimatedNumber.vue';
import { DATA, INICIO, useChartEntrance } from '@/lib/chartMotion';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import { ArrowLeft, Plus, Receipt, MessageSquareText, FilePlus2 } from '@lucide/vue';
import { api } from '../lib/api';
import { daysFrom, num, numeroAbbr, obraPath, percent, plural, uf } from '../lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import DataTable from '@/components/app/DataTable.vue';
import NumText from '@/components/app/NumText.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import StackedBar from '@/components/app/StackedBar.vue';
import DataChart from '../components/DataChart.vue';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import EditorForm from '../components/EditorForm.vue';
import { recordColumns, recordFilters } from './records/recordColumns';
import EdpPanel from './records/EdpPanel.vue';
import SeguimientoPanel from './records/SeguimientoPanel.vue';
import DetailMenu from '@/components/app/DetailMenu.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { rdiFueraDePlazo, rdiResumen } from '../lib/rdi';
import { adicionalesAbiertos, saldoPorFacturar } from '../lib/obraFinanzas';
import { obraColor } from '../lib/palette';
import { usePageTitle } from '../lib/pageTitle';
import { edpLocal, seguimientoSiExiste, estaArchivado, registrarEvento } from '@/maquetas/flujos';
import { obraNombre } from '@/maquetas/store';

const route = useRoute();
const router = useRouter();

const TITLES = {
  edp: 'Estados de pago',
  adicionales: 'Adicionales',
  rdi: 'Requerimientos de información (RDI)',
  actividad: 'Actividad',
  fotos: 'Fotografía',
};
const SINGULAR = { edp: 'estado de pago', adicionales: 'adicional', rdi: 'RDI', actividad: 'partida', fotos: 'fotografía' };
// Placeholder corto del buscador: no se corta en el ancho del input.
const SEARCH = { edp: 'Buscar estado de pago', adicionales: 'Buscar adicional', rdi: 'Buscar RDI' };

// Texto de contexto de la carga y su error concreto, por módulo.
const CARGA = { edp: 'Cargando EDP', adicionales: 'Cargando adicionales', rdi: 'Cargando RDI', actividad: 'Cargando partidas', fotos: 'Cargando fotografías' };
const CARGA_ERROR = { edp: 'No se pudieron cargar los EDP', adicionales: 'No se pudieron cargar los adicionales', rdi: 'No se pudieron cargar los RDI', actividad: 'No se pudieron cargar las partidas', fotos: 'No se pudieron cargar las fotografías' };
const DOMAIN = { edp: 'finanzas', adicionales: 'calidad', rdi: 'calidad', actividad: 'avance', fotos: 'avance' };
const ICON = { edp: Receipt, adicionales: FilePlus2, rdi: MessageSquareText };

const module = computed(() => String(route.params.module || 'edp'));
const obraId = computed(() => String(route.params.obraId || ''));
const base = computed(() => `/obras/${obraId.value}/registros/${module.value}`);
const fullPage = computed(() => route.name === 'record-new' || route.name === 'record-edit');
const listPath = computed(() => (module.value === 'actividad' ? obraPath(obraId.value, 'avance') : obraPath(obraId.value, module.value)));
const title = computed(() => TITLES[module.value] || module.value);
const singular = computed(() => SINGULAR[module.value] || 'registro');

const data = ref(null);
const loading = ref(false);
const error = ref('');

// Formulario (página completa o Sheet).
const sheetOpen = ref(false);
const pk = ref(null); // null = nuevo
const detail = ref(null);
const saving = ref(false);
const confirmDelete = ref(false);

// Estados de pago: los adicionales aprobados se piden en paralelo para calcular el saldo.
const adicionalesEdp = ref(null);
async function loadList() {
  loading.value = true;
  error.value = '';
  try {
    const adic = module.value === 'edp'
      ? api.get(`/obras/${obraId.value}/registros/adicionales`).catch(() => null)
      : Promise.resolve(null);
    const [list, adicionales] = await Promise.all([api.get(base.value), adic]);
    data.value = list;
    adicionalesEdp.value = adicionales;
  } catch (e) {
    error.value = e.message || 'No fue posible cargar los registros.';
  } finally {
    loading.value = false;
  }
}

// Registro nuevo: el número parte en el último + 1, editable.
async function nextNumero() {
  try {
    const list = data.value?.results || (await api.get(base.value))?.results || [];
    const nums = list.map(r => Number(r.numero)).filter(Number.isFinite);
    return nums.length ? Math.max(...nums) + 1 : null;
  } catch {
    return null;
  }
}

async function loadDetail(id, { keep = false } = {}) {
  if (!keep) detail.value = null;
  confirmDelete.value = false;
  try {
    const res = await api.get(`${base.value}/${id ?? 'nuevo'}`);
    const numero = res?.schema?.fields?.find(f => f.name === 'numero');
    if (!id && numero && (numero.value === '' || numero.value == null)) {
      const next = await nextNumero();
      if (next != null) numero.value = next;
    }
    detail.value = res;
  } catch (e) {
    error.value = e.message || 'No fue posible cargar el registro.';
  }
}

watch(() => route.path, async () => {
  sheetOpen.value = false;
  if (fullPage.value) {
    data.value = null;
    pk.value = route.params.pk || null;
    loadDetail(pk.value);
    // La lista trae los datos del contrato (UF, retención, anticipo) para el panel del EDP.
    if (module.value !== 'actividad') loadList();
  } else {
    await loadList();
    openFromQuery();
  }
}, { immediate: true });

// Accesos directos: ?nuevo=1 abre el formulario vacío; ?id= (o ?edp=) abre un registro.
function openFromQuery() {
  const q = route.query;
  const id = q.id || q.edp || q.rdi;
  if (q.nuevo && canCreate.value) openSheet(null);
  else if (id) openSheet(String(id));
  else return;
  router.replace({ query: {} });
}
watch(() => route.query, q => { if (!fullPage.value && data.value && (q.nuevo || q.id || q.edp || q.rdi)) openFromQuery(); });

function openSheet(id = null) {
  pk.value = id;
  sheetOpen.value = true;
  loadDetail(id);
}

async function afterWrite(message) {
  toast.success(message);
  if (fullPage.value) {
    router.push(listPath.value);
  } else {
    sheetOpen.value = false;
    await loadList();
  }
}

// EDP, RDI y adicionales siguen en el Sheet después de crearlos.
const hasFlow = computed(() => ['edp', 'rdi', 'adicionales'].includes(module.value));

async function save(values) {
  saving.value = true;
  try {
    const creating = !pk.value;
    const res = await (pk.value ? api.put(`${base.value}/${pk.value}`, values) : api.post(`${base.value}/nuevo`, values));
    const newId = res?.record?.id;
    if (creating && newId != null) {
      registrarEvento(`${singular.value.charAt(0).toUpperCase()}${singular.value.slice(1)} N.º ${values.numero ?? ''} registrado`, {
        detalle: obraNombre(obraId.value), to: `${listPath.value}?id=${newId}`, dominio: DOMAIN[module.value] || 'marca',
      });
    }
    if (creating && newId != null && hasFlow.value) {
      toast.success('Registro creado', { description: module.value === 'edp' ? 'Agrega las partidas y envíalo a aprobación.' : 'Asígnalo y registra la respuesta cuando llegue.' });
      if (fullPage.value) {
        router.push(`${listPath.value}?id=${newId}`);
        return;
      }
      pk.value = newId;
      await Promise.all([loadList(), loadDetail(newId, { keep: true })]);
      return;
    }
    await afterWrite('Registro guardado');
  } catch (e) {
    toast.error(e.message || 'No fue posible guardar el registro.');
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
  saving.value = true;
  try {
    await api.del(`${base.value}/${pk.value}`);
    await afterWrite('Registro eliminado');
  } catch (e) {
    toast.error(e.message || 'No fue posible eliminar el registro.');
  } finally {
    saving.value = false;
    confirmDelete.value = false;
  }
}

// Estado del flujo local sobre el de la API (EDP en aprobación, RDI cerrada) y sin los archivados.
const rows = computed(() => (data.value?.results || [])
  .filter(r => !estaArchivado(`${module.value}:${obraId.value}:${r.id}`))
  .map(r => {
    if (module.value === 'edp') {
      const e = edpLocal(obraId.value, r.id);
      return e && e.estado !== 'borrador' ? { ...r, estado: e.estado } : r;
    }
    const s = seguimientoSiExiste(obraId.value, module.value, r.id);
    return s?.estado === 'cerrado' ? { ...r, estado: 'cerrado' } : r;
  }));

// Valores del registro abierto (del esquema del formulario).
const values = computed(() => Object.fromEntries((detail.value?.schema?.fields || []).map(f => [f.name, f.value])));
// Con un flujo debajo (partidas, respuesta) la acción principal es la del flujo: Guardar va secundario.
const saveVariant = computed(() => (pk.value && hasFlow.value ? 'outline' : 'default'));

// Columna de contexto del formulario en página completa.
const formRef = ref(null);
const live = computed(() => formRef.value?.values || values.value);
// Partida (actividad): el estado se calcula con programado y real.
const ACT_ESTADO = { ok: 'Al día', atraso: 'Atrasada', pendiente: 'Pendiente' };
const actividadEstado = computed(() => {
  const prog = Number(live.value.programado);
  const real = Number(live.value.real);
  if (!Number.isFinite(prog) || !Number.isFinite(real) || live.value.programado === '' || live.value.real === '') return null;
  if (prog <= 0 && real <= 0) return 'pendiente';
  return real + 0.05 >= prog ? 'ok' : 'atraso';
});
watch(actividadEstado, v => {
  if (module.value === 'actividad' && v && formRef.value?.values && formRef.value.values.status !== v) formRef.value.setValues({ status: v });
});
const edpContexto = computed(() => {
  const p = data.value?.payments;
  if (module.value !== 'edp' || !p?.contrato) return null;
  const monto = Number(live.value.monto_uf) || 0;
  // Si el registro ya está cursado, el monto es parte del cursado; si es nuevo, se suma.
  const yaCursado = pk.value && (data.value?.results || []).some(r => String(r.id) === String(pk.value));
  const cursado = Number(p.cursado) || 0;
  const conEste = yaCursado ? cursado : cursado + monto;
  // Contrato vigente (base + adicionales aprobados), igual que el saldo de toda la app.
  const contrato = edpSaldo.value?.total ?? Number(p.contrato);
  return { contrato, cursado, conEste, monto, pct: (cursado / contrato) * 100, pctConEste: (conEste / contrato) * 100 };
});

// En una RDI abierta con plazo cumplido, el campo dice cuántos días lleva vencida.
const formSchema = computed(() => {
  const schema = detail.value?.schema;
  if (!schema || module.value !== 'rdi' || !pk.value || !rdiFueraDePlazo(values.value)) return schema;
  const dias = -daysFrom(values.value.fecha_tope_respuesta);
  return { ...schema, fields: schema.fields.map(f => (f.name === 'fecha_tope_respuesta' ? { ...f, alert: `Vencida hace ${plural(dias, 'día', 'días')}` } : f)) };
});

const recordLabel = computed(() => (pk.value ? `${module.value === 'rdi' ? 'RDI' : singular.value.charAt(0).toUpperCase() + singular.value.slice(1)} N.º ${values.value.numero ?? pk.value}` : ''));
usePageTitle(() => (fullPage.value && recordLabel.value ? [recordLabel.value, obraNombre(obraId.value)] : null));

async function onFlowChanged() {
  await Promise.all([loadList(), pk.value ? loadDetail(pk.value, { keep: true }) : null]);
}

function duplicar() {
  const copy = { ...values.value };
  pk.value = null;
  sheetOpen.value = true;
  loadDetail(null).then(() => {
    for (const f of detail.value?.schema?.fields || []) {
      if (f.name !== 'numero' && copy[f.name] != null && f.name !== 'estado') f.value = copy[f.name];
    }
    toast('Copia lista para editar', { description: 'Revisa los datos y guarda.' });
  });
}

const columns = computed(() => recordColumns(module.value, data.value));
const filters = computed(() => recordFilters(module.value, rows.value));
// Móvil: en RDI la tarjeta muestra plazo y días, que marcan las que están fuera de plazo.
const mobilePriority = computed(() => (module.value === 'rdi'
  ? { title: 'materia', status: 'estado', fields: ['numero', 'fecha_tope_respuesta', 'days_open'] }
  : null));
const canCreate = computed(() => data.value?.editable && module.value !== 'actividad');
const canDelete = computed(() => Boolean(pk.value) && module.value !== 'actividad' && detail.value?.editable);

const domain = computed(() => DOMAIN[module.value] || '');

// EDP: columnas por mes (orden por fecha), acumulado y meta = monto del contrato.
const MES = new Intl.DateTimeFormat('es-CL', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const edpChart = computed(() => {
  if (module.value !== 'edp') return null;
  const list = [...rows.value].filter(r => r.fecha && r.monto_uf != null).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  return {
    months: list.map(r => MES.format(new Date(`${String(r.fecha).slice(0, 10)}T00:00:00Z`)).replace('.', '')),
    values: list.map(r => Number(r.monto_uf) || 0),
    pending: list.map(r => EDP_ABIERTOS.has(String(r.estado))),
    target: Number(data.value?.payments?.contrato) || null,
    color: colorObra.value,
  };
});
// Una obra = un color: el anillo y las columnas del EDP llevan el color de la obra activa.
const colorObra = computed(() => obraColor(obraId.value));
// Cursado aprobado frente a lo que todavía revisa el ITO (en revisión, presentado…).
const EDP_ABIERTOS = new Set(['borrador', 'en_revision', 'en_aprobacion', 'presentado']);
const edpRevisionUf = computed(() => (module.value === 'edp'
  ? rows.value.filter(r => EDP_ABIERTOS.has(String(r.estado))).reduce((t, r) => t + (Number(r.monto_uf) || 0), 0)
  : 0));
const edpAprobadoUf = computed(() => Math.max(0, (Number(data.value?.payments?.cursado) || 0) - edpRevisionUf.value));
const edpPctRevision = computed(() => (edpSaldo.value?.total ? (edpRevisionUf.value / edpSaldo.value.total) * 100 : null));
// Saldo por facturar (lib/obraFinanzas).
const edpSaldo = computed(() => (module.value === 'edp'
  ? saldoPorFacturar(data.value?.payments, adicionalesAbiertos(adicionalesEdp.value).aprobadosUf)
  : null));
const edpPct = computed(() => (edpSaldo.value?.total ? (edpAprobadoUf.value / edpSaldo.value.total) * 100 : null));
// Anillo "Contrato cursado": arranca con el retraso de un canvas para barrer a la par del gráfico.
const edpRingBox = ref(null);
const edpRingBase = useChartEntrance(edpRingBox, {
  id: 'edp-contrato-cursado',
  ready: () => edpPct.value != null,
  total: DATA + INICIO,
  auto: true,
});
const edpRingEntrada = {
  ...edpRingBase,
  retraso: computed(() => edpRingBase.retraso.value + (edpRingBase.animar.value ? INICIO : 0)),
};
// Próximo estado de pago: el más reciente que todavía no se factura (en revisión, presentado…).
const edpProximo = computed(() => {
  if (module.value !== 'edp') return null;
  const abiertos = rows.value.filter(r => !['pagado', 'facturado'].includes(r.estado) && r.monto_uf != null);
  return abiertos.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0] || null;
});

// RDI y adicionales: conteo por estado. Rojo = fuera de plazo; verde = cerrada o aprobada.
const ESTADO_LABEL = { pendiente: 'Pendiente', respondida: 'Respondida', vencida: 'Fuera de plazo', presentado: 'Presentado', aprobado: 'Aprobado', rechazado: 'Rechazado' };
const ESTADO_COLOR = { vencida: 'var(--bad)', rechazado: 'var(--bad)', respondida: 'var(--ok)', aprobado: 'var(--ok)' };
const estadoChart = computed(() => {
  if (!['rdi', 'adicionales'].includes(module.value) || !rows.value.length) return null;
  const counts = new Map();
  for (const r of rows.value) {
    const k = module.value === 'rdi' && rdiFueraDePlazo(r) ? 'vencida' : r.estado || 'sin_estado';
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const keys = [...counts.keys()];
  return {
    labels: keys.map(k => ESTADO_LABEL[k] || k.replace(/_/g, ' ')),
    unit: module.value === 'rdi' ? 'RDI' : 'adicionales',
    series: [{ name: 'Registros', values: keys.map(k => counts.get(k)), colors: keys.map(k => ESTADO_COLOR[k] || null) }],
  };
});
// Barra apilada por estado: RDI respondidas, en plazo y vencidas; adicionales aprobados, presentados y rechazados.
const estadoSegments = computed(() => {
  if (!['rdi', 'adicionales'].includes(module.value) || !rows.value.length) return null;
  const count = fn => rows.value.filter(fn).length;
  if (module.value === 'rdi') {
    return [
      { value: 'respondida', label: 'Respondidas', count: count(r => r.estado === 'respondida'), color: 'var(--ok)' },
      { value: 'en_plazo', label: 'Pendientes en plazo', count: count(r => r.estado !== 'respondida' && !rdiFueraDePlazo(r)), color: 'var(--neutral-dot)' },
      { value: 'vencida', label: 'Vencidas', count: count(r => rdiFueraDePlazo(r)), color: 'var(--bad)' },
    ];
  }
  return [
    { value: 'aprobado', label: 'Aprobados', count: count(r => r.estado === 'aprobado'), color: 'var(--ok)' },
    { value: 'presentado', label: 'Presentados', count: count(r => !['aprobado', 'rechazado'].includes(r.estado)), color: 'var(--neutral-dot)' },
    { value: 'rechazado', label: 'Rechazados', count: count(r => r.estado === 'rechazado'), color: 'var(--bad)' },
  ];
});
// Adicionales: el anillo mide monto aprobado sobre presentado (la barra ya cuenta registros).
const closedPct = computed(() => {
  if (!rows.value.length || !adicionalesUf.value?.presentado) return null;
  return (adicionalesUf.value.aprobado / adicionalesUf.value.presentado) * 100;
});
const rdiVencidas = computed(() => rows.value.filter(r => rdiFueraDePlazo(r)).length);
const rdiAbiertas = computed(() => rows.value.filter(r => r.estado !== 'respondida').length);
const adicionalesUf = computed(() => {
  if (module.value !== 'adicionales') return null;
  const sum = k => rows.value.reduce((t, r) => t + (Number(r[k]) || 0), 0);
  return { presentado: sum('monto_uf'), aprobado: sum('monto_aprobado_uf') };
});
const rowTone = r => (module.value === 'rdi' && rdiFueraDePlazo(r) ? 'bad' : null);

// Resumen en línea: cifras de la API sin tarjetas.
const summary = computed(() => {
  const p = data.value?.payments;
  if (module.value === 'edp' && p) {
    return [
      ['Contrato vigente', uf(edpSaldo.value?.total ?? p.contrato)],
      ['Cursado aprobado', uf(edpAprobadoUf.value)],
      ...(edpRevisionUf.value ? [['En revisión', uf(edpRevisionUf.value)]] : []),
      ['Retención', uf(p.retencion_uf)],
      ['Saldo por facturar', uf(edpSaldo.value?.saldo ?? p.pendiente)],
    ];
  }
  // RDI pendientes y fuera de plazo, con la misma regla que el resumen de obra.
  const rdi = module.value === 'rdi' ? rdiResumen(data.value?.results) : null;
  return (data.value?.tiles || []).map(t => {
    if (rdi && t.label === 'Pendientes') {
      return [t.label, rdi.vencidas ? `${rdi.abiertas} · ${rdi.vencidas} fuera de plazo` : String(rdi.abiertas)];
    }
    const value = numeroAbbr(t.value);
    return [t.label, t.hint ? `${value} · ${t.hint}` : value];
  });
});
</script>

<template>
  <div class="flex flex-col gap-6">
    <!-- Página completa: /nuevo o /:pk desde la URL -->
    <template v-if="fullPage">
      <PageHeader :title="`${pk ? 'Editar' : 'Registrar'} ${singular}`">
        <template #actions>
          <Button as-child variant="ghost">
            <RouterLink :to="listPath">
              <ArrowLeft aria-hidden="true" />
              Volver
            </RouterLink>
          </Button>
          <DetailMenu
            v-if="pk && detail"
            :label="recordLabel"
            :archive-key="`${module}:${obraId}:${pk}`"
            :export-data="() => values"
            :export-name="`${module}-${obraId}-${values.numero ?? pk}`"
          />
        </template>
      </PageHeader>
      <ErrorState v-if="error && detail" :message="error" @retry="loadDetail(pk)" />
      <TocalLoader
        v-else-if="!detail"
        variante="pantalla"
        :texto="pk ? `Cargando ${singular}` : 'Cargando formulario'"
        :texto-error="pk ? `No se pudo cargar el ${singular}` : 'No se pudo cargar el formulario'"
        :error="error"
        volver
        @reintentar="loadDetail(pk)"
      />
      <div v-if="detail" class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div class="min-w-0 max-w-3xl">
          <EditorForm
            ref="formRef"
            form-id="registro-form"
            :schema="formSchema"
            :disabled="!detail.editable"
            :saving="saving"
            :allow-delete="canDelete"
            :submit-variant="saveVariant"
            @submit="save"
            @delete="remove"
          />
          <p v-if="confirmDelete" role="alert" class="mt-3 text-sm text-bad">Presiona Eliminar otra vez para confirmar.</p>
          <EdpPanel v-if="pk && module === 'edp' && (data || error)" :key="`edp-${pk}`" class="mt-6" :obra-id="obraId" :record-id="pk" :values="values" :payments="data?.payments" :api-base="base" @changed="onFlowChanged" />
          <SeguimientoPanel v-else-if="pk && hasFlow && module !== 'edp'" :key="`seg-${pk}`" class="mt-6" :obra-id="obraId" :module="module" :record-id="pk" :values="values" :api-base="base" @changed="onFlowChanged" />
        </div>

        <!-- Contexto: EDP frente al contrato; partida con programado frente a real. -->
        <aside v-if="edpContexto" class="dom-finanzas flex flex-col gap-4 rounded-lg border border-border bg-card p-4 lg:sticky lg:top-4" aria-label="Contrato cursado">
          <div class="flex items-center gap-4">
            <ProgressRing :value="edpContexto.pctConEste" :reference="edpContexto.pct" :color="colorObra" :size="72" :stroke="9" :show-value="false" label="Contrato cursado con este estado de pago" />
            <div class="flex min-w-0 flex-col gap-1">
              <h2 class="text-sm font-medium text-fg-2">Contrato cursado</h2>
              <p class="text-2xl font-semibold leading-none text-fg tabular-nums">{{ percent(edpContexto.pctConEste, 1) }}</p>
              <p class="text-xs text-muted-fg tabular-nums">{{ uf(edpContexto.conEste) }} de {{ uf(edpContexto.contrato) }} vigentes</p>
            </div>
          </div>
          <dl class="grid gap-2 border-t border-border pt-3 text-xs">
            <div class="flex justify-between gap-2"><dt class="text-muted-fg">Cursado antes</dt><dd class="font-mono text-fg tabular-nums">{{ uf(pk ? edpContexto.cursado - edpContexto.monto : edpContexto.cursado) }}</dd></div>
            <div class="flex justify-between gap-2"><dt class="text-muted-fg">Este estado de pago</dt><dd class="font-mono text-fg tabular-nums">{{ uf(edpContexto.monto) }}</dd></div>
            <div class="flex justify-between gap-2"><dt class="text-muted-fg">Saldo por facturar</dt><dd class="font-mono text-fg tabular-nums">{{ uf(Math.max(0, edpContexto.contrato - edpContexto.conEste)) }}</dd></div>
          </dl>
        </aside>
        <aside v-else-if="module === 'actividad'" class="dom-avance flex flex-col gap-3 rounded-lg border border-border bg-card p-4 lg:sticky lg:top-4" aria-label="Programado frente a real">
          <h2 class="text-sm font-medium text-fg-2">Programado frente a real</h2>
          <div v-for="[k, label] in [['programado', 'Programado'], ['real', 'Real']]" :key="k" class="flex flex-col gap-1">
            <div class="flex justify-between text-xs"><span class="text-muted-fg">{{ label }}</span><span class="font-mono text-fg tabular-nums">{{ live[k] === '' || live[k] == null ? '—' : percent(Number(live[k]), 1) }}</span></div>
            <div class="h-2 overflow-hidden rounded-xs bg-card" aria-hidden="true">
              <div class="h-full rounded-xs transition-[width] duration-220 ease-out" :class="k === 'real' ? 'bg-dom' : 'bg-border-strong'" :style="{ width: `${Math.min(100, Math.max(0, Number(live[k]) || 0))}%` }" />
            </div>
          </div>
          <p class="flex items-center gap-2 border-t border-border pt-3 text-sm text-fg-2">
            Estado calculado
            <StatusPill v-if="actividadEstado" :status="actividadEstado" :label="ACT_ESTADO[actividadEstado]" :tone="actividadEstado === 'ok' ? 'ok' : actividadEstado === 'atraso' ? 'bad' : 'neutral'" />
            <span v-else class="text-muted-fg">Ingresa programado y real</span>
          </p>
          <p class="text-xs text-muted-fg">Se actualiza solo al cambiar programado o real.</p>
        </aside>
      </div>
    </template>

    <!-- Lista con Sheet -->
    <template v-else>
      <PageHeader :title="title" :domain="domain" :icon="ICON[module] || null">
        <template v-if="summary.length" #meta>
          <span class="flex flex-wrap gap-x-4 gap-y-1">
            <span v-for="[label, value] in summary" :key="label">
              {{ label }} <NumText class="text-fg" :text="value" />
            </span>
          </span>
        </template>
        <template v-if="canCreate" #actions>
          <Button @click="openSheet(null)">
            <Plus aria-hidden="true" />
            Registrar {{ singular }}
          </Button>
        </template>
      </PageHeader>

      <ErrorState v-if="error && data" :message="error" @retry="loadList" />
      <TocalLoader v-else-if="error" variante="bloque" :texto="CARGA[module] || 'Cargando registros'" :texto-error="CARGA_ERROR[module]" :error="error" volver @reintentar="loadList" />

      <section v-if="data && edpChart" aria-label="Resumen de estados de pago" class="dom-finanzas grid gap-4 lg:grid-cols-12 lg:items-stretch">
        <article ref="edpRingBox" class="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 lg:col-span-4">
          <div class="flex items-center gap-4">
            <!-- La cifra va al lado, no dentro del anillo: una sola vez, contando con el barrido. -->
            <ProgressRing :value="edpPct" :pending="edpPctRevision" :color="colorObra" :entrada="edpRingEntrada" :size="72" :stroke="9" :show-value="false" label="Contrato cursado aprobado" />
            <div class="flex min-w-0 flex-col gap-1">
              <h3 class="text-sm font-medium text-fg-2">Cursado aprobado</h3>
              <p class="text-2xl font-semibold leading-none text-fg tabular-nums">
                <AnimatedNumber v-if="edpPct != null" :value="edpPct" :decimals="1" suffix=" %" :entrada="edpRingEntrada" />
                <template v-else>—</template>
              </p>
              <p class="text-xs text-muted-fg tabular-nums">{{ uf(edpAprobadoUf) }} de {{ uf(edpSaldo?.total ?? data.payments?.contrato) }} vigentes</p>
              <p v-if="edpRevisionUf" class="flex items-center gap-1.5 text-xs text-muted-fg tabular-nums" data-testid="edp-en-revision">
                <!-- Muestra del tramo en revisión: el mismo gris rayado del anillo y de las columnas. -->
                <svg class="size-2 shrink-0" viewBox="0 0 8 8" aria-hidden="true">
                  <rect width="8" height="8" fill="var(--border)" />
                  <path d="M-2 2l4-4M0 8l8-8M6 10l4-4" stroke="var(--muted-fg)" stroke-width="1.2" />
                </svg>
                {{ uf(edpRevisionUf) }} en revisión
              </p>
            </div>
          </div>
          <dl class="grid grid-cols-2 gap-3 border-t border-border pt-3 text-xs">
            <div class="flex flex-col gap-0.5">
              <dt class="text-muted-fg">Saldo por facturar</dt>
              <dd class="text-sm font-semibold text-fg tabular-nums" title="Contrato más adicionales aprobados, menos lo cursado">{{ uf(edpSaldo?.saldo ?? data.payments?.pendiente) }}</dd>
            </div>
            <div class="flex flex-col gap-0.5">
              <dt class="text-muted-fg">Retención</dt>
              <dd class="text-sm font-semibold text-fg tabular-nums">{{ uf(data.payments?.retencion_uf) }}</dd>
            </div>
          </dl>
          <div v-if="edpProximo" class="mt-auto flex flex-col gap-1.5 border-t border-border pt-3" data-testid="edp-proximo">
            <h4 class="text-xs text-muted-fg">Próximo estado de pago</h4>
            <p class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span class="text-sm font-semibold text-fg">N.º {{ edpProximo.numero }} · {{ edpProximo.periodo || edpProximo.fecha }}</span>
              <span class="text-sm font-semibold text-fg tabular-nums">{{ uf(edpProximo.monto_uf) }}</span>
            </p>
            <p class="flex flex-wrap items-center gap-2 text-xs text-muted-fg">
              <StatusPill :status="edpProximo.estado" />
              <span v-if="edpProximo.observacion">{{ edpProximo.observacion }}</span>
            </p>
          </div>
        </article>
        <ChartCard
          class="lg:col-span-8"
          title="Estados de pago por mes"
          unit="UF"
          domain="finanzas"
          description="Columnas: monto de cada EDP; en gris rayado, los que siguen en revisión. Línea: acumulado. Punteado verde: monto del contrato."
          :empty="!edpChart.values.length"
          empty-text="Aún no hay estados de pago registrados."
        >
          <DataChart type="edp" :data="edpChart" :height="240" domain="finanzas" label="Estados de pago por mes, acumulado y monto del contrato" />
        </ChartCard>
      </section>

      <section v-if="data && estadoChart" :aria-label="`Resumen de ${title.toLowerCase()}`" class="dom-calidad grid gap-4 lg:grid-cols-12 lg:items-start">
        <!-- RDI: lo que importa son las vencidas (fondo rojo suave); la barra de al lado desglosa. -->
        <article
          v-if="module === 'rdi'"
          class="flex flex-col justify-center gap-1 rounded-lg border p-4 lg:col-span-4"
          :class="rdiVencidas ? 'border-border bg-card' : 'border-border bg-card'"
          data-testid="rdi-vencidas"
        >
          <h3 class="text-sm font-medium text-fg-2">Vencidas</h3>
          <p class="text-3xl font-semibold leading-none tabular-nums" :class="rdiVencidas ? 'text-bad' : 'text-fg'">{{ num(rdiVencidas) }}</p>
          <p class="text-xs text-muted-fg tabular-nums">de {{ plural(rdiAbiertas, 'RDI abierta', 'RDI abiertas') }} · {{ num(rows.length) }} registradas</p>
        </article>
        <article v-else class="flex items-center gap-4 rounded-lg border border-border bg-card p-4 lg:col-span-4">
          <ProgressRing :value="closedPct" :size="72" :stroke="9" :show-value="false" label="Monto aprobado de lo presentado" />
          <div class="flex min-w-0 flex-col gap-1">
            <h3 class="text-sm font-medium text-fg-2">Monto aprobado</h3>
            <p class="text-2xl font-semibold leading-none text-fg tabular-nums">{{ percent(closedPct, 0) }}</p>
            <p v-if="adicionalesUf" class="text-xs text-muted-fg tabular-nums">{{ uf(adicionalesUf.aprobado) }} de {{ uf(adicionalesUf.presentado) }} presentadas</p>
          </div>
        </article>
        <ChartCard class="lg:col-span-8" title="Por estado" :unit="estadoChart.unit" domain="calidad" :description="module === 'rdi' ? 'En rojo, las que pasaron su fecha tope sin respuesta.' : ''">
          <StackedBar thick :segments="estadoSegments" :label="`${title} por estado`" />
        </ChartCard>
      </section>

      <DataTable
        v-if="data || !error"
        :columns="columns"
        :data="rows"
        :filters="filters"
        :loading="loading"
        :loading-text="CARGA[module] || 'Cargando registros'"
        :mobile-priority="mobilePriority"
        :row-tone="rowTone"
        :search-placeholder="SEARCH[module] || `Buscar en ${title.toLowerCase()}`"
        :export-filename="`${module}-${obraId}`"
        :caption="title"
        :empty-title="`Sin ${title.toLowerCase()} registrados`"
        class="[&_tbody_tr]:cursor-pointer"
        data-testid="records-table"
        @row-click="r => openSheet(r.id)"
      >
        <template v-if="canCreate" #empty-actions>
          <Button variant="outline" size="sm" @click="openSheet(null)">Registrar {{ singular }}</Button>
        </template>
      </DataTable>

      <Sheet v-model:open="sheetOpen">
        <SheetContent class="w-full gap-0" :class="pk && hasFlow ? 'sm:max-w-[560px]' : 'sm:max-w-[480px]'">
          <SheetHeader class="flex-row items-start justify-between gap-2 border-b border-border pr-12">
            <div class="flex flex-col gap-1.5">
              <SheetTitle>{{ pk ? (recordLabel || `Editar ${singular}`) : `Registrar ${singular}` }}</SheetTitle>
              <SheetDescription>{{ title }}</SheetDescription>
            </div>
            <DetailMenu
              v-if="pk && detail"
              :label="recordLabel"
              :archive-key="`${module}:${obraId}:${pk}`"
              :export-data="() => values"
              :export-name="`${module}-${obraId}-${values.numero ?? pk}`"
              :duplicate="data?.editable && module !== 'actividad' ? duplicar : null"
            />
          </SheetHeader>
          <div class="flex-1 overflow-y-auto p-4">
            <EditorForm
              v-if="detail"
              form-id="registro-sheet-form"
              :schema="formSchema"
              :disabled="!detail.editable"
              :saving="saving"
              :columns="1"
              hide-actions
              @submit="save"
            />
            <TocalLoader v-else variante="bloque" :texto="pk ? `Cargando ${singular}` : 'Cargando formulario'" alto="240px" />
            <EdpPanel v-if="detail && pk && module === 'edp'" :key="`edp-${pk}`" class="mt-6" :obra-id="obraId" :record-id="pk" :values="values" :payments="data?.payments" :api-base="base" @changed="onFlowChanged" />
            <SeguimientoPanel v-else-if="detail && pk && hasFlow" :key="`seg-${pk}`" class="mt-6" :obra-id="obraId" :module="module" :record-id="pk" :values="values" :api-base="base" @changed="onFlowChanged" />
          </div>
          <SheetFooter v-if="detail?.editable" class="flex-row items-center justify-between border-t border-border">
            <Button v-if="canDelete" variant="ghost" class="text-bad hover:text-bad" :disabled="saving" @click="remove">
              {{ confirmDelete ? 'Confirmar eliminación' : 'Eliminar' }}
            </Button>
            <span v-else />
            <div class="flex gap-2">
              <Button variant="ghost" @click="sheetOpen = false">Cancelar</Button>
              <Button type="submit" form="registro-sheet-form" :variant="saveVariant" :disabled="saving" :pending="saving">Guardar</Button>
            </div>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </template>
  </div>
</template>
