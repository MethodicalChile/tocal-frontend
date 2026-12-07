<script setup>
// Avance de obra: indicadores, curva S, partidas agrupadas con hitos y, plegados, el registro semanal y la tabla de partidas.
// Endpoints: GET /avance y POST /avance/curvas/:key/puntos.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { vEntrada } from '@/lib/motionCore';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { toast } from 'vue-sonner';
import { ChartLine, ChevronDown } from '@lucide/vue';
import { api } from '../lib/api';
import { fecha, num } from '../lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import ChartCard from '@/components/app/ChartCard.vue';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import PresencePanel from '@/components/app/PresencePanel.vue';
import { useSavedFlash } from '@/lib/saveFeedback';
import DataChart from '../components/DataChart.vue';
import { obraColor } from '../lib/palette';
import CurvePointsTable from './avance/CurvePointsTable.vue';
import ActivitiesTable from './avance/ActivitiesTable.vue';
import AvanceKpis from './avance/AvanceKpis.vue';
import PartidasAgrupadas from './avance/PartidasAgrupadas.vue';
import HitosLinea from './avance/HitosLinea.vue';

const route = useRoute();
const data = ref(null);
const error = ref('');
const saving = ref(false);
const activeKey = ref('');
const batchText = ref('');
const batchError = ref('');
const batchOpen = ref(false);
const { saved: batchSaved, flash: flashBatch } = useSavedFlash();

const base = computed(() => `/obras/${route.params.obraId}`);
const curves = computed(() => data.value?.curves || []);
const curve = computed(() => curves.value.find(c => c.key === activeKey.value) || curves.value[0] || null);
const editable = computed(() => Boolean(data.value?.editable));

async function load() {
  error.value = '';
  try {
    data.value = await api.get(`${base.value}/avance`);
    if (!curves.value.some(c => c.key === activeKey.value)) activeKey.value = curves.value[0]?.key || '';
  } catch (e) {
    error.value = e.message || 'No fue posible cargar el avance.';
  }
}

watch(() => route.params.obraId, load, { immediate: true });

async function savePoint(point) {
  saving.value = true;
  try {
    await api.post(`${base.value}/avance/curvas/${point.curva}/puntos`, point);
    toast.success(`Semana ${point.semana} guardada`);
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible guardar el punto.');
  } finally {
    saving.value = false;
  }
}

// Importación por lotes: "semana; fecha; programado; real; reprogramado" por línea.
function parseBatch(text) {
  const toNum = v => (v === '' || v === undefined ? null : Number(String(v).replace(',', '.')));
  return text.trim().split(/\r?\n/).map(line => line.split(/[;\t]/).map(s => s.trim()))
    .filter(cols => cols.length >= 3 && !Number.isNaN(Number(cols[0])))
    .map(cols => ({ semana: Number(cols[0]), fecha: cols[1], programado: toNum(cols[2]), real: toNum(cols[3]), reprogramado: toNum(cols[4]) }));
}

async function importBatch() {
  batchError.value = '';
  const batch_points = parseBatch(batchText.value);
  if (!batch_points.length) {
    batchError.value = 'No se reconocieron filas. Usa: semana; fecha (aaaa-mm-dd); programado; real; reprogramado.';
    return;
  }
  saving.value = true;
  try {
    const res = await api.post(`${base.value}/avance/curvas/${curve.value.key}/puntos`, { batch_points });
    toast.success(`${num(res?.saved_count || batch_points.length)} semanas importadas`);
    batchText.value = '';
    flashBatch();
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible importar los puntos.');
  } finally {
    saving.value = false;
  }
}

// Hito crítico: el primero atrasado o, si no hay, el próximo pendiente.
const hitoCritico = computed(() => {
  const ms = hitos.value;
  return ms.find(m => m.status === 'atraso') || ms.find(m => m.status === 'pendiente') || null;
});
// La serie Real va en el color de la obra, el mismo del panel, Dirección y Ventas.
const colorObra = computed(() => obraColor(route.params.obraId));
const curveData = computed(() => (curve.value?.chart ? { ...curve.value.chart, color: colorObra.value } : null));
// Secciones plegadas al final: registro semanal y tabla completa de partidas.
const registroOpen = ref(false);
const tablaOpen = ref(false);
const semanasCargadas = computed(() => (curve.value?.points || []).length);

// Hitos: el % real sale de sus partidas ponderadas por peso; un hito sin partidas conserva el valor de la API.
const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const hitos = computed(() => {
  const hojas = (data.value?.activities || []).filter(a => !a.group && a.obj?.descripcion);
  return (data.value?.milestones || []).map(m => {
    const key = norm(m.descripcion);
    const suyas = key ? hojas.filter(a => norm(a.obj.descripcion).startsWith(key)) : [];
    if (!suyas.length) return m;
    const peso = suyas.reduce((t, a) => t + (Number(a.obj.peso) || 1), 0);
    const real = suyas.reduce((t, a) => t + (Number(a.real) || 0) * (Number(a.obj.peso) || 1), 0) / peso;
    return { ...m, real_pct: Math.round(real * 10) / 1000 };
  });
});
</script>

