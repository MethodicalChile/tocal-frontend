<script setup>
// Lo que el administrador de obra mira primero: EDP, saldo, RDI, adicionales, prevención y dotación.
import { RouterLink } from 'vue-router';
import { DOMAINS } from '@/lib/palette';
import Sparkline from '@/components/app/Sparkline.vue';

defineProps({
  // [{ key, label, value, hint, domain, tone, to, bar: [{ value, color }], spark: number[] }]
  items: { type: Array, required: true },
  loading: { type: Boolean, default: false },
});

const dom = d => DOMAINS[d]?.className || '';
const total = bar => bar.reduce((s, x) => s + Number(x.value || 0), 0) || 1;
</script>

<template>
  <section aria-labelledby="obra-hoy-title" class="flex flex-col gap-3" data-testid="obra-hoy">
    <h2 id="obra-hoy-title" class="text-base font-semibold text-fg">Hoy en la obra</h2>
    <ul class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-border bg-border md:grid-cols-3 xl:grid-cols-6" :aria-busy="loading || undefined">
      <li v-for="it in items" :key="it.key" :class="['flex min-w-0 flex-col gap-1.5 bg-card p-3', dom(it.domain)]">
        <component
          :is="it.to ? RouterLink : 'div'"
          :to="it.to || undefined"
          class="flex min-w-0 flex-1 flex-col gap-1.5 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          :class="it.to && 'group'"
        >
          <span class="flex items-start gap-1.5 text-xs text-muted-fg">
            <span class="min-w-0 group-hover:text-fg">{{ it.label }}</span>
          </span>
          <span
            class="truncate text-xl font-semibold leading-tight tabular-nums"
            :class="it.tone === 'bad' ? 'text-bad' : it.tone === 'warn' ? 'text-warn' : 'text-fg'"
          >{{ it.value ?? '—' }}</span>
          <span v-if="it.hint" class="text-xs text-fg-2 tabular-nums">{{ it.hint }}</span>
        </component>
        <div v-if="it.bar?.length" class="flex h-1.5 w-full gap-px overflow-hidden rounded-xs bg-muted" role="img" :aria-label="it.barLabel || it.label">
          <span
            v-for="(s, i) in it.bar.filter(x => x.value > 0)"
            :key="i"
            class="h-full"
            :style="{ width: `${(s.value / total(it.bar)) * 100}%`, backgroundColor: s.color }"
          />
        </div>
        <Sparkline
          v-else-if="it.spark?.length > 1"
          :values="it.spark"
          :width="120"
          :height="20"
          color="var(--dom)"
          :label="it.sparkLabel || it.label"
          type="bar"
        />
      </li>
    </ul>
  </section>
</template>
