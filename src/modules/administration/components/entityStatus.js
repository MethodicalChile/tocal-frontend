// Estados de documentos de empresa, equipos, checklists y habilitación → [etiqueta, tono de StatusPill].
const MAP = {
  al_dia: ['Al día', 'ok'],
  aprobado: ['Aprobado', 'ok'],
  operativo: ['Operativo', 'ok'],
  conforme: ['Conforme', 'ok'],
  habilitado: ['Habilitado', 'ok'],
  cumple: ['Cumple', 'ok'],
  vigente: ['Vigente', 'ok'],
  liberado: ['Liberado', 'ok'],
  pendiente: ['En revisión', 'warn'],
  en_revision: ['En revisión', 'warn'],
  con_observaciones: ['Con observaciones', 'warn'],
  mantencion: ['En mantención', 'warn'],
  parcial: ['Parcial', 'warn'],
  retenido: ['Retenido', 'bad'],
  rechazado: ['Rechazado', 'bad'],
  critico: ['Crítico', 'bad'],
  fuera_servicio: ['Fuera de servicio', 'bad'],
  no_conforme: ['No conforme', 'bad'],
  no_habilitado: ['No habilitado', 'bad'],
  no_cumple: ['No cumple', 'bad'],
  vencido: ['Vencido', 'bad'],
  faltante: ['Faltante', 'bad'],
};

export function entityStatus(value) {
  const key = String(value ?? '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!key) return ['Sin estado', 'muted'];
  return MAP[key] || [key.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase()), 'neutral'];
}
