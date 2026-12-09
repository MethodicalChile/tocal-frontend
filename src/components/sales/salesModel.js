// Ventas: cálculos de presentación sobre GET /ventas (monthly, annual, sector, quarters, overview), sin cifras propias.
import { clp, num, NNBSP } from '@/lib/format';

export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

// Orden del Excel (alfabético) para la leyenda y las series.
export const RUBRO_ORDEN = ['comercial', 'educacional', 'energia', 'industrial', 'otros', 'urbanizacion'];

const MINUS = '−';

/** Cifra completa: UF 253.457 o $9.537.037.234. */
export function money(v, currency) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  if (currency === 'clp') return clp(Math.round(Number(v)));
  const n = Number(v);
  return n < 0 ? `${MINUS}UF ${num(-n)}` : `UF ${num(n)}`;
}

/** Cifra abreviada para ejes y etiquetas: UF 253.457 o $9.537 M. */
export function moneyShort(v, currency) {
  if (v == null || Number.isNaN(Number(v))) return '—';
  const n = Number(v);
  if (currency !== 'clp') return money(n, 'uf');
  const abs = Math.abs(n);
  const sign = n < 0 ? MINUS : '';
  if (abs >= 1e6) return `${sign}$${num(abs / 1e6, abs < 1e7 ? 1 : 0)}${NNBSP}M`;
  return `${sign}$${num(abs)}`;
}

/** Eje de valores: sin prefijo en UF (el título lo dice) y en millones en pesos. */
export function axisLabel(v, currency) {
  if (currency === 'clp') return v === 0 ? '0' : `${num(v / 1e6)}${NNBSP}M`;
  return num(v);
}

export const unitLabel = currency => (currency === 'clp' ? '$' : 'UF');

/** Variación porcentual con signo tipográfico: +12,4 % o −38,9 %. */
export function variationText(v, decimals = 1) {
  if (v == null || !Number.isFinite(v)) return '—';
  const sign = v > 0 ? '+' : v < 0 ? MINUS : '±';
  return `${sign}${num(Math.abs(v), decimals)}${NNBSP}%`;
}

export const ratio = (a, b) => (a == null || b == null || !Number(b) ? null : (Number(a) / Number(b) - 1) * 100);

/** Valor de una serie en la moneda pedida; null si el payload no la trae. */
export function pick(obj, currency) {
  if (!obj) return null;
  const v = obj[currency];
  return Array.isArray(v) || v != null ? v : null;
}

const sum = list => list.reduce((t, v) => t + (Number(v) || 0), 0);

/** "24-02-2026" → { day, month (1-12), year }. */
export function parseCutoff(text) {
  const m = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(String(text || '').trim());
  return m ? { day: Number(m[1]), month: Number(m[2]), year: Number(m[3]) } : null;
}

/** "UF 32.895" o "$ 1.263.318.685" → número. */
export function parseAmount(text) {
  if (text == null || text === '') return null;
  if (typeof text === 'number') return text;
  const s = String(text).replace(/[^\d,−-]/g, '').replace('−', '-').replace(',', '.');
  const n = Number(s);
  return s && Number.isFinite(n) ? n : null;
}

/** Meses con datos del año elegido (último mes con cifra, no nula). */
export function monthsWithData(values) {
  let last = 0;
  (values || []).forEach((v, i) => { if (v != null) last = i + 1; });
  return last;
}

/** Meses de la línea de tiempo: [{ key: '2025-03', year, month, label, uf, clp }]. */
export function timelineMonths(monthly) {
  const out = [];
  const series = [...(monthly?.series || [])].sort((a, b) => a.year - b.year);
  for (const s of series) {
    for (let m = 0; m < 12; m++) {
      out.push({
        key: `${s.year}-${String(m + 1).padStart(2, '0')}`,
        year: s.year,
        month: m,
        label: `${MESES[m]} ${s.year}`,
        uf: s.uf?.[m] ?? null,
        clp: s.clp?.[m] ?? null,
      });
    }
  }
  return out;
}

/** ¿El mes (año, índice 0-11) cae dentro del rango [desde, hasta] de la línea de tiempo? */
export function inRange(months, range, year, month) {
  if (!range) return true;
  const idx = months.findIndex(x => x.year === year && x.month === month);
  return idx >= range[0] && idx <= range[1];
}

/** Rubros seleccionados (vacío = todos) aplicados a `sector`: suma por año. */
export function sectorTotals(sector, rubros, currency) {
  const years = sector?.years || [];
  const series = (sector?.series || []).filter(s => !rubros.length || rubros.includes(s.key));
  if (!series.length) return years.map(() => 0);
  if (series.some(s => !Array.isArray(s[currency]))) return null;
  return years.map((_, i) => sum(series.map(s => s[currency][i])));
}

/** Valor de `sector` para un rubro y año. */
export function sectorValue(sector, key, year, currency) {
  const i = (sector?.years || []).indexOf(year);
  const s = (sector?.series || []).find(x => x.key === key);
  return i < 0 || !s || !Array.isArray(s[currency]) ? null : Number(s[currency][i]) || 0;
}

/** Serie anual con el filtro de rubro: `annual` si no hay filtro, `sector` si lo hay. */
export function annualSeries(data, rubros, currency) {
  const years = data?.annual?.years || [];
  if (rubros.length && data?.sector?.years?.length) {
    const totals = sectorTotals(data.sector, rubros, currency);
    if (!totals) return { years, values: null };
    return { years, values: years.map(y => { const i = data.sector.years.indexOf(y); return i < 0 ? null : totals[i]; }) };
  }
  const values = data?.annual?.[currency];
  return { years, values: Array.isArray(values) ? values.map(v => (v == null ? null : Number(v))) : null };
}

/** Mezcla dos colores hex (t = peso de a). El canvas necesita el color ya resuelto. */
export function mix(a, b, t) {
  const p = hex => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return null;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const x = p(a);
  const y = p(b);
  if (!x || !y) return a;
  const c = x.map((v, i) => Math.round(v * t + y[i] * (1 - t)));
  return `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

/** CSV con ; y coma decimal (Excel en es-CL lo abre bien), con BOM. */
export function toCsv(rows) {
  const cell = v => {
    if (v == null) return '';
    if (typeof v === 'number') return String(Math.round(v * 100) / 100).replace('.', ',');
    const s = String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return `﻿${rows.map(r => r.map(cell).join(';')).join('\r\n')}`;
}

export function downloadText(text, filename, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
