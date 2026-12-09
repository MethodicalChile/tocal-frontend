// Textos de Dirección armados solo con /api/direccion. Nada se promedia entre obras.
import { num, plural } from '@/lib/format';

export const SEMAFORO = {
  rojo: { label: 'Rojo', tone: 'bad', orden: 0 },
  ambar: { label: 'Ámbar', tone: 'warn', orden: 1 },
  verde: { label: 'Verde', tone: 'ok', orden: 2 },
};

export const nivelDe = obra => SEMAFORO[obra?.semaforo?.nivel] || SEMAFORO.verde;

// Orden: activas primero, luego rojo › ámbar › verde. Se reordena en el cliente.
export function ordenarObras(obras = []) {
  return obras
    .map((o, i) => ({ o, i }))
    .sort((a, b) => (Number(b.o.activa) - Number(a.o.activa))
      || (nivelDe(a.o).orden - nivelDe(b.o).orden)
      || (a.i - b.i))
    .map(x => x.o);
}

/** Motivo del semáforo: coma decimal y singular o plural según la cifra. */
export function motivoTexto(texto) {
  return String(texto || '')
    .replace(/(\d)\.(\d)/g, '$1,$2')
    .replace(/\b(\d+)\s+(\p{L}+?)\(s\)/gu, (_, n, palabra) => plural(Number(n), palabra, `${palabra}s`));
}

// Frase de estado con los totales: cuántas obras en cada nivel y qué está pendiente.
export function fraseEstado(d) {
  if (!d) return '';
  const t = d.totales || {};
  const partes = [];
  const activas = t.obras_activas ?? 0;
  const niveles = [];
  if (t.obras_rojo) niveles.push(`${num(t.obras_rojo)} en rojo`);
  if (t.obras_ambar) niveles.push(`${num(t.obras_ambar)} en ámbar`);
  const enOrden = activas - (t.obras_rojo || 0) - (t.obras_ambar || 0);
  if (enOrden > 0 && niveles.length) niveles.push(`${num(enOrden)} en verde`);
  partes.push(`${plural(activas, 'obra activa', 'obras activas')}${niveles.length ? `: ${unir(niveles)}` : ', todas en verde'}.`);

  if (t.obras_atrasadas) partes.push(`${plural(t.obras_atrasadas, 'obra va', 'obras van')} bajo lo programado.`);
  partes.push(t.rdi_sin_responder ? `${num(t.rdi_sin_responder)} RDI sin responder.` : 'Sin RDI pendientes.');

  const alertas = (d.obras || []).filter(o => o.prevencion?.alerta).length;
  if (alertas) partes.push(`${plural(alertas, 'obra', 'obras')} con alerta de incidentes.`);
  if (t.adicionales_rechazados) partes.push(`${plural(t.adicionales_rechazados, 'adicional rechazado', 'adicionales rechazados')}.`);
  if (t.informes_borrador) partes.push(`${plural(t.informes_borrador, 'informe por aprobar', 'informes por aprobar')}.`);
  return partes.join(' ');
}

function unir(list) {
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} y ${list.at(-1)}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** "4 de diciembre de 2026" */
export function fechaLarga(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return '—';
  return `${Number(m[3])} de ${MESES[Number(m[2]) - 1]} de ${m[1]}`;
}

/** "28 feb 2027" */
export function fechaCorta(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  if (!m) return '—';
  return `${Number(m[3])} ${MESES_CORTOS[Number(m[2]) - 1]} ${m[1]}`;
}

/** "UF 6.485" (sin decimales: lectura de directorio). */
export const ufEntero = n => (n == null || Number.isNaN(Number(n)) ? '—' : `UF ${num(Math.round(Number(n)))}`);

// Un rechazo porque el ítem "debía estar en la oferta" es un error de estudio.
export const esErrorDeEstudio = motivo => /deb[ií]a\s+estar\s+(incluid[oa]\s+)?en\s+la\s+oferta/i.test(String(motivo || ''));

export const ESTADO_ADICIONAL = {
  presentado: { label: 'En revisión', tone: 'neutral' },
  aprobado: { label: 'Aprobado', tone: 'ok' },
  aprobado_otro_monto: { label: 'Aprobado por otro monto', tone: 'warn' },
  rechazado: { label: 'Rechazado', tone: 'bad' },
};
