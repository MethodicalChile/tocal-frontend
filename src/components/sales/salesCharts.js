// Opciones ECharts de Ventas: comparativo mensual, ventas por año y por rubro. El texto de la API se escapa en los tooltips.
import { rubroColor } from '@/lib/chartTheme';
import { percent } from '@/lib/format';
import { MESES_LARGOS, axisLabel, inRange, mix, money, moneyShort, ratio, variationText } from './salesModel';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = v => String(v ?? '').replace(/[&<>"']/g, ch => ESC[ch]);

const swatch = (color, line = false) => `<span style='display:inline-block;width:10px;height:${line ? 2 : 8}px;margin-right:6px;vertical-align:middle;background:${color}'></span>`;
const row = (left, right, extra = '') => `<div style='display:flex;gap:16px;justify-content:space-between;align-items:baseline'><span>${left}</span><span style='font-weight:600'>${right}${extra}</span></div>`;
const tone = (v, c) => (v == null ? c.text : v < 0 ? c.bad : c.ok);
const varSpan = (v, c) => (v == null ? '' : `<span style='margin-left:8px;font-weight:500;color:${tone(v, c)}'>${variationText(v)}</span>`);

/** Colores de los años del comparativo: elegido en naranjo, anteriores en finanzas. */
export function yearColors(years, current, c) {
  const older = years.filter(y => y !== current).sort((a, b) => b - a);
  const map = { [current]: c.primary };
  older.forEach((y, i) => { map[y] = i === 0 ? c.finAnio1 || c.finanzas : c.finAnio2 || mix(c.finanzas, c.surface, 0.45); });
  return map;
}

function valueAxis(currency, c, extra = {}) {
  return { type: 'value', axisLabel: { formatter: v => axisLabel(v, currency), color: c.text }, ...extra };
}

/**
 * Comparativo mensual por año (barras) o acumulado (líneas).
 * series: [{ year, uf: [12], clp: [12] }]; range: [a, b] | null.
 */
export function monthlyOption({ series, current, currency, mode, months, range, labels }, { c, narrow }) {
  const years = series.map(s => s.year).sort((a, b) => a - b);
  const colors = yearColors(years, current, c);
  const byYear = Object.fromEntries(series.map(s => [s.year, s]));
  const val = (s, m, cur = currency) => (s?.[cur] ? s[cur][m] : null);
  const cumulative = s => {
    let acc = 0;
    return Array.from({ length: 12 }, (_, m) => {
      const v = val(s, m);
      // Fuera del rango o sin dato (meses que aún no pasan): sin punto.
      if (v == null || !inRange(months, range, s.year, m)) return null;
      acc += Number(v) || 0;
      return Math.round(acc * 100) / 100;
    });
  };

  const tooltip = {
    trigger: 'axis',
    axisPointer: { type: mode === 'acumulado' ? 'line' : 'shadow' },
    formatter: params => {
      const m = params[0]?.dataIndex ?? 0;
      const lines = [`<div style='font-weight:600;margin-bottom:4px'>${esc(MESES_LARGOS[m])}</div>`];
      for (const y of [...years].reverse()) {
        const s = byYear[y];
        const inside = inRange(months, range, y, m);
        const uf = val(s, m, 'uf');
        const pesos = val(s, m, 'clp');
        const prev = byYear[y - 1];
        const v = prev ? ratio(uf, val(prev, m, 'uf')) : null;
        const amount = uf == null ? '—' : `${money(uf, 'uf')}${pesos != null ? ` · ${moneyShort(pesos, 'clp')}` : ''}`;
        lines.push(row(`${swatch(colors[y])}${y}`, inside ? amount : 'fuera del rango', inside && uf != null && v != null && Number(val(prev, m, 'uf')) ? varSpan(v, c) : ''));
      }
      if (mode === 'acumulado') {
        const p = params.find(x => Number(x.seriesName) === current);
        if (p?.value != null) lines.push(`<div style='margin-top:4px;color:${c.text}'>Acumulado ${current}: <b style='color:${c.fg}'>${money(p.value, currency)}</b></div>`);
      }
      return lines.join('');
    },
  };

  const base = {
    tooltip,
    legend: { show: false },
    grid: { left: 8, right: 12, top: 16, bottom: 4, containLabel: true },
    xAxis: { type: 'category', data: labels, axisLabel: { interval: 0, fontSize: narrow ? 10 : 11 } },
    yAxis: valueAxis(currency, c),
  };

  if (mode === 'acumulado') {
    return {
      ...base,
      xAxis: { ...base.xAxis, boundaryGap: false },
      series: years.map(y => ({
        id: `y${y}`,
        name: String(y),
        type: 'line',
        symbol: 'circle',
        symbolSize: y === current ? 6 : 4,
        showSymbol: true,
        color: colors[y],
        lineStyle: { width: y === current ? 2.5 : 1.5, color: colors[y] },
        z: y === current ? 4 : 2,
        data: cumulative(byYear[y]),
      })),
    };
  }

  return {
    ...base,
    series: years.map(y => ({
      id: `y${y}`,
      name: String(y),
      type: 'bar',
      barMaxWidth: 18,
      barGap: '12%',
      color: colors[y],
      emphasis: { focus: 'none', itemStyle: { color: colors[y] } },
      data: Array.from({ length: 12 }, (_, m) => {
        const v = val(byYear[y], m);
        const inside = inRange(months, range, y, m);
        return { value: v, itemStyle: { color: colors[y], opacity: inside ? 1 : 0.18 } };
      }),
    })),
  };
}

/** Ventas por año: una barra por año, el elegido en naranjo y el año en curso marcado "parcial al {corte}". */
export function annualOption({ years, values, other, selected, current, partialLabel, quarters, currency }, { c, narrow }) {
  const rest = mix(c.finanzas, c.surface, 0.6);
  const byYear = Object.fromEntries(years.map((y, i) => [y, values[i]]));
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: params => {
        const i = params[0]?.dataIndex ?? 0;
        const y = years[i];
        const v = values[i];
        const lines = [`<div style='font-weight:600;margin-bottom:4px'>${y}${y === current && partialLabel ? ` · ${esc(partialLabel)}` : ''}</div>`];
        lines.push(row('Facturado', money(v, currency)));
        if (other?.values?.[i] != null) lines.push(row('', money(other.values[i], other.currency)));
        const prev = byYear[y - 1];
        if (prev != null && y !== current) lines.push(row(`Frente a ${y - 1}`, variationText(ratio(v, prev))));
        if (y === current && quarters?.length) {
          lines.push(`<div style='margin-top:6px;color:${c.text}'>Por trimestre</div>`);
          for (const q of quarters) lines.push(row(esc(q.label), q.value == null ? '—' : money(q.value, currency)));
        }
        if (y !== selected) lines.push(`<div style='margin-top:6px;color:${c.text}'>Clic para ver ${y}</div>`);
        return lines.join('');
      },
    },
    grid: { left: 8, right: 12, top: 28, bottom: 4, containLabel: true },
    xAxis: {
      type: 'category',
      data: years.map(String),
      axisLabel: {
        interval: 0,
        fontSize: narrow ? 10 : 11,
        rotate: narrow ? 45 : 0,
        formatter: v => (Number(v) === selected ? `{sel|${v}}` : v),
        rich: { sel: { fontWeight: 600, color: c.fg, fontSize: narrow ? 10 : 11 } },
      },
    },
    yAxis: valueAxis(currency, c),
    series: [{
      id: 'anual',
      name: 'Ventas',
      type: 'bar',
      barMaxWidth: 36,
      cursor: 'pointer',
      data: values.map((v, i) => {
        const y = years[i];
        const isSel = y === selected;
        const partial = y === current && Boolean(partialLabel);
        return {
          value: v,
          itemStyle: {
            color: isSel ? c.primary : rest,
            borderColor: partial ? (isSel ? c.primary : c.finanzas) : undefined,
            borderWidth: partial ? 1 : 0,
            borderType: partial ? 'dashed' : 'solid',
            decal: partial ? { symbol: 'rect', dashArrayX: [1, 0], dashArrayY: [3, 3], rotation: -Math.PI / 4, color: c.surface } : undefined,
          },
          label: partial
            ? { show: true, position: 'top', color: c.text, fontSize: 11, formatter: narrow ? 'parcial' : partialLabel }
            : { show: false },
        };
      }),
    }],
  };
}

