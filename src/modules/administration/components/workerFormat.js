// Formatos y estados compartidos por trabajadores, ficha y documentos.
import { dateTime, fecha } from '@/lib/format';

export const fmtDate = fecha;
export const fmtDateTime = dateTime;

export const DOC_TONES = {
  aprobado: 'ok',
  pendiente: 'warn',
  rechazado: 'bad',
  vencido: 'bad',
  faltante: 'bad',
  no_aplicable: 'muted',
  observado: 'bad',
  por_vencer: 'warn',
};

const DOC_LABELS = {
  aprobado: 'Aprobado',
  pendiente: 'Pendiente',
  rechazado: 'Rechazado',
  vencido: 'Vencido',
  faltante: 'Faltante',
  no_aplicable: 'No aplica',
  por_vencer: 'Por vencer',
};

export function docStatus(d) {
  const key = d.vencido || d.estado_efectivo === 'vencido' ? 'vencido' : d.estado || 'pendiente';
  return { key, label: DOC_LABELS[key] || key };
}

export const complianceLabel = code => DOC_LABELS[code] || code;

// Estado de cumplimiento del trabajador (semáforo de la API) → StatusPill.
export const COMPLIANCE_PILL = {
  verde: ['Al día', 'ok'],
  ok: ['Al día', 'ok'],
  habilitado: ['Habilitado', 'ok'],
  amarillo: ['Por vencer', 'warn'],
  warn: ['Por vencer', 'warn'],
  rojo: ['Con brechas', 'bad'],
  bad: ['Con brechas', 'bad'],
  gris: ['Sin requisitos', 'muted'],
  sin_datos: ['Sin datos', 'muted'],
};

export const daysLabel = dias =>
  dias == null ? '' : dias < 0 ? `vencido hace ${Math.abs(dias)} d` : dias === 0 ? 'vence hoy' : `${dias} d`;
