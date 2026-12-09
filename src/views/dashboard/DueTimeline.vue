<script setup>
// Vencimientos de los próximos 30 días. El color indica urgencia: rojo vencido, naranjo ≤ 7 días, gris el resto.
import { computed } from 'vue';
import { CalendarClock, CircleDot, ClipboardList, IdCard, MessageSquareText, Receipt, ShieldAlert } from '@lucide/vue';
import { DOMAINS } from '@/lib/palette';
import { fecha } from '@/lib/format';
import { hoy } from '@/lib/hoy';

const props = defineProps({
  items: { type: Array, default: () => [] }, // [{ key, date: 'aaaa-mm-dd', text, domain, typeLabel }]
  days: { type: Number, default: 30 },
});

const DAY = 86400000;
function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
const today = computed(() => startOfDay(hoy()));
const parse = s => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || ''));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

const dated = computed(() =>
  props.items
    .map(it => ({ ...it, d: parse(it.date) }))
    .filter(it => it.d)
    .map(it => ({ ...it, offset: Math.round((it.d - today.value) / DAY) })),
);
const overdue = computed(() => dated.value.filter(it => it.offset < 0));
const upcoming = computed(() => dated.value.filter(it => it.offset >= 0 && it.offset <= props.days).sort((a, b) => a.offset - b.offset));

const strip = computed(() => Array.from({ length: props.days + 1 }, (_, i) => {
  const d = new Date(today.value.getTime() + i * DAY);
  return {
    i,
    day: d.getDate(),
    monthStart: d.getDate() === 1,
    weekend: d.getDay() === 0 || d.getDay() === 6,
    month: d.toLocaleDateString('es-CL', { month: 'short' }).replace('.', ''),
    items: upcoming.value.filter(it => it.offset === i),
  };
}));

// Etiquetas de mes (hoy y cada día 1) sobre 3 columnas; cerca del final se alinean a la derecha.
const monthLabels = computed(() => {
  const out = [];
  for (const c of strip.value) {
    if (c.i !== 0 && !c.monthStart) continue;
    const span = Math.min(3, strip.value.length);
    const start = Math.min(c.i, strip.value.length - span);
    // Si choca con la etiqueta anterior (hoy es fin de mes), manda la del mes nuevo.
    if (out.length && start < out.at(-1).col - 1 + out.at(-1).span) out.pop();
    out.push({ i: c.i, label: c.month, col: start + 1, span, end: start < c.i });
  }
  return out;
});

// Tipo de vencimiento → icono gris (forma, no color).
const ICONS = {
  avance: CalendarClock,
  prevencion: ShieldAlert,
  finanzas: Receipt,
  personas: IdCard,
  calidad: MessageSquareText,
  gerencia: ClipboardList,
};
const iconOf = d => ICONS[d] || CircleDot;
const legend = computed(() => {
  const seen = new Map();
  for (const it of dated.value) {
    const label = it.typeLabel || DOMAINS[it.domain]?.label;
    if (label && !seen.has(label)) seen.set(label, iconOf(it.domain));
  }
  return [...seen.entries()];
});
// Urgencia: a 7 días o menos, naranjo; el resto, gris.
const URGENTE = 7;
const dotTone = offset => (offset < 0 ? 'bg-bad' : offset <= URGENTE ? 'bg-[var(--sev-high)]' : 'bg-[var(--neutral-dot)]');
const cellTone = cell => (cell.i <= URGENTE ? 'bg-[var(--sev-high)] text-fg' : 'bg-[var(--neutral-dot)] text-fg');
// Tooltip y texto accesible de una celda: qué vence ese día.
const cellTitle = cell => {
  if (!cell.items.length) return undefined;
  const d = new Date(today.value.getTime() + cell.i * DAY);
  const dia = d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' }).replace('.', '');
  const lista = cell.items.map(it => it.text).join('; ');
  return `${cell.i === 0 ? 'Hoy, ' : ''}${dia}: ${cell.items.length === 1 ? '1 vencimiento' : `${cell.items.length} vencimientos`}. ${lista}`;
};
const inDays = n => (n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);
</script>

