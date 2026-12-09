// Los datos de ejemplo de las maquetas se cargan después del primer pintado, en una sola petición compartida.
import { shallowRef } from 'vue';

const maq = shallowRef(null);
let promesa = null;

/** Ref con { flujos, store } (módulos) o null mientras no llegan. */
export function useMaquetasDiferidas() {
  if (!promesa) {
    promesa = Promise.all([import('@/maquetas/flujos'), import('@/maquetas/store')])
      .then(([flujos, store]) => { maq.value = { flujos, store }; })
      .catch(() => { promesa = null; });
  }
  return maq;
}