/** Ventas por rubro por año: agrupadas o apiladas, un color fijo por rubro. */
export function rubroOption({ years, series, stacked, selected, currency }, { c, narrow }) {
  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: params => {
        const i = params[0]?.dataIndex ?? 0;
        const total = series.reduce((t, s) => t + (Number(s.values[i]) || 0), 0);
        const lines = [`<div style='font-weight:600;margin-bottom:4px'>${years[i]}</div>`];
        for (const s of [...series].sort((a, b) => (b.values[i] || 0) - (a.values[i] || 0))) {
          if (!Number(s.values[i])) continue;
          const share = total ? ` <span style='color:${c.text};font-weight:400'>${percent((s.values[i] / total) * 100, 1)}</span>` : '';
          lines.push(row(`${swatch(rubroColor(s.key))}${esc(s.name)}`, money(s.values[i], currency), share));
        }
        if (series.length > 1) lines.push(`<div style='margin-top:4px;border-top:1px solid ${c.border};padding-top:4px'>${row('Total', money(total, currency))}</div>`);
        lines.push(`<div style='margin-top:6px;color:${c.text}'>Clic en una barra para filtrar ese rubro</div>`);
        return lines.join('');
      },
    },
    legend: { show: false },
    grid: { left: 8, right: 12, top: 16, bottom: 4, containLabel: true },
    xAxis: {
      type: 'category',
      data: years.map(String),
      axisLabel: {
        interval: 0,
        fontSize: narrow ? 10 : 11,
        rotate: narrow ? 45 : 0,
        formatter: v => (Number(v) === selected ? `{sel|${v}}` : v),
        rich: { sel: { fontWeight: 600, color: c.fg, fontSize: narrow ? 10 : 11 } },
      },
    },
    yAxis: valueAxis(currency, c),
    series: series.map(s => ({
      id: `r-${s.key}`,
      name: s.name,
      type: 'bar',
      stack: stacked ? 'rubros' : undefined,
      barMaxWidth: stacked ? 28 : 10,
      barGap: '8%',
      cursor: 'pointer',
      color: rubroColor(s.key),
      itemStyle: { color: rubroColor(s.key) },
      data: s.values,
    })),
  };
}
