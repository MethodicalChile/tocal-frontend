<script setup>
// Ventas del año al corte frente al año anterior; la proyección es lineal y referencial.
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { ArrowDownRight, ArrowUpRight } from '@lucide/vue';
import { num } from '@/lib/format';
import { money } from '@/components/sales/salesModel';
import { canAccessSales } from '@/lib/state';
import ChartCard from '@/components/app/ChartCard.vue';
import MetricInline from '@/components/app/MetricInline.vue';
import AnimatedNumber from '@/components/app/AnimatedNumber.vue';
import { fechaCorta, ufEntero } from './formato';

const props = defineProps({
  ventas: { type: Object, default: null },
});

const v = computed(() => props.ventas);
const max = computed(() => Math.max(Number(v.value?.facturado_uf) || 0, Number(v.value?.mismo_corte_anterior_uf) || 0, 1));
const sube = computed(() => (v.value?.variacion_pct ?? 0) >= 0);
</script>

<template>
  <ChartCard
    title="Ventas del año"
    :unit="v ? `libro al ${fechaCorta(v.libro_hasta || v.corte)}` : ''"
    :empty="!v"
    empty-text="Sin datos de ventas para este corte."
    data-testid="direccion-ventas"
  >
    <template v-if="v">
      <div class="flex flex-col gap-1">
        <p class="text-xs text-muted-fg">Facturado {{ v.anio }}</p>
        <p class="flex items-baseline gap-1 leading-none">
          <span class="text-sm text-muted-fg">UF</span>
          <AnimatedNumber :value="Math.round(v.facturado_uf)" class="text-4xl font-light text-fg" />
        </p>
        <p :class="['inline-flex items-center gap-1 text-xs font-medium tabular-nums', sube ? 'text-ok' : 'text-bad']" data-ventas-variacion>
          <component :is="sube ? ArrowUpRight : ArrowDownRight" :size="12" aria-hidden="true" />
          {{ sube ? '+' : '−' }}{{ num(Math.abs(v.variacion_pct), 1) }} % frente a {{ v.anio - 1 }} al mismo corte ({{ money(v.mismo_corte_anterior_uf, 'uf') }})
        </p>
      </div>
      <div class="flex flex-col gap-3">
        <MetricInline :label="`${v.anio}`" :value="v.facturado_uf" :max="max" suffix="UF" tone="accent" />
        <MetricInline :label="`${v.anio - 1} al mismo corte`" :value="v.mismo_corte_anterior_uf" :max="max" suffix="UF" tone="neutral" />
      </div>
      <dl class="grid grid-cols-[1fr_auto] gap-x-3 border-t border-border pt-3 text-sm">
        <dt class="text-fg-2">Proyección del año <span class="text-xs text-muted-fg">(lineal, referencial)</span></dt>
        <dd class="tabular-nums text-fg">{{ v.proyeccion_uf == null ? 'Libro incompleto' : ufEntero(v.proyeccion_uf) }}</dd>
      </dl>
      <RouterLink v-if="canAccessSales()" to="/ventas" class="self-start text-sm text-fg underline-offset-4 hover:underline">
        Ver ventas
      </RouterLink>
    </template>
  </ChartCard>
</template>
