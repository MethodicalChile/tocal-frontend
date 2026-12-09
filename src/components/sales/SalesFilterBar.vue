<script setup>
// Barra de filtros de Ventas, fija al hacer scroll. En móvil abre los filtros en un panel lateral.
import { computed, ref } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import { SlidersHorizontal } from '@lucide/vue';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import SalesFilters from './SalesFilters.vue';

const props = defineProps({
  years: { type: Array, default: () => [] },
  rubroList: { type: Array, default: () => [] },
  months: { type: Array, default: () => [] },
  current: { type: Number, default: null },
  loadingYear: { type: Number, default: null },
  canMirror: { type: Boolean, default: false },
});
const year = defineModel('year', { type: Number, default: null });
const rubros = defineModel('rubros', { type: Array, default: () => [] });
const range = defineModel('range', { type: Array, default: null });
const currency = defineModel('currency', { type: String, default: 'uf' });
const mirror = defineModel('mirror', { type: Boolean, default: false });

const desktop = useMediaQuery('(min-width: 768px)');
const open = ref(false);
const active = computed(() => rubros.value.length + (range.value ? 1 : 0));
const rubroText = computed(() => {
  if (!rubros.value.length) return 'Todos los tipos de obra';
  const names = Object.fromEntries(props.rubroList);
  return rubros.value.length <= 2 ? rubros.value.map(k => names[k]).join(' y ') : `${rubros.value.length} tipos de obra`;
});

const seg = on => cn(
  'h-7 rounded-sm px-3 text-sm transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-ring',
  on ? 'bg-muted font-medium text-fg' : 'text-muted-fg hover:text-fg',
);
</script>

<template>
  <div class="sales-filterbar sticky top-12 z-10 -mx-4 border-b border-border bg-canvas px-4 py-3 md:-mx-6 md:px-6 print:hidden" data-testid="ventas-filtros">
    <div class="flex min-w-0 items-start gap-x-6 gap-y-3">
      <SalesFilters
        v-if="desktop"
        v-model:year="year"
        v-model:rubros="rubros"
        v-model:range="range"
        class="min-w-0 flex-1"
        :years="years"
        :rubro-list="rubroList"
        :months="months"
        :currency="currency"
        :current="current"
        :loading-year="loadingYear"
      />
      <div v-else class="flex min-w-0 flex-1 items-center gap-2">
        <Button variant="outline" size="sm" class="shrink-0" @click="open = true">
          <SlidersHorizontal aria-hidden="true" />
          Filtros
          <span v-if="active" class="grid size-5 place-items-center rounded-full bg-naranjo text-xs font-medium text-on-solid tabular-nums">{{ active }}</span>
        </Button>
        <p class="min-w-0 truncate text-sm text-fg-2">
          <span class="font-medium text-fg tabular-nums">{{ year }}</span>
          · {{ rubroText }}
        </p>
      </div>

      <div class="flex shrink-0 flex-col gap-1.5">
        <span id="ventas-moneda" :class="cn('text-xs font-medium text-muted-fg', !desktop && 'sr-only')">Moneda</span>
        <div class="flex items-center gap-2">
          <div role="group" aria-labelledby="ventas-moneda" class="inline-flex h-8 rounded-md border border-input bg-card p-0.5" data-testid="ventas-moneda">
            <button v-for="[key, label] in [['uf', 'UF'], ['clp', '$']]" :key="key" type="button" :class="seg(currency === key && !mirror)" :aria-pressed="currency === key && !mirror" @click="currency = key; mirror = false">
              {{ label }}
            </button>
            <button v-if="canMirror" type="button" :class="seg(mirror)" :aria-pressed="mirror" @click="mirror = !mirror">
              UF y $ lado a lado
            </button>
          </div>
        </div>
      </div>
    </div>

    <Sheet v-model:open="open">
      <SheetContent side="bottom" class="max-h-[88svh] gap-0">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Filtros de ventas</SheetTitle>
          <SheetDescription>Todos los gráficos responden a estos filtros.</SheetDescription>
        </SheetHeader>
        <div class="flex-1 overflow-y-auto p-4">
          <SalesFilters
            v-model:year="year"
            v-model:rubros="rubros"
            v-model:range="range"
            stacked
            :years="years"
            :rubro-list="rubroList"
            :months="months"
            :currency="currency"
            :current="current"
            :loading-year="loadingYear"
          />
        </div>
        <SheetFooter class="border-t border-border">
          <Button @click="open = false">Ver resultados</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
