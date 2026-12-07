// Fecha de corte única para los cálculos de atraso, vencimiento y "meses cerrados".

/** Fecha y hora de hoy (Date nuevo en cada llamada). */
export function hoy() {
  return new Date();
}

/** Hoy en formato AAAA-MM-DD, en hora local. */
export function hoyIso(d = hoy()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Composable: la misma fecha de corte para la vista que la pide. */
export function useHoy() {
  const d = hoy();
  return { hoy: d, hoyIso: hoyIso(d) };
}
