<script setup>
// Maqueta: modo reunión, obra por obra (← / →).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, ChevronLeft, ChevronRight, NotebookPen } from '@lucide/vue';
import { fecha, num, percent } from '@/lib/format';

// Concordancia: "1 evento", "2 eventos"; "1 medida vencida", "3 medidas vencidas".
const sustantivo = (n, uno, varios) => (Number(n) === 1 ? uno : varios);
import { cn } from '@/lib/utils';
import PageHeader from '@/components/app/PageHeader.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import MetricInline from '@/components/app/MetricInline.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import { Button } from '@/components/ui/button';
import MaquetaPill from '../components/MaquetaPill.vue';
import { OBRAS } from '../data/obras';
import { minutaPorId, obraNombre } from '../store';
import { TEMA_ESTADO } from '../status';
import { UMBRALES, indicadoresObra, mesAnterior, mesLabel } from '../indicadores';

const route = useRoute();
const minuta = computed(() => minutaPorId(route.params.id));
const idx = ref(0);
const obra = computed(() => OBRAS[idx.value]);
const ind = computed(() => indicadoresObra(obra.value.id));
const temas = computed(() => (minuta.value?.temas || []).filter(t => t.obraId === obra.value.id));
const alertas = computed(() => (minuta.value?.alertas || []).filter(a => a.obraId === obra.value.id));
const desviacion = computed(() => obra.value.avance.real - obra.value.avance.programado);

function go(delta) {
  idx.value = (idx.value + delta + OBRAS.length) % OBRAS.length;
}

function onKey(e) {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
  if (e.target?.closest?.('[role=tablist], [role=dialog], [role=menu]')) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
}

onMounted(() => window.addEventListener('keydown', onKey));
onBeforeUnmount(() => window.removeEventListener('keydown', onKey));

