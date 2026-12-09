<script setup>
// Prevención semanal (DS 44): resumen, dotación y checklist con atajos (1/2/3 y ↑↓).
// Endpoints: GET /pdr, POST /pdr/semanas, PUT /semanas/:id/dotacion y /checklist.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { vEntrada } from '@/lib/motionCore';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, nextTick, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { toast } from 'vue-sonner';
import { ClipboardCheck, Plus, ShieldCheck } from '@lucide/vue';
import { api } from '../lib/api';
import { state } from '../lib/state';
import { fecha, num, percent } from '../lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import DataChart from '../components/DataChart.vue';
import WeekHeatmap from './pdr/WeekHeatmap.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import ChecklistSection, { OPTIONS } from './pdr/ChecklistSection.vue';
import StaffingInline from './pdr/StaffingInline.vue';
import PdrAccidents from './pdr/PdrAccidents.vue';
import DocumentosPorVencer from './pdr/DocumentosPorVencer.vue';
import ChecklistItemSheet from './pdr/ChecklistItemSheet.vue';
import { hallazgosObra } from '@/maquetas/flujos';
import { useSavedFlash } from '@/lib/saveFeedback';

const route = useRoute();
const data = ref(null);
const error = ref('');
const week = ref('');
const evaluador = ref('');
const answers = ref([]);
const savingStaff = ref(false);
const savingChecklist = ref(false);
const { saved: staffSaved, flash: flashStaff } = useSavedFlash();
const { saved: checklistSaved, flash: flashChecklist } = useSavedFlash();
const dirty = ref(false);
const openSections = ref({});
const listEl = ref(null);

const base = computed(() => `/obras/${route.params.obraId}/pdr`);
const editable = computed(() => Boolean(data.value?.editable));

async function load() {
  error.value = '';
  try {
    const res = await api.get(base.value + (week.value ? `?semana=${week.value}` : ''));
    data.value = res;
    week.value = res?.week?.id || '';
    answers.value = (res?.checklist?.rows || []).map(r => ({
      id: r.item.id,
      estado: r.estado,
      observacion: r.observacion || '',
      item: r.item,
    }));
    evaluador.value = res?.checklist?.evaluado_por || '';
    dirty.value = false;
  } catch (e) {
    error.value = e.message || 'No fue posible cargar la prevención de la obra.';
  }
}

watch(() => route.params.obraId, () => { week.value = ''; load(); }, { immediate: true });

function changeWeek(id) {
  week.value = id;
  load();
}

async function addWeek() {
  try {
    const r = await api.post(`${base.value}/semanas`, {});
    week.value = r?.week?.id || '';
    await load();
    toast.success('Semana creada');
  } catch (e) {
    toast.error(e.message || 'No fue posible crear la semana.');
  }
}

async function saveStaff(values) {
  savingStaff.value = true;
  try {
    await api.put(`${base.value}/semanas/${week.value}/dotacion`, values);
    toast.success('Dotación registrada');
    flashStaff();
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible guardar la dotación.');
  } finally {
    savingStaff.value = false;
  }
}

async function saveChecklist() {
  savingChecklist.value = true;
  try {
    await api.put(`${base.value}/semanas/${week.value}/checklist`, {
      evaluado_por: evaluador.value,
      rows: answers.value.map(({ id, estado, observacion }) => ({ id, estado, observacion })),
    });
    toast.success('Checklist guardado');
    flashChecklist();
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible guardar el checklist.');
  } finally {
    savingChecklist.value = false;
  }
}

// Agrupa por aspecto (sección) conservando el orden de la API.
const sections = computed(() => {
  const groups = new Map();
  answers.value.forEach((answer, index) => {
    const name = answer.item?.seccion || 'Otros';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push({ answer, index });
  });
  return [...groups.entries()].map(([name, rows]) => ({ name, rows }));
});

const isAnswered = a => OPTIONS.some(o => o.value === a.estado);
const progress = computed(() => {
  const total = answers.value.length;
  const answered = answers.value.filter(isAnswered).length;
  const cumple = answers.value.filter(a => a.estado === 'cumple').length;
  const noCumple = answers.value.filter(a => a.estado === 'no_cumple').length;
  return { total, answered, pct: cumple + noCumple ? (cumple / (cumple + noCumple)) * 100 : null };
});

