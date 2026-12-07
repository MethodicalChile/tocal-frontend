<script setup>
// KPI de Ventas: facturado del año, variación, promedio mensual y proyección.
import { ArrowDownRight, ArrowRight, ArrowUpRight } from '@lucide/vue';
import AnimatedNumber from '@/components/app/AnimatedNumber.vue';
import { money } from './salesModel';

defineProps({
  items: { type: Array, required: true },
});

const prefix = cur => (cur === 'clp' ? '$' : 'UF ');
const arrow = v => (v > 0 ? ArrowUpRight : v < 0 ? ArrowDownRight : ArrowRight);
const signOf = v => (v > 0 ? '+' : v < 0 ? '−' : '±');
</script>

<template>
  <ul class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border xl:grid-cols-4" data-testid="ventas-kpis">
    <li
      v-for="k in items"
      :key="k.key"
      class="sales-kpi flex min-w-0 flex-col gap-2 bg-card p-4"
      :data-kpi="k.key"
    >
      <h3 class="truncate text-sm font-normal text-muted-fg">{{ k.label }}</h3>
      <p class="flex min-w-0 items-baseline gap-1.5 text-2xl font-light leading-none text-fg tabular-nums sm:text-3xl">
        <template v-if="k.kind === 'pct'">
          <template v-if="k.value != null">
            <component
              :is="arrow(k.value)"
              :size="18"
              :class="['shrink-0 self-center', k.value < 0 ? 'text-bad' : k.value > 0 ? 'text-ok' : 'text-muted-fg']"
              aria-hidden="true"
            />
            <AnimatedNumber :value="Math.abs(k.value)" :decimals="1" :prefix="signOf(k.value)" suffix=" %" :from-zero="false" :class="k.value < 0 ? 'text-bad' : k.value > 0 ? 'text-ok' : ''" />
          </template>
          <span v-else class="text-muted-fg">—</span>
        </template>
        <template v-else-if="k.value != null">
          <AnimatedNumber :value="Math.round(k.value)" :prefix="prefix(k.currency)" class="truncate" />
        </template>
        <span v-else class="text-base font-medium text-muted-fg">{{ k.empty || '—' }}</span>
      </p>
      <p class="flex min-h-4 flex-col gap-0.5 text-xs text-muted-fg tabular-nums">
        <span v-if="k.alt != null">{{ money(k.alt, k.currency === 'clp' ? 'uf' : 'clp') }}</span>
        <span v-if="k.hint">{{ k.hint }}</span>
      </p>
    </li>
  </ul>
</template>

<style scoped>
.sales-kpi {
  transition: border-color 160ms cubic-bezier(.2, 0, 0, 1);
}
@media (prefers-reduced-motion: reduce) {
  .sales-kpi {
    transition: none;
  }
}
</style>