// Bajo el umbral, rojo; si cumple, el verde azulado de prevención (nunca negro ni naranjo).
const bajoUmbral = (v, min) => v != null && v < min;
const prevColor = (v, min) => (bajoUmbral(v, min) ? '' : 'var(--d-prevencion)');
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="gerencia" :icon="NotebookPen" :title="minuta ? `Reunión · minuta N.º ${minuta.numero}` : 'Modo reunión'" :meta="minuta ? `${fecha(minuta.fecha)} · usa las flechas ← y → para cambiar de obra` : ''">
      <template #status><MaquetaPill /></template>
      <template #actions>
        <Button as-child variant="ghost">
          <RouterLink :to="minuta ? `/gerencia/minutas/${minuta.id}` : '/gerencia/minutas'">
            <ArrowLeft aria-hidden="true" />
            Salir del modo reunión
          </RouterLink>
        </Button>
      </template>
    </PageHeader>

    <template v-if="minuta">
      <nav aria-label="Obras de la reunión" class="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label="Obra anterior" @click="go(-1)">
          <ChevronLeft aria-hidden="true" />
        </Button>
        <ol class="flex flex-wrap gap-1">
          <li v-for="(o, i) in OBRAS" :key="o.id">
            <button
              type="button"
              :aria-current="i === idx ? 'step' : undefined"
              :class="cn(
                'h-7 rounded-md px-2.5 text-sm transition-colors duration-100 outline-none focus-visible:ring-2 focus-visible:ring-ring',
                i === idx ? 'bg-surface-2 font-semibold text-fg shadow-[inset_3px_0_0_var(--naranjo)]' : 'text-muted-fg hover:bg-surface-2 hover:text-fg',
              )"
              @click="idx = i"
            >
              <span class="tabular-nums">{{ i + 1 }}.</span> {{ obraNombre(o.id) }}
            </button>
          </li>
        </ol>
        <Button variant="outline" size="icon-sm" aria-label="Obra siguiente" @click="go(1)">
          <ChevronRight aria-hidden="true" />
        </Button>
      </nav>

      <section :aria-labelledby="`reunion-${obra.id}`" aria-live="polite" class="flex flex-col gap-6">
        <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-3">
          <h2 :id="`reunion-${obra.id}`" class="text-xl font-semibold tracking-[-0.01em] text-fg">{{ obraNombre(obra.id) }}</h2>
          <p class="text-sm text-muted-fg">
            {{ obra.mandante }} · {{ obra.administrador }} · <span class="tabular-nums">{{ idx + 1 }} de {{ OBRAS.length }}</span>
          </p>
        </div>

        <div class="grid gap-6 lg:grid-cols-2">
          <section aria-labelledby="reunion-avance" class="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
            <h3 id="reunion-avance" class="text-sm font-semibold text-fg">Avance</h3>
            <MetricInline label="Avance real" :value="obra.avance.real" :reference="obra.avance.programado" :decimals="1" color="var(--d-avance)" />
            <p class="text-sm text-fg-2">
              Programado <span class="font-medium tabular-nums text-fg">{{ percent(obra.avance.programado, 1) }}</span> ·
              desviación
              <span class="font-medium tabular-nums" :class="desviacion < 0 ? 'text-bad' : 'text-fg'">{{ desviacion > 0 ? '+' : '' }}{{ num(desviacion, 1) }} pp</span>
            </p>
          </section>

          <section aria-labelledby="reunion-prevencion" class="flex flex-col gap-4 rounded-lg border border-border bg-card p-4">
            <h3 id="reunion-prevencion" class="text-sm font-semibold text-fg">Prevención <span class="font-normal text-muted-fg">· {{ mesLabel(mesAnterior()) }}</span></h3>
            <div class="grid gap-4 sm:grid-cols-2">
              <MetricInline label="Checklist" :value="ind.checklist" :decimals="1" :reference="UMBRALES.checklist" reference-label="Umbral" :tone="bajoUmbral(ind.checklist, UMBRALES.checklist) ? 'bad' : 'neutral'" :color="prevColor(ind.checklist, UMBRALES.checklist)" />
              <MetricInline label="DS 44 validado" :value="ind.ds44" :reference="UMBRALES.ds44" reference-label="Umbral" :tone="bajoUmbral(ind.ds44, UMBRALES.ds44) ? 'bad' : 'neutral'" :color="prevColor(ind.ds44, UMBRALES.ds44)" />
            </div>
            <p class="text-sm text-fg-2">
              <span class="tabular-nums text-fg">{{ ind.eventosMes }}</span> {{ sustantivo(ind.eventosMes, 'evento', 'eventos') }} en el mes ·
              <span class="tabular-nums" :class="ind.medidasVencidas ? 'text-bad' : 'text-fg'">{{ ind.medidasVencidas }}</span> {{ sustantivo(ind.medidasVencidas, 'medida vencida', 'medidas vencidas') }}
            </p>
          </section>
        </div>

        <section aria-labelledby="reunion-temas" class="flex flex-col gap-2">
          <h3 id="reunion-temas" class="text-base font-semibold text-fg">Temas <span class="font-normal text-muted-fg tabular-nums">· {{ temas.length }}</span></h3>
          <ul v-if="temas.length" class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
            <li v-for="t in temas" :key="t.id" class="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
              <div class="flex min-w-0 flex-col">
                <span class="text-sm text-fg">{{ t.titulo }}</span>
                <span class="text-xs text-muted-fg">{{ t.responsable || 'Sin responsable' }}<template v-if="t.plazo"> · {{ fecha(t.plazo) }}</template></span>
              </div>
              <StatusPill v-bind="TEMA_ESTADO[t.estado]" />
            </li>
          </ul>
          <EmptyState v-else title="Sin temas para esta obra" class="rounded-lg border border-border bg-card py-6" />
        </section>

        <section v-if="alertas.length" aria-labelledby="reunion-alertas" class="flex flex-col gap-2">
          <h3 id="reunion-alertas" class="text-base font-semibold text-fg">Alertas de obra</h3>
          <ul class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
            <li v-for="a in alertas" :key="a.id" class="flex flex-col gap-1 px-3 py-2">
              <span class="text-sm font-medium text-fg">{{ a.indicador }} · <span class="font-normal tabular-nums">{{ a.valor }}</span></span>
              <span class="text-sm text-fg-2">Causa: {{ a.causa }}</span>
              <span class="text-sm text-fg-2">Plan: {{ a.plan }}</span>
            </li>
          </ul>
        </section>
      </section>
    </template>
  </div>
</template>
