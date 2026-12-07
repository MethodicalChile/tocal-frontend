// Título de la pestaña: "<Vista> · <Obra> · Tocal"; las vistas de detalle lo afinan con el registro.
import { onBeforeUnmount, watch } from 'vue';

export function setTitle(parts) {
  const list = (Array.isArray(parts) ? parts : [parts]).map(p => String(p || '').trim()).filter(Boolean);
  document.title = [...list, 'Tocal'].join(' · ');
}

/** Mientras la vista está montada, el título sigue al getter (string o arreglo). */
export function usePageTitle(getter) {
  const stop = watch(getter, value => { if (value && (!Array.isArray(value) || value.some(Boolean))) setTitle(value); }, { immediate: true });
  onBeforeUnmount(stop);
}