function setAnswer(index, estado) {
  if (!editable.value || !answers.value[index]) return;
  answers.value[index].estado = estado;
  dirty.value = true;
  // "No cumple" ofrece registrar el hallazgo con su acción correctiva.
  if (estado === 'no_cumple') {
    toast('Ítem marcado como no cumple', {
      description: answers.value[index].item?.texto || '',
      action: { label: 'Registrar hallazgo', onClick: () => openDetail(index) },
    });
  }
}

// Evidencia y hallazgo por ítem.
const detailIndex = ref(-1);
const detailOpen = ref(false);
const detailAnswer = computed(() => answers.value[detailIndex.value] || null);
function openDetail(index) {
  detailIndex.value = index;
  detailOpen.value = true;
}
const hallazgos = computed(() => hallazgosObra(String(route.params.obraId)));
const hallazgosAbiertos = computed(() => hallazgos.value.filter(h => h.estado !== 'cerrado').length);
function openHallazgo(h) {
  const index = answers.value.findIndex(a => String(a.item?.id ?? a.id) === String(h.itemId));
  if (index >= 0 && String(week.value) === String(h.semana)) openDetail(index);
  else toast('El hallazgo es de otra semana', { description: 'Cambia de semana para ver el ítem.' });
}

async function focusRow(index) {
  const total = answers.value.length;
  if (!total) return;
  const target = Math.max(0, Math.min(total - 1, index));
  const name = answers.value[target].item?.seccion || 'Otros';
  if (openSections.value[name] === false) {
    openSections.value[name] = true;
    await nextTick();
  }
  listEl.value?.querySelector(`[data-row="${target}"]`)?.focus();
}

// Atajos: 1/2/3 responden la fila enfocada y ↑↓ cambian de fila.
function onKeydown(e) {
  const row = e.target.closest?.('[data-row]');
  if (!row || e.altKey || e.ctrlKey || e.metaKey) return;
  const index = Number(row.dataset.row);
  const opt = OPTIONS.find(o => o.key === e.key);
  if (opt) {
    e.preventDefault();
    setAnswer(index, opt.value);
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    focusRow(index + (e.key === 'ArrowDown' ? 1 : -1));
  }
}

// Resumen visual con la serie semanal de la API (las últimas 8 semanas).
const META_DS44 = 95;
const series = computed(() => (data.value?.series || []).slice(-8));
const gauge = computed(() => {
  const v = data.value?.checklist?.total ?? series.value.at(-1)?.pct;
  return v == null ? null : { value: Number(v), target: META_DS44, name: `Meta ${META_DS44} %` };
});
// Accidentabilidad semanal = accidentes / dotación × 100.
const trend = computed(() => ({
  labels: series.value.map(w => `S${w.numero}`),
  unit: '%',
  min: 0,
  max: 100,
  series: [
    { name: 'Cumplimiento DS 44', values: series.value.map(w => (w.pct == null ? null : Number(w.pct))) },
    {
      name: 'Accidentabilidad',
      dashed: true,
      color: 'var(--bad)',
      values: series.value.map(w => (w.total_personal ? +((Number(w.accidentes) || 0) / Number(w.total_personal) * 100).toFixed(2) : null)),
    },
    { name: 'Incidentes', type: 'marker', color: 'var(--warn)', values: series.value.map(w => Number(w.incidentes) || 0) },
  ],
}));
// Periodo que cubre la tendencia, para mostrar si un accidente queda fuera.
const periodo = computed(() => {
  const s = series.value;
  if (!s.length) return '';
  const acc = s.reduce((a, w) => a + (Number(w.accidentes) || 0), 0);
  const inc = s.reduce((a, w) => a + (Number(w.incidentes) || 0), 0);
  const rango = `S${s[0].numero} a S${s.at(-1).numero} (${fecha(s[0].fecha_inicio)} al ${fecha(s.at(-1).fecha_fin)})`;
  const eventos = !acc && !inc
    ? 'sin accidentes ni incidentes en el periodo'
    : [acc ? `${num(acc)} ${acc === 1 ? 'accidente' : 'accidentes'}` : 'sin accidentes', inc ? `${num(inc)} ${inc === 1 ? 'incidente' : 'incidentes'}` : 'sin incidentes'].join(' y ');
  return `${rango}: ${eventos}. Los eventos fuera de estas semanas están en la tabla de accidentes.`;
});

