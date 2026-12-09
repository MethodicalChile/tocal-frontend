// Expediente DS 44 por obra sobre el catálogo oficial; el estado se genera determinista por código y obra.
import catalogo from '@/modules/administration/data/catalogoDs44Oficial.json';
import { HOY, OBRAS } from './obras';

export const CATALOGO = catalogo;

export const ESTADOS_DS44 = [
  { value: 'validado', label: 'Validado', tone: 'ok', fill: 'bg-ok' },
  { value: 'recibido', label: 'Recibido', tone: 'neutral', fill: 'bg-grafito' },
  { value: 'observado', label: 'Observado', tone: 'bad', fill: 'bg-bad' },
  { value: 'pendiente', label: 'Pendiente', tone: 'warn', fill: 'bg-warn' },
  // No aplica: gris medio, distinto de la pista (bg-muted) en claro y en oscuro.
  { value: 'no_aplica', label: 'No aplica', tone: 'muted', fill: 'bg-muted-foreground/60' },
];

export function addDays(iso, days) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + Math.round(days));
  return d.toISOString().slice(0, 10);
}

// Hash FNV-1a → número en [0, 1).
function rand(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

const MADUREZ = { 'aramco-angol': 1, 'copec-linares': 0.6, 'mps-linares-ruta5': 0.2 };

const rev = n => `R${String(n).padStart(2, '0')}`;

export function seedExpediente(obraId) {
  const obra = OBRAS.find(o => o.id === obraId) || OBRAS[0];
  const responsables = [obra.prevencionista, obra.administrador, 'Tomás Riquelme', 'Carla Muñoz'];
  return catalogo.documentos.map(doc => {
    const r = rand(`${doc.codigo}|${obraId}`);
    const r2 = rand(`${obraId}|${doc.codigo}|resp`);
    const r3 = rand(`${doc.codigo}|vig|${obraId}`);
    const r4 = rand(`${obraId}|venc|${doc.codigo}`);
    // Madurez del expediente: la obra terminada está casi completa.
    const x = r < 0.07 ? r : 0.07 + (r - 0.07) / (MADUREZ[obraId] ?? 1);
    let estado = 'validado';
    let aplica = true;
    if (x < 0.07) { estado = 'no_aplica'; aplica = false; }
    else if (x < 0.14) { estado = 'pendiente'; aplica = null; }
    else if (x < 0.27) estado = 'pendiente';
    else if (x < 0.36) estado = 'observado';
    else if (x < 0.52) estado = 'recibido';

    const historial = [];
    let fecha = addDays(HOY, -120 + Math.round(r2 * 40));
    if (estado === 'validado' || estado === 'recibido' || estado === 'observado') {
      historial.push({ rev: rev(1), fecha, estado: 'recibido', autor: obra.administrador, nota: 'Documento cargado por la obra.' });
      if (r3 < 0.45 || estado === 'observado') {
        fecha = addDays(fecha, 9);
        historial.push({ rev: rev(2), fecha, estado: 'observado', autor: 'Alejandro Nilo', nota: 'Falta firma del trabajador o fecha de difusión.' });
        if (estado !== 'observado') {
          fecha = addDays(fecha, 6);
          historial.push({ rev: rev(3), fecha, estado: 'recibido', autor: obra.administrador, nota: 'Se corrige y vuelve a cargar.' });
        }
      }
      if (estado === 'validado') {
        fecha = addDays(fecha, 4);
        historial.push({ rev: rev(historial.length + 1), fecha, estado: 'validado', autor: 'Alejandro Nilo', nota: '' });
      }
    }
    if (estado === 'no_aplica') {
      historial.push({ rev: rev(1), fecha, estado: 'no_aplica', autor: 'Alejandro Nilo', nota: 'La obra no tiene más de 25 trabajadores propios.' });
    }

    const conVigencia = (estado === 'validado' || estado === 'recibido') && r3 > 0.3;
    return {
      codigo: doc.codigo,
      nombre: doc.nombre,
      tema: doc.tema,
      itemFuf: doc.item_fuf,
      art: doc.art_ds44,
      criterioAplica: doc.aplica,
      contenido: doc.contenido,
      aplica,
      estado,
      motivoNoAplica: estado === 'no_aplica' ? 'La obra no tiene más de 25 trabajadores propios.' : '',
      responsable: r2 < 0.12 ? '' : responsables[Math.floor(r2 * responsables.length) % responsables.length],
      compromiso: estado === 'pendiente' || estado === 'observado' ? addDays(HOY, -8 + r3 * 30) : '',
      vigenteHasta: conVigencia ? addDays(HOY, -10 + r4 * 380) : '',
      historial,
    };
  });
}
