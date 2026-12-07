<script setup>
// Hitos en línea de tiempo vertical (verde cumplido, rojo atrasado, gris pendiente), con el % ya conciliado con sus partidas.
import { fecha, percent } from '@/lib/format';
import StatusPill from '@/components/app/StatusPill.vue';

defineProps({
  hitos: { type: Array, default: () => [] },
});

const ESTADO = { ok: ['Cumplido', 'ok', 'bg-sev-ok'], atraso: ['Atrasado', 'bad', 'bg-sev-bad'], pendiente: ['Pendiente', 'neutral', 'bg-neutral-dot'] };
const pct = v => (v == null ? null : Number(v) * 100);
</script>

<template>
  <section aria-labelledby="hitos-title" class="flex min-w-0 flex-col rounded-lg border border-border bg-card" data-testid="avance-hitos">
    <header class="border-b border-border px-5 py-4">
      <h2 id="hitos-title" class="text-sm font-semibold text-fg">Hitos</h2>
    </header>
    <ol class="flex flex-col px-5 py-4">
      <li v-for="(m, i) in hitos" :key="m.id" class="relative grid grid-cols-[1rem_minmax(0,1fr)] gap-x-3 pb-5 last:pb-0">
        <span v-if="i < hitos.length - 1" class="absolute top-4 bottom-0 left-[7px] w-0.5 bg-border" aria-hidden="true" />
        <span class="relative mt-1 size-4 rounded-full border-[3px] border-card ring-1 ring-border" :class="ESTADO[m.status]?.[2] || 'bg-neutral-dot'" aria-hidden="true" />
        <div class="flex min-w-0 flex-col gap-1.5">
          <div class="flex items-start justify-between gap-2">
            <p class="text-sm font-medium text-fg">{{ m.descripcion }}</p>
            <StatusPill v-if="ESTADO[m.status]" class="shrink-0" :label="ESTADO[m.status][0]" :tone="ESTADO[m.status][1]" />
          </div>
          <p class="text-xs tabular-nums text-muted-fg">{{ fecha(m.inicio) }} → {{ fecha(m.fin) }}</p>
          <div v-if="pct(m.programado_pct) != null" class="flex items-center gap-2">
            <span class="relative h-1.5 flex-1 rounded-full bg-muted">
              <span class="absolute inset-y-0 left-0 rounded-full" :class="m.status === 'atraso' ? 'bg-bad' : m.status === 'ok' ? 'bg-ok' : 'bg-fg-2'" :style="{ width: `${Math.min(100, pct(m.real_pct) ?? 0)}%` }" />
              <span class="absolute -top-0.5 -bottom-0.5 w-0.5 bg-fg" :style="{ left: `calc(${Math.min(100, pct(m.programado_pct))}% - 1px)` }" aria-hidden="true" />
            </span>
            <span class="w-24 text-right text-[11px] tabular-nums text-muted-fg"><span class="text-fg">{{ percent(pct(m.real_pct) ?? 0) }}</span> / {{ percent(pct(m.programado_pct)) }}</span>
          </div>
        </div>
      </li>
    </ol>
  </section>
</template>
