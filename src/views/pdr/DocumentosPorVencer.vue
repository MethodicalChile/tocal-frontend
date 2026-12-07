<script setup>
// Documentos de la obra vencidos o por vencer en 30 días: rojo vencido, ámbar ≤ 15 días, verde 16–30.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { computed, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { documentsApi } from '@/modules/administration/services/documentsApi';
import { can, state } from '@/lib/state';
import { fecha, num, plural } from '@/lib/format';
import ErrorState from '@/components/app/ErrorState.vue';

const props = defineProps({ obraId: { type: String, required: true } });

const alerts = ref([]);
const loading = ref(false);
const error = ref('');
const permitido = computed(() => can('documentos.ver'));
let version = 0;

async function load() {
  const v = ++version;
  error.value = '';
  alerts.value = [];
  if (!state.activeCompanyId || !permitido.value) return;
  loading.value = true;
  try {
    const resp = await documentsApi.alerts(state.activeCompanyId, {});
    if (v === version) alerts.value = resp?.results || [];
  } catch (e) {
    if (v === version) error.value = e.message || 'No fue posible consultar los vencimientos.';
  } finally {
    if (v === version) loading.value = false;
  }
}
watch(() => [props.obraId, state.activeCompanyId], load, { immediate: true });

const SEMAFORO = {
  rojo: { label: 'Vencido', color: 'var(--bad)', text: 'text-bad' },
  ambar: { label: 'Vence en 15 días o menos', color: 'var(--warn)', text: 'text-warn' },
  verde: { label: 'Vence en 16 a 30 días', color: 'var(--ok)', text: 'text-ok' },
};
const nivel = d => (d < 0 ? 'rojo' : d <= 15 ? 'ambar' : 'verde');

const rows = computed(() => alerts.value
  .filter(a => a.entidad_tipo === 'trabajador' && String(a.obra_id ?? '') === props.obraId)
  .map(a => {
    const dias = Number(a.dias_restantes);
    const [documento, persona] = String(a.titulo || '').split(/\s+[—-]\s+/);
    return { ...a, dias, documento, persona: a.trabajador_nombre || persona || '', nivel: nivel(dias) };
  })
  .filter(r => Number.isFinite(r.dias) && r.dias <= 30)
  .sort((a, b) => a.dias - b.dias));

const conteo = computed(() => Object.keys(SEMAFORO).map(k => ({ key: k, ...SEMAFORO[k], count: rows.value.filter(r => r.nivel === k).length })));
const cuando = r => (r.dias < 0 ? `venció hace ${plural(-r.dias, 'día', 'días')}` : r.dias === 0 ? 'vence hoy' : `vence en ${plural(r.dias, 'día', 'días')}`);
</script>

<template>
  <section v-if="permitido" aria-labelledby="docs-vencer-title" class="dom-personas flex flex-col gap-3" data-testid="docs-por-vencer">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div class="flex flex-col gap-1">
        <h2 id="docs-vencer-title" class="text-base font-semibold text-fg">Documentos de trabajadores por vencer</h2>
        <p class="text-sm text-muted-fg">Próximos 30 días. Un trabajador con un documento vencido no puede entrar a la faena.</p>
      </div>
      <ul class="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Resumen del semáforo">
        <li v-for="c in conteo" :key="c.key" class="inline-flex items-center gap-1.5">
          <span class="size-2.5 rounded-full" :style="{ backgroundColor: c.color }" aria-hidden="true" />
          <span class="text-fg-2">{{ c.label }}</span>
          <span class="font-semibold tabular-nums text-fg">{{ num(c.count) }}</span>
        </li>
      </ul>
    </div>
    <ErrorState v-if="error" :message="error" @retry="load" />
    <TocalLoader v-else-if="loading && !rows.length" variante="bloque" texto="Cargando vencimientos de documentos" alto="120px" />
    <p v-else-if="!rows.length" class="rounded-lg border border-border bg-card px-3 py-2 text-sm text-muted-fg">Sin documentos vencidos ni por vencer en los próximos 30 días.</p>
    <ul v-else class="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      <li v-for="r in rows" :key="r.id" class="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-1.5 text-sm">
        <span class="size-2.5 shrink-0 rounded-full" :style="{ backgroundColor: SEMAFORO[r.nivel].color }" aria-hidden="true" />
        <span class="sr-only">{{ SEMAFORO[r.nivel].label }}:</span>
        <span class="min-w-0 flex-1 truncate">
          <RouterLink
            v-if="r.trabajador_id"
            :to="`/administracion/trabajadores/${encodeURIComponent(r.trabajador_id)}`"
            class="font-medium text-fg underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >{{ r.persona || 'Trabajador' }}</RouterLink>
          <span v-else class="font-medium text-fg">{{ r.persona }}</span>
          <span class="text-fg-2"> · {{ r.documento }}</span>
        </span>
        <span class="font-mono text-xs tabular-nums text-muted-fg">{{ fecha(r.fecha_vencimiento) }}</span>
        <span class="w-36 text-right text-xs font-medium" :class="SEMAFORO[r.nivel].text">{{ cuando(r) }}</span>
      </li>
    </ul>
  </section>
</template>