// La semana de obra se nombra por su fecha de corte, igual que en Avance y en el informe semanal.
const weekLabel = w => `Semana ${w.numero} · corte ${fecha(w.fecha_fin || w.fecha_inicio)}`;
</script>

<template>
  <div class="flex flex-col gap-8">
    <PageHeader title="Prevención semanal" domain="prevencion" :icon="ShieldCheck" :meta="data?.week ? weekLabel(data.week) : ''">
      <template #actions>
        <div v-if="data?.weeks?.length" class="flex items-center gap-2">
          <Label for="pdr-semana" class="sr-only">Semana</Label>
          <select
            id="pdr-semana"
            :value="week"
            class="h-8 min-w-24 rounded-none border-0 border-b border-input bg-field py-1.5 pl-2 pr-8 text-sm leading-[1.25] text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring"
            @change="changeWeek($event.target.value)"
          >
            <option v-for="w in data.weeks" :key="w.id" :value="w.id">{{ weekLabel(w) }}</option>
          </select>
        </div>
        <Button v-if="editable" variant="outline" @click="addWeek">
          <Plus aria-hidden="true" />
          Nueva semana
        </Button>
      </template>
    </PageHeader>

    <ErrorState v-if="error && data" :message="error" @retry="load" />
    <TocalLoader v-else-if="!data" variante="pantalla" texto="Cargando prevención" texto-error="No se pudo cargar la prevención de la obra" :error="error" volver @reintentar="load" />

    <div v-if="data" v-entrada class="contents">
        <section aria-label="Resumen de prevención" class="dom-prevencion grid gap-4 lg:grid-cols-12">
          <ChartCard
            class="lg:col-span-4"
            title="Cumplimiento DS 44"
            unit="% de la semana"
            domain="prevencion"
            accent
            :description="data.tiles?.compliance_hint || ''"
            :empty="!gauge"
          >
            <DataChart type="gauge" :data="gauge" :height="200" domain="prevencion" :label="`Cumplimiento DS 44: ${gauge ? percent(gauge.value, 1) : 'sin dato'}`" />
          </ChartCard>
          <ChartCard
            class="lg:col-span-8"
            title="Tendencia semanal"
            unit="%"
            domain="prevencion"
            description="Cumplimiento del checklist y tasa de accidentabilidad (accidentes / dotación × 100). Los triángulos sobre el eje marcan incidentes."
            :empty="series.length < 2"
          >
            <DataChart type="trend" :data="trend" :height="220" :narrow-height="260" domain="prevencion" label="Tendencia semanal de cumplimiento DS 44 y accidentabilidad" />
            <p v-if="periodo" class="text-xs text-muted-fg">{{ periodo }}</p>
          </ChartCard>
          <ChartCard
            class="lg:col-span-12"
            title="Respuestas del checklist por semana"
            unit="ítems"
            domain="prevencion"
            :empty="!series.length"
          >
            <WeekHeatmap :weeks="series" />
          </ChartCard>
        </section>

        <DocumentosPorVencer :obra-id="String(route.params.obraId)" />

        <section v-if="data.staffing" aria-labelledby="dotacion-title" class="flex flex-col gap-3">
          <h2 id="dotacion-title" class="text-base font-semibold text-fg">Dotación de la semana</h2>
          <StaffingInline :schema="data.staffing" :disabled="!editable" :saving="savingStaff" :saved="staffSaved" @submit="saveStaff" />
        </section>

        <section aria-labelledby="checklist-title" class="flex flex-col gap-3">
          <div class="flex flex-wrap items-end justify-between gap-3">
            <div class="flex flex-col gap-1">
              <h2 id="checklist-title" class="text-base font-semibold text-fg">Checklist DS 44</h2>
              <p class="text-sm text-muted-fg">
                Responde con <kbd class="rounded-xs border border-border px-1 font-mono text-xs">1</kbd> cumple,
                <kbd class="rounded-xs border border-border px-1 font-mono text-xs">2</kbd> no cumple y
                <kbd class="rounded-xs border border-border px-1 font-mono text-xs">3</kbd> no aplica. Cambia de ítem con las flechas.
              </p>
            </div>
            <div class="grid gap-1.5">
              <Label for="pdr-evaluador" class="text-xs">Evaluado por</Label>
              <Input id="pdr-evaluador" v-model="evaluador" class="w-56" :disabled="!editable" @input="dirty = true" />
            </div>
          </div>

          <div
            v-if="sections.length"
            ref="listEl"
            class="overflow-hidden rounded-lg border border-border bg-card"
            data-testid="checklist"
            @keydown="onKeydown"
          >
            <ChecklistSection
              v-for="s in sections"
              :key="s.name"
              v-model:open="openSections[s.name]"
              :name="s.name"
              :rows="s.rows"
              :disabled="!editable"
              :obra-id="String(route.params.obraId)"
              :semana="week"
              @set="setAnswer"
              @detail="openDetail"
            />
          </div>
          <EmptyState
            v-else
            :icon="ClipboardCheck"
            title="Sin ítems de checklist"
            description="Crea la semana para cargar el checklist DS 44 de la obra."
            class="rounded-lg border border-border bg-card"
          />
          <div
            v-if="answers.length"
            :class="[
              'flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border bg-surface py-2',
              dirty && 'sticky bottom-0 z-10 -mx-4 px-4 md:-mx-6 md:px-6',
            ]"
            data-testid="checklist-bar"
          >
            <span class="text-sm tabular-nums text-fg" aria-live="polite">
              {{ progress.answered }} / {{ progress.total }} respondidos
            </span>
            <span class="text-sm tabular-nums text-muted-fg">
              Cumplimiento {{ percent(progress.pct, 1) }}
            </span>
            <span v-if="dirty" class="text-xs text-warn">Cambios sin guardar</span>
            <Button v-if="editable" class="ml-auto" :disabled="!week" :pending="savingChecklist" :saved="checklistSaved" @click="saveChecklist">
              Guardar checklist
            </Button>
          </div>
        </section>

        <section v-if="hallazgos.length" aria-labelledby="hallazgos-title" class="flex flex-col gap-3" data-testid="hallazgos">
          <h2 id="hallazgos-title" class="text-base font-semibold text-fg">
            Hallazgos y acciones correctivas <span class="font-normal text-muted-fg">· {{ hallazgosAbiertos }} abiertos</span>
          </h2>
          <ul v-auto-animate class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
            <li v-for="h in hallazgos" :key="h.id">
              <button type="button" class="grid w-full gap-1 px-4 py-2.5 text-left hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[6rem_minmax(0,1fr)_10rem_7rem] sm:items-center sm:gap-3" @click="openHallazgo(h)">
                <span class="font-mono text-xs tabular-nums text-muted-fg">{{ h.codigo }}</span>
                <span class="min-w-0 text-sm text-fg">{{ h.accion.descripcion }}</span>
                <span class="text-xs text-fg-2">{{ h.accion.responsable }} · <span class="font-mono tabular-nums">{{ fecha(h.accion.plazo) }}</span></span>
                <StatusPill :tone="h.estado === 'cerrado' ? 'ok' : 'warn'" :label="h.estado === 'cerrado' ? 'Cerrado' : 'Abierto'" />
              </button>
            </li>
          </ul>
        </section>

        <ChecklistItemSheet v-if="week" v-model:open="detailOpen" :obra-id="String(route.params.obraId)" :semana="week" :answer="detailAnswer" :editable="editable" />

        <PdrAccidents :empresa-id="state.activeCompanyId" :obra-id="String(route.params.obraId)" :editable="editable" />
    </div>
  </div>
</template>
