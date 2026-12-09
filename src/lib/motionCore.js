// Núcleo de movimiento sin motion-v, para el shell: así motion-v no entra en la carga inicial.
import { computed } from 'vue';
import { usePreferredReducedMotion } from '@vueuse/core';

export const EASE = [0.16, 1, 0.3, 1];
export const EASE_CSS = 'cubic-bezier(0.16, 1, 0.3, 1)';
export const DUR = { fast: 0.12, ui: 0.15, block: 0.22, data: 0.7 };
export const STAGGER = 0.04;

/** Lectura puntual (fuera de componentes). */
export function prefersReducedMotion() {
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/** Reactivo: true con prefers-reduced-motion: reduce. */
export function useReducedMotion() {
  const pref = usePreferredReducedMotion();
  return computed(() => pref.value === 'reduce');
}

/** Entrada escalonada de bloques: fade + 8 px, 40 ms entre cada uno (Web Animations API). */
export function staggerIn(elements, { y = 8, delay = 0 } = {}) {
  const list = [...elements].filter(el => el instanceof HTMLElement).slice(0, 12);
  if (!list.length || prefersReducedMotion() || typeof list[0].animate !== 'function') return null;
  return list.map((el, i) => el.animate(
    [{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: 'none' }],
    { duration: DUR.block * 1000, easing: EASE_CSS, delay: (delay + i * STAGGER) * 1000, fill: 'backwards' },
  ));
}

/** v-entrada: el contenido que llega después del loader entra escalonado, dentro de un envoltorio display: contents. */
export const vEntrada = { mounted: el => staggerIn(el.children) };
