<script setup>
// Avance por partida agrupado como el presupuesto, desplegable. "Solo atrasadas" filtra y abre los grupos con atraso.
import { computed, ref } from 'vue';
import { RouterLink } from 'vue-router';
import { AnimatePresence, motion } from 'motion-v';
import { ChevronDown } from '@lucide/vue';
import { EASE, useReducedMotion } from '@/lib/motion';
import { num, obraPath, percent } from '@/lib/format';
import StatusPill from '@/components/app/StatusPill.vue';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';

const props = defineProps({
  activities: { type: Array, default: () => [] },
  obraId: { type: String, required: true },
  editable: { type: Boolean, default: false },
  color: { type: String, default: 'var(--d-avance)' },
});

const reduced = useReducedMotion();
const STATUS = { ok: ['Al día', 'ok'], atraso: ['Atrasada', 'bad'], pendiente: ['Pendiente', 'neutral'] };

// Grupos en el orden de la API: una fila de grupo y, a continuación, sus partidas.
const grupos = computed(() => {
  const out = [];
  for (const a of props.activities) {
    if (a.group || !out.length) out.push({ a: a.group ? a : null, hijos: a.group ? [] : [a] });
    else out.at(-1).hijos.push(a);
  }
  return out.map((g, i) => ({ ...g, key: g.a?.obj?.id ?? `g${i}`, atrasadas: g.hijos.filter(h => h.late).length }));
});
const totalAtrasadas = computed(() => grupos.value.reduce((t, g) => t + g.atrasadas, 0));

const soloAtrasadas = ref(false);
const abiertos = ref(new Set());
const visibles = computed(() => (soloAtrasadas.value ? grupos.value.filter(g => g.atrasadas) : grupos.value));
const estaAbierto = g => soloAtrasadas.value ? Boolean(g.atrasadas) || abiertos.value.has(g.key) : abiertos.value.has(g.key);
function alternar(g) {
  const s = new Set(abiertos.value);
  s.has(g.key) ? s.delete(g.key) : s.add(g.key);
  abiertos.value = s;
}
const todosAbiertos = computed(() => visibles.value.every(estaAbierto));
function alternarTodos() {
  abiertos.value = todosAbiertos.value ? new Set() : new Set(grupos.value.map(g => g.key));
}
const hijosVisibles = g => (soloAtrasadas.value ? g.hijos.filter(h => h.late) : g.hijos);

const pesoTxt = p => (p == null ? '' : percent(Number(p) * 100, 0));
const panel = { initial: { height: 0, opacity: 0 }, animate: { height: 'auto', opacity: 1 }, exit: { height: 0, opacity: 0 } };
const trans = computed(() => (reduced.value ? { duration: 0 } : { duration: 0.28, ease: EASE }));
</script>

