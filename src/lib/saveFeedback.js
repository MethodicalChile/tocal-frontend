// Aviso de guardado: el spinner pasa a un check hasta completar 1,4 s. Solo en el camino feliz.
import { ref } from 'vue';

export const SAVED_MS = 1400;

export function useSavedFlash() {
  const saved = ref(false);
  let timer = null;
  function flash() {
    window.clearTimeout(timer);
    saved.value = true;
    timer = window.setTimeout(() => { saved.value = false; }, SAVED_MS);
  }
  return { saved, flash };
}
