<script setup>
// Gráficos ECharts con el tema "tocal". Entrada una vez por sesión, al verse con datos (chartMotion).
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { ensureChartTheme, chartColors, rubroColor, domainChartColor } from '../lib/chartTheme';
import {
  useChartEntrance, idDeGrafico, coreografia, entradaECharts, quietoECharts, actualizacionECharts, limpiarEntrada, DATA,
} from '../lib/chartMotion';
import { useTheme } from '../lib/theme';
import { loadECharts } from '../lib/echarts';

const p = defineProps({
  data: Object,
  type: { type: String, default: 'curve' },
  height: { type: Number, default: 300 },
  currency: { type: String, default: 'uf' },
  // Dominio de la serie principal (avance, prevencion, finanzas, personas, calidad, gerencia).
  domain: { type: String, default: '' },
  label: { type: String, default: '' },
  // Alto en pantallas menores a 640 px (la leyenda baja y necesita espacio). Por defecto, height.
  narrowHeight: { type: Number, default: null },
  // Id estable del gráfico en su pantalla (memoria de la entrada). Por defecto, tipo + etiqueta.
  chartId: { type: String, default: '' },
});

const el = ref(null);
const { isDark } = useTheme();
// Pantalla angosta (< 640 px): leyendas debajo del gráfico y a ancho completo.
const NARROW_QUERY = '(max-width: 639px)';
const narrow = ref(typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(NARROW_QUERY).matches : false);
let narrowMql = null;
const onNarrow = e => { narrow.value = e.matches; };
let instance;
let instanceTheme = '';
let instanceType = '';
let entrado = false;
let dibujado = false;
let actualizarDespues = false;

// Hay datos reales que dibujar (la entrada espera a los datos; un estado vacío no se anima).
function hasData() {
  const d = p.data;
  if (!d) return false;
  const n = v => Array.isArray(v) && v.length > 0;
  switch (p.type) {
    case 'curve': return n(d.points);
    case 'multiCurve': return n(d.series);
    case 'partidas': case 'share': return n(d.items);
    case 'donut': return n(d.items) || n(d.series);
    case 'edp': return n(d.months) || n(d.values);
    case 'heatmap': return n(d.values);
    case 'gauge': return d.value != null && d.value !== '';
    case 'bars': return n(d.labels) || n(d.values) || n(d.series);
    case 'hbars': case 'stages': return n(d.labels);
    case 'trend': return n(d.labels) && n(d.series);
    case 'staff': return n(d.weeks);
    case 'monthly': return n(d.series);
    case 'annual': case 'sector': return n(d.years);
    case 'spark': return n(d.values);
    case 'accidents': return n(d.months);
    default: return true;
  }
}

const entrada = useChartEntrance(el, {
  id: () => idDeGrafico(p.chartId || p.type, p.domain, p.chartId ? '' : p.label),
  ready: hasData,
  total: () => coreografia(config(), p.type).total,
  // Respaldo del evento "finished": si no llega, la entrada se cierra al cumplir su tiempo.
  auto: true,
});

// Cifras de ejes y tooltips con Intl es-CL (2.500, 1.150,5).
const NUM = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 1 });
const fmtNum = (v, decimals) => (v == null || v === '' || Number.isNaN(Number(v)) ? '—'
  : decimals == null ? NUM.format(Number(v)) : new Intl.NumberFormat('es-CL', { maximumFractionDigits: decimals }).format(Number(v)));
const pct = v => (v == null ? '—' : `${fmtNum(v)} %`);

// Aplica el formato es-CL a todo eje de valores y tooltip que no tenga uno propio.
function localize(option) {
  const axes = [option.yAxis, option.xAxis].flat().filter(Boolean);
  for (const axis of axes) {
    if (axis.type !== 'value') continue;
    axis.axisLabel = { ...(axis.axisLabel || {}) };
    if (!axis.axisLabel.formatter) axis.axisLabel.formatter = v => fmtNum(v);
  }
  if (option.tooltip && !option.tooltip.valueFormatter && !option.tooltip.formatter) {
    option.tooltip = { ...option.tooltip, valueFormatter: v => fmtNum(v) };
  }
  return option;
}

// Color con alfa a partir de un hex (#rrggbb).
function alpha(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

// Relleno vertical del área bajo una línea, del 15 % al 0 % (permitido: es del canvas).
function areaFill(color, top = 0.15) {
  const G = window.echarts?.graphic?.LinearGradient;
  if (!G) return alpha(color, top / 2);
  return new G(0, 0, 0, 1, [
    { offset: 0, color: alpha(color, top) },
    { offset: 1, color: alpha(color, 0) },
  ]);
}

// Los tooltips con formatter se pintan como HTML: todo texto que viene de la API se escapa.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ESC[ch]);

function swatch(color, dashed = false) {
  const border = dashed ? `border-top:2px dashed ${color};height:0;` : `background:${color};height:8px;`;
  return `<span style='display:inline-block;width:10px;${border}margin-right:6px;vertical-align:middle'></span>`;
}

// Colores que llegan como var(--token) se resuelven contra el documento (el canvas no los entiende).
function rc(color) {
  const m = /^var\((--[\w-]+)(?:,\s*([^)]+))?\)$/.exec(String(color || '').trim());
  if (!m) return color;
  return getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() || m[2] || color;
}

function main(c) {
  return p.domain ? domainChartColor(p.domain) : c.primary;
}

