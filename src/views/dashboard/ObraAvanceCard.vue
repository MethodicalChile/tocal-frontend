<script setup>
// Avance de una obra en el panel: donut, cifras y curva S en miniatura. Se adapta con container queries.
// row: { id, nombre, obra, real, programado }; curve: curva S principal.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink } from 'vue-router';
import ProgressRing from '@/components/app/ProgressRing.vue';
import Sparkline from '@/components/app/Sparkline.vue';
import { num, obraPath } from '@/lib/format';
import { obraColor } from '@/lib/palette';

const props = defineProps({
  row: { type: Object, required: true },
  curve: { type: Object, default: null },
});

const color = computed(() => obraColor(props.row.id));
const points = computed(() => props.curve?.chart?.points || []);
const realSerie = computed(() => points.value.map(p => (p.real == null ? null : Number(p.real))));
const progSerie = computed(() => points.value.map(p => (p.programado == null ? null : Number(p.programado))));
const conCurva = computed(() => realSerie.value.filter(v => v != null).length >= 2);

// Semana de corte: la del estado de la curva o la última con avance real.
const semana = computed(() => {
  const s = props.curve?.state?.semana;
  if (s != null) return Number(s);
  const last = [...points.value].reverse().find(p => p.real != null);
  return last?.semana ?? null;
});
const totalSemanas = computed(() => points.value.at(-1)?.semana ?? null);

const desviacion = computed(() => (props.row.real != null && props.row.programado != null ? props.row.real - props.row.programado : null));
// Estado en texto: el rojo queda para lo atrasado (más de 0,5 pp bajo lo programado).
const estado = computed(() => {
  const d = desviacion.value;
  if (d == null) return null;
  if (d <= -0.5) return { tone: 'bad', text: 'Atrasada' };
  if (d >= 0.5) return { tone: 'ok', text: 'Adelantada' };
  return { tone: 'neutral', text: 'En línea' };
});
const DOT = { bad: 'bg-sev-bad', ok: 'bg-sev-ok', neutral: 'bg-neutral-dot' };
const desvText = computed(() => {
  const d = desviacion.value;
  if (d == null) return '—';
  const sign = d > 0.05 ? '+' : d < -0.05 ? '−' : '±';
  return `${sign}${num(Math.abs(d), 1)} pp`;
});
const subtitulo = computed(() => [
  props.row.obra?.mandante,
  semana.value != null ? `Sem. ${semana.value}${totalSemanas.value ? ` de ${totalSemanas.value}` : ''}` : '',
  props.curve?.spi ? `SPI ${props.curve.spi}` : '',
].filter(Boolean).join(' · '));
// La curva se dibuja con el ancho real de su caja, para que el punto final no se deforme.
const curvaBox = ref(null);
const curvaAncho = ref(176);
let ro = null;
onMounted(() => {
  if (!curvaBox.value || typeof ResizeObserver === 'undefined') return;
  ro = new ResizeObserver(([e]) => { curvaAncho.value = Math.max(80, Math.round(e.contentRect.width)); });
  ro.observe(curvaBox.value);
});
onBeforeUnmount(() => ro?.disconnect());
const pctText = v => (v == null ? '—' : `${num(v, 1)} %`);
</script>

<template>
  <RouterLink
    :to="obraPath(row.id, 'avance')"
    class="group grid min-w-0 grid-cols-[56px_minmax(0,1fr)] items-center gap-x-4 gap-y-3 px-5 py-4 outline-none transition-colors duration-100 hover:bg-layer-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring @2xl:grid-cols-[56px_minmax(0,1fr)_minmax(0,15.5rem)_minmax(0,10rem)]"
    data-testid="obra-avance"
  >
    <ProgressRing
      :value="row.real"
      :reference="row.programado"
      :size="56"
      :stroke="6"
      :show-value="false"
      :color="color"
      :label="`Avance real de ${row.nombre}`"
    />

    <!-- Obra: nombre y estado, y debajo mandante, semana y SPI. -->
    <div class="flex min-w-0 flex-col gap-1">
      <div class="flex min-w-0 items-center gap-2">
        <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: color }" aria-hidden="true" />
        <h3 class="min-w-0 truncate text-sm font-semibold text-fg group-hover:underline" :title="row.nombre">{{ row.nombre }}</h3>
      </div>
      <p class="flex min-w-0 items-center gap-2 text-xs text-muted-fg">
        <span v-if="estado" class="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-tag px-2 py-0.5 text-fg">
          <span class="size-1.5 rounded-full" :class="DOT[estado.tone]" aria-hidden="true" />{{ estado.text }}
        </span>
        <span class="truncate" :title="subtitulo">{{ subtitulo || '—' }}</span>
      </p>
    </div>

    <!-- Cifras: tres columnas iguales, con números cortos que no se salen. -->
    <dl class="col-span-2 grid min-w-0 grid-cols-3 gap-3 @2xl:col-span-1">
      <div class="flex min-w-0 flex-col gap-0.5">
        <dt class="truncate text-xs text-muted-fg">Real</dt>
        <dd class="truncate text-lg font-light leading-6 tabular-nums text-fg">{{ pctText(row.real) }}</dd>
      </div>
      <div class="flex min-w-0 flex-col gap-0.5">
        <dt class="truncate text-xs text-muted-fg">Programado</dt>
        <dd class="truncate text-lg font-light leading-6 tabular-nums text-fg-2">{{ pctText(row.programado) }}</dd>
      </div>
      <div class="flex min-w-0 flex-col gap-0.5">
        <dt class="truncate text-xs text-muted-fg">Desviación</dt>
        <dd
          class="truncate text-lg leading-6 tabular-nums"
          :class="estado?.tone === 'bad' ? 'text-bad' : estado?.tone === 'ok' ? 'text-ok' : 'text-fg-2'"
        >{{ desvText }}</dd>
      </div>
    </dl>

    <div ref="curvaBox" class="col-span-2 min-w-0 @2xl:col-span-1">
      <Sparkline
        v-if="conCurva"
        class="h-12 w-full"
        :values="realSerie"
        :reference="progSerie"
        :max="100"
        :width="curvaAncho"
        :height="48"
        :color="color"
        :accent="color"
        :label="`Curva S de ${row.nombre}: real y programado`"
      />
      <p v-else class="flex h-12 items-center text-xs text-muted-fg">Sin curva S cargada.</p>
    </div>
  </RouterLink>
</template>
