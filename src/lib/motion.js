// Movimiento de datos con motion-v. Duraciones, easing y movimiento reducido viven en motionCore.js y se reexportan aquí.
import { computed } from 'vue';
import { animate, MotionGlobalConfig, useInView } from 'motion-v';
import { DUR, EASE, prefersReducedMotion, useReducedMotion } from './motionCore';

export * from './motionCore';

/** Con movimiento reducido motion-v salta sus animaciones al valor final, también si cambia con la app abierta. */
function installReducedMotion() {
  const query = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
  if (!query) return;
  const sync = () => { MotionGlobalConfig.skipAnimations = query.matches; };
  sync();
  query.addEventListener?.('change', sync);
}
installReducedMotion();

/** true cuando el elemento entra al viewport (una vez); con movimiento reducido, desde el inicio. */
export function useRevealOnView(target, { amount = 0.3 } = {}) {
  const reduced = useReducedMotion();
  const inView = useInView(target, { once: true, amount });
  return computed(() => reduced.value || inView.value);
}

/** Cuenta de `from` a `to` en `duration` s; `delay` es el turno del gráfico, para terminar con él. */
export function countTo(from, to, onUpdate, duration = DUR.data, delay = 0) {
  if (prefersReducedMotion() || from === to) {
    onUpdate(to);
    return null;
  }
  return animate(from, to, { duration, ease: EASE, delay, onUpdate });
}
