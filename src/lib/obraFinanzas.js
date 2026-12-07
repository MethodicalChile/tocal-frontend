// Reglas del estado de pago compartidas por Panel, Resumen, EDP, Dirección y Ventas.
// Contrato vigente = base + adicionales aprobados; saldo por facturar = vigente − cursado.

const ABIERTOS = new Set(['borrador', 'en_revision', 'en_aprobacion', 'presentado']);
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** Adicionales aprobados (UF) y los que esperan aprobación del mandante. */
export function adicionalesAbiertos(resp) {
  const list = Array.isArray(resp?.results) ? resp.results : [];
  const aprobados = list.reduce((s, r) => s + Number(r.monto_aprobado_uf || 0), 0);
  const porAprobar = list.filter(r => r.estado === 'presentado' || r.estado === 'en_revision');
  return {
    aprobadosUf: aprobados,
    porAprobar: porAprobar.length,
    porAprobarUf: porAprobar.reduce((s, r) => s + Number(r.monto_uf || 0), 0),
    total: list.length,
  };
}

/** Saldo por facturar; null si la obra no informa contrato. */
export function saldoPorFacturar(payments, adicionalesAprobadosUf = 0) {
  if (!payments?.contrato) return null;
  const total = Number(payments.contrato) + Number(adicionalesAprobadosUf || 0);
  const cursado = Number(payments.cursado || 0);
  return { saldo: Math.max(0, total - cursado), total, cursado, pctCursado: total ? (cursado / total) * 100 : 0 };
}

/** Saldo desde el bloque edp de Dirección ({ contrato_uf, cursado_uf }) y los adicionales aprobados. */
export function saldoDeEdp(edp, adicionalesAprobadosUf = 0) {
  if (!edp) return null;
  return saldoPorFacturar({ contrato: edp.contrato_uf, cursado: edp.cursado_uf }, adicionalesAprobadosUf);
}

// Último día del mes siguiente a una fecha ISO (corte mensual del EDP).
function corteSiguiente(iso) {
  const d = iso ? new Date(`${String(iso).slice(0, 10)}T12:00:00`) : new Date();
  const fin = new Date(d.getFullYear(), d.getMonth() + 2, 0, 12);
  const mm = String(fin.getMonth() + 1).padStart(2, '0');
  return { fecha: `${fin.getFullYear()}-${mm}-${String(fin.getDate()).padStart(2, '0')}`, periodo: `${MESES[fin.getMonth()]} ${fin.getFullYear()}` };
}

/** Próximo EDP: el último si sigue abierto; si no, el siguiente, estimado con el avance ejecutado sin cursar. */
export function proximoEdp(edpResp, { realPct = null, adicionalesAprobadosUf = 0 } = {}) {
  const list = Array.isArray(edpResp?.results) ? [...edpResp.results] : [];
  if (!list.length) return null;
  list.sort((a, b) => Number(a.numero || 0) - Number(b.numero || 0));
  const ultimo = list.at(-1);
  if (ABIERTOS.has(String(ultimo.estado))) {
    return {
      numero: ultimo.numero,
      fecha: ultimo.fecha,
      periodo: String(ultimo.periodo || '').toLowerCase(),
      montoUf: Number(ultimo.monto_uf || 0),
      estimado: false,
      estado: ultimo.estado,
    };
  }
  const p = edpResp.payments || {};
  const corte = corteSiguiente(ultimo.fecha);
  let monto = null;
  if (realPct != null && p.contrato) {
    const total = Number(p.contrato) + Number(adicionalesAprobadosUf || 0);
    monto = Math.max(0, Math.round((total * Number(realPct)) / 100 - Number(p.cursado || 0)));
  }
  return { numero: Number(ultimo.numero || 0) + 1, fecha: corte.fecha, periodo: corte.periodo, montoUf: monto, estimado: true, estado: 'por_presentar' };
}
