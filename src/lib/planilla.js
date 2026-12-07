// Lector de la planilla de ventas (.xlsx u .csv) y validación por fila, sin dependencias.
// Columnas de la hoja BD: RUT, razón social, rubro, obra, tipo, número, fecha, afecto, IVA, total y UF.

const td = new TextDecoder('utf-8');

// ---------------------------------------------------------------- ZIP mínimo

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function unzip(buffer) {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  // Fin del directorio central: firma 0x06054b50, buscada desde el final.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('El archivo no es un .xlsx válido.');
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const files = new Map();
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const offset = view.getUint32(p + 42, true);
    const name = td.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    files.set(name, { method, size, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return {
    has: name => files.has(name),
    async text(name) {
      const f = files.get(name);
      if (!f) return null;
      const start = f.offset + 30 + view.getUint16(f.offset + 26, true) + view.getUint16(f.offset + 28, true);
      const raw = bytes.subarray(start, start + f.size);
      return td.decode(f.method === 0 ? raw : await inflateRaw(raw));
    },
  };
}

const xmlText = s => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

function colIndex(ref) {
  const letters = String(ref).match(/^[A-Z]+/)?.[0] || 'A';
  return [...letters].reduce((n, c) => n * 26 + (c.charCodeAt(0) - 64), 0) - 1;
}

async function readXlsx(buffer) {
  const zip = await unzip(buffer);
  const shared = [];
  const sst = await zip.text('xl/sharedStrings.xml');
  if (sst) {
    for (const si of sst.match(/<si>[\s\S]*?<\/si>/g) || []) {
      shared.push(xmlText((si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join('')));
    }
  }
  // Hoja "BD" si existe; si no, la primera.
  let target = 'xl/worksheets/sheet1.xml';
  const wb = await zip.text('xl/workbook.xml');
  const rels = await zip.text('xl/_rels/workbook.xml.rels');
  let hoja = 'Hoja 1';
  if (wb && rels) {
    const sheets = [...wb.matchAll(/<sheet\b[^>]*name="([^"]*)"[^>]*r:id="([^"]*)"/g)].map(m => ({ name: xmlText(m[1]), rid: m[2] }));
    const chosen = sheets.find(s => s.name.trim().toUpperCase() === 'BD') || sheets[0];
    if (chosen) {
      hoja = chosen.name;
      const rel = rels.match(new RegExp(`<Relationship\\b[^>]*Id="${chosen.rid}"[^>]*Target="([^"]*)"`))
        || rels.match(new RegExp(`<Relationship\\b[^>]*Target="([^"]*)"[^>]*Id="${chosen.rid}"`));
      if (rel) target = rel[1].startsWith('/') ? rel[1].slice(1) : `xl/${rel[1].replace(/^\.\//, '')}`;
    }
  }
  const sheet = await zip.text(target);
  if (!sheet) throw new Error('La planilla no tiene hojas legibles.');
  const rows = [];
  for (const m of sheet.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const r = Number(m[1].match(/\br="(\d+)"/)?.[1]) || rows.length + 1;
    const values = [];
    for (const c of m[2].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = c[1];
      const ref = attrs.match(/\br="([A-Z]+\d+)"/)?.[1];
      const type = attrs.match(/\bt="([^"]*)"/)?.[1] || '';
      const inner = c[2] || '';
      let v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? '';
      if (type === 's') v = shared[Number(v)] ?? '';
      else if (type === 'inlineStr') v = (inner.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1]) ?? '';
      values[ref ? colIndex(ref) : values.length] = xmlText(String(v));
    }
    rows.push({ fila: r, valores: Array.from(values, x => x ?? '') });
  }
  return { hoja, rows };
}

// ---------------------------------------------------------------- CSV

function readCsv(text) {
  const clean = text.replace(/^﻿/, '');
  const first = clean.split(/\r?\n/)[0] || '';
  const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (quoted) {
      if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return { hoja: 'CSV', rows: rows.map((valores, i) => ({ fila: i + 1, valores })) };
}

/** Lee un File/Blob o { name, buffer }. Devuelve las filas no vacías desde la 2: [{ fila, valores }]. */
export async function leerPlanilla(file) {
  const name = String(file?.name || '');
  const buffer = file?.buffer instanceof ArrayBuffer ? file.buffer : await file.arrayBuffer();
  const parsed = /\.csv$/i.test(name) ? readCsv(td.decode(buffer)) : await readXlsx(buffer);
  return {
    hoja: parsed.hoja,
    encabezado: (parsed.rows.find(r => r.fila === 1)?.valores || []).map(v => String(v ?? '')),
    filas: parsed.rows.filter(r => r.fila >= 2 && r.valores.some(v => String(v).trim() !== '')),
  };
}

// Encabezados de la hoja BD, en orden. Se comparan sin espacios, sin tildes y en mayúsculas.
export const COLUMNAS_BD = ['RUT CLIENTE', 'RAZON SOCIAL', 'TIPO OBRA', 'OBRA', 'TIPO DOCUMENTO', 'Nº DOCUMENTO', 'FECHA', 'AFECTO', 'IVA', 'TOTAL', 'UF DIA', 'AFECTO UF', 'IVA UF', 'TOTAL UF'];
const ALIAS_BD = [
  ['RUT', 'RUT CLIENTE'], ['RUBRO', 'TIPO OBRA'], ['TIPO DOC', 'TIPO DOCUMENTO'], ['NUMERO', 'Nº DOCUMENTO'], ['N DOCUMENTO', 'Nº DOCUMENTO'],
  ['NO DOCUMENTO', 'Nº DOCUMENTO'], ['N° DOCUMENTO', 'Nº DOCUMENTO'], ['UF DEL DIA', 'UF DIA'],
];
const headerKey = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();

/** Compara la fila 1 con la hoja BD: { formato: 'bd' | 'compatible' | 'distinto', diferencias }. Solo avisa. */
export function revisarEncabezado(encabezado = []) {
  const alias = new Map(ALIAS_BD.map(([a, b]) => [headerKey(a), headerKey(b)]));
  const diferencias = [];
  let exactas = 0;
  COLUMNAS_BD.slice(0, 11).forEach((esperada, i) => {
    const raw = encabezado[i];
    const got = headerKey(raw);
    const want = headerKey(esperada);
    if (got === want) exactas++;
    else if (alias.get(got) !== want) diferencias.push(`Columna ${i + 1}: se esperaba "${esperada}" y viene "${String(raw ?? '').trim() || 'vacía'}".`);
  });
  return { formato: diferencias.length ? 'distinto' : exactas === 11 ? 'bd' : 'compatible', diferencias };
}

// ---------------------------------------------------------------- Validación

export function rutValido(value) {
  const clean = String(value || '').replace(/[.\s]/g, '').toUpperCase();
  const m = clean.match(/^(\d{6,8})-?([\dK])$/);
  if (!m) return false;
  let sum = 0;
  let mul = 2;
  for (let i = m[1].length - 1; i >= 0; i--) {
    sum += Number(m[1][i]) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const dv = 11 - (sum % 11);
  return (dv === 11 ? '0' : dv === 10 ? 'K' : String(dv)) === m[2];
}

function formatoRut(value) {
  const clean = String(value || '').replace(/[.\s-]/g, '').toUpperCase();
  const body = clean.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${body}-${clean.slice(-1)}`;
}

const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

const TIPOS = {
  factura: 'factura',
  'factura electronica': 'factura',
  'factura afecta': 'factura',
  nc: 'nota_credito',
  'nota de credito': 'nota_credito',
  'nota credito': 'nota_credito',
  exenta: 'exenta',
  excenta: 'exenta', // así viene escrito en la hoja BD del Excel
  'factura exenta': 'exenta',
  'factura excenta': 'exenta',
};

function numero(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim().replace(/\$|UF/gi, '').replace(/\s/g, '');
  if (!s) return null;
  // 1.234.567 o 1.234,5 (es-CL) y 1234.5 (planilla en inglés).
  const n = /,\d{1,2}$/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : /^-?\d{1,3}(\.\d{3})+$/.test(s) ? Number(s.replace(/\./g, '')) : Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

function fechaIso(v) {
  const iso = fechaIsoRaw(v);
  if (!iso) return null;
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso;
}

function fechaIsoRaw(v) {
  const s = String(v ?? '').trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  // Serie de Excel (días desde 1899-12-30).
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  return null;
}

/** Valida cada fila. `rubros` es [[clave, nombre], …]. Devuelve [{ fila, doc, errores }]. */
export function validarFilas(filas, { rubros = [] } = {}) {
  const rubroKey = new Map();
  rubros.forEach(([key, label]) => { rubroKey.set(norm(key), key); rubroKey.set(norm(label), key); });
  const vistos = new Map();
  return filas.map(({ fila, valores }) => {
    const [rut, razon, rubro, obra, tipo, num, fecha, afecto, iva, total, ufDia] = valores.map(v => (typeof v === 'string' ? v.trim() : v));
    const errores = [];
    if (!rutValido(rut)) errores.push(rut ? `RUT ${rut} no válido.` : 'Falta el RUT.');
    if (!razon) errores.push('Falta la razón social.');
    const rubroK = rubroKey.get(norm(rubro)) || (rubros.length ? null : norm(rubro));
    if (!rubroK) errores.push(rubro ? `Rubro "${rubro}" no existe.` : 'Falta el rubro.');
    const tipoK = TIPOS[norm(tipo)];
    if (!tipoK) errores.push(tipo ? `Tipo "${tipo}" no válido: usa Factura, NC o Exenta.` : 'Falta el tipo de documento.');
    const folio = numero(num);
    if (!Number.isInteger(folio) || folio <= 0) errores.push('El N.º de documento debe ser un entero positivo.');
    const f = fechaIso(fecha);
    if (!f) errores.push(fecha ? `Fecha "${fecha}" no válida.` : 'Falta la fecha.');
    const a = numero(afecto);
    const i = numero(iva) ?? 0;
    const t = numero(total);
    const u = numero(ufDia);
    if (a == null || Number.isNaN(a)) errores.push('Afecto no es un monto.');
    if (Number.isNaN(i)) errores.push('IVA no es un monto.');
    if (t == null || Number.isNaN(t)) errores.push('Total no es un monto.');
    if (!u || Number.isNaN(u) || u <= 0) errores.push('Falta la UF del día.');
    if (Number.isFinite(a) && Number.isFinite(i) && Number.isFinite(t)) {
      if (tipoK === 'nota_credito' && a > 0) errores.push('La nota de crédito debe ir en negativo.');
      if (tipoK === 'exenta' && i !== 0) errores.push('Una factura exenta no lleva IVA.');
      if (tipoK && tipoK !== 'exenta' && Math.abs(Math.round(a * 0.19) - i) > 1) errores.push('El IVA no corresponde al 19 % del afecto.');
      if (Math.abs(a + i - t) > 1) errores.push('El total no es afecto más IVA.');
    }
    if (tipoK && Number.isInteger(folio) && rutValido(rut)) {
      // Factura en papel y electrónica son series distintas del SII: el folio puede repetirse entre ellas.
      const key = `${norm(tipo)}-${folio}-${String(rut).replace(/[.\s-]/g, '').toUpperCase()}`;
      if (vistos.has(key)) errores.push(`Documento repetido en la fila ${vistos.get(key)}.`);
      else vistos.set(key, fila);
    }
    const doc = {
      rut_cliente: rutValido(rut) ? formatoRut(rut) : rut || '',
      razon_social: razon || '',
      rubro: rubroK || '',
      obra: obra || '',
      tipo_documento: tipoK || '',
      numero: Number.isInteger(folio) ? folio : num,
      fecha: f,
      afecto: Number.isFinite(a) ? a : null,
      iva: Number.isFinite(i) ? i : null,
      total: Number.isFinite(t) ? t : null,
      uf_dia: Number.isFinite(u) ? u : null,
      afecto_uf: Number.isFinite(a) && u > 0 ? Math.round((a / u) * 100) / 100 : null,
    };
    return { fila, doc, errores };
  });
}
