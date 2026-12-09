// Store local de las maquetas, en memoria: sin llamadas al backend.
import { reactive } from 'vue';
import { toast } from 'vue-sonner';
import { state } from '@/lib/state';
import { hoyIso as hoyIsoBase } from '@/lib/hoy';
import { OBRAS } from './data/obras';
import { MINUTAS } from './data/minutas';
import { VISITAS, COMPROMISOS } from './data/visitas';
import { ACCIDENTES, TIPOS } from './data/accidentes';
import { FISCALIZACIONES } from './data/fiscalizaciones';
import { CONTRATOS } from './data/contratos';
import { seedExpediente, addDays } from './data/ds44';

const clone = value => JSON.parse(JSON.stringify(value));

export const db = reactive({
  minutas: clone(MINUTAS),
  visitas: clone(VISITAS),
  compromisos: clone(COMPROMISOS),
  accidentes: clone(ACCIDENTES),
  fiscalizaciones: clone(FISCALIZACIONES),
  contratos: clone(CONTRATOS),
  expedientes: Object.fromEntries(OBRAS.map(o => [o.id, seedExpediente(o.id)])),
  informes: {},
  accesosSalud: [],
});

let seq = 1;
const nextId = prefix => `${prefix}-n${seq++}`;

export function guardado(description = '') {
  toast.success('Guardado en la maqueta', description ? { description } : undefined);
}

export const usuarioActual = () => state.user?.name || 'Usuario';

/** Fecha local de hoy en formato ISO: la misma fecha de corte de src/lib/hoy.js. */
export function hoyIso() {
  return hoyIsoBase();
}

/** Días entre hoy y la fecha (negativo si ya pasó). null sin fecha. */
export function diasHasta(iso) {
  if (!iso) return null;
  const a = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  const b = new Date(`${hoyIso()}T12:00:00`);
  return Math.round((a - b) / 86400000);
}

export function obraNombre(id) {
  return state.obras.find(o => String(o.id) === String(id))?.nombre
    || OBRAS.find(o => o.id === id)?.nombre
    || (id ? 'Obra' : 'Casa matriz');
}

/** Obras de la maqueta más las de la sesión que no estén en los datos de ejemplo. */
export function obrasMaqueta() {
  return OBRAS.map(o => ({ id: o.id, nombre: obraNombre(o.id) }));
}

export const isGerencia = () => state.user?.role === 'gerencia';
export const isJefePrevencion = () => ['prevencion', 'jefe_prevencion', 'jefe_pdr'].includes(state.user?.role);

// ---------------------------------------------------------------- Minutas

export function minutaPorId(id) {
  return db.minutas.find(m => m.id === id) || null;
}

export function ultimaMinuta() {
  return [...db.minutas].sort((a, b) => b.numero - a.numero)[0] || null;
}

/** Crea una minuta en borrador. Los temas nuevos o pendientes de la anterior se heredan como pendientes. */
export function crearMinuta({ fecha = hoyIso(), tipo = 'Ordinaria' } = {}) {
  const anterior = ultimaMinuta();
  const numero = (anterior?.numero || 0) + 1;
  const id = `m-${numero}`;
  const heredados = (anterior?.temas || [])
    .filter(t => t.estado === 'nuevo' || t.estado === 'pendiente')
    .map(t => ({ ...clone(t), id: nextId('t'), estado: 'pendiente', origen: `Minuta N.º ${anterior.numero}`, compromisoId: t.compromisoId || '' }));
  db.minutas.push({
    id,
    numero,
    fecha,
    tipo,
    estado: 'borrador',
    lugar: anterior?.lugar || 'Oficina Linares',
    asistentes: (anterior?.asistentes || []).map(a => ({ ...a, estado: a.estado === 'difusion' ? 'difusion' : 'convocado' })),
    temas: heredados,
    alertas: [],
  });
  guardado(`Minuta N.º ${numero} creada con ${heredados.length} temas pendientes heredados.`);
  return id;
}

export function setMinutaEstado(minuta, estado, mensaje) {
  minuta.estado = estado;
  guardado(mensaje);
}

