// Estado compartido de la carga: qué loaders se ven (solo el primero dibuja el logo) y si la ruta va lenta (> 400 ms).
import { reactive } from 'vue';

export const carga = reactive({ activos: [], ruta: false, rutaLenta: false, destino: '' });

// Si el loader de ruta estaba a la vista, el de la vista nueva sale sin umbral, para no dejar un hueco en blanco.
let relevo = -Infinity;
export const enRelevo = () => performance.now() - relevo < 400;

const RUTA_LENTA_MS = 400;
let tLenta = 0;

/** Texto de contexto a partir del título de la ruta: "Cargando avance", "Cargando ventas". */
export function textoCarga(titulo) {
  if (!titulo) return 'Cargando';
  // Siglas como "EDP" o "DS 44" quedan tal cual; el resto va en minúscula inicial.
  const sigla = titulo.length > 1 && titulo[1] === titulo[1].toUpperCase() && titulo[1] !== titulo[1].toLowerCase();
  return `Cargando ${sigla ? titulo : titulo.charAt(0).toLowerCase() + titulo.slice(1)}`;
}

export function iniciarRuta(to) {
  carga.destino = textoCarga(to?.meta?.title);
  if (carga.ruta) return;
  carga.ruta = true;
  window.clearTimeout(tLenta);
  tLenta = window.setTimeout(() => { carga.rutaLenta = true; }, RUTA_LENTA_MS);
}

export function terminarRuta() {
  window.clearTimeout(tLenta);
  // Relevo solo si se vio el loader de RouteStage; en la primera carga lo tapa el de index.html.
  if (carga.rutaLenta && !document.getElementById('arranque')) relevo = performance.now();
  carga.ruta = false;
  carga.rutaLenta = false;
}

/** Loader de arranque de index.html: sale con un fundido de 160 ms (directo con movimiento reducido). */
export function quitarArranque() {
  const el = document.getElementById('arranque');
  if (!el) return;
  const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (reducido) {
    el.remove();
    return;
  }
  el.classList.add('fuera');
  window.setTimeout(() => el.remove(), 200);
}
