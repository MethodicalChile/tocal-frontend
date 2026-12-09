// Estado local de los flujos que la API aún no cubre. Vive en memoria; lo que tiene endpoint se guarda por la API.
import { computed, reactive } from 'vue';
import { toast } from 'vue-sonner';
import { db, hoyIso, diasHasta, obraNombre, usuarioActual, nuevoId, ultimaMinuta, cambiarEstadoCompromiso, cumplirMedida, tipoDenuncia } from './store';
import { addDays } from './data/ds44';
import { MAQUETAS } from './flag';

const ahora = () => new Date().toISOString();

// ---------------------------------------------------------------- Eventos (campana)

const SEED_EVENTOS = [
  { id: 'e-1', fecha: '2026-12-04T08:24:00-03:00', titulo: 'Accidente grave registrado en EDS Aramco Angol', detalle: 'EV-2026-014 · DIAT pendiente', to: '/prevencion/accidentes/ev-2026-014', dominio: 'prevencion', leido: false },
  { id: 'e-2', fecha: '2026-12-03T17:10:00-03:00', titulo: 'RDI N.º 14 sigue sin respuesta del mandante', detalle: 'EDS Aramco Angol · fuera de plazo', to: '/obras/aramco-angol/rdi', dominio: 'calidad', leido: false },
  { id: 'e-3', fecha: '2026-12-02T12:00:00-03:00', titulo: 'Minuta N.º 47 quedó en firma', detalle: 'Faltan las firmas de los asistentes', to: '/gerencia/minutas/m-47', dominio: 'gerencia', leido: true },
  { id: 'e-4', fecha: '2026-11-27T18:30:00-03:00', titulo: 'Informe semanal N.º 26 en borrador', detalle: 'EDS Aramco Angol · 1 de 3 etapas visadas', to: '/obras/aramco-angol/informes/41', dominio: 'avance', leido: true },
];

export const flujos = reactive({
  eventos: SEED_EVENTOS.map(e => ({ ...e })),
  pospuestos: {}, // id de pendiente → fecha nueva
  hechos: [], // ids de pendientes completados desde la bandeja (sin estado propio)
  edp: {}, // `${obra}:${id}` → { partidas, retencionPct, anticipoPct, ufValor, estado, historial }
  seguimiento: {}, // `${obra}:${modulo}:${id}` → { asignado, estado, eventos }
  hallazgos: {}, // obra → [hallazgo]
  evidencias: {}, // `${obra}:${semana}:${itemId}` → [{ id, nombre, url, autor, fecha }]
  diat: {}, // evento → { folio, generada }
  notasInforme: {}, // informe → { seccion: texto }
  ingresos: {}, // id del trabajador → { nombre, obraId, obra, cargo, fecha, documentos: [{ tipo, vence }] }
  archivados: [], // claves archivadas desde el menú "⋯"
});

export function registrarEvento(titulo, { detalle = '', to = '', dominio = 'marca' } = {}) {
  flujos.eventos.unshift({ id: nuevoId('ev'), fecha: ahora(), titulo, detalle, to, dominio, leido: false });
}

export const eventosNoLeidos = computed(() => flujos.eventos.filter(e => !e.leido).length);

export function marcarEventosLeidos() {
  flujos.eventos.forEach(e => { e.leido = true; });
}

/** Toast de confirmación con opción de deshacer. */
export function confirmado(mensaje, { descripcion = '', deshacer = null } = {}) {
  toast.success(mensaje, {
    description: descripcion || undefined,
    action: deshacer ? { label: 'Deshacer', onClick: () => { deshacer(); toast('Cambio deshecho'); } } : undefined,
  });
}

// ---------------------------------------------------------------- Archivar (menú "⋯")

export const estaArchivado = key => flujos.archivados.includes(key);

export function archivar(key, etiqueta) {
  if (!flujos.archivados.includes(key)) flujos.archivados.push(key);
  registrarEvento(`${etiqueta} archivado`, { dominio: 'marca' });
  confirmado(`${etiqueta} archivado`, { deshacer: () => desarchivar(key) });
}

