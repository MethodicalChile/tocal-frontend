// Tema ECharts "tocal" (claro y oscuro) desde los tokens CSS: barras cuadradas, líneas sin suavizar y grilla horizontal.

import { DATA, EASE, UPDATE, actualizacionECharts, reducedMotion } from './chartMotion';

export const THEME_LIGHT = 'tocal';
export const THEME_DARK = 'tocal-dark';

const registered = new Set();

// Lee un token del documento; el fallback cubre entornos sin DOM.
export function token(name, fallback = '') {
  if (typeof document === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

// Colores de rubro desde --rubro-*.
export function rubroColor(key) {
  const known = ['energia', 'industrial', 'comercial', 'educacional', 'urbanizacion', 'otros'];
  return token(`--rubro-${known.includes(key) ? key : 'otros'}`, '#8d8d8d');
}

export function chartColors() {
  return {
    primary: token('--chart-1', '#f26b21'),
    compare: token('--chart-2', '#56565b'),
    reference: token('--chart-3', '#89898d'),
    graphite: token('--chart-4', '#3a3a3a'),
    previo: token('--chart-previo', '#c6c6c6'),
    reciente: token('--chart-reciente', '#56565b'),
    grid: token('--chart-grid', '#e0e0e0'),
    axis: token('--chart-axis', '#c6c6c6'),
    text: token('--muted-fg', '#525252'),
    strong: token('--fg-2', '#393939'),
    surface: token('--surface', '#ffffff'),
    border: token('--border', '#e0e0e0'),
    fg: token('--fg', '#161616'),
    bad: token('--bad-text', '#da1e28'),
    badFill: token('--bad', '#da1e28'),
    ok: token('--ok', '#198038'),
    warn: token('--warn', '#f1c21b'),
    high: token('--sev-high', '#ff832b'),
    avance: token('--d-avance', '#0043ce'),
    prevencion: token('--d-prevencion', '#009d9a'),
    finanzas: token('--d-finanzas', '#b28600'),
    finAnio1: token('--fin-anio-1', '#b28600'),
    finAnio2: token('--fin-anio-2', '#dcc39b'),
    personas: token('--d-personas', '#0072c3'),
    calidad: token('--d-calidad', '#9f1853'),
    gerencia: token('--d-gerencia', '#198038'),
    categorical: categorical(),
  };
}

const CATEGORICAL_FALLBACK = ['#1192e8', '#005d5d', '#b28600', '#9f1853', '#198038', '#002d9c'];

/** Paleta categórica de 6 colores (--obra-1..6). */
export function categorical() {
  return CATEGORICAL_FALLBACK.map((fb, i) => token(`--obra-${i + 1}`, fb));
}

/** Color resuelto de una obra (mismo hash que lib/palette.js). */
export function obraChartColor(index) {
  const list = categorical();
  return list[(Math.max(1, index) - 1) % list.length];
}

/** Color resuelto de un dominio. */
export function domainChartColor(domain) {
  const c = chartColors();
  return c[domain] || c.primary;
}

/** Animación de las actualizaciones (600 ms, cubicOut), o ninguna con movimiento reducido. */
export function chartAnimation() {
  return actualizacionECharts();
}

function buildTheme() {
  const c = chartColors();
  const font = token('--font-sans', 'Geist, system-ui, sans-serif');
  const axisLabel = { color: c.text, fontSize: 11, fontFamily: font };
  return {
    // Paleta categórica (sin violeta ni índigo); cada gráfico fija el color de su tema.
    color: c.categorical,
    backgroundColor: 'transparent',
    animationDuration: DATA,
    animationEasing: EASE,
    animationDurationUpdate: UPDATE,
    animationEasingUpdate: EASE,
    textStyle: { fontFamily: font, fontSize: 12, color: c.text },
    title: { textStyle: { color: c.fg, fontSize: 13, fontWeight: 600 }, subtextStyle: { color: c.text } },
    legend: {
      top: 0,
      left: 0,
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      itemGap: 16,
      selectedMode: true,
      inactiveColor: c.grid,
      textStyle: { color: c.strong, fontSize: 12, fontFamily: font },
    },
    tooltip: {
      backgroundColor: c.surface,
      borderColor: c.border,
      borderWidth: 1,
      padding: [6, 10],
      textStyle: { color: c.fg, fontSize: 12, fontFamily: font },
      extraCssText: 'box-shadow: none; border-radius: 2px; font-variant-numeric: tabular-nums;',
      axisPointer: { lineStyle: { color: c.border }, shadowStyle: { color: 'rgba(128,128,128,0.08)' } },
    },
    grid: { left: 48, right: 16, top: 32, bottom: 28, containLabel: false },
    categoryAxis: {
      axisLine: { show: true, lineStyle: { color: c.axis } },
      axisTick: { show: false },
      axisLabel,
      splitLine: { show: false },
    },
    valueAxis: {
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel,
      splitLine: { show: true, lineStyle: { color: c.grid, width: 1 } },
    },
    line: {
      smooth: false,
      symbol: 'none',
      lineStyle: { width: 2 },
    },
    bar: {
      barMaxWidth: 20,
      itemStyle: { borderRadius: 0 },
    },
    pie: {
      itemStyle: { borderColor: c.surface, borderWidth: 2 },
    },
    gauge: {
      axisLine: { lineStyle: { color: [[1, c.grid]] } },
    },
  };
}

// Registra (o vuelve a registrar) el tema activo y devuelve su nombre.
export function ensureChartTheme(echarts, dark = false) {
  const name = dark ? THEME_DARK : THEME_LIGHT;
  if (!echarts) return name;
  // Los tokens cambian con la clase .dark: se registra una vez por variante.
  if (!registered.has(name)) {
    echarts.registerTheme(name, buildTheme());
    registered.add(name);
  }
  return name;
}

export function prefersReducedMotion() {
  return reducedMotion();
}
