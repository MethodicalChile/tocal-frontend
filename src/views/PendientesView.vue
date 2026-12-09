<script setup>
// Mis pendientes: bandeja única con filtros por tipo, obra y responsable.
import { computed, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { Check, ChevronRight, Clock3, Inbox } from '@lucide/vue';
import { fecha, plural } from '@/lib/format';
import { DOMAINS } from '@/lib/palette';
import { usePendientes, plazoTexto as plazoTextoBase } from '@/lib/pendientes';
import PageHeader from '@/components/app/PageHeader.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import ErrorState from '@/components/app/ErrorState.vue';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { completarPendiente, posponerPendiente, TIPOS_PENDIENTE, confirmado } from '@/maquetas/flujos';
import { addDays } from '@/maquetas/data/ds44';

const route = useRoute();
const router = useRouter();

// Fuente única (lib/pendientes): la misma que usan el panel, la tarjeta y el sidebar.
const { todos, vencidos: vencidosList, semana: semanaList, loading, error, reload: loadAlertas } = usePendientes();

// Filtros (en la URL para poder compartir la vista).
const tipo = ref(String(route.query.tipo || ''));
const obra = ref(String(route.query.obra || ''));
const responsable = ref(String(route.query.responsable || ''));
const soloVencidos = ref(route.query.vencidos === '1');
watch([tipo, obra, responsable, soloVencidos], () => {
  const query = {};
  if (tipo.value) query.tipo = tipo.value;
  if (obra.value) query.obra = obra.value;
  if (responsable.value) query.responsable = responsable.value;
  if (soloVencidos.value) query.vencidos = '1';
  router.replace({ query });
});

const obras = computed(() => [...new Map(todos.value.map(p => [p.obraId, p.obra])).entries()].filter(([id]) => id).sort((a, b) => a[1].localeCompare(b[1])));
const responsables = computed(() => [...new Set(todos.value.map(p => p.responsable).filter(Boolean))].sort());
const conteoTipo = computed(() => {
  const m = {};
  for (const p of todos.value) m[p.tipo] = (m[p.tipo] || 0) + 1;
  return m;
});

const lista = computed(() => todos.value.filter(p =>
  (!tipo.value || p.tipo === tipo.value)
  && (!obra.value || p.obraId === obra.value)
  && (!responsable.value || p.responsable === responsable.value)
  && (!soloVencidos.value || (p.dias !== null && p.dias < 0))));

const vencidos = computed(() => vencidosList.value.length);
const semana = computed(() => semanaList.value.length);

// Distribución por plazo: vencidos, esta semana, después y sin plazo.
const tramos = computed(() => {
  const t = [
    { key: 'vencido', label: 'Vencidos', n: vencidos.value, cls: 'bg-bad' },
    { key: 'semana', label: 'Próximos 7 días', n: semana.value, cls: 'bg-warn' },
    { key: 'despues', label: 'Después', n: todos.value.filter(p => p.dias !== null && p.dias > 7).length, cls: 'bg-ok' },
    { key: 'sin', label: 'Sin plazo', n: todos.value.filter(p => p.dias === null).length, cls: 'bg-muted-foreground/50' },
  ];
  const total = t.reduce((s, x) => s + x.n, 0) || 1;
  return t.map(x => ({ ...x, pct: (x.n / total) * 100 }));
});

const plazoTexto = p => plazoTextoBase(p, plural);

function completar(p) {
  if (p.tipo === 'documento') {
    const revertir = p.completar();
    confirmado('Vencimiento marcado como revisado', { descripcion: p.titulo, deshacer: revertir });
    return;
  }
  completarPendiente(p);
}

function posponer(p) {
  posponerPendiente({ ...p, plazo: p.plazo || addDays(new Date().toISOString().slice(0, 10), 0) });
}

function limpiar() {
  tipo.value = obra.value = responsable.value = '';
  soloVencidos.value = false;
}

const selectCls = 'h-8 min-w-40 rounded-none border-0 border-b border-input bg-field py-1.5 pl-2 pr-8 text-sm leading-[1.25] text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring';
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Mis pendientes" domain="gerencia" :icon="Inbox">
      <template #meta>
        <span class="tabular-nums">{{ plural(todos.length, 'pendiente') }}</span>
        <span aria-hidden="true">·</span>
        <span class="tabular-nums" :class="vencidos ? 'text-bad' : ''">{{ plural(vencidos, 'vencido') }}</span>
        <span aria-hidden="true">·</span>
        <span class="tabular-nums">{{ semana }} en los próximos 7 días</span>
      </template>
    </PageHeader>

    <section aria-label="Pendientes por plazo" class="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
      <div class="flex h-3 w-full overflow-hidden rounded-full bg-muted" role="img" :aria-label="tramos.map(t => `${t.label}: ${t.n}`).join(', ')">
        <span v-for="t in tramos" :key="t.key" :class="[t.cls, 'h-full transition-[width] duration-220']" :style="{ width: `${t.pct}%` }" />
      </div>
      <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-fg">
        <li v-for="t in tramos" :key="t.key" class="flex items-center gap-1.5">
          <span :class="[t.cls, 'size-2 rounded-full']" aria-hidden="true" />
          {{ t.label }} <span class="font-medium tabular-nums text-fg">{{ t.n }}</span>
        </li>
      </ul>
    </section>

    <div class="flex flex-col gap-3">
      <nav aria-label="Filtrar por tipo" class="flex flex-wrap gap-1.5">
        <button
          type="button"
          :aria-pressed="!tipo"
          class="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm transition-colors duration-100"
          :class="!tipo ? 'border-fg bg-fg text-canvas' : 'border-border bg-card text-fg-2 hover:bg-surface-2'"
          @click="tipo = ''"
        >
          Todos <span class="tabular-nums opacity-70">{{ todos.length }}</span>
        </button>
        <button
          v-for="(t, key) in TIPOS_PENDIENTE"
          v-show="conteoTipo[key]"
          :key="key"
          type="button"
          :aria-pressed="tipo === key"
          class="inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm transition-colors duration-100"
          :class="[DOMAINS[t.dominio]?.className, tipo === key ? 'border-fg bg-surface-2 text-fg' : 'border-border bg-card text-fg-2 hover:bg-surface-2']"
          @click="tipo = tipo === key ? '' : key"
        >
          <span class="size-2 rounded-full bg-dom" aria-hidden="true" />
          {{ t.label }} <span class="tabular-nums opacity-70">{{ conteoTipo[key] || 0 }}</span>
        </button>
      </nav>
      <div class="flex flex-wrap items-end gap-3">
        <div class="grid gap-1.5">
          <Label for="pend-obra" class="text-xs">Obra</Label>
          <select id="pend-obra" v-model="obra" :class="selectCls">
            <option value="">Todas las obras</option>
            <option v-for="[id, nombre] in obras" :key="id" :value="id">{{ nombre }}</option>
          </select>
        </div>
        <div class="grid gap-1.5">
          <Label for="pend-resp" class="text-xs">Responsable</Label>
          <select id="pend-resp" v-model="responsable" :class="selectCls">
            <option value="">Todas las personas</option>
            <option v-for="r in responsables" :key="r" :value="r">{{ r }}</option>
          </select>
        </div>
        <label class="flex h-8 items-center gap-2 text-sm text-fg">
          <input v-model="soloVencidos" type="checkbox" class="size-4 accent-[var(--naranjo)]" />
          Solo vencidos
        </label>
        <Button v-if="tipo || obra || responsable || soloVencidos" variant="ghost" size="sm" @click="limpiar">Quitar filtros</Button>
      </div>
    </div>

    <ErrorState v-if="error && todos.length" :message="error" @retry="loadAlertas" />

    <!-- Sin pendientes cargados: un loader en el alto de la lista, sin filas fantasma. -->
    <TocalLoader
      v-if="!todos.length && (loading || error)"
      variante="pantalla"
      texto="Cargando pendientes"
      texto-error="No se pudieron cargar los pendientes"
      :error="error"
      volver
      @reintentar="loadAlertas"
    />
    <ul v-else-if="lista.length" v-auto-animate class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card" data-testid="pendientes">
      <li
        v-for="p in lista"
        :key="p.id"
        :class="[DOMAINS[TIPOS_PENDIENTE[p.tipo]?.dominio]?.className, 'group grid gap-x-4 gap-y-2 px-4 py-3 transition-colors duration-100 hover:bg-surface-2 md:grid-cols-[minmax(0,1fr)_10rem_auto] md:items-center']"
        :data-pendiente="p.id"
      >
        <div class="flex min-w-0 flex-col gap-1">
          <div class="flex flex-wrap items-center gap-2 text-xs text-muted-fg">
            <span class="inline-flex items-center gap-1.5 rounded-full bg-tag px-2 leading-5 text-fg">
              <span class="size-1.5 rounded-full bg-dom" aria-hidden="true" />{{ TIPOS_PENDIENTE[p.tipo]?.label }}
            </span>
            <span v-if="p.prioritario" class="inline-flex items-center rounded-full bg-tag px-2 font-medium leading-5 text-bad-ink">Prioritario</span>
            <span>{{ p.obra }}</span>
            <span v-if="p.origen" aria-hidden="true">·</span>
            <RouterLink v-if="p.origen && p.to" :to="p.to" class="font-mono text-fg-2 underline decoration-border underline-offset-2 hover:text-fg hover:decoration-current" tabindex="-1">{{ p.origen }}</RouterLink>
            <span v-else-if="p.origen">{{ p.origen }}</span>
          </div>
          <RouterLink v-if="p.to" :to="p.to" class="group/titulo inline-flex w-fit max-w-full items-center gap-1 rounded-xs text-sm font-medium text-fg underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            <span class="min-w-0">{{ p.titulo }}</span>
            <ChevronRight :size="14" class="shrink-0 text-muted-fg transition-transform duration-100 group-hover/titulo:translate-x-0.5" aria-hidden="true" />
          </RouterLink>
          <p v-else class="text-sm font-medium text-fg">{{ p.titulo }}</p>
          <p class="text-xs text-muted-fg">{{ p.responsable || 'Sin responsable' }}</p>
        </div>
        <div class="flex flex-col text-sm md:text-right">
          <span class="font-mono text-base font-medium tabular-nums text-fg">{{ p.plazo ? fecha(p.plazo) : '—' }}</span>
          <span class="text-xs" :class="p.dias !== null && p.dias < 0 ? 'text-bad' : p.dias !== null && p.dias <= 7 ? 'text-warn' : 'text-muted-fg'">
            {{ plazoTexto(p) }}<template v-if="p.pospuesto"> · pospuesto</template>
          </span>
        </div>
        <div class="flex flex-wrap gap-1.5 md:justify-end">
          <!-- Acciones secundarias; posponer aparece en hover o foco (en táctil, siempre). -->
          <span class="flex gap-1.5 transition-opacity duration-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100 [@media(hover:none)]:opacity-100">
            <Button size="sm" variant="ghost" :aria-label="`Posponer 7 días: ${p.titulo}`" @click="posponer(p)">
              <Clock3 aria-hidden="true" />
              Posponer
            </Button>
          </span>
          <Button size="sm" variant="ghost" :aria-label="`Completar: ${p.titulo}`" @click="completar(p)">
            <Check aria-hidden="true" />
            Completar
          </Button>
        </div>
      </li>
    </ul>
    <EmptyState
      v-else
      brand
      :title="todos.length ? 'Ningún pendiente con estos filtros' : 'No tienes pendientes'"
      :description="todos.length ? 'Cambia o quita los filtros para ver el resto.' : 'Los acuerdos de minuta, compromisos, medidas y vencimientos aparecen aquí.'"
      class="rounded-lg border border-border bg-card"
    >
      <Button v-if="todos.length" variant="outline" size="sm" @click="limpiar">Quitar filtros</Button>
    </EmptyState>
  </div>
</template>
