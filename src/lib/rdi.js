// Reglas de RDI compartidas por la lista y el resumen de obra. "Fuera de plazo": plazo vencido y sin responder.
import { daysFrom } from './format';
import { hoy } from './hoy';

export const rdiAbierta = r => Boolean(r) && r.estado !== 'respondida';

export function rdiFueraDePlazo(r, today = hoy()) {
  if (!rdiAbierta(r)) return false;
  const dias = daysFrom(r.fecha_tope_respuesta, today);
  return dias !== null && dias < 0;
}

export function rdiResumen(list, today = hoy()) {
  if (!Array.isArray(list)) return null;
  const abiertas = list.filter(rdiAbierta);
  return {
    total: list.length,
    abiertas: abiertas.length,
    vencidas: abiertas.filter(r => rdiFueraDePlazo(r, today)).length,
  };
}
