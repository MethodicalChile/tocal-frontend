// Formato de fecha y hora para las maquetas (es-CL, 24 h).
export function fechaHora(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const p = n => String(n).padStart(2, '0');
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "21 h 45 min" a partir de milisegundos (valor absoluto). */
export function duracion(ms) {
  const total = Math.max(0, Math.round(Math.abs(ms) / 60000));
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h ? `${h} h ${m} min` : `${m} min`;
}