function config() {
  const d = p.data || {};
  const currKey = p.currency === 'clp' ? 'clp' : 'uf';
  const c = chartColors();

  if (p.type === 'curve') {
    const pts = d.points || [];
    // Una obra = un color en todos los gráficos: la serie Real toma d.color (obraColor) si viene.
    const real = rc(d.color) || main(c);
    const labels = pts.map(x => `S${x.semana}`);
    const today = d.today ?? [...pts].reverse().find(x => x.real != null)?.semana;
    const todayLabel = today != null ? `S${today}` : null;
    // Desviación: banda entre programado y real cuando el real va bajo lo programado.
    const lower = pts.map(x => (x.real != null && x.programado != null ? Math.min(x.real, x.programado) : null));
    const gap = pts.map(x => (x.real != null && x.programado != null && x.real < x.programado ? +(x.programado - x.real).toFixed(2) : x.real != null && x.programado != null ? 0 : null));
    const hasReprog = pts.some(x => x.reprogramado != null);
    const hasGap = gap.some(v => v > 0.05);
    const ultimo = pts.reduce((k, x, i) => (x.real != null ? i : k), -1);
    const conReal = pts.map((x, i) => [i, x.real]).filter(([, v]) => v != null);
    const fill = areaFill(real);
    return {
      tooltip: {
        trigger: 'axis',
        formatter: params => {
          const i = params[0]?.dataIndex ?? 0;
          const x = pts[i] || {};
          const v = x.real != null && x.programado != null ? x.real - x.programado : null;
          const tone = v == null ? c.text : v < 0 ? c.bad : c.ok;
          const sign = v == null ? '' : v > 0 ? '+' : v < 0 ? '−' : '±';
          return [
            `<div style='font-weight:600;margin-bottom:4px'>Semana ${x.semana ?? ''}</div>`,
            `${swatch(c.reference)}Programado <b style='float:right;margin-left:16px'>${pct(x.programado)}</b>`,
            `${swatch(real)}Real <b style='float:right;margin-left:16px'>${pct(x.real)}</b>`,
            `${swatch(c.strong, true)}Reprogramado <b style='float:right;margin-left:16px'>${pct(x.reprogramado)}</b>`,
            v == null ? '' : `<div style='margin-top:4px;color:${tone};font-weight:600'>Variación ${sign}${fmtNum(Math.abs(v))} pp</div>`,
          ].join('<br/>');
        },
      },
      // La leyenda nombra solo las series que tienen datos visibles.
      legend: { data: ['Programado', 'Real', ...(hasReprog ? ['Reprogramado'] : []), ...(hasGap ? ['Desviación'] : [])] },
      // En móvil la leyenda de 4 series ocupa dos líneas: el gráfico baja para no taparla.
      grid: { left: 45, right: 20, top: narrow.value && (hasReprog || hasGap) ? 60 : 36, bottom: 28 },
      xAxis: { type: 'category', data: labels, boundaryGap: false },
      yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: v => `${fmtNum(v)} %` } },
      series: [
        // Programado: referencia tenue, aparece completo antes que el real.
        { name: 'Programado', type: 'line', symbol: 'none', color: c.reference, lineStyle: { width: 1.5, color: c.reference, opacity: 0.7 }, data: pts.map(x => x.programado), z: 3 },
        {
          name: 'Real',
          type: 'line',
          symbol: 'none',
          color: real,
          lineStyle: { width: 2.5, color: real },
          data: pts.map(x => x.real),
          z: 4,
        },
        // Referencias finales ("Hoy" y última cifra real) como capa propia: markLine y markPoint no respetan el retraso de entrada.
        {
          name: 'marcas-real',
          type: 'custom',
          silent: true,
          tooltip: { show: false },
          z: 5,
          data: ultimo >= 0 || todayLabel ? [[0, 0]] : [],
          renderItem: (params, api) => {
            const g = params.coordSys;
            const enter = { style: { opacity: 0 } };
            const font = getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'Geist, system-ui, sans-serif';
            const children = [];
            const hoy = todayLabel ? labels.indexOf(todayLabel) : -1;
            if (hoy >= 0) {
              const [x] = api.coord([hoy, 0]);
              children.push(
                { type: 'line', shape: { x1: x, y1: g.y, x2: x, y2: g.y + g.height }, style: { stroke: c.strong, lineWidth: 1, lineDash: [4, 4] }, enterFrom: enter },
                // "Hoy" al pie de la línea, junto al eje X, para no chocar con la última cifra real.
                { type: 'text', x: x - 4, y: g.y + g.height - 4, style: { text: 'Hoy', fill: c.strong, fontSize: 11, fontFamily: font, align: 'right', verticalAlign: 'bottom' }, enterFrom: enter },
              );
            }
            if (ultimo >= 0) {
              const [x, y] = api.coord([ultimo, pts[ultimo].real]);
              // La cifra va a la derecha del punto, a 8 px; si no cabe antes del borde, a la izquierda.
              const texto = pct(pts[ultimo].real);
              const ancho = texto.length * 6.5;
              const derecha = x + 8 + ancho <= g.x + g.width;
              children.push(
                { type: 'circle', shape: { cx: x, cy: y, r: 3.5 }, style: { fill: real, stroke: c.surface, lineWidth: 2 }, enterFrom: enter },
                { type: 'text', x: derecha ? x + 8 : x - 8, y, style: { text: texto, fill: c.fg, fontSize: 11, fontWeight: 600, fontFamily: font, align: derecha ? 'left' : 'right', verticalAlign: 'middle', backgroundColor: c.surface, padding: [1, 2] }, enterFrom: enter },
              );
            }
            return { type: 'group', children };
          },
        },
        { name: 'Reprogramado', type: 'line', symbol: 'none', color: c.strong, lineStyle: { width: 2, type: [6, 4], color: c.strong }, data: pts.map(x => x.reprogramado), z: 3 },
        // Relleno del área real (15 % a 0 %) como capa propia: hace fade después de la línea.
        {
          name: 'area-real',
          type: 'custom',
          silent: true,
          tooltip: { show: false },
          z: 2,
          data: conReal.length > 1 ? [[0, 0]] : [],
          renderItem: (params, api) => {
            const top = conReal.map(([i, v]) => api.coord([i, v]));
            const base = api.coord([conReal.at(-1)[0], 0])[1];
            return {
              type: 'polygon',
              shape: { points: [...top, [top.at(-1)[0], base], [top[0][0], base]] },
              style: { fill },
              enterFrom: { style: { opacity: 0 } },
            };
          },
        },
        { name: 'base-desvio', type: 'line', stack: 'desvio', symbol: 'none', lineStyle: { opacity: 0 }, silent: true, tooltip: { show: false }, data: lower, z: 1 },
        { name: 'Desviación', type: 'line', stack: 'desvio', symbol: 'none', color: c.badFill, lineStyle: { opacity: 0 }, areaStyle: { color: alpha(c.badFill, 0.32) }, data: gap, z: 1 },
      ],
    };
  }

  if (p.type === 'multiCurve') {
    // Curvas S de varias obras: real sólido y programado punteado, del color de cada obra.
    const series = d.series || [];
    const maxLen = Math.max(0, ...series.map(s => (s.points || []).length));
    const labels = Array.from({ length: maxLen }, (_, i) => `S${i + 1}`);
    return {
      tooltip: { trigger: 'axis', valueFormatter: v => pct(v) },
      legend: { type: 'scroll', data: series.map(s => s.name) },
      grid: { left: 45, right: 20, top: 36, bottom: 28 },
      xAxis: { type: 'category', data: labels, boundaryGap: false },
      yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: v => `${fmtNum(v)} %` } },
      series: series.flatMap(raw => {
        const s = { ...raw, color: rc(raw.color) };
        const pts = s.points || [];
        // Con una obra seleccionada: su trazo es el más grueso y entra al final; las demás al 55 %.
        const sel = d.selected != null && String(d.selected) === String(s.id);
        const dim = d.selected != null && !sel;
        return [
          { name: s.name, type: 'line', symbol: 'none', color: s.color, z: sel ? 4 : 2, lineStyle: { width: sel ? 3 : 2.5, color: s.color, opacity: dim ? 0.55 : 1 }, areaStyle: dim ? undefined : { color: areaFill(s.color, 0.1) }, data: pts.map(x => x.real) },
          { name: s.name, type: 'line', symbol: 'none', color: s.color, lineStyle: { width: 1, type: 'dashed', color: s.color, opacity: 0.7 }, tooltip: { show: false }, data: pts.map(x => x.programado) },
        ];
      }),
    };
  }

  if (p.type === 'partidas') {
    // Barras horizontales por partida: programado (gris) frente a real (azul; rojo si va atrasada).
    const items = d.items || [];
    const color = rc(d.color) || main(c);
    return {
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: params => {
          const it = items[params[0]?.dataIndex ?? 0] || {};
          const v = it.real - it.programado;
          const tone = v < 0 ? c.bad : c.ok;
          return `<div style='font-weight:600;margin-bottom:4px'>${esc(it.name)}</div>`
            + `${swatch(c.reference)}Programado <b style='float:right;margin-left:16px'>${pct(it.programado)}</b><br/>`
            + `${swatch(it.late ? c.badFill : color)}Real <b style='float:right;margin-left:16px'>${pct(it.real)}</b><br/>`
            + `<span style='color:${tone};font-weight:600'>Desviación ${v > 0 ? '+' : v < 0 ? '−' : '±'}${fmtNum(Math.abs(v))} pp</span>`;
        },
      },
      legend: { data: ['Programado', 'Real'] },
      grid: { left: 8, right: 24, top: 32, bottom: 8, containLabel: true },
      xAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: v => `${fmtNum(v)} %` } },
      yAxis: {
        type: 'category',
        inverse: true,
        data: items.map(it => it.name),
        // 240 px para que los nombres de partida quepan; los más largos pasan a dos líneas.
        axisLabel: { width: d.labelWidth || 240, overflow: 'break', lineHeight: 14 },
      },
      series: [
        { name: 'Programado', type: 'bar', barGap: '-100%', barMaxWidth: 14, color: c.grid, itemStyle: { color: isDark.value ? c.previo : c.grid }, data: items.map(it => it.programado) },
        {
          name: 'Real',
          type: 'bar',
          barMaxWidth: 8,
          color,
          data: items.map(it => ({ value: it.real, itemStyle: { color: it.late || it.real < it.programado - 5 ? c.badFill : color } })),
        },
      ],
    };
  }

  if (p.type === 'edp') {
    // Columnas por mes (ámbar), acumulado en línea y meta (monto del contrato) como referencia.
    const months = d.months || [];
    const values = d.values || [];
    let acc = 0;
    const cumulative = values.map(v => (acc += Number(v) || 0));
    // Una obra = un color (d.color). Las columnas en revisión (d.pending[i]) van en gris rayado.
    const color = rc(d.color) || main(c);
    const pending = Array.isArray(d.pending) ? d.pending : [];
    const rayado = { color: isDark.value ? c.previo : c.grid, decal: { symbol: 'rect', symbolSize: 1, dashArrayX: [1, 0], dashArrayY: [2, 3], rotation: -Math.PI / 4, color: isDark.value ? c.compare : c.reference } };
    return {
      tooltip: { trigger: 'axis', valueFormatter: v => `UF ${fmtNum(v)}` },
      legend: { data: ['Cursado del mes', 'Acumulado', ...(d.target ? ['Meta (contrato)'] : [])] },
      grid: { left: 56, right: 56, top: 56, bottom: 28 },
      xAxis: { type: 'category', data: months },
      yAxis: [
        { type: 'value', name: 'UF mes', nameTextStyle: { color: c.text, fontSize: 11 } },
        { type: 'value', name: 'UF acum.', nameTextStyle: { color: c.text, fontSize: 11 }, splitLine: { show: false }, max: d.target ? Math.max(d.target, cumulative.at(-1) || 0) : null },
      ],
      series: [
        { name: 'Cursado del mes', type: 'bar', barMaxWidth: 28, color, itemStyle: { color }, data: values.map((v, i) => (pending[i] ? { value: v, itemStyle: rayado } : v)) },
        {
          name: 'Acumulado',
          type: 'line',
          yAxisIndex: 1,
          symbol: 'circle',
          symbolSize: 6,
          color: c.strong,
          lineStyle: { width: 2, color: c.strong },
          data: cumulative,
        },
        ...(d.target ? [{
          name: 'Meta (contrato)',
          type: 'line',
          yAxisIndex: 1,
          symbol: 'none',
          color: c.ok,
          lineStyle: { type: 'dashed', width: 1.5, color: c.ok },
          data: months.map(() => d.target),
        }] : []),
      ],
    };
  }

  if (p.type === 'heatmap') {
    // Matriz semanas × categoría (valores 0..max), en la escala del dominio.
    const xs = d.x || [];
    const ys = d.y || [];
    const color = main(c);
    const max = d.max ?? Math.max(1, ...(d.values || []).map(v => v[2] ?? 0));
    return {
      tooltip: { position: 'top', formatter: prm => `${esc(ys[prm.value[1]])} · ${esc(xs[prm.value[0]])}<br/><b>${fmtNum(prm.value[2])}${d.unit ? ` ${esc(d.unit)}` : ''}</b>` },
      grid: { left: 8, right: 16, top: 8, bottom: 48, containLabel: true },
      xAxis: { type: 'category', data: xs, splitArea: { show: false }, axisLine: { show: false } },
      yAxis: { type: 'category', data: ys, axisLine: { show: false } },
      visualMap: {
        min: 0,
        max,
        calculable: false,
        orient: 'horizontal',
        left: 'center',
        bottom: 0,
        itemWidth: 10,
        itemHeight: 120,
        textStyle: { color: c.text, fontSize: 11 },
        inRange: { color: [isDark.value ? c.surface : '#ffffff', color] },
        ...(d.visualMap || {}),
      },
      // Celdas como serie custom: entran solo con opacidad, columna por columna.
      series: [{
        type: 'custom',
        data: d.values || [],
        encode: { x: 0, y: 1, tooltip: 2 },
        renderItem: (params, api) => {
          const [x, y] = api.coord([api.value(0), api.value(1)]);
          const [w, h] = api.size([1, 1]);
          const enter = { style: { opacity: 0 } };
          return {
            type: 'group',
            children: [
              { type: 'rect', shape: { x: x - w / 2 + 1, y: y - h / 2 + 1, width: w - 2, height: h - 2 }, style: { fill: api.visual('color') }, enterFrom: enter },
              { type: 'text', x, y, style: { text: fmtNum(api.value(2)), fill: c.fg, fontSize: 11, align: 'center', verticalAlign: 'middle' }, enterFrom: enter },
            ],
          };
        },
      }],
    };
  }

  if (p.type === 'gauge') {
    const color = main(c);
    const value = Number(d.value) || 0;
    return {
      series: [{
        type: 'gauge',
        startAngle: 210,
        endAngle: -30,
        min: 0,
        max: d.max || 100,
        radius: '96%',
        center: ['50%', '58%'],
        progress: { show: true, width: 14, itemStyle: { color: d.target != null && value < d.target ? c.warn : color } },
        axisLine: { lineStyle: { width: 14, color: [[1, c.grid]] } },
        pointer: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        title: { offsetCenter: [0, '42%'], color: c.text, fontSize: 12 },
        detail: { valueAnimation: true, offsetCenter: [0, 0], fontSize: 28, fontWeight: 600, color: c.fg, formatter: v => `${fmtNum(v)} %` },
        data: [{ value, name: d.name || '' }],
      }, ...(d.target != null ? [{
        // Meta: un tic oscuro sobre el arco, en el valor de la meta (p. ej. 95 % en DS 44).
        type: 'gauge',
        startAngle: 210,
        endAngle: -30,
        min: 0,
        max: d.max || 100,
        radius: '96%',
        center: ['50%', '58%'],
        silent: true,
        axisLine: { show: false },
        progress: { show: false },
        axisTick: { show: false },
        splitLine: { show: false },
        axisLabel: { show: false },
        anchor: { show: false },
        title: { show: false },
        detail: { show: false },
        pointer: { show: true, icon: 'rect', width: 3, length: 20, offsetCenter: [0, '-80%'], itemStyle: { color: c.fg } },
        animation: false,
        data: [{ value: Number(d.target) }],
      }] : [])],
    };
  }

  if (p.type === 'donut') {
    const items = (d.items || d.series || []).map(it => ({ ...it, value: Number(it.value ?? it.uf ?? 0) }));
    // Angosto: dona arriba y leyenda debajo a ancho completo, en filas que se ajustan.
    const small = narrow.value;
    const center = small ? ['50%', '32%'] : ['28%', '50%'];
    // Cifra central numérica: cuenta en sincronía con el barrido (misma duración y easing).
    const centerNum = typeof d.center === 'number' ? d.center : /^[\d.]+$/.test(String(d.center ?? '')) ? Number(String(d.center).replace(/\./g, '')) : null;
    const centerLabel = { show: true, position: 'center', color: c.fg, fontSize: 20, fontWeight: 600 };
    return {
      tooltip: { trigger: 'item', valueFormatter: v => `${fmtNum(v)}${d.unit ? ` ${d.unit}` : ''}` },
      legend: small
        ? { orient: 'horizontal', left: 0, right: 0, bottom: 0, icon: 'circle', itemGap: 12, data: items.map(it => it.name) }
        : { orient: 'vertical', left: '58%', top: 'middle', icon: 'circle', data: items.map(it => it.name) },
      series: [{
        name: d.name || '',
        type: 'pie',
        radius: small ? ['34%', '52%'] : ['52%', '78%'],
        center,
        avoidLabelOverlap: true,
        label: centerNum == null ? { ...centerLabel, formatter: () => d.center || '' } : { show: false },
        labelLine: { show: false },
        emphasis: { label: { show: centerNum == null } },
        data: items.map((it, i) => ({ name: it.name, value: it.value, itemStyle: { color: rc(it.color) || c.categorical[i % 8] } })),
      }, ...(centerNum == null ? [] : [{
        name: 'centro',
        type: 'pie',
        radius: [0, 0],
        center,
        silent: true,
        tooltip: { show: false },
        label: { ...centerLabel, valueAnimation: true, formatter: prm => fmtNum(Math.round(prm.value)) },
        labelLine: { show: false },
        data: [{ name: '', value: centerNum, itemStyle: { color: 'transparent' } }],
      }])],
    };
  }

  if (p.type === 'bars') {
    // Columnas genéricas: una serie o varias apiladas, del color del dominio o propio.
    const labels = d.labels || [];
    const series = d.series || [{ name: d.name || '', values: d.values || [] }];
    const color = main(c);
    // d.horizontalNarrow: en pantalla angosta pasa a barras horizontales (los nombres largos no caben bajo el eje X).
    const horizontal = Boolean(d.horizontalNarrow && narrow.value);
    const catAxis = horizontal
      ? { type: 'category', data: labels, inverse: true, axisTick: { show: false }, axisLabel: { width: 120, overflow: 'break', lineHeight: 14 } }
      : { type: 'category', data: labels };
    const valAxis = horizontal
      ? { type: 'value', minInterval: 1, splitNumber: 3, splitLine: { show: true, lineStyle: { color: c.grid } }, axisLine: { show: false } }
      : { type: 'value', minInterval: 1 };
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: v => (d.unit === '$' ? `$${fmtNum(v)}` : `${fmtNum(v)}${d.unit ? ` ${d.unit}` : ''}`) },
      legend: series.length > 1 ? {} : undefined,
      grid: { left: 8, right: 16, top: series.length > 1 ? 32 : 16, bottom: 8, containLabel: true },
      xAxis: horizontal ? valAxis : catAxis,
      yAxis: horizontal ? catAxis : valAxis,
      series: series.map((s, idx) => ({
        name: s.name,
        type: 'bar',
        stack: d.stacked ? 'total' : undefined,
        barMaxWidth: 28,
        color: rc(s.color) || (idx === 0 ? color : c.categorical[idx % 8]),
        data: (s.values || []).map((v, i) => (s.colors?.[i] ? { value: v, itemStyle: { color: rc(s.colors[i]) } } : v)),
      })),
    };
  }

  if (p.type === 'hbars') {
    // Barras horizontales por categoría con línea de umbral opcional: las que lo superan van en rojo.
    const labels = d.labels || [];
    const values = d.values || [];
    const color = main(c);
    const fmt = v => (v == null ? '—' : `${fmtNum(v, d.decimals ?? 1)}${d.unit ? ` ${d.unit}` : ''}`);
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: fmt },
      grid: { left: 8, right: 56, top: d.threshold != null ? 24 : 8, bottom: 8, containLabel: true },
      xAxis: { type: 'value', min: 0, max: d.max ?? null, axisLabel: { formatter: v => fmtNum(v, d.decimals ?? 1) } },
      yAxis: { type: 'category', data: labels, inverse: true, axisTick: { show: false } },
      series: [{
        name: d.name || '',
        type: 'bar',
        barMaxWidth: 18,
        label: { show: true, position: 'right', color: c.fg, fontSize: 12, formatter: prm => fmt(prm.value) },
        data: values.map((v, i) => {
          const over = d.threshold != null && v != null && v > d.threshold;
          return { value: v, itemStyle: { color: over ? c.badFill : rc(d.colors?.[i]) || color } };
        }),
        markLine: d.threshold != null ? {
          symbol: 'none',
          silent: true,
          lineStyle: { color: c.badFill, type: 'dashed', width: 1.5 },
          // Con el eje de categorías invertido, "start" queda arriba del gráfico.
          label: { position: 'start', formatter: d.thresholdLabel || `Umbral ${fmt(d.threshold)}`, color: c.badFill, fontSize: 11 },
          data: [{ xAxis: d.threshold }],
        } : undefined,
      }],
    };
  }

  if (p.type === 'stages') {
    // Etapas comerciales: columnas por etapa (cantidad) y línea de monto en UF.
    const labels = d.labels || [];
    const color = main(c);
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { data: [d.countLabel || 'Cantidad', d.amountLabel || 'Monto (UF)'] },
      grid: { left: 40, right: 64, top: 36, bottom: 28 },
      xAxis: { type: 'category', data: labels },
      yAxis: [
        { type: 'value', minInterval: 1, name: d.countUnit || '', nameTextStyle: { color: c.text, fontSize: 11 } },
        { type: 'value', name: 'UF', nameTextStyle: { color: c.text, fontSize: 11 }, splitLine: { show: false } },
      ],
      series: [
        { name: d.countLabel || 'Cantidad', type: 'bar', barMaxWidth: 32, color, data: d.counts || [] },
        { name: d.amountLabel || 'Monto (UF)', type: 'line', yAxisIndex: 1, symbol: 'circle', symbolSize: 7, color: c.strong, lineStyle: { width: 2, color: c.strong }, data: d.amounts || [] },
      ],
    };
  }

  if (p.type === 'trend') {
    // Línea de tendencia genérica (con barras opcionales en el eje derecho).
    const labels = d.labels || [];
    const series = d.series || [];
    const color = main(c);
    const hasRight = series.some(s => s.axis === 1);
    const small = narrow.value;
    // Marcadores (type: 'marker'): eventos discretos como triángulos sobre el eje X con su conteo.
    const markerY = d.min ?? 0;
    const tooltipRows = idx => series.map(s => {
      const v = s.values?.[idx];
      if (s.type === 'marker' && !v) return '';
      const col = rc(s.color) || color;
      if (s.type === 'bar' && s.stack && !v) return '';
      const val = v == null ? '—' : s.type === 'marker' || s.axis === 1 || d.unit !== '%' ? fmtNum(v) : `${fmtNum(v)} %`;
      return `<div>${swatch(col, s.dashed)}${esc(s.name)}: <b>${val}</b></div>`;
    }).join('');
    return {
      tooltip: { trigger: 'axis', formatter: prm => `${esc(labels[prm[0]?.dataIndex] ?? '')}${tooltipRows(prm[0]?.dataIndex ?? 0)}` },
      // En móvil la leyenda va arriba: abajo se montaba sobre las etiquetas del eje X.
      legend: series.length > 1 ? (small ? { top: 0, left: 0, right: 0 } : {}) : undefined,
      grid: { left: 44, right: hasRight ? 44 : 16, top: series.length > 1 ? (small ? 64 : 40) : (d.leftName || d.rightName ? 28 : 16), bottom: 28 },
      xAxis: { type: 'category', data: labels, boundaryGap: series.some(s => s.type === 'bar') },
      yAxis: [
        { type: 'value', min: d.min ?? null, max: d.max ?? null, name: d.leftName || '', nameTextStyle: { color: c.text, fontSize: 11, align: 'left', padding: [0, 0, 0, -36] }, axisLabel: d.unit === '%' ? { formatter: v => `${fmtNum(v)} %` } : {} },
        ...(hasRight ? [{ type: 'value', minInterval: 1, splitLine: { show: false }, name: d.rightName || '', nameTextStyle: { color: c.text, fontSize: 11, align: 'right', padding: [0, -36, 0, 0] } }] : []),
      ],
      series: series.map((s, idx) => {
        const col = rc(s.color) || (idx === 0 ? color : c.categorical[idx % 8]);
        if (s.type === 'marker') {
          return {
            name: s.name,
            type: 'scatter',
            yAxisIndex: 0,
            symbol: 'triangle',
            symbolSize: 12,
            symbolOffset: [0, -6],
            color: col,
            z: 5,
            label: { show: true, position: 'top', color: c.fg, fontSize: 11, formatter: prm => fmtNum(prm.data?.count) },
            data: (s.values || []).map((v, i) => (v ? { value: [i, markerY], count: v } : null)).filter(Boolean),
          };
        }
        return s.type === 'bar'
          ? { name: s.name, type: 'bar', yAxisIndex: s.axis || 0, stack: s.stack, barMaxWidth: s.stack ? 28 : 16, color: col, data: s.values }
          : {
            name: s.name,
            type: 'line',
            yAxisIndex: s.axis || 0,
            symbol: 'circle',
            symbolSize: 5,
            color: col,
            lineStyle: { width: 2, color: col, type: s.dashed ? 'dashed' : 'solid' },
            areaStyle: idx === 0 && !s.dashed ? { color: areaFill(col) } : undefined,
            data: s.values,
          };
      }),
    };
  }

  if (p.type === 'staff') {
    // Dotación: personal Tocal en el color de personas y subcontratos en gris.
    const color = p.domain ? main(c) : c.personas;
    return {
      tooltip: { trigger: 'axis' },
      legend: {},
      grid: { left: 45, right: 20, top: 32, bottom: 28 },
      xAxis: { type: 'category', data: (d.weeks || []).map(x => `S${x.numero}`) },
      yAxis: { type: 'value' },
      series: [
        ['Personal Tocal', 'tocal', color],
        ['Subcontratos', 'subcontrato', c.reference],
      ].map(([name, key, col]) => ({
        name,
        type: 'bar',
        stack: 'dotacion',
        barMaxWidth: 20,
        itemStyle: { color: col, borderRadius: 0 },
        data: (d.weeks || []).map(x => x[key]),
      })),
    };
  }

  if (p.type === 'monthly') {
    const seriesList = d.series || [];
    // Año en curso en el color de finanzas; años anteriores en grises que no compiten.
    const past = isDark.value ? [c.previo, c.reciente] : [c.reference, c.compare];
    const current = p.domain ? main(c) : c.finanzas;
    return {
      tooltip: { trigger: 'axis' },
      legend: {},
      grid: { left: 60, right: 20, top: 32, bottom: 28 },
      xAxis: { type: 'category', data: d.months || [] },
      yAxis: { type: 'value' },
      series: seriesList.map((x, idx) => {
        const color = x.year === d.current ? current : past[Math.min(idx, past.length - 1)];
        return {
          name: String(x.year),
          type: 'bar',
          barMaxWidth: 18,
          color,
          itemStyle: { color, borderRadius: 0 },
          data: x[currKey] || x.uf || [],
        };
      }),
    };
  }

  if (p.type === 'annual') {
    const years = d.years || [];
    const values = d[currKey] || d.uf || [];
    const current = p.domain ? main(c) : c.finanzas;
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 60, right: 20, top: 18, bottom: 28 },
      xAxis: { type: 'category', data: years.map(String) },
      yAxis: { type: 'value' },
      series: [
        {
          name: currKey.toUpperCase(),
          type: 'bar',
          barMaxWidth: 20,
          data: values.map((val, idx) => ({
            value: val,
            itemStyle: {
              borderRadius: 0,
              color: years[idx] === d.current ? current : isDark.value ? c.reference : c.compare,
            },
          })),
        },
      ],
    };
  }

  if (p.type === 'sector') {
    const years = d.years || [];
    const series = d.series || [];
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: {},
      grid: { left: 60, right: 20, top: 32, bottom: 28 },
      xAxis: { type: 'category', data: years.map(String) },
      yAxis: { type: 'value' },
      series: series.map(s => {
        const color = rubroColor(s.key);
        return {
          name: s.name,
          type: 'bar',
          stack: 'rubros',
          barMaxWidth: 20,
          color,
          itemStyle: { color, borderRadius: 0 },
          data: s[currKey] || s.uf || [],
        };
      }),
    };
  }

  if (p.type === 'share') {
    const items = d.items || [];
    return {
      tooltip: { trigger: 'item' },
      series: [
        {
          name: 'Rubro',
          type: 'pie',
          radius: ['55%', '82%'],
          avoidLabelOverlap: true,
          label: { show: false },
          data: items.map(it => ({
            name: it.name,
            value: it[currKey] ?? it.uf ?? 0,
            itemStyle: { color: rubroColor(it.key) },
          })),
        },
      ],
    };
  }

  if (p.type === 'spark') {
    const labels = d.labels || [];
    const values = d.values || [];
    const color = p.domain ? main(c) : c.finanzas;
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 6, right: 6, top: 6, bottom: 20 },
      xAxis: {
        type: 'category',
        data: labels.map(m => String(m).slice(0, 3)),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { fontSize: 10, color: c.text },
      },
      yAxis: { type: 'value', show: false },
      series: [
        {
          name: 'UF',
          type: 'bar',
          barMaxWidth: 14,
          itemStyle: { color, borderRadius: 0 },
          data: values,
        },
      ],
    };
  }

  if (p.type === 'accidents') {
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 15, top: 20, bottom: 28 },
      xAxis: { type: 'category', data: (d.months || []).map(x => x.label) },
      yAxis: { type: 'value', minInterval: 1 },
      series: [
        {
          type: 'bar',
          name: 'Accidentes',
          barMaxWidth: 20,
          itemStyle: { color: c.badFill, borderRadius: 0 },
          data: (d.months || []).map(x => x.accidentes),
        },
      ],
    };
  }

  return { title: { text: 'Sin datos' } };
}

