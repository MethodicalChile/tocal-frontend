// Confirmación con el diálogo de la app (reemplaza window.confirm).
// Uso: if (!(await confirmar({ titulo, descripcion, accion }))) return;
import { reactive } from 'vue';

export const confirmState = reactive({
  open: false,
  titulo: '',
  descripcion: '',
  accion: 'Confirmar',
  peligro: false,
  resolve: null,
});

/** Abre el diálogo y resuelve true si se confirma, false si se cancela o se cierra. */
export function confirmar({ titulo, descripcion = '', accion = 'Confirmar', peligro = true } = {}) {
  confirmState.resolve?.(false);
  return new Promise(resolve => {
    Object.assign(confirmState, { open: true, titulo, descripcion, accion, peligro, resolve });
  });
}

export function responder(ok) {
  const r = confirmState.resolve;
  confirmState.resolve = null;
  confirmState.open = false;
  r?.(ok);
}