<template>
  <div class="flex flex-col gap-8">
    <PageHeader
      title="Avance"
      domain="avance"
      :icon="ChartLine"
      :meta="curve?.state?.fecha ? `Corte semana ${curve.state.semana} · ${fecha(curve.state.fecha)}` : ''"
    >
      <template #tabs>
        <nav v-if="curves.length > 1" aria-label="Curvas S" class="flex gap-4">
          <button
            v-for="c in curves"
            :key="c.key"
            type="button"
            :aria-pressed="c.key === curve?.key"
            class="-mb-px border-b-2 px-0.5 pb-2 text-sm transition-colors duration-100"
            :class="c.key === curve?.key ? 'border-primary font-medium text-fg' : 'border-transparent text-muted-fg hover:text-fg'"
            @click="activeKey = c.key"
          >
            {{ c.name }}
          </button>
        </nav>
      </template>
    </PageHeader>

    <ErrorState v-if="error && data" :message="error" @retry="load" />
    <TocalLoader v-else-if="!data" variante="pantalla" texto="Cargando avance de obra" texto-error="No se pudo cargar el avance de obra" :error="error" volver @reintentar="load" />

    <div v-if="data && curve" v-entrada class="contents">
      <div class="dom-avance">
        <AvanceKpis :curve="curve" :hito-critico="hitoCritico" :color="colorObra" />
      </div>

      <ChartCard
        :title="curve.name ? `Curva S · ${curve.name}` : 'Curva S'"
        unit="% de avance"
        domain="avance"
        :empty="!curve.chart?.points?.length"
      >
        <DataChart type="curve" :data="curveData" :height="360" :narrow-height="280" domain="avance" :label="`Curva S de ${curve.name || 'la obra'}`" />
      </ChartCard>

      <div class="grid gap-4 lg:grid-cols-3">
        <PartidasAgrupadas
          :class="hitos.length ? 'lg:col-span-2' : 'lg:col-span-3'"
          :activities="data.activities || []"
          :obra-id="String(route.params.obraId)"
          :editable="editable"
          :color="colorObra"
        />
        <HitosLinea v-if="hitos.length" :hitos="hitos" />
      </div>

      <!-- Registro semanal: los puntos de la curva (editables) y la importación desde planilla. -->
      <section class="flex flex-col gap-3 border-t border-border pt-4">
        <button
          type="button"
          class="group inline-flex w-fit items-center gap-2 rounded-md text-base font-semibold text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :aria-expanded="registroOpen"
          aria-controls="registro-semanal"
          @click="registroOpen = !registroOpen"
        >
          <ChevronDown :size="16" :class="['text-muted-fg transition-transform duration-200', !registroOpen && '-rotate-90']" aria-hidden="true" />
          Registro semanal
          <span class="text-sm font-normal text-muted-fg">{{ num(semanasCargadas) }} {{ semanasCargadas === 1 ? 'semana' : 'semanas' }}</span>
        </button>
        <PresencePanel :open="registroOpen">
          <div id="registro-semanal" class="flex flex-col gap-4">
            <CurvePointsTable :curve="curve" :editable="editable" :saving="saving" @save="savePoint" />
            <div v-if="editable" class="flex flex-col gap-3">
              <button
                type="button"
                class="inline-flex w-fit items-center gap-2 rounded-md text-sm text-muted-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                :aria-expanded="batchOpen"
                :aria-controls="batchOpen ? 'batch-panel' : undefined"
                @click="batchOpen = !batchOpen"
              >
                <ChevronDown :size="14" :class="['transition-transform duration-160', !batchOpen && '-rotate-90']" aria-hidden="true" />
                Importar puntos desde planilla
              </button>
              <PresencePanel :open="batchOpen">
                <div id="batch-panel" class="flex flex-col gap-2">
                  <Label for="batch-curva">Una semana por línea: semana; fecha; programado; real; reprogramado</Label>
                  <Textarea id="batch-curva" v-model="batchText" rows="4" class="font-mono text-sm" placeholder="27;2026-12-04;66,0;62,4;" />
                  <p v-if="batchError" role="alert" class="text-sm text-bad">{{ batchError }}</p>
                  <Button variant="outline" class="w-fit" :disabled="!batchText.trim()" :pending="saving" :saved="batchSaved" @click="importBatch">Importar a {{ curve.name }}</Button>
                </div>
              </PresencePanel>
            </div>
          </div>
        </PresencePanel>
      </section>

      <!-- Tabla completa de partidas: búsqueda, columnas y exportación a CSV. -->
      <section class="-mt-4 flex flex-col gap-3 border-t border-border pt-4">
        <button
          type="button"
          class="group inline-flex w-fit items-center gap-2 rounded-md text-base font-semibold text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :aria-expanded="tablaOpen"
          aria-controls="tabla-partidas"
          @click="tablaOpen = !tablaOpen"
        >
          <ChevronDown :size="16" :class="['text-muted-fg transition-transform duration-200', !tablaOpen && '-rotate-90']" aria-hidden="true" />
          Tabla de partidas
          <span class="text-sm font-normal text-muted-fg">búsqueda y exportación</span>
        </button>
        <PresencePanel :open="tablaOpen">
          <div id="tabla-partidas">
            <ActivitiesTable :activities="data.activities || []" :obra-id="String(route.params.obraId)" :editable="editable" />
          </div>
        </PresencePanel>
      </section>
    </div>
  </div>
</template>
