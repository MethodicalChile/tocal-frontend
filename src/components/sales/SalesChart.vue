<script setup>
// Gráfico ECharts de Ventas. build(ctx) arma la opción con los colores del tema; emite `select` para los filtros cruzados.
import { onBeforeUnmount, onMounted, ref, useAttrs, watch, nextTick } from 'vue';
import { chartColors, ensureChartTheme } from '@/lib/chartTheme';
import {
  useChartEntrance, idDeGrafico, coreografia, entradaECharts, quietoECharts, actualizacionECharts, limpiarEntrada,
} from '@/lib/chartMotion';
import { useTheme } from '@/lib/theme';
import { loadECharts } from '@/lib/echarts';

const props = defineProps({
  build: { type: Function, required: true },
  height: { type: Number, default: 280 },
  narrowHeight: { type: Number, default: null },
  label: { type: String, required: true },
  // Id estable en la pantalla (memoria de la entrada). Por defecto, data-testid + etiqueta.
  chartId: { type: String, default: '' },
});
const emit = defineEmits(['select']);
const attrs = useAttrs();

const el = ref(null);
const { isDark } = useTheme();
const NARROW = '(max-width: 639px)';
const narrow = ref(typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW).matches : false);
let mql = null;
const onNarrow = e => { narrow.value = e.matches; };
let chart = null;
let chartTheme = '';
let entrado = false;
let dibujado = false;
let actualizarDespues = false;

const opcion = () => props.build({ c: chartColors(), dark: isDark.value, narrow: narrow.value }) || {};
const valor = v => (v && typeof v === 'object' && !Array.isArray(v) ? v.value : v);
const hasData = () => [opcion().series].flat().filter(Boolean).some(s => (s.data || []).some(v => valor(v) != null));
const entrada = useChartEntrance(el, {
  id: () => idDeGrafico(props.chartId || attrs['data-testid'], props.label),
  ready: hasData,
  total: () => coreografia(opcion(), 'ventas').total,
  // Respaldo del evento "finished"; el reloj se limpia al desmontar.
  auto: true,
});

async function draw() {
  await nextTick();
  if (!el.value || !window.echarts) return;
  // Antes de entrar (fuera de pantalla o sin datos) no se dibuja: el contenedor ya tiene su alto.
  if (!entrada.mostrar.value) return;
  if (!dibujado && !hasData()) return;
  const theme = ensureChartTheme(window.echarts, isDark.value);
  if (chart && chartTheme !== theme) {
    chart.dispose();
    chart = null;
    dibujado = false;
  }
  if (!chart) {
    chart = window.echarts.init(el.value, theme);
    medida = tamano();
    chartTheme = theme;
    chart.on('click', params => emit('select', {
      name: params.name,
      seriesName: params.seriesName,
      seriesId: params.seriesId,
      dataIndex: params.dataIndex,
      value: params.value,
    }));
    chart.on('finished', () => {
      if (entrada.estado.value === 'entrando') entrada.terminar();
    });
  }
  // Durante la entrada, un cambio de datos cortaría la animación: se aplica al terminar.
  if (entrado && entrada.estado.value === 'entrando') {
    actualizarDespues = true;
    return;
  }
  const option = opcion();
  if (entrada.animar.value && !entrado) {
    entrado = true;
    chart.setOption({ ...entradaECharts(), ...coreografia(option, 'ventas', entrada.retraso.value).option }, { notMerge: true });
  } else if (!dibujado) {
    chart.setOption({ ...quietoECharts(), ...option }, { notMerge: true });
    chart.setOption(actualizacionECharts());
  } else {
    chart.setOption({ ...actualizacionECharts(), ...limpiarEntrada(option) }, { notMerge: false, replaceMerge: ['series', 'xAxis', 'yAxis', 'grid', 'legend'] });
  }
  dibujado = true;
  resize();
}

// resize() re-renderiza sin animación: durante la entrada solo si el tamaño cambió de verdad.
let medida = '';
const tamano = () => `${el.value?.clientWidth}x${el.value?.clientHeight}`;
function resize() {
  if (!chart || !el.value) return;
  const ahora = tamano();
  if (entrada.estado.value === 'entrando' && ahora === medida) return;
  medida = ahora;
  chart.resize();
}
let observer = null;
let lastWidth = 0;

onMounted(() => {
  if (window.echarts) draw();
  else loadECharts().then(draw, () => {});
  if (window.matchMedia) {
    mql = window.matchMedia(NARROW);
    mql.addEventListener?.('change', onNarrow);
  }
  if (typeof ResizeObserver !== 'undefined' && el.value) {
    observer = new ResizeObserver(entries => {
      const width = Math.round(entries[0]?.contentRect?.width || 0);
      if (width && width !== lastWidth) {
        lastWidth = width;
        resize();
      }
    });
    observer.observe(el.value);
  }
});

onBeforeUnmount(() => {
  mql?.removeEventListener?.('change', onNarrow);
  observer?.disconnect();
  chart?.dispose();
  chart = null;
});

watch(() => props.build, draw);
watch([isDark, narrow], draw);
watch(entrada.mostrar, draw);
watch(entrada.estado, v => {
  if (v !== 'quieto' || !actualizarDespues) return;
  actualizarDespues = false;
  draw();
});
</script>

<template>
  <div
    ref="el"
    class="sales-chart"
    :style="{ height: `${narrow && narrowHeight ? narrowHeight : height}px` }"
    role="img"
    :aria-label="label"
    :data-summary="label"
    :data-entrada="entrada.estado.value"
  />
</template>

<style scoped>
.sales-chart {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
  font-variant-numeric: tabular-nums;
}
</style>
