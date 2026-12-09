<script setup>
import LaborDocumentDialog from './LaborDocumentDialog.vue';
// Ciclo laboral (contrato → anexos → finiquito) sobre el endpoint ciclo-laboral.
import { computed, h, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { FilePlus2, FileText, Pencil, Plus, Printer } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { fmtDate } from './workerFormat';
import { printTable } from './download';
import FormField from './FormField.vue';
import WorkerContractSheet from './WorkerContractSheet.vue';
import DataTable from '@/components/app/DataTable.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { clp, num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const cycle = defineModel('cycle', { type: Object, default: null });
const props = defineProps({
  empresaId: { type: String, required: true },
  trabajadorId: { type: String, required: true },
  workerName: { type: String, default: '' },
  // RUT con formato, solo si quien mira tiene permiso de datos sensibles.
  workerRut: { type: String, default: '' },
  cargos: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  canManage: Boolean,
});
const emit = defineEmits(['reload']);

// Vista previa de documentos laborales (contrato, anexo, finiquito).
const docOpen = ref(false);
const docKind = ref('contrato');
const lastAnnex = ref(null);
function verDocumento(kind) {
  docKind.value = kind;
  docOpen.value = true;
}

const contrato = computed(() => cycle.value?.contrato || null);
const contratos = computed(() => cycle.value?.contratos || []);
const descriptor = computed(() => cycle.value?.descriptor_cargo || null);
const fin = computed(() => cycle.value?.simulacion_finiquito || null);
const dossier = computed(() => cycle.value?.dossier_defensa_judicial_art184 || null);
const step = ref('contrato');
const STEPS = [['contrato', 'Contrato'], ['anexos', 'Anexos'], ['finiquito', 'Finiquito']];

const TIPO = { por_obra: 'Por obra o faena', plazo_fijo: 'Plazo fijo', indefinido: 'Indefinido' };
const contratoItems = computed(() => {
  const c = contrato.value;
  if (!c) return [];
  return [
    { label: 'Cargo', value: c.cargo_nombre },
    { label: 'Obra', value: c.obra_nombre },
    { label: 'Modalidad', value: TIPO[c.tipo_contrato] || c.tipo_contrato },
    { label: 'Hito de obra', value: c.codigo_hito_obra },
    { label: 'Ingreso', value: fmtDate(c.fecha_ingreso), mono: true },
    { label: 'Vencimiento', value: c.fecha_vencimiento_contrato ? fmtDate(c.fecha_vencimiento_contrato) : 'Hasta término de obra', mono: Boolean(c.fecha_vencimiento_contrato) },
    { label: 'Jornada', value: c.jornada, hint: [c.horario_lunes_jueves && `Lunes a jueves ${c.horario_lunes_jueves}`, c.horario_viernes && `viernes ${c.horario_viernes}`].filter(Boolean).join(' · ') },
    { label: 'Sueldo base', value: c.sueldo_base_clp != null ? clp(c.sueldo_base_clp) : null, mono: true },
    { label: 'Gratificación', value: c.gratificacion_mensual_clp != null ? clp(c.gratificacion_mensual_clp) : null, mono: true },
    { label: 'Colación y movilización', value: c.colacion_clp != null ? `${clp(c.colacion_clp)} · ${clp(c.movilizacion_clp)}` : null, mono: true },
    { label: 'Líquido pactado', value: c.sueldo_liquido_pactado_clp != null ? clp(c.sueldo_liquido_pactado_clp) : null, mono: true },
    { label: 'Corte de asistencia', value: c.regla_cierre_dia_25 },
  ];
});

const contratoColumns = [
  { accessorKey: 'codigo', header: 'Código', meta: { mono: true }, cell: ({ row }) => row.original.codigo || '—' },
  { accessorKey: 'cargo_nombre', header: 'Cargo' },
  { accessorKey: 'obra_nombre', header: 'Obra', cell: ({ row }) => row.original.obra_nombre || 'Casa matriz' },
  { id: 'modalidad', accessorFn: c => c.modalidad || TIPO[c.tipo_contrato] || c.tipo_contrato, header: 'Modalidad' },
  { accessorKey: 'fecha_ingreso', header: 'Ingreso', meta: { mono: true }, cell: ({ row }) => fmtDate(row.original.fecha_ingreso) },
  { accessorKey: 'anexos_count', header: 'Anexos', meta: { align: 'right' } },
  { id: 'vista', accessorFn: c => (c.es_activo ? 'En vista' : ''), header: '', enableSorting: false, cell: ({ row }) => (row.original.es_activo ? h(StatusPill, { label: 'En vista', tone: 'accent' }) : h(Button, { size: 'xs', variant: 'ghost', onClick: () => emit('reload', row.original.id) }, () => 'Ver')) },
];

// Contrato: crear o editar en Sheet.
const sheetOpen = ref(false);
const sheetMode = ref('crear');
const saving = ref(false);
const error = ref('');
function openContract(mode) {
  sheetMode.value = mode;
  error.value = '';
  sheetOpen.value = true;
}
async function save(op, payload, okText, keepContract = true) {
  saving.value = true;
  error.value = '';
  try {
    await documentsApi.saveWorkerLaborCycle(props.empresaId, props.trabajadorId, { operacion: op, ...payload });
    emit('reload', keepContract ? contrato.value?.id : null);
    toast.success(okText);
    return true;
  } catch (e) {
    error.value = e?.message || 'No fue posible guardar.';
    return false;
  } finally {
    saving.value = false;
  }
}
async function submitContract(payload) {
  const ok = sheetMode.value === 'crear'
    ? await save('crear_contrato', payload, `Contrato para ${payload.cargo_nombre || 'el cargo'} creado.`, false)
    : await save('actualizar_contrato', { contrato_id: contrato.value?.id, ...payload }, 'Contrato actualizado.');
  if (ok) sheetOpen.value = false;
}

// Anexos
const today = () => new Date().toISOString().slice(0, 10);
const annexOpen = ref(false);
const annex = ref({ fecha_anexo: today(), glosa_anexo: '', nuevo_vencimiento: '' });
function openAnnex() {
  annex.value = { fecha_anexo: today(), glosa_anexo: '', nuevo_vencimiento: '' };
  error.value = '';
  annexOpen.value = true;
}
async function submitAnnex() {
  const datos = { ...annex.value };
  if (await save('agregar_anexo', { contrato_id: contrato.value?.id, ...datos }, 'Anexo registrado.')) {
    annexOpen.value = false;
    lastAnnex.value = datos;
    verDocumento('anexo');
  }
}
function previewAnnex() {
  lastAnnex.value = { ...annex.value };
  verDocumento('anexo');
}

// Finiquito: simulación (GET con parámetros) y emisión.
const fForm = ref({ causal: '', fecha_termino: '', dias_vacaciones_tomados: 0 });
watch(fin, f => {
  if (f) fForm.value = { causal: f.causal || '', fecha_termino: f.fecha_termino || today(), dias_vacaciones_tomados: f.dias_vacaciones_tomados || 0 };
}, { immediate: true });
const recalculating = ref(false);
const confirmEmit = ref(false);
async function recalculate() {
  recalculating.value = true;
  error.value = '';
  try {
    const next = await documentsApi.workerLaborCycle(props.empresaId, props.trabajadorId, { contrato_id: contrato.value?.id, ...fForm.value });
    if (next) cycle.value = next;
  } catch (e) {
    error.value = e?.message || 'No fue posible recalcular.';
  } finally {
    recalculating.value = false;
  }
}
async function emitFiniquito() {
  if (!confirmEmit.value) { confirmEmit.value = true; return; }
  confirmEmit.value = false;
  await save('emitir_finiquito', { contrato_id: contrato.value?.id, ...fForm.value }, 'Finiquito emitido. Queda listo para firma ante ministro de fe.');
}
const finItems = computed(() => {
  const f = fin.value;
  if (!f) return [];
  return [
    { label: 'Causal', value: f.causal_glosa },
    { label: 'Período', value: `${fmtDate(f.fecha_inicio)} a ${fmtDate(f.fecha_termino)}`, hint: f.meses_trabajados != null ? `${num(f.meses_trabajados, 1)} meses` : '', mono: true },
    { label: 'Feriado proporcional', value: clp(f.monto_feriado_proporcional_clp), hint: f.dias_corridos != null ? `${num(f.dias_corridos, 2)} días corridos` : '', mono: true },
    { label: 'Remuneración pendiente', value: clp(f.remuneracion_pendiente_clp), mono: true },
    { label: 'Indemnización término de obra', value: clp(f.indemnizacion_termino_obra_clp), hint: f.dias_indemnizacion_obra_ley21122 != null ? `${num(f.dias_indemnizacion_obra_ley21122, 2)} días (Ley 21.122)` : '', mono: true },
    { label: 'Indemnización años de servicio', value: clp(f.indemnizacion_anios_servicio_clp), mono: true },
    { label: 'Mes de aviso', value: clp(f.indemnizacion_mes_aviso_clp), mono: true },
    { label: 'Total líquido a pagar', value: clp(f.total_liquido_pagar_clp), mono: true },
  ];
});

function printDossier() {
  printTable({
    title: `Respaldo Art. 184 CT · ${props.workerName}`,
    subtitle: `${dossier.value.norma_base || ''} · Estado: ${dossier.value.estado_blindaje || '—'}`,
    columns: ['Exigencia', 'Pregunta en juicio o fiscalización', 'Evidencia', 'Estado'],
    rows: (dossier.value.pilares || []).map(p => [p.exigencia_judicial, p.pregunta_juez, p.evidencia_respaldo, p.estado]),
  });
}
function printFiniquito() {
  printTable({ title: `Simulación de finiquito · ${props.workerName}`, columns: ['Concepto', 'Valor'], rows: finItems.value.map(i => [i.label, i.value ?? '—']) });
}
</script>

<template>
  <EmptyState
    v-if="!cycle"
    title="Ciclo laboral no disponible"
    description="El servidor no devolvió contratos para este trabajador. Puede que el módulo de contratos no esté habilitado."
  >
    <Button v-if="canManage" variant="outline" size="sm" @click="openContract('crear')">Crear contrato</Button>
  </EmptyState>

  <div v-else class="flex flex-col gap-6">
    <nav aria-label="Etapas del ciclo laboral">
      <ol class="flex flex-wrap items-center gap-2 text-sm">
        <li v-for="([key, label], i) in STEPS" :key="key" class="flex items-center gap-2">
          <button
            type="button"
            :aria-current="step === key ? 'step' : undefined"
            :class="cn('flex h-8 items-center gap-2 rounded-md px-2 transition-colors duration-100', step === key ? 'bg-muted font-medium text-fg' : 'text-muted-foreground hover:text-fg')"
            @click="step = key"
          >
            <span class="font-mono text-xs tabular-nums">{{ i + 1 }}</span>
            {{ label }}
            <span v-if="key === 'anexos' && contrato?.anexos_count != null" class="rounded-xs bg-card px-1 text-xs tabular-nums">{{ contrato.anexos_count }}</span>
          </button>
          <span v-if="i < STEPS.length - 1" class="h-px w-6 bg-border" aria-hidden="true" />
        </li>
      </ol>
    </nav>

    <p v-if="error && !sheetOpen && !annexOpen" role="alert" class="notice notice-bad">{{ error }}</p>
    <p v-if="contrato?.alerta_indefinido" role="alert" class="notice notice-warn">
      {{ contrato.alerta_legal_texto || 'Este contrato podría transformarse en indefinido (Art. 159 N.º 4).' }}
    </p>

    <!-- 1. Contrato -->
    <template v-if="step === 'contrato'">
      <section class="flex flex-col gap-3" aria-labelledby="wl-contrato">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 id="wl-contrato" class="text-base font-semibold text-fg">Contrato en vista</h2>
          <div class="flex gap-2">
            <Button v-if="contrato" variant="outline" size="sm" @click="verDocumento('contrato')">
              <FileText aria-hidden="true" />
              Ver contrato
            </Button>
            <Button v-if="contrato && canManage" variant="outline" size="sm" @click="openContract('actualizar')">
              <Pencil aria-hidden="true" />
              Editar
            </Button>
            <Button v-if="canManage" size="sm" @click="openContract('crear')">
              <Plus aria-hidden="true" />
              Nuevo contrato
            </Button>
          </div>
        </div>
        <KeyValueList v-if="contrato" :items="contratoItems" />
        <p v-else class="text-sm text-muted-foreground">Sin contrato registrado.</p>
      </section>

      <section v-if="contratos.length > 1" class="flex flex-col gap-3" aria-labelledby="wl-contratos">
        <h2 id="wl-contratos" class="text-base font-semibold text-fg">Contratos por cargo</h2>
        <DataTable :columns="contratoColumns" :data="contratos" :searchable="false" :column-toggle="false" :exportable="false" caption="Contratos por cargo" />
      </section>

      <Collapsible v-if="descriptor" class="border-t border-border pt-3">
        <CollapsibleTrigger as-child>
          <Button variant="ghost" size="sm" class="-ml-2">Descriptor de cargo {{ descriptor.codigo_mps ? `(${descriptor.codigo_mps})` : '' }}</Button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div class="flex flex-col gap-3 pt-3 text-sm text-fg-2">
            <p v-if="descriptor.objetivo"><span class="font-medium text-fg">Objetivo.</span> {{ descriptor.objetivo }}</p>
            <div class="grid gap-x-8 gap-y-3 sm:grid-cols-3">
              <div v-for="[key, label] in [['funciones', 'Funciones'], ['riesgos_criticos', 'Riesgos críticos'], ['epp_obligatorios', 'EPP obligatorios']]" :key="key">
                <span class="text-xs font-medium text-muted-foreground">{{ label }}</span>
                <ul class="mt-1 list-disc pl-4">
                  <li v-for="item in descriptor[key] || []" :key="item">{{ item }}</li>
                </ul>
              </div>
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>

      <section v-if="dossier" class="flex flex-col gap-3" aria-labelledby="wl-dossier">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <h2 id="wl-dossier" class="text-base font-semibold text-fg">Respaldo Art. 184 CT</h2>
            <StatusPill :label="dossier.estado_blindaje || 'Sin estado'" :tone="dossier.estado_blindaje === 'Completo' ? 'ok' : 'warn'" />
          </div>
          <Button variant="outline" size="sm" @click="printDossier">
            <Printer aria-hidden="true" />
            Imprimir PDF
          </Button>
        </div>
        <ul class="flex flex-col text-sm">
          <li v-for="p in dossier.pilares || []" :key="p.numero" class="grid gap-1 border-b border-border py-2 sm:grid-cols-[1fr_1fr_auto] sm:gap-4">
            <span class="text-fg">{{ p.exigencia_judicial }}</span>
            <span class="text-fg-2">{{ p.evidencia_respaldo }}</span>
            <StatusPill :label="p.estado" :tone="p.estado === 'Respaldado' ? 'ok' : 'warn'" />
          </li>
        </ul>
      </section>
    </template>

    <!-- 2. Anexos -->
    <section v-else-if="step === 'anexos'" class="flex flex-col gap-3" aria-labelledby="wl-anexos">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="wl-anexos" class="text-base font-semibold text-fg">Anexos del contrato</h2>
        <Button v-if="lastAnnex" variant="outline" size="sm" @click="verDocumento('anexo')">
          <FileText aria-hidden="true" />
          Ver último anexo
        </Button>
        <Button v-if="canManage && contrato" size="sm" @click="openAnnex">
          <FilePlus2 aria-hidden="true" />
          Registrar anexo
        </Button>
      </div>
      <p class="text-sm text-fg-2">
        <span class="font-mono tabular-nums">{{ contrato?.anexos_count ?? 0 }}</span> anexos registrados para {{ contrato?.cargo_nombre || 'el contrato en vista' }}.
        Las prórrogas se controlan según el Art. 159 N.º 4 del Código del Trabajo.
      </p>
    </section>

    <!-- 3. Finiquito -->
    <section v-else class="flex flex-col gap-4" aria-labelledby="wl-finiquito">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 id="wl-finiquito" class="text-base font-semibold text-fg">Simulación de finiquito</h2>
        <div v-if="fin" class="flex gap-2">
          <Button variant="outline" size="sm" @click="verDocumento('finiquito')">
            <FileText aria-hidden="true" />
            Ver finiquito
          </Button>
          <Button variant="ghost" size="sm" @click="printFiniquito">
            <Printer aria-hidden="true" />
            Imprimir cálculo
          </Button>
        </div>
      </div>
      <template v-if="fin">
        <form class="grid gap-3 sm:grid-cols-[minmax(0,2fr)_1fr_1fr_auto] sm:items-end" @submit.prevent="recalculate">
          <FormField label="Causal" for="wl-causal">
            <NativeSelect id="wl-causal" v-model="fForm.causal" :options="(fin.causales_disponibles || []).map(c => [c.codigo, c.glosa])" class="w-full" />
          </FormField>
          <FormField label="Término" for="wl-termino">
            <Input id="wl-termino" v-model="fForm.fecha_termino" type="date" />
          </FormField>
          <FormField label="Vacaciones tomadas" for="wl-vac">
            <Input id="wl-vac" v-model.number="fForm.dias_vacaciones_tomados" type="number" min="0" class="text-right font-mono tabular-nums" />
          </FormField>
          <Button type="submit" variant="outline" :disabled="recalculating" :pending="recalculating">Recalcular</Button>
        </form>
        <KeyValueList :items="finItems" />
        <div v-if="canManage" class="flex flex-wrap items-center gap-3">
          <Button :disabled="saving || !fForm.causal" @click="emitFiniquito">{{ confirmEmit ? 'Confirmar emisión' : 'Emitir finiquito' }}</Button>
          <span v-if="!fForm.causal" class="text-sm text-muted-fg">Elige la causal de término del Código del Trabajo para emitirlo.</span>
          <span v-else-if="confirmEmit" role="alert" class="text-sm text-fg-2">Presiona otra vez para emitir. Queda en el historial del contrato.</span>
        </div>
      </template>
      <p v-else class="text-sm text-muted-foreground">El servidor no devolvió una simulación para este contrato.</p>
    </section>

    <Sheet v-model:open="annexOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Registrar anexo</SheetTitle>
          <SheetDescription>{{ contrato?.cargo_nombre }} · {{ contrato?.obra_nombre }}</SheetDescription>
        </SheetHeader>
        <form id="wl-annex" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submitAnnex">
          <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
          <FormField label="Fecha del anexo" for="wl-a-fecha" required>
            <Input id="wl-a-fecha" v-model="annex.fecha_anexo" type="date" required />
          </FormField>
          <FormField label="Glosa" for="wl-a-glosa" required hint="Por ejemplo: prórroga de plazo o cambio de hito.">
            <Input id="wl-a-glosa" v-model="annex.glosa_anexo" required maxlength="240" />
          </FormField>
          <FormField label="Nuevo vencimiento" for="wl-a-venc">
            <Input id="wl-a-venc" v-model="annex.nuevo_vencimiento" type="date" />
          </FormField>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="annexOpen = false">Cancelar</Button>
          <Button variant="outline" :disabled="!annex.glosa_anexo" @click="previewAnnex">Vista previa</Button>
          <Button type="submit" form="wl-annex" :disabled="saving || !annex.glosa_anexo" :pending="saving">Registrar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>

  <WorkerContractSheet
    v-model:open="sheetOpen"
    :mode="sheetMode"
    :contrato="contrato"
    :cargos="cargos"
    :obras="obras"
    :saving="saving"
    :error="error"
    @submit="submitContract"
  />
  <LaborDocumentDialog
    v-model:open="docOpen"
    :kind="docKind"
    :contrato="contrato"
    :worker-name="workerName"
    :rut="workerRut"
    :finiquito="fin"
    :anexo="lastAnnex"
  />
</template>
