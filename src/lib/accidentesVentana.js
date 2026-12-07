// Accidentes y días perdidos de una obra en una ventana de semanas. La comparten Dirección y el resumen de obra.
// Sin licencia médica los días quedan "por determinar", nunca 0.

export const SEMANAS_VENTANA = 4;

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Fecha de inicio (AAAA-MM-DD, inclusive) de la ventana de `semanas` hasta `hasta`. */
export function inicioVentana(hasta, semanas = SEMANAS_VENTANA) {
  const [y, m, d] = String(hasta).slice(0, 10).split('-').map(Number);
  return iso(new Date(y, m - 1, d - semanas * 7));
}

/**
 * @param {Array} lista eventos con fecha, obra_id y dias_perdidos (null sin licencia)
 * @param {{ hasta: string, semanas?: number, obraId?: string|number }} opts
 * @returns {{ count, dias, sinDias, desde, hasta }}
 */
export function resumenAccidentes(lista, { hasta, semanas = SEMANAS_VENTANA, obraId } = {}) {
  const fin = String(hasta || '').slice(0, 10);
  const desde = inicioVentana(fin, semanas);
  const eventos = (Array.isArray(lista) ? lista : []).filter(a => {
    const f = String(a.fecha || '').slice(0, 10);
    if (!f || f < desde || f > fin) return false;
    return obraId == null || String(a.obra_id) === String(obraId);
  });
  return {
    count: eventos.length,
    dias: eventos.reduce((s, a) => s + Number(a.dias_perdidos || 0), 0),
    sinDias: eventos.filter(a => a.dias_perdidos == null).length,
    desde,
    hasta: fin,
  };
}

/** Texto de los días perdidos: "Por determinar" si algún evento no tiene licencia aún. */
export function diasPerdidosTexto(r, fmt = String) {
  if (!r) return '';
  return r.sinDias ? 'Por determinar' : fmt(r.dias);
}

/** Pista bajo "Por determinar": los días ya conocidos y los eventos sin licencia. */
export function diasPerdidosPista(r, fmt = String) {
  if (!r?.sinDias) return '';
  const ev = r.sinDias === 1 ? '1 evento' : `${fmt(r.sinDias)} eventos`;
  return r.dias ? `${fmt(r.dias)} conocidos; ${ev} sin licencia médica aún` : `${ev} sin licencia médica aún`;
}
