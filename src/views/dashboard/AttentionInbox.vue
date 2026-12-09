<script setup>
// Bandeja "Requiere tu atención" desde lib/pendientes, agrupada por urgencia.
// items: [{ key, icon, text, obra, when, tone, to, domain, person, cargo, daysLate, dueToday, priority }]
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { AnimatePresence, motion } from 'motion-v';
import { EASE, useReducedMotion } from '@/lib/motion';
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { ArrowRight } from '@lucide/vue';
import EmptyState from '@/components/app/EmptyState.vue';
import PersonAvatar from '@/components/app/PersonAvatar.vue';

const props = defineProps({
  items: { type: Array, default: () => [] },
  // Totales de la fuente única (los ítems son solo los primeros).
  total: { type: Number, default: 0 },
  vencidos: { type: Number, default: 0 },
  hoy: { type: Number, default: 0 },
  loading: { type: Boolean, default: false },
});

const reduced = useReducedMotion();
const enter = i => ({ duration: 0.2, ease: EASE, delay: Math.min(i, 8) * 0.05 });
const leave = { duration: 0.2, ease: EASE };

const proximos = computed(() => Math.max(0, props.total - props.vencidos - props.hoy));
const resumen = computed(() => [
  { key: 'vencidos', label: props.vencidos === 1 ? 'vencido' : 'vencidos', n: props.vencidos, bar: 'bg-sev-bad', text: 'text-bad' },
  { key: 'hoy', label: 'vence hoy', n: props.hoy, bar: 'bg-sev-warn', text: 'text-warn' },
  { key: 'proximos', label: proximos.value === 1 ? 'próximo' : 'próximos', n: proximos.value, bar: 'bg-neutral-dot', text: 'text-fg-2' },
]);

// Grupo de cada ítem: urgente (vencido o prioritario), hoy o próximo.
const GRUPOS = [
  { key: 'urgentes', label: 'Vencidos y prioritarios', dot: 'bg-sev-bad' },
  { key: 'hoy', label: 'Vencen hoy', dot: 'bg-sev-warn' },
  { key: 'proximos', label: 'Próximos', dot: 'bg-neutral-dot' },
];
const grupoDe = item => (item.daysLate || item.priority ? 'urgentes' : item.dueToday ? 'hoy' : 'proximos');
const grupos = computed(() => GRUPOS
  .map(g => ({ ...g, items: props.items.filter(i => grupoDe(i) === g.key) }))
  .filter(g => g.items.length));

// Plazo en la columna derecha: cifra arriba y unidad abajo.
function plazo(item) {
  if (item.daysLate) return { n: item.daysLate, sub: item.daysLate === 1 ? 'día atraso' : 'días atraso', cls: 'text-bad' };
  if (item.dueToday) return { n: 'Hoy', sub: '', cls: 'text-warn' };
  if (item.when) return { n: '', sub: item.when, cls: item.tone === 'bad' ? 'text-bad' : item.tone === 'warn' ? 'text-warn' : 'text-muted-fg' };
  return null;
}
// Índice global de cada ítem, para escalonar la entrada en el orden de la lista.
const orden = computed(() => new Map(props.items.map((it, i) => [it.key, i])));
</script>

