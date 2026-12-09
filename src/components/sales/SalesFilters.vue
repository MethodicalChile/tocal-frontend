<script setup>
// Segmentadores de Ventas: año (uno a la vez), tipo de obra (varios) y línea de tiempo.
import { computed } from 'vue';
import { cn } from '@/lib/utils';
import SalesTimeline from './SalesTimeline.vue';

const props = defineProps({
  years: { type: Array, default: () => [] },
  rubroList: { type: Array, default: () => [] },
  months: { type: Array, default: () => [] },
  currency: { type: String, default: 'uf' },
  current: { type: Number, default: null },
  loadingYear: { type: Number, default: null },
  stacked: { type: Boolean, default: false },
});
const year = defineModel('year', { type: Number, default: null });
const rubros = defineModel('rubros', { type: Array, default: () => [] });
const range = defineModel('range', { type: Array, default: null });

const sortedYears = computed(() => [...props.years].map(Number).sort((a, b) => a - b));

function toggleRubro(key) {
  const set = new Set(rubros.value);
  if (set.has(key)) set.delete(key); else set.add(key);
  // Todos marcados equivale a sin filtro, como el segmentador del Excel.
  rubros.value = set.size === props.rubroList.length ? [] : props.rubroList.map(([k]) => k).filter(k => set.has(k));
}

const chip = active => cn(
  'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-sm tabular-nums transition-colors duration-100',
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring',
  active ? 'border-fg bg-fg font-medium text-surface' : 'border-border bg-card text-fg-2 hover:border-border-strong hover:text-fg',
);
</script>

<template>
  <div :class="cn('min-w-0 gap-x-6 gap-y-3', stacked ? 'grid grid-cols-1' : 'flex flex-wrap items-start')">
    <div class="flex min-w-0 flex-col gap-1.5">
      <span id="ventas-filtro-anio" class="text-xs font-medium text-muted-fg">Año</span>
      <div role="group" aria-labelledby="ventas-filtro-anio" :class="cn('flex gap-1', stacked ? 'flex-wrap' : 'overflow-x-auto pb-0.5')" data-testid="ventas-anios">
        <button
          v-for="y in sortedYears"
          :key="y"
          type="button"
          :class="chip(y === year)"
          :aria-pressed="y === year"
          :aria-busy="loadingYear === y || undefined"
          @click="year = y"
        >
          {{ y }}
        </button>
      </div>
    </div>

    <div class="flex min-w-0 flex-col gap-1.5">
      <span id="ventas-filtro-rubro" class="text-xs font-medium text-muted-fg">Tipo de obra</span>
      <div role="group" aria-labelledby="ventas-filtro-rubro" class="flex flex-wrap gap-1" data-testid="ventas-rubros">
        <button type="button" :class="chip(!rubros.length)" :aria-pressed="!rubros.length" @click="rubros = []">Todos</button>
        <button
          v-for="[key, name] in rubroList"
          :key="key"
          type="button"
          :class="chip(rubros.includes(key))"
          :aria-pressed="rubros.includes(key)"
          :data-rubro="key"
          @click="toggleRubro(key)"
        >
          <span class="size-2.5 shrink-0 rounded-xs" :style="{ backgroundColor: `var(--rubro-${key})` }" aria-hidden="true" />
          {{ name }}
        </button>
      </div>
    </div>

    <SalesTimeline
      v-if="months.length"
      v-model="range"
      :class="stacked ? '' : 'min-w-[18rem] flex-1'"
      :months="months"
      :currency="currency"
      :current="current"
      :compact="!stacked"
    />
  </div>
</template>