export function agregarTema(minuta, tema) {
  minuta.temas.push({ id: nextId('t'), estado: 'nuevo', detalle: '', compromisoId: '', ...tema });
  guardado('Tema agregado a la minuta.');
}

export function actualizarTema(tema, patch) {
  Object.assign(tema, patch);
  guardado();
}

export function agregarAlerta(minuta, alerta) {
  minuta.alertas.push({ id: nextId('a'), ...alerta });
  guardado('Alerta de obra registrada.');
}

export function setAsistencia(asistente, estado) {
  asistente.estado = estado;
  guardado();
}

/** Convierte un tema de la minuta en compromiso de la próxima visita a terreno de su obra. */
export function enviarATerreno(minuta, tema) {
  const hoy = hoyIso();
  let visita = db.visitas
    .filter(v => v.obraId === tema.obraId && v.programada && v.fecha >= hoy)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))[0];
  if (!visita) {
    visita = { id: nextId('v'), obraId: tema.obraId, fecha: addDays(hoy, 7), gerente: usuarioActual(), resumen: '', programada: true };
    db.visitas.push(visita);
  }
  const compromiso = {
    id: nextId('c'),
    visitaId: visita.id,
    obraId: tema.obraId,
    item: tema.titulo,
    responsable: tema.responsable || '',
    plazo: tema.plazo || visita.fecha,
    estado: 'abierto',
    origen: `Minuta N.º ${minuta.numero}`,
    evidencia: [],
    historial: [{ fecha: hoy, accion: `Enviado a terreno desde la minuta N.º ${minuta.numero}`, autor: usuarioActual() }],
  };
  db.compromisos.push(compromiso);
  tema.compromisoId = compromiso.id;
  guardado(`Compromiso creado para la visita del ${visita.fecha.split('-').reverse().join('-')} a ${obraNombre(tema.obraId)}.`);
  return compromiso;
}

// ---------------------------------------------------------------- Visitas y compromisos

export function estadoCompromiso(c) {
  if (c.estado === 'cerrado') return { key: 'cerrado', label: 'Cerrado', tone: 'ok' };
  const d = diasHasta(c.plazo);
  if (c.estado === 'respondido') return { key: 'respondido', label: 'Respondido', tone: 'neutral' };
  if (d !== null && d < 0) return { key: 'atrasado', label: 'Atrasado', tone: 'bad' };
  return { key: 'abierto', label: 'Abierto', tone: 'warn' };
}

export function crearVisita(obraId, fecha) {
  const visita = { id: nextId('v'), obraId, fecha, gerente: usuarioActual(), resumen: '', programada: fecha >= hoyIso() };
  db.visitas.push(visita);
  guardado('Visita agregada.');
  return visita;
}

export function agregarCompromiso(visita, data) {
  db.compromisos.push({
    id: nextId('c'),
    visitaId: visita.id,
    obraId: visita.obraId,
    estado: 'abierto',
    origen: `Visita ${visita.fecha.split('-').reverse().join('-')}`,
    evidencia: [],
    historial: [{ fecha: hoyIso(), accion: 'Creado en la visita', autor: usuarioActual() }],
    ...data,
  });
  guardado('Compromiso agregado.');
}

export function agregarEvidencia(c, tipo, texto) {
  c.evidencia.push({ tipo, texto, autor: usuarioActual(), fecha: hoyIso() });
  guardado(tipo === 'foto' ? 'Foto adjunta al compromiso.' : 'Comentario agregado.');
}

export function cambiarEstadoCompromiso(c, estado, nota = '') {
  const acciones = { respondido: 'Respondido', cerrado: 'Cerrado', abierto: 'Reabierto' };
  c.estado = estado;
  c.historial.push({ fecha: hoyIso(), accion: acciones[estado], autor: usuarioActual(), nota });
  guardado(`Compromiso ${acciones[estado].toLowerCase()}.`);
}

// ---------------------------------------------------------------- Accidentes