async function draw() {
  await nextTick();
  if (!el.value || !window.echarts) return;
  // Antes de entrar (fuera de pantalla o sin datos) no se dibuja: el contenedor ya tiene su alto.
  if (!entrada.mostrar.value) return;
  if (!dibujado && !hasData()) return;
  const theme = ensureChartTheme(window.echarts, isDark.value);
  if (instance && instanceTheme !== theme) {
    instance.dispose();
    instance = null;
    dibujado = false;
  }
  if (!instance) {
    // El canvas se crea con el tamaño final: un resize a mitad de la entrada deforma la dona.
    if (!iniciando) iniciando = tamanoEstable();
    await iniciando;
    iniciando = null;
    if (!el.value) return;
  }
  if (!instance) {
    instance = window.echarts.init(el.value, theme);
    medida = `${el.value.clientWidth}x${el.value.clientHeight}`;
    instanceTheme = theme;
    instanceType = '';
    instance.on('finished', () => {
      if (barrido) return; // la dona termina su entrada al cerrar el barrido
      if (entrada.estado.value === 'entrando') entrada.terminar();
    });
  }
  // Un cambio de datos durante la entrada se aplica al terminar, para no cortar la animación.
  if (entrado && entrada.estado.value === 'entrando') {
    actualizarDespues = true;
    return;
  }
  const option = config();
  if (entrada.animar.value && !entrado && p.type === 'donut' && barrerDona(option, entrada.retraso.value)) {
    entrado = true;
  } else if (entrada.animar.value && !entrado) {
    // Entrada: una sola vez, con la coreografía del tipo y el turno del bento.
    entrado = true;
    instance.setOption(localize({ ...entradaECharts(), ...coreografia(option, p.type, entrada.retraso.value).option }), { notMerge: true });
  } else if (!dibujado || instanceType !== p.type) {
    // Sin entrada (ya se vio, movimiento reducido u otro tipo): estado final en el primer cuadro.
    instance.setOption(localize({ ...quietoECharts(), ...option }), { notMerge: true });
    instance.setOption(actualizacionECharts());
  } else {
    // Mismo tipo: se fusiona y las series transicionan 600 ms. replaceMerge quita lo que ya no viene.
    instance.setOption(
      localize({ ...actualizacionECharts(), ...limpiarEntrada(option) }),
      { notMerge: false, replaceMerge: ['series', 'xAxis', 'yAxis', 'grid', 'title', 'visualMap', 'graphic'] },
    );
  }
  dibujado = true;
  instanceType = p.type;
  resize();
}

