<script setup>
// Línea de tiempo de un registro: qué pasó, quién y cuándo. items: [{ id?, fecha, accion, autor?, nota? }].
import { dateTime, fecha as fmtFecha } from '@/lib/format';

defineProps({
  items: { type: Array, default: () => [] },
  label: { type: String, default: 'Historial' },
  emptyText: { type: String, default: 'Sin movimientos todavía.' },
});

const when = f => (String(f || '').length > 10 ? dateTime(f) : fmtFecha(f));
</script>

<template>
  <section :aria-label="label" class="flex flex-col gap-2">
    <h3 class="text-sm font-medium text-fg">{{ label }}</h3>
    <ol v-if="items.length" v-auto-animate class="flex flex-col" data-testid="timeline">
      <li
        v-for="(e, i) in items"
        :key="e.id || `${e.fecha}-${i}`"
        class="relative grid grid-cols-[12px_minmax(0,1fr)] gap-x-2.5 pb-3 last:pb-0"
      >
        <span
          v-if="i < items.length - 1"
          class="absolute top-3 bottom-0 left-[5px] w-px bg-border"
          aria-hidden="true"
        />
        <span
          class="relative mt-1 size-[11px] rounded-full border-2"
          :class="i === items.length - 1 ? 'border-fg bg-fg' : 'border-border-strong bg-card'"
          aria-hidden="true"
        />
        <div class="flex min-w-0 flex-col gap-0.5">
          <p class="text-sm leading-snug text-fg">{{ e.accion }}</p>
          <p class="text-xs text-muted-fg tabular-nums">
            {{ when(e.fecha) }}<template v-if="e.autor"> · {{ e.autor }}</template>
          </p>
          <p v-if="e.nota" class="text-xs leading-snug text-fg-2">{{ e.nota }}</p>
        </div>
      </li>
    </ol>
    <p v-else class="text-sm text-muted-fg">{{ emptyText }}</p>
  </section>
</template>