<template>
  <section aria-labelledby="atencion-title" class="flex min-w-0 flex-col rounded-lg border border-border bg-card" data-testid="panel-pendientes">
    <!-- Encabezado: título, "Ver todos" y el resumen con barra segmentada. -->
    <div class="flex flex-col gap-2.5 border-b border-border px-5 pb-4 pt-4">
      <div class="flex items-center justify-between gap-3">
        <h2 id="atencion-title" class="min-w-0 truncate text-sm font-semibold text-fg">Requiere tu atención</h2>
        <RouterLink to="/pendientes" class="-mr-2 inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 text-sm text-link outline-none hover:bg-layer-hover hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          Ver todos<span v-if="total > items.length" class="tabular-nums text-muted-fg">({{ total }})</span>
        </RouterLink>
      </div>
      <template v-if="total">
        <span class="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
          <span
            v-for="r in resumen.filter(x => x.n > 0)"
            :key="r.key"
            class="h-full"
            :class="r.bar"
            :style="{ flexGrow: r.n, flexBasis: 0 }"
          />
        </span>
        <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-fg" aria-label="Resumen de pendientes">
          <li v-for="r in resumen" :key="r.key" class="inline-flex items-center gap-1.5">
            <span class="size-1.5 rounded-full" :class="r.bar" aria-hidden="true" />
            <span class="font-medium tabular-nums" :class="r.n ? r.text : 'text-muted-fg'">{{ r.n }}</span>{{ r.label }}
          </li>
        </ul>
      </template>
    </div>

    <TocalLoader v-if="loading && !items.length" variante="bloque" texto="Cargando pendientes" alto="132px" />

    <div v-else-if="items.length" class="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-6 lg:[mask-image:linear-gradient(to_bottom,black_calc(100%-32px),transparent)]" data-testid="atencion">
      <section v-for="g in grupos" :key="g.key" :aria-label="g.label" class="flex flex-col">
        <h3 class="sticky top-0 z-10 flex items-center gap-2 bg-card px-2 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wide text-muted-fg">
          <span class="size-1.5 rounded-full" :class="g.dot" aria-hidden="true" />
          {{ g.label }}<span class="font-normal tabular-nums">{{ g.items.length }}</span>
        </h3>
        <ul class="flex flex-col gap-0.5">
          <AnimatePresence :initial="!reduced">
          <motion.li
            v-for="item in g.items"
            :key="item.key"
            :initial="reduced ? false : { opacity: 0, y: 6 }"
            :animate="{ opacity: 1, y: 0, height: 'auto' }"
            :exit="reduced ? undefined : { opacity: 0, height: 0, transition: leave }"
            :transition="reduced ? { duration: 0 } : enter(orden.get(item.key) ?? 0)"
            class="overflow-clip [overflow-clip-margin:4px]"
          >
            <RouterLink
              :to="item.to"
              class="group grid grid-cols-[16px_minmax(0,1fr)_auto] items-start gap-x-3 rounded-md px-2 py-2.5 outline-none transition-colors duration-100 hover:bg-layer-hover focus-visible:ring-2 focus-visible:ring-ring"
            >
              <component :is="item.icon" :size="16" class="mt-0.5 text-muted-fg" aria-hidden="true" />
              <span class="flex min-w-0 flex-col gap-1">
                <span class="line-clamp-2 text-sm leading-5 text-fg group-hover:underline" :title="item.text">
                  <span v-if="item.priority" class="mr-1.5 inline-flex -translate-y-px items-center rounded-sm bg-bad px-1 py-px align-middle text-[10px] font-semibold uppercase tracking-wide text-on-solid">Prioritario</span>{{ item.text }}
                </span>
                <span class="flex min-w-0 items-center gap-1.5 text-xs text-muted-fg">
                  <PersonAvatar v-if="item.person" :name="item.person" :cargo="item.cargo" :size="16" />
                  <span class="truncate">{{ [item.person, item.obra].filter(Boolean).join(' · ') || '—' }}</span>
                </span>
              </span>
              <span v-if="plazo(item)" class="flex min-w-12 flex-col items-end text-right leading-tight" :class="plazo(item).cls">
                <span v-if="plazo(item).n !== ''" class="text-sm font-semibold tabular-nums">{{ plazo(item).n }}</span>
                <span v-if="plazo(item).sub" class="whitespace-nowrap text-[11px]" :class="plazo(item).n !== '' && 'text-muted-fg'">{{ plazo(item).sub }}</span>
              </span>
              <ArrowRight v-else :size="14" class="mt-0.5 text-muted-fg transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </RouterLink>
          </motion.li>
          </AnimatePresence>
        </ul>
      </section>
    </div>

    <EmptyState
      v-else
      class="p-5"
      brand
      title="Nada pendiente"
      description="No hay acuerdos, compromisos, medidas ni documentos por vencer."
    />
  </section>
</template>
