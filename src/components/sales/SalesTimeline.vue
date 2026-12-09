<script setup>
// Línea de tiempo por mes con un rango que se arrastra; cada borde se mueve también con el teclado. Sin rango = todos los meses.
import { computed, ref, useId } from 'vue';
import { X } from '@lucide/vue';
import { DATA, STAGGER_TOPE, cssTiempos, stagger, useChartEntrance } from '@/lib/chartMotion';
import { MESES, money } from './salesModel';

const props = defineProps({
  months: { type: Array, required: true },
  currency: { type: String, default: 'uf' },
  current: { type: Number, default: null },
  compact: { type: Boolean, default: false },
});
const range = defineModel({ type: Array, default: null });

const track = ref(null);
const labelId = `rango-${useId()}`;
const n = computed(() => props.months.length);
const lo = computed(() => (range.value ? range.value[0] : 0));
const hi = computed(() => (range.value ? range.value[1] : Math.max(0, n.value - 1)));
const max = computed(() => Math.max(1, ...props.months.map(m => Math.abs(Number(m[props.currency]) || 0))));
const total = computed(() => props.months.slice(lo.value, hi.value + 1).reduce((t, m) => t + (Number(m[props.currency]) || 0), 0));
const label = i => {
  const m = props.months[i];
  return m ? `${MESES[m.month]} ${m.year}` : '';
};
const rangeText = computed(() => `${label(lo.value)} – ${label(hi.value)}`);
const years = computed(() => [...new Set(props.months.map(m => m.year))]);

const entrada = useChartEntrance(track, {
  id: 'ventas-linea-de-tiempo',
  ready: () => props.months.length > 0,
  total: DATA + STAGGER_TOPE,
  auto: true,
});
const paso = computed(() => Math.min(STAGGER_TOPE / Math.max(1, n.value - 1), 24));
const barDelay = i => `${entrada.animar.value ? stagger(i, paso.value) : 0}ms`;

function set(a, b) {
  const x = Math.max(0, Math.min(a, b));
  const y = Math.min(n.value - 1, Math.max(a, b));
  range.value = x === 0 && y === n.value - 1 ? null : [x, y];
}

// Arrastre sobre la pista: crea el rango desde el mes donde parte.
let drag = null;
function indexAt(clientX) {
  const r = track.value.getBoundingClientRect();
  return Math.max(0, Math.min(n.value - 1, Math.floor(((clientX - r.left) / r.width) * n.value)));
}
function onDown(e) {
  if (e.button != null && e.button !== 0) return;
  const i = indexAt(e.clientX);
  const edge = e.target?.dataset?.edge;
  drag = edge === 'lo' ? { fixed: hi.value } : edge === 'hi' ? { fixed: lo.value } : { fixed: i };
  track.value.setPointerCapture?.(e.pointerId);
  if (!edge) set(i, i);
  e.preventDefault();
}
function onMove(e) {
  if (!drag) return;
  set(drag.fixed, indexAt(e.clientX));
}
function onUp(e) {
  drag = null;
  track.value?.releasePointerCapture?.(e.pointerId);
}

function onKey(edge, e) {
  const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -12, PageUp: 12 }[e.key];
  let a = lo.value;
  let b = hi.value;
  if (step) {
    if (edge === 'lo') a = Math.min(b, Math.max(0, a + step));
    else b = Math.max(a, Math.min(n.value - 1, b + step));
  } else if (e.key === 'Home') {
    if (edge === 'lo') a = 0; else b = a;
  } else if (e.key === 'End') {
    if (edge === 'lo') a = b; else b = n.value - 1;
  } else return;
  e.preventDefault();
  set(a, b);
}

const pctLeft = i => `${(i / n.value) * 100}%`;
</script>

