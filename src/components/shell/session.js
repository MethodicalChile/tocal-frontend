// Cierre de sesión y alertas pendientes, compartidos por el menú de usuario, el aviso de inactividad y el sidebar.
import { ref, watch, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { api } from '../../lib/api';
import { state, can, clearCompanyContext } from '../../lib/state';
import { documentsApi } from '../../modules/administration/services/documentsApi';

export function useSignOut() {
  const router = useRouter();
  return async function signOut(options = {}) {
    const byInactivity = Boolean(options?.byInactivity);
    try {
      await api.post('/auth/logout', {});
    } catch {
      // Si la sesión ya expiró en el servidor, igual se limpia el cliente.
    } finally {
      state.user = null;
      clearCompanyContext();
      await router.push(byInactivity ? '/login?reason=inactivity' : '/login');
    }
  };
}

// Estado compartido: un solo sondeo aunque varios componentes lo lean.
const unreadCount = ref(0);
const recent = ref([]);
let consumers = 0;
let intervalId = null;
let stopWatch = null;

async function refreshAlerts() {
  const empId = state.activeCompanyId;
  if (!empId || !state.user || !(can('alertas.ver') || can('documentos.ver'))) {
    unreadCount.value = 0;
    recent.value = [];
    return;
  }
  try {
    const res = await documentsApi.alerts(empId, { leida: false });
    const list = res?.results || [];
    recent.value = list.slice(0, 6);
    unreadCount.value = Number(res?.resumen?.no_leidas ?? list.length ?? 0);
  } catch {
    unreadCount.value = 0;
    recent.value = [];
  }
}

async function markAlertRead(alerta) {
  const empId = state.activeCompanyId;
  if (!empId || !alerta?.id) return;
  try {
    await documentsApi.markAlert(empId, alerta.id, true);
    await refreshAlerts();
  } catch {
    // Se reintenta en el próximo sondeo.
  }
}

export function usePendingAlerts() {
  consumers += 1;
  if (consumers === 1) {
    stopWatch = watch(
      () => [state.activeCompanyId, state.user, state.permissionsCompanyId],
      () => refreshAlerts(),
      { immediate: true },
    );
    intervalId = window.setInterval(refreshAlerts, 90000);
  }
  onBeforeUnmount(() => {
    consumers -= 1;
    if (consumers === 0) {
      stopWatch?.();
      stopWatch = null;
      if (intervalId) window.clearInterval(intervalId);
      intervalId = null;
    }
  });
  return { unreadCount, recent, refreshAlerts, markAlertRead };
}

export function alertDueLabel(alerta) {
  const d = Number(alerta?.dias_restantes);
  if (!Number.isFinite(d)) return '';
  if (d < 0) return `Vencido hace ${Math.abs(d)} d`;
  if (d === 0) return 'Vence hoy';
  return `Vence en ${d} d`;
}
