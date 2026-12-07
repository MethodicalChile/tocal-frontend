// Secciones del informe semanal y si tienen datos (executive_a3 y adicionales de la obra).
import { formatPp, num, percent, uf } from '@/lib/format';

const has = v => v !== null && v !== undefined && v !== '';

export const SECTION_IDS = ['curvas', 'fotos', 'pdr', 'edp', 'rdi', 'adicionales', 'comentarios'];

export function reportSections(d, { adicionales = null, notas = {} } = {}) {
  const a3 = d?.executive_a3 || {};
  const report = d?.report || {};
  const photos = (d?.batch?.all || []).filter(r => r.included).sort((a, b) => (a.order || 0) - (b.order || 0));
  const ad = Array.isArray(adicionales) ? adicionales : null;
  const sumUf = k => (ad || []).reduce((t, r) => t + (Number(r[k]) || 0), 0);
  const nota = id => String(notas?.[id] || '').trim();
  // "Posibles problemas" puede venir en el informe o solo en el campo del formulario.
  const campo = name => (d?.schema?.fields || []).find(f => f.name === name)?.value;
  const problemas = String(report.posibles_problemas || campo('posibles_problemas') || '').trim();
  const list = [
    {
      id: 'curvas',
      title: 'Avance de obra',
      ok: has(a3.curve_state?.real),
      text: report.nota_avance || '',
      items: [
        { label: 'Programado', value: has(a3.curve_state?.planned) ? percent(a3.curve_state.planned, 1) : null, mono: true },
        { label: 'Real', value: has(a3.curve_state?.real) ? percent(a3.curve_state.real, 1) : null, mono: true },
        { label: 'Desviación', value: has(a3.curve_state?.diff) ? formatPp(a3.curve_state.diff, 1) : null, mono: true },
      ],
    },
    {
      id: 'fotos',
      title: 'Fotografías',
      ok: photos.length > 0,
      photos,
      items: [{ label: 'Incluidas', value: num(photos.length), mono: true }],
    },
    {
      id: 'pdr',
      title: 'Prevención (PDR)',
      ok: has(a3.pdr_pct),
      items: [
        { label: 'Cumplimiento checklist', value: has(a3.pdr_pct) ? percent(a3.pdr_pct, 1) : null, mono: true },
        { label: 'Dotación', value: has(a3.total_people) ? num(a3.total_people) : null, mono: true },
        { label: 'Accidentes del período', value: has(a3.last_staff?.accidentes_periodo) ? num(a3.last_staff.accidentes_periodo) : null, mono: true },
        { label: 'Días perdidos acumulados', value: has(a3.last_staff?.dias_perdidos_acum) ? num(a3.last_staff.dias_perdidos_acum) : null, mono: true },
      ],
    },
    {
      id: 'edp',
      title: 'Estados de pago',
      ok: has(a3.payments?.cursado),
      items: [
        { label: 'Cursado', value: has(a3.payments?.cursado) ? uf(a3.payments.cursado) : null, mono: true },
        { label: 'Avance financiero', value: has(a3.payments?.pct) ? percent(a3.payments.pct, 1) : null, mono: true },
      ],
    },
    {
      id: 'rdi',
      title: 'RDI',
      ok: has(a3.rdi?.total),
      items: [
        { label: 'Pendientes', value: has(a3.rdi?.pendientes) ? num(a3.rdi.pendientes) : null, mono: true },
        { label: 'Enviadas', value: has(a3.rdi?.total) ? num(a3.rdi.total) : null, mono: true },
      ],
    },
    {
      id: 'adicionales',
      title: 'Adicionales',
      ok: Boolean(ad?.length),
      rows: ad || [],
      items: [
        { label: 'Presentados', value: ad ? num(ad.length) : null, mono: true },
        { label: 'Monto presentado', value: ad ? uf(sumUf('monto_uf')) : null, mono: true },
        { label: 'Monto aprobado', value: ad ? uf(sumUf('monto_aprobado_uf')) : null, mono: true },
      ],
    },
    {
      id: 'comentarios',
      title: 'Comentarios y posibles problemas',
      ok: Boolean(problemas || nota('comentarios')),
      text: problemas,
      items: [],
    },
  ];
  return list.map((s, i) => ({ ...s, n: i + 1, nota: nota(s.id), ok: s.ok || Boolean(nota(s.id)) }));
}