export function desarchivar(key) {
  const i = flujos.archivados.indexOf(key);
  if (i >= 0) flujos.archivados.splice(i, 1);
}

/** Descarga un objeto como JSON (exportar desde el menú "⋯"). */
export function descargarJson(nombre, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nombre}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast.success('Archivo exportado', { description: `${nombre}.json` });
}

// ---------------------------------------------------------------- EDP: partidas y aprobación

// Estado de pago: la constructora lo presenta, el ITO lo visa (o devuelve) y el mandante lo aprueba.
export const EDP_ESTADOS = {
  borrador: { label: 'Borrador', tone: 'neutral' },
  en_aprobacion: { label: 'Presentado al ITO', tone: 'warn' },
  visado_ito: { label: 'Visado por el ITO', tone: 'warn' },
  aprobado: { label: 'Aprobado por el mandante', tone: 'ok' },
  rechazado: { label: 'Devuelto con observaciones', tone: 'bad' },
};
// Paso siguiente del flujo para cada estado abierto (lo usa Mis pendientes).
export const EDP_SIGUIENTE = { en_aprobacion: 'visado_ito', visado_ito: 'aprobado' };

const edpKey = (obra, id) => `${obra}:${id}`;

export function edpLocal(obra, id) {
  return flujos.edp[edpKey(obra, id)] || null;
}

export function guardarEdpLocal(obra, id, data, accion) {
  const key = edpKey(obra, id);
  const prev = flujos.edp[key];
  const historial = prev?.historial ? [...prev.historial] : [];
  historial.push({ fecha: ahora(), accion, autor: usuarioActual() });
  flujos.edp[key] = { estado: 'borrador', ...prev, ...data, historial };
  return flujos.edp[key];
}

export function moverEdp(obra, id, estado, nota = '') {
  const e = edpLocal(obra, id);
  if (!e) return;
  const antes = e.estado;
  const ACC = {
    en_aprobacion: 'Presentado al ITO',
    visado_ito: 'Visado por el ITO',
    aprobado: 'Aprobado por el mandante',
    rechazado: 'Devuelto con observaciones',
    borrador: 'Vuelto a borrador',
  };
  e.estado = estado;
  if (estado === 'en_aprobacion') e.enviado = hoyIso();
  e.historial.push({ fecha: ahora(), accion: ACC[estado], autor: usuarioActual(), nota });
  registrarEvento(`EDP N.º ${e.numero} ${ACC[estado].toLowerCase()}`, { detalle: obraNombre(obra), to: `/obras/${obra}/edp`, dominio: 'finanzas' });
  confirmado(`EDP N.º ${e.numero}: ${ACC[estado].toLowerCase()}`, {
    deshacer: () => {
      e.estado = antes;
      e.historial.push({ fecha: ahora(), accion: 'Cambio deshecho', autor: usuarioActual() });
    },
  });
}

/** Totales del EDP en UF y CLP: subtotal, retención, amortización del anticipo y neto. */
export function totalesEdp({ partidas = [], retencionPct = 5, anticipoPct = 10, ufValor = 0 }) {
  const subtotal = partidas.reduce((t, p) => t + (Number(p.montoUf) || 0), 0);
  const retencion = subtotal * (Number(retencionPct) || 0) / 100;
  const anticipo = subtotal * (Number(anticipoPct) || 0) / 100;
  const neto = subtotal - retencion - anticipo;
  const r2 = n => Math.round(n * 100) / 100;
  const clp = n => Math.round(n * (Number(ufValor) || 0));
  return {
    subtotal: r2(subtotal), retencion: r2(retencion), anticipo: r2(anticipo), neto: r2(neto),
    subtotalClp: clp(subtotal), retencionClp: clp(retencion), anticipoClp: clp(anticipo), netoClp: clp(neto),
    ivaClp: Math.round(clp(neto) * 0.19), totalClp: Math.round(clp(neto) * 1.19),
  };
}

