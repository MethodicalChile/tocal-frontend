// Datos de Dirección con caché por corte y empresa (stale-while-revalidate). El corte anterior se pide apenas llega el de hoy.
import { computed, ref, shallowRef, watch } from 'vue';
import { api } from '@/lib/api';
import { state } from '@/lib/state';

const FRESCO_MS = 60_000;
// clave `${empresa}|${corte}` → { data, at }. corte '' es "hoy" (sin parámetro).
const cache = new Map();
const enVuelo = new Map();

const clave = corte => `${state.activeCompanyId || ''}|${corte || ''}`;
const ruta = corte => (corte ? `/direccion?corte=${encodeURIComponent(corte)}` : '/direccion');

function pedir(corte) {
  const key = clave(corte);
  if (enVuelo.has(key)) return enVuelo.get(key);
  const p = api.get(ruta(corte))
    .then(data => {
      cache.set(key, { data, at: Date.now() });
      return data;
    })
    .finally(() => enVuelo.delete(key));
  enVuelo.set(key, p);
  return p;
}

/** @param {import('vue').Ref<'hoy'|'anterior'>} modo */
export function useDireccion(modo) {
  const hoy = shallowRef(cache.get(clave(''))?.data || null);
  const anterior = shallowRef(null);
  const loading = ref(!hoy.value);
  const revalidating = ref(false);
  const error = ref(null);

  const corteAnterior = computed(() => hoy.value?.corte_anterior || '');

  function leerAnterior() {
    const c = corteAnterior.value;
    anterior.value = c ? cache.get(clave(c))?.data || null : null;
  }

  async function cargar(corte, destino) {
    const hit = cache.get(clave(corte));
    if (hit) destino.value = hit.data;
    if (hit && Date.now() - hit.at < FRESCO_MS) return;
    if (hit) revalidating.value = true;
    try {
      destino.value = await pedir(corte);
      error.value = null;
    } catch (e) {
      // Con algo en pantalla, el error de una revalidación no lo borra.
      if (!destino.value) error.value = e;
    } finally {
      revalidating.value = false;
    }
  }

  async function cargarTodo() {
    loading.value = !hoy.value;
    await cargar('', hoy);
    loading.value = false;
    leerAnterior();
    // El corte anterior se pide en segundo plano: el cambio de corte no espera la red.
    if (corteAnterior.value) {
      if (modo.value === 'anterior' && !anterior.value) loading.value = true;
      await cargar(corteAnterior.value, anterior);
      loading.value = false;
    }
  }

  watch(() => state.activeCompanyId, () => {
    hoy.value = cache.get(clave(''))?.data || null;
    leerAnterior();
    cargarTodo();
  }, { immediate: true });

  const data = computed(() => (modo.value === 'anterior' ? anterior.value : hoy.value));
  const cambiando = computed(() => modo.value === 'anterior' && !anterior.value && !error.value);

  function recargar() {
    cache.delete(clave(''));
    if (corteAnterior.value) cache.delete(clave(corteAnterior.value));
    hoy.value = null;
    anterior.value = null;
    error.value = null;
    cargarTodo();
  }

  return { data, hoy, loading, cambiando, revalidating, error, recargar };
}