// Dona: barrido horario dibujado cuadro a cuadro; la animación 'expansion' de ECharts abre todos los sectores a la vez.
let barrido = 0;
const easeOut = t => 1 - (1 - t) ** 3;
function cuadroDona(option, t) {
  const [anillo, centro] = option.series;
  const datos = anillo.data || [];
  const total = datos.reduce((s, x) => s + (Number(x.value) || 0), 0);
  let resto = total * t;
  const data = datos.map(x => {
    const v = Math.max(0, Math.min(Number(x.value) || 0, resto));
    resto -= Number(x.value) || 0;
    return { ...x, value: v };
  });
  data.push({ name: '​', value: total * (1 - t), itemStyle: { color: 'transparent' }, tooltip: { show: false }, emphasis: { disabled: true }, select: { disabled: true } });
  const series = [{ ...anillo, startAngle: 90, clockwise: true, minAngle: 0, stillShowZeroSum: false, data }];
  if (centro) series.push({ ...centro, data: centro.data.map(x => ({ ...x, value: (Number(x.value) || 0) * t })) });
  return { ...option, animation: false, series };
}
function barrerDona(option, retraso = 0) {
  const total = (option.series?.[0]?.data || []).reduce((s, x) => s + (Number(x.value) || 0), 0);
  if (!total || typeof requestAnimationFrame !== 'function') return false;
  cancelAnimationFrame(barrido);
  instance.setOption(localize(cuadroDona(option, 0)), { notMerge: true });
  let inicio = null;
  const paso = ahora => {
    if (!instance) { barrido = 0; return; }
    if (inicio == null) inicio = ahora + retraso;
    const t = Math.min(1, Math.max(0, (ahora - inicio) / DATA));
    if (t >= 1) {
      barrido = 0;
      // Último cuadro: el anillo completo (el sector de relleno queda en 0) y la cifra entera.
      instance.setOption(localize(cuadroDona(option, 1)), { notMerge: true });
      if (entrada.estado.value === 'entrando') entrada.terminar();
      return;
    }
    instance.setOption(localize(cuadroDona(option, easeOut(t))), { notMerge: true, lazyUpdate: false });
    barrido = requestAnimationFrame(paso);
  };
  barrido = requestAnimationFrame(paso);
  return true;
}

