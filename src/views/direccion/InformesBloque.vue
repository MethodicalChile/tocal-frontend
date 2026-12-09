<script setup>
// Informes en borrador de todas las obras, para la aprobación final de Dirección.
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { FileText } from '@lucide/vue';
import { numeroAbbr, obraPath } from '@/lib/format';
import { obraColor } from '@/lib/palette';
import ChartCard from '@/components/app/ChartCard.vue';
import { fechaCorta } from './formato';

const props = defineProps({
  obras: { type: Array, default: () => [] },
});

const informes = computed(() => props.obras
  .flatMap(o => (o.informes_borrador || []).map(inf => ({ ...inf, obraId: o.id, obra: o.nombre })))
  .sort((a, b) => String(a.fecha_corte).localeCompare(String(b.fecha_corte))));
</script>

<template>
  <ChartCard
    title="Informes por aprobar"
    :unit="informes.length ? String(informes.length) : ''"
    :empty="!informes.length"
    empty-text="No hay informes en borrador."
    data-testid="direccion-informes"
  >
    <ul class="flex flex-col divide-y divide-border border-y border-border">
      <li v-for="inf in informes" :key="`${inf.obraId}-${inf.id}`">
        <RouterLink
          :to="`${obraPath(inf.obraId, 'informes')}/${inf.id}`"
          class="flex min-h-11 items-center gap-2 px-1 py-1.5 text-sm text-fg hover:bg-row-hover"
        >
          <FileText :size="16" class="shrink-0 text-muted-fg" aria-hidden="true" />
          <span class="flex min-w-0 flex-1 flex-col leading-tight">
            <span class="truncate">{{ numeroAbbr(inf.titulo) }}</span>
            <span class="inline-flex items-center gap-1.5 text-xs text-muted-fg">
              <span class="size-1.5 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(inf.obraId) }" aria-hidden="true" />
              {{ inf.obra }} · corte {{ fechaCorta(inf.fecha_corte) }}
            </span>
          </span>
        </RouterLink>
      </li>
    </ul>
  </ChartCard>
</template>