// ---------------------------------------------------------------- RDI y adicionales: seguimiento

const segKey = (obra, modulo, id) => `${obra}:${modulo}:${id}`;

export function seguimiento(obra, modulo, id) {
  const key = segKey(obra, modulo, id);
  if (!flujos.seguimiento[key]) flujos.seguimiento[key] = { asignado: '', estado: '', eventos: [] };
  return flujos.seguimiento[key];
}

export function seguimientoSiExiste(obra, modulo, id) {
  return flujos.seguimiento[segKey(obra, modulo, id)] || null;
}

export function anotarSeguimiento(obra, modulo, id, accion, { nota = '', patch = {} } = {}) {
  const s = seguimiento(obra, modulo, id);
  Object.assign(s, patch);
  s.eventos.push({ id: nuevoId('sg'), fecha: ahora(), accion, autor: usuarioActual(), nota });
  return s;
}

// ---------------------------------------------------------------- Checklist: evidencia y hallazgos

const evKey = (obra, semana, item) => `${obra}:${semana}:${item}`;

export function evidenciasItem(obra, semana, item) {
  return flujos.evidencias[evKey(obra, semana, item)] || [];
}

export function adjuntarEvidencia(obra, semana, item, files) {
  const key = evKey(obra, semana, item);
  const list = flujos.evidencias[key] || [];
  for (const f of files) {
    list.push({ id: nuevoId('evd'), nombre: f.name, url: URL.createObjectURL(f), autor: usuarioActual(), fecha: hoyIso() });
  }
  flujos.evidencias[key] = list;
}

export function quitarEvidencia(obra, semana, item, id) {
  const key = evKey(obra, semana, item);
  flujos.evidencias[key] = (flujos.evidencias[key] || []).filter(e => e.id !== id);
}

export function hallazgosObra(obra) {
  return flujos.hallazgos[obra] || [];
}

export function hallazgoDeItem(obra, semana, itemId) {
  return hallazgosObra(obra).find(h => h.semana === semana && h.itemId === itemId) || null;
}

export function guardarHallazgo(obra, data) {
  const list = flujos.hallazgos[obra] || (flujos.hallazgos[obra] = []);
  const existing = list.find(h => h.id === data.id);
  if (existing) {
    Object.assign(existing, data);
    existing.historial.push({ fecha: ahora(), accion: 'Actualizado', autor: usuarioActual() });
    return existing;
  }
  const h = { id: nuevoId('hz'), estado: 'abierto', historial: [{ fecha: ahora(), accion: 'Hallazgo registrado', autor: usuarioActual() }], ...data };
  list.push(h);
  registrarEvento(`Hallazgo ${h.codigo} registrado`, { detalle: `${obraNombre(obra)} · ${h.accion.responsable} hasta el ${h.accion.plazo.split('-').reverse().join('-')}`, to: `/obras/${obra}/pdr`, dominio: 'prevencion' });
  return h;
}

export function cerrarHallazgo(h, nota) {
  const antes = h.estado;
  h.estado = 'cerrado';
  h.cierre = { fecha: hoyIso(), por: usuarioActual(), nota };
  h.historial.push({ fecha: ahora(), accion: 'Cerrado', autor: usuarioActual(), nota });
  confirmado(`Hallazgo ${h.codigo} cerrado`, {
    deshacer: () => { h.estado = antes; h.cierre = null; h.historial.push({ fecha: ahora(), accion: 'Reabierto', autor: usuarioActual() }); },
  });
}

// ---------------------------------------------------------------- DIAT simulada

export function generarDiat(ev) {
  if (!flujos.diat[ev.id]) {
    const n = String(118900 + Math.floor(Math.random() * 900));
    flujos.diat[ev.id] = { folio: `2026-${n}`, generada: ahora() };
    registrarEvento(`DIAT generada para ${ev.folio}`, { detalle: obraNombre(ev.obraId), to: `/prevencion/accidentes/${ev.id}`, dominio: 'prevencion' });
  }
  return flujos.diat[ev.id];
}