// Espera a que el contenedor mantenga su tamaño dos cuadros seguidos (tope de ocho).
let iniciando = null;
const tamano = () => (el.value ? `${el.value.clientWidth}x${el.value.clientHeight}` : '');
async function tamanoEstable() {
  let previo = tamano();
  for (let i = 0; i < 8; i += 1) {
    await new Promise(r => requestAnimationFrame(r));
    const ahora = tamano();
    if (ahora === previo && el.value?.clientWidth > 0) return;
    previo = ahora;
  }
}

// resize() re-renderiza sin animación: durante la entrada solo se llama si el tamaño cambió, y la entrada se reinicia.
let medida = '';
function resize() {
  if (!instance || !el.value) return;
  const ahora = tamano();
  const entrando = entrada.estado.value === 'entrando';
  if (entrando && ahora === medida) return;
  medida = ahora;
  instance.resize();
  if (entrando && entrado && barrido) {
    // La dona sigue su barrido al tamaño nuevo: cada cuadro se dibuja entero, no hay salto.
    return;
  }
  if (entrando && entrado) {
    instance.clear();
    instance.setOption(localize({ ...entradaECharts(), ...coreografia(config(), p.type, 0).option }), { notMerge: true });
  }
}

// ECharts va en su propio chunk (vendor-charts): se pide al montar el primer gráfico.
function whenReady() {
  if (window.echarts) draw();
  else loadECharts().then(draw, () => {});
}