<template>
  <section aria-labelledby="partidas-title" class="flex min-w-0 flex-col rounded-lg border border-border bg-card" data-testid="avance-partidas">
    <header class="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
      <div class="flex items-baseline gap-2">
        <h2 id="partidas-title" class="text-sm font-semibold text-fg">Avance por partida</h2>
        <span v-if="totalAtrasadas" class="text-xs font-medium text-bad">{{ totalAtrasadas === 1 ? '1 atrasada' : `${num(totalAtrasadas)} atrasadas` }}</span>
      </div>
      <div class="flex items-center gap-4">
        <div class="flex items-center gap-2">
          <Switch id="partidas-atrasadas" v-model="soloAtrasadas" :disabled="!totalAtrasadas" />
          <Label for="partidas-atrasadas" class="text-sm font-normal text-fg-2">Solo atrasadas</Label>
        </div>
        <button type="button" class="text-sm text-link hover:underline" @click="alternarTodos">{{ todosAbiertos ? 'Plegar todo' : 'Desplegar todo' }}</button>
      </div>
    </header>

    <ul class="flex flex-col divide-y divide-border">
      <li v-for="g in visibles" :key="g.key">
        <button
          v-if="g.a"
          type="button"
          class="group grid w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-5 py-3 text-left outline-none transition-colors hover:bg-layer-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:grid-cols-[2rem_minmax(0,1fr)_minmax(0,14rem)_auto]"
          :aria-expanded="estaAbierto(g)"
          @click="alternar(g)"
        >
          <span class="grid size-7 place-items-center rounded-md bg-surface-2 text-xs font-semibold tabular-nums text-fg-2">{{ g.a.obj?.item }}</span>
          <span class="flex min-w-0 flex-col">
            <span class="truncate text-sm font-medium text-fg">{{ g.a.obj?.descripcion }}</span>
            <span class="text-xs text-muted-fg">
              peso {{ pesoTxt(g.a.obj?.peso) }} · {{ g.hijos.length }} {{ g.hijos.length === 1 ? 'partida' : 'partidas' }}
              <span v-if="g.atrasadas" class="font-medium text-bad"> · {{ g.atrasadas }} atrasada{{ g.atrasadas === 1 ? '' : 's' }}</span>
            </span>
          </span>
          <span class="col-span-3 flex flex-col gap-1 sm:col-span-1">
            <span class="relative h-2.5 rounded-full bg-muted" role="img" :aria-label="`Real ${percent(g.a.real)} de ${percent(g.a.programado)} programado`">
              <span class="partida-barra absolute inset-y-0 left-0 rounded-full" :style="{ width: `${Math.min(100, g.a.real)}%`, backgroundColor: g.atrasadas ? 'var(--bad)' : color }" />
              <span class="absolute -top-1 -bottom-1 w-0.5 bg-fg" :style="{ left: `calc(${Math.min(100, g.a.programado)}% - 1px)` }" aria-hidden="true" />
            </span>
            <span class="flex justify-between text-[11px] tabular-nums text-muted-fg"><span class="text-fg">{{ percent(g.a.real) }}</span><span>prog. {{ percent(g.a.programado) }}</span></span>
          </span>
          <ChevronDown :size="16" class="col-start-3 row-start-1 text-muted-fg transition-transform duration-200 sm:col-start-4" :class="estaAbierto(g) && 'rotate-180'" aria-hidden="true" />
        </button>

        <AnimatePresence>
          <motion.ul v-if="!g.a || estaAbierto(g)" v-bind="panel" :transition="trans" class="overflow-hidden bg-surface-2/50">
            <li v-for="hijo in hijosVisibles(g)" :key="hijo.obj?.id" class="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-5 py-2.5 sm:grid-cols-[2rem_minmax(0,1fr)_minmax(0,14rem)_auto]">
              <span class="text-right text-xs tabular-nums text-muted-fg">{{ hijo.obj?.item }}</span>
              <component
                :is="editable ? RouterLink : 'span'"
                v-bind="editable ? { to: `${obraPath(obraId, 'actividad')}/${hijo.obj?.id}` } : {}"
                class="truncate text-sm text-fg-2"
                :class="editable && 'underline-offset-4 hover:text-fg hover:underline'"
                :title="hijo.obj?.descripcion"
              >{{ hijo.obj?.descripcion }}</component>
              <span class="col-span-3 flex items-center gap-2 sm:col-span-1">
                <span class="relative h-1.5 flex-1 rounded-full bg-muted">
                  <span class="partida-barra absolute inset-y-0 left-0 rounded-full" :style="{ width: `${Math.min(100, hijo.real)}%`, backgroundColor: hijo.late ? 'var(--bad)' : color }" />
                  <span class="absolute -top-0.5 -bottom-0.5 w-0.5 bg-fg" :style="{ left: `calc(${Math.min(100, hijo.programado)}% - 1px)` }" aria-hidden="true" />
                </span>
                <span class="w-20 text-right text-[11px] tabular-nums text-muted-fg"><span class="text-fg">{{ percent(hijo.real) }}</span> / {{ percent(hijo.programado) }}</span>
              </span>
              <StatusPill
                v-if="hijo.late || STATUS[hijo.obj?.status]"
                class="col-start-3 row-start-1 sm:col-start-4"
                :label="(hijo.late ? STATUS.atraso : STATUS[hijo.obj.status])[0]"
                :tone="(hijo.late ? STATUS.atraso : STATUS[hijo.obj.status])[1]"
              />
            </li>
          </motion.ul>
        </AnimatePresence>
      </li>
    </ul>

    <p class="flex flex-wrap gap-x-4 gap-y-1 border-t border-border px-5 py-3 text-xs text-muted-fg">
      <span class="inline-flex items-center gap-1.5"><span class="h-2 w-3 rounded-full" :style="{ backgroundColor: color }" aria-hidden="true" />Real</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-2 w-3 rounded-full bg-bad" aria-hidden="true" />Con atraso</span>
      <span class="inline-flex items-center gap-1.5"><span class="h-3 w-0.5 bg-fg" aria-hidden="true" />Programado</span>
    </p>
  </section>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .partida-barra {
    animation: partida-crece 700ms var(--ease-emph) both;
    transform-origin: left;
  }
}
@keyframes partida-crece {
  from { transform: scaleX(0); }
}
</style>
