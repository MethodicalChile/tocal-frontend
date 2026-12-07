// Fuente única de "Mis pendientes" para la bandeja, el panel y el sidebar: pendientes locales más documentos por vencer.
import { computed, ref, watch } from 'vue';
import { state, can } from './state';
import { documentsApi } from '@/modules/administration/services/documentsApi';
import { useMaquetasDiferidas } from './maquetasDiferidas';

// Pendientes locales (maquetas): llegan con import() después del primer pintado.
const maq = useMaquetasDiferidas();

const alertas = ref([]);
const loading = ref(false);
const error = ref('');
let started = false;

async function loadAlertas() {
  error.value = '';
  const emp = state.activeCompanyId;
  if (!emp || !(can('alertas.ver') || can('documentos.ver'))) { alertas.value = []; return; }
  loading.value = true;
  try {
    const res = await documentsApi.alerts(emp, { leida: false });
    alertas.value = res?.results || [];
  } catch (e) {
    error.value = e.message || 'No fue posible cargar los vencimientos de documentos.';
  } finally {
    loading.value = false;
  }
}

// Documentos por vencer (API de alertas): se completan marcándolos como leídos.
const docs = computed(() => {
  if (!maq.value) return [];
  const { flujos } = maq.value.flujos;
  const { diasHasta } = maq.value.store;
  return alertas.value
  .filter(a => !flujos.hechos.includes(`doc-${a.id}`))
  .map(a => {
    const id = `doc-${a.id}`;
    const plazo = flujos.pospuestos[id] || String(a.fecha_vencimiento || '').slice(0, 10);
    return {
      id,
      tipo: 'documento',
      titulo: a.titulo,
      obraId: a.obra_id || '',
      obra: a.obra_nombre || 'General',
      responsable: 'Recursos humanos',
      plazo,
      dias: diasHasta(plazo),
      pospuesto: Boolean(flujos.pospuestos[id]),
      origen: 'Vencimientos',
      to: a.trabajador_id ? `/administracion/trabajadores/${a.trabajador_id}?tab=documentos` : '/administracion/ajustes?tab=alertas',
      completar: () => {
        flujos.hechos.push(id);
        documentsApi.markAlert(state.activeCompanyId, a.id, true).catch(() => {});
        return () => {
          const i = flujos.hechos.indexOf(id);
          if (i >= 0) flujos.hechos.splice(i, 1);
          documentsApi.markAlert(state.activeCompanyId, a.id, false).catch(() => {});
        };
      },
    };
  });
});

// Prioritarios primero (denuncia de accidente grave), luego por plazo.
const todos = computed(() => [...(maq.value?.flujos.pendientesLocales.value || []), ...docs.value]
  .sort((a, b) => Number(Boolean(b.prioritario)) - Number(Boolean(a.prioritario)) || (a.dias ?? 999) - (b.dias ?? 999)));
const vencidos = computed(() => todos.value.filter(p => p.dias !== null && p.dias < 0));
const semana = computed(() => todos.value.filter(p => p.dias !== null && p.dias >= 0 && p.dias <= 7));

export function usePendientes() {
  if (!started) {
    started = true;
    watch(() => [state.activeCompanyId, state.permissionsCompanyId], loadAlertas, { immediate: true });
  }
  return { todos, vencidos, semana, loading, error, reload: loadAlertas };
}

/** "Venció hace 3 días", "Vence hoy", "En 5 días" o "Sin plazo". */
export function plazoTexto(p, plural) {
  if (p.dias === null || p.dias === undefined) return 'Sin plazo';
  if (p.dias < 0) return `Venció hace ${plural(-p.dias, 'día')}`;
  if (p.dias === 0) return 'Vence hoy';
  return `En ${plural(p.dias, 'día')}`;
}