<template>
  <div class="flex min-w-0 flex-col gap-1.5" data-testid="ventas-timeline">
    <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <span :id="labelId" class="text-xs font-medium text-muted-fg">Rango de fechas</span>
      <span class="flex items-center gap-2 text-xs tabular-nums text-fg-2">
        <span data-testid="ventas-rango">{{ rangeText }}</span>
        <span class="font-medium text-fg" data-testid="ventas-rango-total">{{ money(total, currency) }}</span>
        <button
          v-if="range"
          type="button"
          class="inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-muted-fg transition-colors duration-100 hover:bg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
          @click="range = null"
        >
          <X :size="12" aria-hidden="true" />
          Todo
        </button>
      </span>
    </div>
    <div
      ref="track"
      role="group"
      :aria-labelledby="labelId"
      :class="['timeline-track relative flex touch-none select-none items-end gap-px rounded-sm border border-border bg-card px-px pt-1', compact ? 'h-10' : 'h-12', entrada.mostrar.value && 'is-shown']"
      :style="cssTiempos(entrada.animar.value ? entrada.retraso.value : 0)"
      :data-entrada="entrada.estado.value"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
    >
      <span
        v-for="(m, i) in months"
        :key="m.key"
        :class="['timeline-bar relative min-w-0 flex-1 rounded-t-[1px]', m.year === current ? 'is-current' : '', i >= lo && i <= hi ? 'is-in' : 'is-out', m.month === 0 && i > 0 ? 'is-year' : '']"
        :style="{ height: `${Math.max(m[currency] ? 6 : 0, (Math.abs(Number(m[currency]) || 0) / max) * 100)}%`, '--d': barDelay(i) }"
        :title="`${label(i)}: ${money(m[currency], currency)}`"
        aria-hidden="true"
      />
      <span class="timeline-sel pointer-events-none absolute inset-y-0" :style="{ left: pctLeft(lo), width: `${((hi - lo + 1) / n) * 100}%` }" aria-hidden="true" />
      <span
        v-for="edge in ['lo', 'hi']"
        :key="edge"
        role="slider"
        tabindex="0"
        :data-edge="edge"
        :aria-label="edge === 'lo' ? 'Inicio del rango' : 'Fin del rango'"
        :aria-valuemin="0"
        :aria-valuemax="n - 1"
        :aria-valuenow="edge === 'lo' ? lo : hi"
        :aria-valuetext="label(edge === 'lo' ? lo : hi)"
        class="timeline-handle absolute inset-y-0 z-10 w-3 cursor-ew-resize focus-visible:outline-2 focus-visible:outline-ring"
        :style="{ left: edge === 'lo' ? `calc(${pctLeft(lo)} - 6px)` : `calc(${pctLeft(hi + 1)} - 6px)` }"
        @keydown="onKey(edge, $event)"
      />
    </div>
    <div class="relative h-4 text-[11px] tabular-nums text-muted-fg" aria-hidden="true">
      <span v-for="(y, k) in years" :key="y" class="absolute top-0" :style="{ left: pctLeft(k * 12) }">{{ y }}</span>
    </div>
  </div>
</template>

<style scoped>
.timeline-bar {
  background: color-mix(in srgb, var(--d-finanzas) 55%, var(--surface));
  transition: background-color 100ms cubic-bezier(.2, 0, 0, 1), opacity 100ms cubic-bezier(.2, 0, 0, 1);
}
.timeline-bar.is-current {
  background: var(--naranjo);
}
.timeline-bar.is-out {
  opacity: 0.2;
}
.timeline-bar.is-year::before {
  content: '';
  position: absolute;
  left: -1px;
  bottom: 0;
  height: 2.5rem;
  border-left: 1px solid var(--border);
}
.timeline-sel {
  /* Sin tinte ni borde: el rango se lee por las manijas y por los meses de afuera atenuados. */
  transition: left 160ms cubic-bezier(.2, 0, 0, 1), width 160ms cubic-bezier(.2, 0, 0, 1);
}
.timeline-handle::before {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 5px;
  width: 2px;
  background: var(--fg);
}
.timeline-handle::after {
  content: '';
  position: absolute;
  top: 25%;
  bottom: 25%;
  left: 3px;
  width: 6px;
  border-radius: 2px;
  background: var(--fg);
}
.timeline-handle:hover::after,
.timeline-handle:focus-visible::after {
  background: var(--naranjo);
}
@media (prefers-reduced-motion: no-preference) {
  .timeline-bar {
    transform-origin: bottom;
  }
  .timeline-track:not(.is-shown) .timeline-bar {
    transform: scaleY(0);
  }
  .timeline-track .timeline-bar {
    transition: background-color 100ms cubic-bezier(.2, 0, 0, 1), opacity 100ms cubic-bezier(.2, 0, 0, 1),
      transform var(--cm-data) var(--cm-ease) calc(var(--cm-retraso) + var(--d, 0ms));
  }
}
@media (prefers-reduced-motion: reduce) {
  .timeline-bar,
  .timeline-sel {
    transition: none;
  }
}
</style>