// El contenedor puede cambiar de ancho después del primer dibujo: se mide con ResizeObserver.
let observer = null;
let lastWidth = 0;
onMounted(() => {
  whenReady();
  if (window.matchMedia) {
    narrowMql = window.matchMedia(NARROW_QUERY);
    narrowMql.addEventListener?.('change', onNarrow);
  }
  window.addEventListener('resize', resize);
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
  window.removeEventListener('resize', resize);
  observer?.disconnect();
  narrowMql?.removeEventListener?.('change', onNarrow);
  if (barrido) cancelAnimationFrame(barrido);
  barrido = 0;
  instance?.dispose();
});

watch(() => [p.data, p.type, p.currency, p.domain], draw, { deep: true });
watch(isDark, draw);
watch(narrow, draw);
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
    class="data-chart"
    :style="{ height: (narrow && narrowHeight ? narrowHeight : height) + 'px', width: '100%' }"
    role="img"
    :aria-label="label || data?.summary || 'Gráfico Tocal'"
    :data-entrada="entrada.estado.value"
    :data-retraso="entrada.estado.value === 'entrando' ? entrada.retraso.value : undefined"
  ></div>
</template>

<style scoped>
.data-chart {
  font-variant-numeric: tabular-nums;
  /* El canvas nunca ensancha la página: el ancho lo define el contenedor. */
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}
</style>