export function eventoPorId(id) {
  return db.accidentes.find(e => e.id === id) || null;
}

export const esGrave = ev => ev.gravedad === 'grave' || ev.gravedad === 'fatal';
export const tipoDenuncia = ev => TIPOS[ev.tipo]?.denuncia || null;

export function estadoEvento(ev) {
  if (ev.pasos.cierre) return { key: 'cerrado', label: 'Cerrado', tone: 'neutral' };
  if (tipoDenuncia(ev) && !ev.pasos.denuncia) return { key: 'denuncia', label: `${tipoDenuncia(ev)} pendiente`, tone: 'bad' };
  if (!ev.pasos.investigacion) return { key: 'investigacion', label: 'En investigación', tone: 'warn' };
  return { key: 'medidas', label: 'Medidas en curso', tone: 'warn' };
}

export function registrarPaso(ev, paso, data, mensaje) {
  ev.pasos[paso] = data;
  guardado(mensaje);
}

export function agregarMedida(ev, medida) {
  ev.pasos.medidas.push({ id: nextId('md'), estado: 'pendiente', ...medida });
  guardado('Medida correctiva agregada.');
}

export function cumplirMedida(medida) {
  medida.estado = medida.estado === 'cumplida' ? 'pendiente' : 'cumplida';
  guardado(medida.estado === 'cumplida' ? 'Medida marcada como cumplida.' : 'Medida reabierta.');
}

export function registrarAccesoSalud(ev) {
  db.accesosSalud.push({ eventoId: ev.id, usuario: usuarioActual(), fecha: new Date().toISOString() });
}

// ---------------------------------------------------------------- DS 44

export function expediente(obraId) {
  const key = String(obraId);
  if (!db.expedientes[key]) db.expedientes[key] = seedExpediente(key);
  return db.expedientes[key];
}

export function actualizarItemDs44(item, patch, { estado, nota } = {}) {
  Object.assign(item, patch);
  if (estado) {
    item.estado = estado;
    item.historial.push({ rev: `R${String(item.historial.length + 1).padStart(2, '0')}`, fecha: hoyIso(), estado, autor: usuarioActual(), nota: nota || '' });
  }
  guardado(estado ? `Ítem ${item.codigo} quedó ${estado === 'no_aplica' ? 'como no aplica' : estado}.` : `Ítem ${item.codigo} actualizado.`);
}

// ---------------------------------------------------------------- Fiscalizaciones

export function registrarEntrega(f, fecha, medio) {
  f.entrega = { fecha, medio };
  guardado('Entrega registrada.');
}

// ---------------------------------------------------------------- Contratos

export function agregarAnexo(contrato, anexo) {
  contrato.anexos.push({ id: nextId('ax'), fecha: hoyIso(), ...anexo });
  if (anexo.nuevoTermino) contrato.termino = anexo.nuevoTermino;
  if (anexo.convierteIndefinido) {
    contrato.tipo = 'indefinido';
    contrato.termino = '';
  }
  guardado('Anexo de prórroga registrado.');
}

// ---------------------------------------------------------------- Informe semanal

export function revisionInforme(reportId) {
  const key = String(reportId);
  if (!db.informes[key]) {
    db.informes[key] = {
      // Parte en el mismo estado que informa la API (borrador): la lista y el editor coinciden.
      estado: 'borrador',
      enviadoARevision: null,
      comentarios: [
        { id: nextId('rc'), seccion: 'curvas', autor: 'Verónica Lagos', fecha: hoyIso(), texto: 'Explicar la desviación de la semana y cuándo se recupera.', resuelto: false },
        { id: nextId('rc'), seccion: 'pdr', autor: 'Verónica Lagos', fecha: hoyIso(), texto: 'Agregar el accidente del 04-12 aunque esté en investigación.', resuelto: false },
      ],
      destinatarios: ['Inspección técnica del mandante', 'Gonzalo Castillo', 'Verónica Lagos'],
      envios: [],
    };
  }
  return db.informes[key];
}

export function nuevoId(prefix) {
  return nextId(prefix);
}
