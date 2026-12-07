// Etiquetas y tonos de los estados propios de las maquetas (para StatusPill).

export const MINUTA_ESTADO = {
  borrador: { label: 'Borrador', tone: 'neutral' },
  en_firma: { label: 'En firma', tone: 'warn' },
  firmada: { label: 'Firmada', tone: 'ok' },
};

export const TEMA_ESTADO = {
  nuevo: { label: 'Nuevo', tone: 'neutral' },
  pendiente: { label: 'Pendiente', tone: 'warn' },
  resuelto: { label: 'Resuelto', tone: 'ok' },
  informativo: { label: 'Informativo', tone: 'muted' },
};

export const ASISTENTE_ESTADO = {
  presente: { label: 'Presente', tone: 'ok' },
  ausente: { label: 'Ausente', tone: 'bad' },
  convocado: { label: 'Convocado', tone: 'neutral' },
  difusion: { label: 'Difusión', tone: 'muted' },
};

export const MEDIDA_ESTADO = {
  pendiente: { label: 'Pendiente', tone: 'warn' },
  cumplida: { label: 'Cumplida', tone: 'ok' },
};

export const options = map => Object.entries(map).map(([value, v]) => ({ value, label: v.label }));