// ---------------------------------------------------------------- Informe: notas por sección

export function notasInforme(id) {
  const key = String(id);
  if (!flujos.notasInforme[key]) flujos.notasInforme[key] = { pdr: '', avance: '', comentarios: '', adicionales: '', rdi: '', fotos: '' };
  return flujos.notasInforme[key];
}

// ---------------------------------------------------------------- Ingreso de trabajadores

/** Cargo, obra y documentos de ingreso con vencimiento de un trabajador recién registrado. */
export function guardarIngreso(trabajadorId, ingreso) {
  flujos.ingresos[String(trabajadorId)] = { ...ingreso, registrado: hoyIso() };
}

export function ingresoDe(trabajadorId) {
  return flujos.ingresos[String(trabajadorId)] || null;
}

// ---------------------------------------------------------------- Bandeja "Mis pendientes"

export const TIPOS_PENDIENTE = {
  acuerdo: { label: 'Acuerdo de minuta', dominio: 'gerencia' },
  compromiso: { label: 'Compromiso de visita', dominio: 'gerencia' },
  denuncia: { label: 'Denuncia a la mutual', dominio: 'prevencion' },
  medida: { label: 'Medida de accidente', dominio: 'prevencion' },
  hallazgo: { label: 'Acción correctiva', dominio: 'prevencion' },
  edp: { label: 'EDP en aprobación', dominio: 'finanzas' },
  documento: { label: 'Documento por vencer', dominio: 'personas' },
};

function base() {
  if (!MAQUETAS) return [];
  const items = [];
  const minuta = ultimaMinuta();
  for (const t of minuta?.temas || []) {
    if (!['nuevo', 'pendiente'].includes(t.estado) || !t.responsable) continue;
    items.push({
      id: `tema-${t.id}`, tipo: 'acuerdo', titulo: t.titulo, obraId: t.obraId, responsable: t.responsable, plazo: t.plazo,
      origen: `Minuta N.º ${minuta.numero}`, to: `/gerencia/minutas/${minuta.id}`,
      completar: () => { const antes = t.estado; t.estado = 'resuelto'; return () => { t.estado = antes; }; },
    });
  }
  for (const c of db.compromisos) {
    if (c.estado === 'cerrado') continue;
    items.push({
      id: `comp-${c.id}`, tipo: 'compromiso', titulo: c.item, obraId: c.obraId, responsable: c.responsable, plazo: c.plazo,
      origen: c.origen, to: `/obras/${c.obraId}/visitas`,
      completar: () => { const antes = c.estado; cambiarEstadoCompromiso(c, 'cerrado', 'Cerrado desde Mis pendientes'); return () => { c.estado = antes; }; },
    });
  }
  // Denuncia DIAT/DIEP sin presentar: plazo de 24 h. Si es grave o fatal, encabeza la bandeja.
  for (const ev of db.accidentes) {
    const den = tipoDenuncia(ev);
    if (!den || ev.pasos.denuncia) continue;
    const grave = ['grave', 'fatal'].includes(ev.gravedad);
    items.push({
      id: `den-${ev.id}`, tipo: 'denuncia', titulo: `${den} pendiente · ${ev.folio}${grave ? ', accidente grave' : ''}`, obraId: ev.obraId,
      responsable: ev.reportadoPor || 'Prevención', plazo: addDays(String(ev.fechaHora).slice(0, 10), 1),
      origen: ev.folio, to: `/prevencion/accidentes/${ev.id}`, prioritario: grave,
    });
  }
  for (const ev of db.accidentes) {
    for (const m of ev.pasos.medidas || []) {
      if (m.estado === 'cumplida') continue;
      items.push({
        id: `med-${m.id}`, tipo: 'medida', titulo: m.medida, obraId: ev.obraId, responsable: m.responsable, plazo: m.plazo,
        origen: ev.folio, to: `/prevencion/accidentes/${ev.id}`,
        completar: () => { cumplirMedida(m); return () => { m.estado = 'pendiente'; }; },
      });
    }
  }
  for (const [obra, list] of Object.entries(flujos.hallazgos)) {
    for (const h of list) {
      if (h.estado === 'cerrado') continue;
      items.push({
        id: `hz-${h.id}`, tipo: 'hallazgo', titulo: h.accion.descripcion, obraId: obra, responsable: h.accion.responsable, plazo: h.accion.plazo,
        origen: `Checklist ${h.codigo}`, to: `/obras/${obra}/pdr`,
        completar: () => { const antes = h.estado; cerrarHallazgo(h, 'Cerrado desde Mis pendientes'); return () => { h.estado = antes; h.cierre = null; }; },
      });
    }
  }
  for (const [id, ing] of Object.entries(flujos.ingresos)) {
    for (const d of ing.documentos || []) {
      if (!d.vence) continue;
      items.push({
        id: `ing-${id}-${d.tipo}`, tipo: 'documento', titulo: `${d.tipo} de ${ing.nombre || 'trabajador nuevo'}`, obraId: ing.obraId || '', responsable: 'Recursos humanos', plazo: d.vence,
        origen: 'Ingreso', to: `/administracion/trabajadores/${id}`,
      });
    }
  }
  for (const [key, e] of Object.entries(flujos.edp)) {
    const siguiente = EDP_SIGUIENTE[e.estado];
    if (!siguiente) continue;
    const [obra, id] = key.split(':');
    const visar = e.estado === 'en_aprobacion';
    items.push({
      id: `edp-${key}`,
      tipo: 'edp',
      titulo: `${visar ? 'Registrar visación del ITO' : 'Registrar aprobación del mandante'} · EDP N.º ${e.numero} · ${e.periodo}`,
      obraId: obra,
      responsable: 'Administrador de obra',
      plazo: addDays(e.enviado || hoyIso(), visar ? 5 : 10),
      origen: 'Estados de pago',
      to: `/obras/${obra}/edp?edp=${id}`,
      completar: () => { moverEdp(obra, id, siguiente, 'Registrado desde Mis pendientes'); return null; },
    });
  }
  return items;
}

