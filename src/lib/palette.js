// Paleta de datos: aquí se decide qué token toca (--obra-*, --d-*, estados); los valores viven en tokens.css.
import { state } from './state.js';

// Estados: solo en puntos, barras, iconos y texto.
export const STATUS_COLORS = {
  bad: 'var(--bad)',
  high: 'var(--sev-high)',
  warn: 'var(--warn)',
  ok: 'var(--ok)',
  neutral: 'var(--neutral-dot)',
};

// Dominio → clase .dom-* (tokens.css) y nombre visible.
export const DOMAINS = {
  avance: { label: 'Avance', className: 'dom-avance', token: '--d-avance' },
  prevencion: { label: 'Prevención', className: 'dom-prevencion', token: '--d-prevencion' },
  finanzas: { label: 'Finanzas', className: 'dom-finanzas', token: '--d-finanzas' },
  personas: { label: 'Personas', className: 'dom-personas', token: '--d-personas' },
  calidad: { label: 'Calidad', className: 'dom-calidad', token: '--d-calidad' },
  gerencia: { label: 'Gerencia', className: 'dom-gerencia', token: '--d-gerencia' },
  marca: { label: 'Tocal', className: 'dom-marca', token: '--naranjo' },
};

// Módulo o sección → dominio. Lo que no aparece aquí (accesos, ajustes, empresa) es neutro.
const MODULE_DOMAIN = {
  panel: 'marca',
  ia: 'marca',
  resumen: 'avance',
  avance: 'avance',
  actividad: 'avance',
  informes: 'avance',
  fotos: 'avance',
  pdr: 'prevencion',
  ds44: 'prevencion',
  visitas: 'prevencion',
  dossier: 'prevencion',
  terreno: 'prevencion',
  accidentes: 'prevencion',
  fiscalizaciones: 'prevencion',
  tablero: 'prevencion',
  edp: 'finanzas',
  registros: 'finanzas',
  'ventas-resumen': 'finanzas',
  'ventas-libro': 'finanzas',
  ventas: 'finanzas',
  trabajadores: 'personas',
  contratos: 'personas',
  rdi: 'calidad',
  adicionales: 'calidad',
  minutas: 'gerencia',
  compromisos: 'gerencia',
};

export function domainOf(key) {
  return MODULE_DOMAIN[String(key || '').replace(/^(obra|registro)-/, '')] || '';
}

export function domainClass(key) {
  const d = DOMAINS[key] ? key : domainOf(key);
  return d ? DOMAINS[d].className : '';
}

// FNV-1a de 32 bits: estable entre sesiones y navegadores.
export function hashString(value) {
  let h = 0x811c9dc5;
  const s = String(value ?? '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // Mezcla final (fmix32 de MurmurHash3): sin ella, ids parecidos caen en el mismo color.
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export const OBRA_COLORS = 6;

/** Índice 1..6 de la paleta de obras: las obras de la sesión en su orden; las demás, por hash. */
export function obraColorIndex(id) {
  const key = String(id ?? '');
  const pos = (state?.obras || []).findIndex(o => String(o.id) === key);
  if (pos >= 0) return (pos % OBRA_COLORS) + 1;
  return (hashString(key) % OBRA_COLORS) + 1;
}

/** Color CSS de la obra (var(--obra-n)), para :style. */
export function obraColor(id) {
  return `var(--obra-${obraColorIndex(id)})`;
}

/** Variables para un bloque de obra: --dom y --dom-ink con su color. */
export function obraVars(id) {
  const c = obraColor(id);
  return { '--dom': c, '--dom-ink': 'var(--fg)' };
}

// Cargo → color fijo (--cargo-*). Prevención va primero: "Jefe de prevención" es prevención, no jefatura.
const CARGO_COLOR = [
  [/prevenci|experto/i, 3],
  [/administra|gerent|director/i, 1],
  [/jefe|residente|supervisor|capataz/i, 2],
  [/maestro/i, 4],
  [/operador|chofer|conductor/i, 5],
  [/jornal|ayudante|peón|peon/i, 6],
];

/** Color de una persona según su cargo; sin cargo conocido, estable por nombre. */
export function personColor(cargo, fallback = '') {
  const hit = CARGO_COLOR.find(([rx]) => rx.test(String(cargo || '')));
  if (hit) return `var(--cargo-${hit[1]})`;
  if (!cargo && fallback) return `var(--cargo-${(hashString(fallback) % 7) + 1})`;
  return 'var(--cargo-7)';
}

/** Iniciales de un nombre: "Camila Fuentes Vergara" → "CF". */
export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '·';
  const first = parts[0][0] || '';
  const second = parts.length > 1 ? parts[1][0] : parts[0][1] || '';
  return (first + second).toUpperCase();
}
