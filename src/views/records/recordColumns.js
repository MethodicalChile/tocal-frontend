// Columnas de DataTable por módulo de registros. Montos con Intl es-CL; fechas dd-mm-aaaa.
import { h } from 'vue';
import { clp, display, fecha, num, uf } from '@/lib/format';
import StatusPill from '@/components/app/StatusPill.vue';
import { rdiFueraDePlazo } from '@/lib/rdi';

const TONES = {
  pagado: 'ok', aprobado: 'ok', respondida: 'ok', cerrado: 'ok',
  facturado: 'neutral',
  en_revision: 'warn', en_aprobacion: 'warn', visado_ito: 'warn', presentado: 'warn', pendiente: 'warn', incompleta: 'warn',
  rechazado: 'bad', vencido: 'bad', vencida: 'bad',
};
// Etiquetas de los enums, iguales a las del formulario (con tildes).
const LABELS = {
  en_revision: 'En revisión',
  en_aprobacion: 'Presentado al ITO',
  visado_ito: 'Visado por el ITO',
  facturado: 'Facturado',
  pagado: 'Pagado',
  presentado: 'Presentado',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  pendiente: 'Pendiente',
  respondida: 'Respondida',
  incompleta: 'Incompleta',
  cerrado: 'Cerrado',
  vencido: 'Vencido',
  vencida: 'Vencida',
  aumento_obra: 'Aumento de obra',
  disminucion_obra: 'Disminución de obra',
  obra_extraordinaria: 'Obra extraordinaria',
};
const label = v => {
  if (LABELS[v]) return LABELS[v];
  const s = display(v);
  return s === '—' ? s : s.charAt(0).toUpperCase() + s.slice(1);
};

// Una RDI sin responder con plazo vencido se muestra "Vencida"; el estado guardado no cambia.
const estadoDe = r => (r && 'fecha_tope_respuesta' in r && rdiFueraDePlazo(r) ? 'vencida' : r?.estado);
const estadoCol = {
  id: 'estado',
  accessorFn: r => label(estadoDe(r)),
  header: 'Estado',
  cell: ({ row }) => h(StatusPill, { tone: TONES[estadoDe(row.original)] || 'neutral', label: label(estadoDe(row.original)) }),
};
const dateCol = (key, header) => ({
  accessorKey: key,
  header,
  meta: { mono: true, csv: r => fecha(r[key]) },
  sortFn: 'basic',
  cell: ({ row }) => fecha(row.original[key]),
});
const ufCol = (key, header) => ({ accessorKey: key, header, meta: { align: 'right' }, cell: ({ row }) => uf(row.original[key]) });
const numCol = (key, header) => ({ accessorKey: key, header, meta: { align: 'right' }, enableHiding: false, cell: ({ row }) => row.original[key] ?? '—' });
const textCol = (key, header, cls = '') => ({
  accessorKey: key,
  header,
  cell: ({ row }) => h('span', { class: `block max-w-md truncate ${cls}`, title: row.original[key] || '' }, row.original[key] || '—'),
});

export function recordColumns(module, data) {
  if (module === 'edp') {
    const ufClp = Number(data?.payments?.uf_valor_clp) || null;
    return [
      numCol('numero', 'N.º'),
      textCol('periodo', 'Período'),
      dateCol('fecha', 'Fecha'),
      { accessorKey: 'numero_factura', header: 'Factura', meta: { mono: true }, cell: ({ row }) => row.original.numero_factura || '—' },
      estadoCol,
      ufCol('monto_uf', 'Monto UF'),
      {
        id: 'monto_clp',
        accessorFn: r => (ufClp && r.monto_uf != null ? Math.round(Number(r.monto_uf) * ufClp) : null),
        header: 'Monto CLP',
        meta: { align: 'right' },
        cell: ({ getValue }) => clp(getValue()),
      },
    ];
  }
  if (module === 'adicionales') {
    return [
      numCol('numero', 'N.º'),
      textCol('descripcion', 'Descripción', 'text-fg'),
      { accessorKey: 'clasificacion', header: 'Clasificación', cell: ({ row }) => label(row.original.clasificacion) },
      dateCol('fecha_presentacion', 'Presentación'),
      estadoCol,
      { accessorKey: 'numero_oc', header: 'OC', meta: { mono: true }, cell: ({ row }) => row.original.numero_oc || '—' },
      ufCol('monto_uf', 'Monto UF'),
      ufCol('monto_aprobado_uf', 'Aprobado UF'),
    ];
  }
  if (module === 'rdi') {
    return [
      numCol('numero', 'N.º'),
      textCol('materia', 'Materia', 'text-fg'),
      { accessorKey: 'especialidad', header: 'Especialidad', cell: ({ row }) => row.original.especialidad || '—' },
      { accessorKey: 'responsable', header: 'Responsable', cell: ({ row }) => row.original.responsable || '—' },
      dateCol('fecha_envio', 'Enviada'),
      {
        ...dateCol('fecha_tope_respuesta', 'Plazo'),
        cell: ({ row }) => h('span', { class: rdiFueraDePlazo(row.original) ? 'text-bad' : '' }, fecha(row.original.fecha_tope_respuesta)),
      },
      {
        accessorKey: 'days_open',
        header: 'Días',
        meta: { align: 'right' },
        cell: ({ row }) => row.original.days_open ?? '—',
      },
      estadoCol,
    ];
  }
  // Genérica: columnas a partir de las claves del primer registro.
  const sample = data?.results?.[0] || {};
  return Object.keys(sample)
    .filter(k => k !== 'id' && typeof sample[k] !== 'object')
    .slice(0, 8)
    .map(k => {
      if (k === 'estado') return estadoCol;
      if (k.includes('fecha')) return dateCol(k, label(k));
      if (/_uf$/.test(k)) return ufCol(k, label(k));
      if (/_clp$/.test(k)) return { accessorKey: k, header: label(k), meta: { align: 'right' }, cell: ({ row }) => clp(row.original[k]) };
      if (typeof sample[k] === 'number') return { accessorKey: k, header: label(k), meta: { align: 'right' }, cell: ({ row }) => num(row.original[k], 2) };
      return { accessorKey: k, header: label(k), cell: ({ row }) => display(row.original[k], k) };
    });
}

// Filtros de la toolbar a partir de los valores presentes.
export function recordFilters(module, rows) {
  const opts = values => [...new Set(values.filter(Boolean))].sort().map(v => ({ label: v, value: v }));
  const filters = [];
  const estados = opts(rows.map(r => label(estadoDe(r))).filter(v => v !== '—'));
  if (estados.length > 1) filters.push({ id: 'estado', label: 'Estado', options: estados });
  if (module === 'rdi') {
    const esp = opts(rows.map(r => r.especialidad));
    if (esp.length > 1) filters.push({ id: 'especialidad', label: 'Especialidad', options: esp });
  }
  return filters;
}
