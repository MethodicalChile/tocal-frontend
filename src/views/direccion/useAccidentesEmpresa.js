// Accidentes de la empresa (GET accidentes-ds67) con caché por empresa. Si falla, null y se usan las cifras del corte.
import { shallowRef, watch } from 'vue';
import { state } from '@/lib/state';
import { documentsApi } from '@/modules/administration/services/documentsApi';

const cache = new Map();

export function useAccidentesEmpresa() {
  const lista = shallowRef(cache.get(state.activeCompanyId) || null);

  function cargar() {
    const empresa = state.activeCompanyId;
    lista.value = cache.get(empresa) || null;
    if (!empresa) return;
    documentsApi.accidentsDs67(empresa)
      .then(res => {
        const results = Array.isArray(res?.results) ? res.results : null;
        cache.set(empresa, results);
        if (state.activeCompanyId === empresa) lista.value = results;
      })
      .catch(() => {});
  }

  watch(() => state.activeCompanyId, cargar, { immediate: true });
  return lista;
}
