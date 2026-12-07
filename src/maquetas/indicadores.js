// Indicadores de prevención desde los datos de ejemplo, compartidos por tablero, modo reunión y tasas.
import { db, diasHasta, hoyIso } from './store';
import { OBRAS } from './data/obras';
import { META_CHECKLIST } from '@/lib/metas';

export const UMBRALES = {
  checklist: META_CHECKLIST, // % mínimo, la misma meta del panel y del resumen de obra
  ds44: 80, // % mínimo de ítems aplicables validados
  confiabilidad: 85, // % mínimo de evaluaciones enviadas a tiempo
  accidentabilidad: 0.3, // % máximo mensual (meta de ejemplo; ≈ 3,6 % anual, bajo el promedio de la construcción)
  medidasVencidas: 0, // máximo
};

/** Mes anterior al de hoy, en formato AAAA-MM (el último mes cerrado). */
export function mesAnterior() {
  const [y, m] = hoyIso().split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const mesLabel = mes => {
  const [y, m] = mes.split('-').map(Number);
  const s = `${MESES[m - 1]} ${y}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function ds44Validado(obraId) {
  const items = db.expedientes[obraId] || [];
  const aplicables = items.filter(i => i.estado !== 'no_aplica');
  if (!aplicables.length) return null;
  return (aplicables.filter(i => i.estado === 'validado').length / aplicables.length) * 100;
}

export function medidasVencidas(obraId) {
  const pendientesVencidas = m => m.estado !== 'cumplida' && diasHasta(m.plazo) < 0;
  const deAccidentes = db.accidentes.filter(e => e.obraId === obraId).flatMap(e => e.pasos.medidas).filter(pendientesVencidas);
  const deFiscalizaciones = db.fiscalizaciones.filter(f => f.obraId === obraId).flatMap(f => f.medidas).filter(pendientesVencidas);
  return deAccidentes.length + deFiscalizaciones.length;
}

/** Tasas de un mes por obra. Cuentan solo los accidentes del trabajo con tiempo perdido (CTP). */
export function tasasMes(mes) {
  return OBRAS.map(o => {
    const dot = o.dotacion[mes] || { trabajadores: 0, hh: 0 };
    const eventos = db.accidentes.filter(e => e.obraId === o.id && e.fechaHora.startsWith(mes));
    const ctp = eventos.filter(e => e.tipo === 'ctp');
    const dias = ctp.reduce((s, e) => s + (Number(e.diasPerdidos) || 0), 0);
    return {
      obraId: o.id,
      trabajadores: dot.trabajadores,
      hh: dot.hh,
      eventos: eventos.length,
      ctp: ctp.length,
      dias,
      frecuencia: dot.hh ? (ctp.length * 1e6) / dot.hh : null,
      gravedad: dot.hh ? (dias * 1e6) / dot.hh : null,
      accidentabilidad: dot.trabajadores ? (ctp.length / dot.trabajadores) * 100 : null,
    };
  });
}

export function totalTasas(filas) {
  const t = filas.reduce((s, f) => ({
    trabajadores: s.trabajadores + f.trabajadores,
    hh: s.hh + f.hh,
    eventos: s.eventos + f.eventos,
    ctp: s.ctp + f.ctp,
    dias: s.dias + f.dias,
  }), { trabajadores: 0, hh: 0, eventos: 0, ctp: 0, dias: 0 });
  return {
    ...t,
    frecuencia: t.hh ? (t.ctp * 1e6) / t.hh : null,
    gravedad: t.hh ? (t.dias * 1e6) / t.hh : null,
    accidentabilidad: t.trabajadores ? (t.ctp / t.trabajadores) * 100 : null,
  };
}

export function indicadoresObra(obraId, mes = mesAnterior()) {
  const o = OBRAS.find(x => x.id === obraId);
  const tasa = tasasMes(mes).find(f => f.obraId === obraId);
  return {
    checklist: o?.checklist ?? null,
    confiabilidad: o?.confiabilidad ?? null,
    ds44: ds44Validado(obraId),
    accidentabilidad: tasa?.accidentabilidad ?? null,
    eventosMes: tasa?.eventos ?? 0,
    medidasVencidas: medidasVencidas(obraId),
  };
}
