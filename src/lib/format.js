import { hoy } from './hoy.js';
export const num = (n, decimals = 0) => n == null || n === '' ? '—' : Number(n).toLocaleString('es-CL', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
export const pct = (n, decimals = 0) => n == null ? '—' : `${num(Number(n) * 100, decimals)} %`;
export const money = (n) => n == null ? '—' : `UF ${num(n, 2)}`;
export const date = (d) => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '—';
export const display = (v, key = '') => v == null || v === '' ? '—' : key.includes('fecha') || key === 'inicio' || key === 'fin' ? date(v) :
  ['monto_uf', 'monto_aprobado_uf', 'afecto_uf'].includes(key) ? money(v) :
  typeof v === 'boolean' ? (v ? 'Sí' : 'No') : typeof v === 'number' ? num(v, Number.isInteger(v) ? 0 : 2) : String(v).replaceAll('_', ' ');
// Fecha corta dd-mm-aaaa para tablas y fichas.
export const fecha = (d) => d ? String(d).slice(0, 10).split('-').reverse().join('-') : '—';
// Montos con Intl es-CL: CLP sin decimales y UF con dos.
const CLP = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 });
// Negativos con signo menos tipográfico antes del símbolo: −$4.692.000.
const MINUS = '−';
export const clp = (n) => {
  if (n == null || n === '' || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  return v < 0 ? `${MINUS}${CLP.format(-v)}` : CLP.format(v);
};
export const uf = (n) => {
  if (n == null || n === '' || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  return v < 0 ? `${MINUS}UF ${num(-v, 2)}` : `UF ${num(v, 2)}`;
};

// Concordancia de número: plural(1, 'faltante') → "1 faltante"; plural(2, 'faltante') → "2 faltantes".
const PLURAL_RULES = new Intl.PluralRules('es-CL');
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${PLURAL_RULES.select(Number(n)) === 'one' ? one : many}`;

// Número para un input de monto: separador de miles es-CL, coma decimal.
export const parseNumberInput = (text) => {
  const s = String(text ?? '').trim().replace(/\s/g, '').replace(/\./g, '').replace(',', '.').replace(/[^0-9.\-]/g, '');
  if (s === '' || s === '-' || s === '.') return '';
  const n = Number(s);
  return Number.isFinite(n) ? n : '';
};

// Porcentaje de un valor en escala 0–100 (pct() recibe 0–1), con espacio fino no separable antes de %.
export const NNBSP = '\u202f';
export const percent = (n, decimals = 0) => n == null || n === '' || Number.isNaN(Number(n)) ? '—' : `${num(n, decimals)}${NNBSP}%`;
// Alias para tablas: mismo formato que percent (escala 0–100, espacio fino antes de %).
export const formatPct = percent;

// Puntos porcentuales con signo (+1,7 pp, −3,6 pp), con signo menos tipográfico.
export const formatPp = (n, decimals = 1) => {
  if (n == null || n === '' || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  const rounded = Number(Math.abs(v).toFixed(decimals));
  const sign = rounded === 0 ? '' : v > 0 ? '+' : MINUS;
  return `${sign}${num(rounded, decimals)}${NNBSP}pp`;
};
// Normaliza "N°", "Nº" y "N.°" a "N.º" en textos que vienen del backend.
export const numeroAbbr = (text) => (text == null ? text : String(text).replace(/\b(?:N\s?°|Nº|N\.°|N\.º)\s?(?=\d)/g, 'N.º '));

// Normaliza cifras armadas en el backend: guion inicial → signo menos y espacio fino antes de % y pp.
export const normalizeUnits = (text) => {
  if (text == null || text === '') return text;
  return String(text)
    .replace(/(^|[\s(])-(?=\d)/g, `$1${MINUS}`)
    .replace(/(\d)\s?(%|pp\b)/g, `$1${NNBSP}$2`);
};

// Separa un texto en tramos numéricos y no numéricos, para poner en mono solo las cifras.
const NUMERIC_TOKEN = /(?:(?<=^|[\s(])[−+-])?\$?\d(?:[\d.,:/-]*\d)?/g;
export function splitNumeric(text) {
  const s = text == null ? '' : String(text);
  const parts = [];
  let last = 0;
  for (const m of s.matchAll(NUMERIC_TOKEN)) {
    if (m.index > last) parts.push({ text: s.slice(last, m.index), num: false });
    parts.push({ text: m[0], num: true });
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push({ text: s.slice(last), num: false });
  return parts;
}

// RUT para mostrar (12.345.678-5). Si la API lo trae enmascarado, se muestra tal cual.
export const rut = (value) => {
  const s = String(value ?? '').trim();
  if (!s) return '—';
  return /^[0-9kK.\-\s]+$/.test(s) ? formatRut(s) : s;
};

// RUT enmascarado sin el permiso «Ver datos sensibles» (Ley 21.719): 15.234.871-1 → 15.2••.•••-1.
export const rutEnmascarado = (value) => {
  const s = String(value ?? '').replace(/[^0-9kK]/g, '');
  if (s.length < 3) return '—';
  const cuerpo = s.slice(0, -1);
  const dv = s.slice(-1).toUpperCase();
  const visibles = 3;
  const chars = [...cuerpo].map((c, i) => (i < visibles ? c : '•'));
  const grupos = [];
  for (let i = chars.length; i > 0; i -= 3) grupos.unshift(chars.slice(Math.max(0, i - 3), i).join(''));
  return `${grupos.join('.')}-${dv}`;
};

// Fecha y hora con Intl es-CL: 04-12-2026, 10:00.
const DATE_TIME = new Intl.DateTimeFormat('es-CL', { dateStyle: 'short', timeStyle: 'short' });
const DATE_SHORT = new Intl.DateTimeFormat('es-CL', { dateStyle: 'short' });
export const dateTime = (v) => {
  if (!v) return '—';
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? '—' : DATE_TIME.format(d);
};
// Fecha de emisión para documentos impresos (hoy, 04-12-2026).
export const fechaHoy = (d = hoy()) => DATE_SHORT.format(d);

// Tamaño de archivo en KB o MB.
export const fileSize = (bytes) => {
  const n = Number(bytes || 0);
  return n >= 1024 * 1024 ? `${num(n / 1024 / 1024, 1)} MB` : `${num(n / 1024, 1)} KB`;
};

// Días entre hoy y una fecha ISO (negativo si ya pasó).
export function daysFrom(d, today = hoy()) {
  if (!d) return null;
  const [y, m, day] = String(d).slice(0, 10).split('-').map(Number);
  if (!y || !m || !day) return null;
  const target = Date.UTC(y, m - 1, day);
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - base) / 86400000);
}

// Texto relativo corto: "hoy", "en 3 días", "hace 6 días".
export function relativeDays(d, today = hoy()) {
  const diff = daysFrom(d, today);
  if (diff === null) return '';
  if (diff === 0) return 'hoy';
  if (diff === 1) return 'mañana';
  if (diff === -1) return 'ayer';
  return diff > 0 ? `en ${diff} días` : `hace ${Math.abs(diff)} días`;
}

// Semana ISO de una fecha ISO (aaaa-mm-dd).
export function isoWeek(d) {
  const [y, m, day] = String(d || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !day) return null;
  const date = new Date(Date.UTC(y, m - 1, day));
  const dow = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dow);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return { year: date.getUTCFullYear(), week: Math.ceil(((date - yearStart) / 86400000 + 1) / 7) };
}

export const obraPath =(id, module = '') => `/obras/${encodeURIComponent(id)}${module && module !== 'resumen' ? '/' + module : ''}`;

export function formatRut(value) {
  const clean = String(value || '').replace(/[^0-9kK]/g, '').toUpperCase().slice(0, 9);
  if (clean.length <= 1) return clean;
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formattedBody}-${dv}`;
}

export function isValidRut(value) {
  const clean = String(value || '').replace(/[^0-9kK]/g, '').toUpperCase();
  if (!clean) return true; // vacío es válido cuando el campo es opcional
  if (clean.length < 7 || clean.length > 9) return false;
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  if (!/^\d+$/.test(body)) return false;
  let sum = 0;
  let factor = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += Number(body[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const mod = 11 - (sum % 11);
  const expectedDv = mod === 11 ? '0' : mod === 10 ? 'K' : String(mod);
  return dv === expectedDv;
}