/** Pendientes locales con la fecha pospuesta aplicada, del más urgente al menos. */
export const pendientesLocales = computed(() => base()
  .filter(p => !flujos.hechos.includes(p.id))
  .map(p => {
    const plazo = flujos.pospuestos[p.id] || p.plazo;
    return { ...p, plazo, pospuesto: Boolean(flujos.pospuestos[p.id]), dias: diasHasta(plazo), obra: p.obraId ? obraNombre(p.obraId) : 'Casa matriz' };
  })
  .sort((a, b) => Number(Boolean(b.prioritario)) - Number(Boolean(a.prioritario)) || (a.dias ?? 999) - (b.dias ?? 999)));

export function completarPendiente(p) {
  const revertir = p.completar ? p.completar() : null;
  if (!p.completar) flujos.hechos.push(p.id);
  confirmado('Pendiente completado', {
    descripcion: p.titulo,
    deshacer: () => {
      if (revertir) revertir();
      const i = flujos.hechos.indexOf(p.id);
      if (i >= 0) flujos.hechos.splice(i, 1);
    },
  });
}

export function posponerPendiente(p, dias = 7) {
  const antes = flujos.pospuestos[p.id];
  flujos.pospuestos[p.id] = addDays(p.plazo && p.plazo >= hoyIso() ? p.plazo : hoyIso(), dias);
  confirmado(`Pospuesto hasta el ${flujos.pospuestos[p.id].split('-').reverse().join('-')}`, {
    descripcion: p.titulo,
    deshacer: () => {
      if (antes) flujos.pospuestos[p.id] = antes;
      else delete flujos.pospuestos[p.id];
    },
  });
}
