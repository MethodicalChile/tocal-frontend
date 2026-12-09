// Logo inline para las ventanas de impresión: como <img> no alcanza a pintarse antes de print().
import { TOWERS, ARC_COMPLETO, WORDMARK, VIEWBOX } from './logoGeometry.js';

const ORANGE = '#f26b21';
const CONCRETE = '#89898d';
const STEEL = '#56565b';
const GRAPHITE = '#3a3a3a';

export function printLogoSvg(height = 40) {
  const [, , w, h] = VIEWBOX.completo.split(' ').map(Number);
  const width = Math.round((height * w) / h);
  const words = WORDMARK.map(d => `<path d="${d}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX.completo}" width="${width}" height="${height}" role="img" aria-label="Constructora Tocal" class="brand-logo">`
    + `<path fill="${ORANGE}" d="${TOWERS.back}"/>`
    + `<path fill="${CONCRETE}" d="${TOWERS.concrete}"/>`
    + `<path fill="${STEEL}" d="${TOWERS.steel}"/>`
    + `<path fill="${ORANGE}" d="${TOWERS.front}"/>`
    + `<path fill="${ORANGE}" d="${ARC_COMPLETO}"/>`
    + `<g fill="none" stroke="${GRAPHITE}" stroke-width="3" stroke-miterlimit="1.5">${words}</g>`
    + '</svg>';
}

// Regla CSS común: logo arriba a la izquierda, separado del título.
export const PRINT_LOGO_CSS = '.brand-logo{display:block;margin:0 0 12px}';