<template>
  <section aria-labelledby="vencimientos-title" class="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4">
    <div class="flex items-baseline justify-between gap-3">
      <h2 id="vencimientos-title" class="text-sm font-semibold text-fg">Vencimientos próximos 30 días</h2>
      <span v-if="overdue.length" class="text-xs font-medium tabular-nums text-bad">{{ overdue.length }} {{ overdue.length === 1 ? 'vencido' : 'vencidos' }}</span>
    </div>

    <!-- Franja de días (desde 640 px). Los meses ocupan 3 columnas y al final se alinean a la derecha. -->
    <div class="grid gap-px max-sm:hidden" :style="{ gridTemplateColumns: `repeat(${strip.length}, minmax(0, 1fr))` }" data-testid="vencimientos-franja">
      <span
        v-for="m in monthLabels"
        :key="`m-${m.i}`"
        :class="['row-start-1 whitespace-nowrap pb-1 text-xs leading-none tabular-nums text-muted-fg', m.end ? 'text-right' : 'text-left']"
        :style="{ gridColumn: `${m.col} / span ${m.span}` }"
        aria-hidden="true"
      >{{ m.label }}</span>
      <div
        v-for="cell in strip"
        :key="cell.i"
        :class="['row-start-2 flex h-11 flex-col items-stretch justify-between py-1', cell.i === 0 ? 'bg-border-strong' : cell.weekend ? 'bg-muted' : 'bg-surface-2']"
        :style="{ gridColumn: cell.i + 1 }"
        :title="cellTitle(cell)"
      >
        <span
          :class="[
            'mx-px grid h-3.5 place-items-center rounded-xs text-xs font-semibold leading-none tabular-nums',
            cell.items.length ? cellTone(cell) : 'bg-transparent',
          ]"
          aria-hidden="true"
        >{{ cell.items.length > 1 ? cell.items.length : '' }}</span>
        <span class="whitespace-nowrap text-center text-xs leading-none tabular-nums" :class="cell.i === 0 ? 'font-semibold text-fg' : cell.items.length ? 'text-fg-2' : 'text-muted-fg'" aria-hidden="true">{{ cell.i === 0 || cell.monthStart || cell.items.length || cell.i % 7 === 0 ? cell.day : '' }}</span>
        <span v-if="cell.items.length" class="sr-only">{{ cellTitle(cell) }}</span>
      </div>
    </div>

    <ul v-if="upcoming.length" class="flex flex-col divide-y divide-border">
      <li v-for="it in upcoming.slice(0, 6)" :key="it.key" class="flex min-h-9 min-w-0 items-center gap-2 text-sm">
        <component :is="iconOf(it.domain)" :size="16" class="shrink-0 text-muted-fg" aria-hidden="true" />
        <span class="min-w-0 flex-1 truncate text-fg" :title="it.text">{{ it.text }}</span>
        <span class="inline-flex shrink-0 items-center gap-1.5 text-xs tabular-nums" :class="it.offset <= URGENTE ? 'font-medium text-fg' : 'text-muted-fg'" :title="fecha(it.date)">
          <span :class="['size-2 shrink-0 rounded-full', dotTone(it.offset)]" aria-hidden="true" />
          {{ inDays(it.offset) }}
        </span>
      </li>
    </ul>
    <p v-else class="text-sm text-muted-fg">Sin vencimientos en los próximos 30 días.</p>

    <div v-if="dated.length" class="flex flex-col gap-1 border-t border-border pt-2 text-xs text-muted-fg">
      <ul class="flex flex-wrap gap-x-3 gap-y-1" aria-label="Urgencia">
        <li class="inline-flex items-center gap-1.5"><span class="size-2 rounded-full bg-bad" aria-hidden="true" />Vencido</li>
        <li class="inline-flex items-center gap-1.5"><span class="size-2 rounded-full bg-[var(--sev-high)]" aria-hidden="true" />{{ URGENTE }} días o menos</li>
        <li class="inline-flex items-center gap-1.5"><span class="size-2 rounded-full bg-[var(--neutral-dot)]" aria-hidden="true" />8 a {{ days }} días</li>
      </ul>
      <ul v-if="legend.length" class="flex flex-wrap gap-x-3 gap-y-1" aria-label="Tipo">
        <li v-for="[label, icon] in legend" :key="label" class="inline-flex items-center gap-1.5">
          <component :is="icon" :size="14" aria-hidden="true" />{{ label }}
        </li>
      </ul>
    </div>
  </section>
</template>
