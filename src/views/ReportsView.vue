<script setup>
// Informes semanales de la obra. Endpoints: GET /informes y POST /informes { semana }.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, h, ref, watch } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import { Download, FileText, Plus } from '@lucide/vue';
import { api } from '../lib/api';
import { fecha, num, numeroAbbr, obraPath } from '../lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import ProgressRing from '@/components/app/ProgressRing.vue';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

const route = useRoute();
const router = useRouter();
const data = ref(null);
const week = ref('');
const error = ref('');
const creating = ref(false);

const base = computed(() => `/obras/${route.params.obraId}/informes`);
const weeksById = computed(() => new Map((data.value?.weeks || []).map(w => [w.id, w])));
const reported = computed(() => new Set((data.value?.reports || []).map(r => r.semana)));
const freeWeeks = computed(() => (data.value?.weeks || []).filter(w => !reported.value.has(w.id)));
const editPath = id => `${obraPath(route.params.obraId, 'informes')}/${id}`;

async function load() {
  error.value = '';
  try {
    data.value = await api.get(base.value);
    week.value = freeWeeks.value[0]?.id || '';
    // ⌘K "Nuevo informe": crea el de la primera semana sin informe.
    if (route.query.nuevo) {
      router.replace({ query: {} });
      if (week.value) create();
      else toast('Todas las semanas ya tienen informe', { description: 'Abre uno de la lista para editarlo.' });
    }
  } catch (e) {
    error.value = e.message || 'No fue posible cargar los informes.';
  }
}

watch(() => route.params.obraId, load, { immediate: true });

async function create() {
  if (!week.value) return;
  creating.value = true;
  try {
    const result = await api.post(base.value, { semana: week.value });
    toast.success('Informe creado');
    router.push(editPath(result.record.id));
  } catch (e) {
    toast.error(e.message || 'No fue posible crear el informe.');
  } finally {
    creating.value = false;
  }
}

const rows = computed(() =>
  (data.value?.reports || []).map(r => ({ ...r, numero: weeksById.value.get(r.semana)?.numero ?? null })),
);

const columns = [
  { accessorKey: 'numero', header: 'Semana', meta: { mono: true }, cell: ({ row }) => (row.original.numero == null ? '—' : `S${row.original.numero}`) },
  {
    accessorKey: 'titulo',
    header: 'Informe',
    meta: { csv: r => numeroAbbr(r.titulo) },
    enableHiding: false,
    cell: ({ row }) => h(RouterLink, {
      to: editPath(row.original.id),
      class: 'font-medium text-fg hover:underline underline-offset-4',
      onClick: e => e.stopPropagation(),
    }, () => numeroAbbr(row.original.titulo)),
  },
  { accessorKey: 'fecha_corte', header: 'Corte', meta: { mono: true, csv: r => fecha(r.fecha_corte) }, cell: ({ row }) => fecha(row.original.fecha_corte) },
  { accessorKey: 'photo_count', header: 'Fotos', meta: { align: 'right' }, cell: ({ row }) => num(row.original.photo_count || 0) },
  { accessorKey: 'visacion_label', header: 'Visación', cell: ({ row }) => row.original.visacion_label || '—' },
  { id: 'autor', accessorFn: r => autor(r), header: 'Autor', cell: ({ row }) => autor(row.original) },
  {
    id: 'estado',
    accessorFn: r => (r.estado === 'emitido' ? 'Emitido' : 'Borrador'),
    header: 'Estado',
    cell: ({ row }) => h(StatusPill, { status: row.original.estado === 'emitido' ? 'emitido' : 'borrador' }),
  },
  {
    id: 'pdf',
    header: 'PDF',
    enableSorting: false,
    meta: { csv: r => (r.pdf_path ? 'Disponible' : 'Sin emitir') },
    cell: ({ row }) => (row.original.pdf_path
      ? h('a', {
        href: api.file(row.original.pdf_path),
        target: '_blank',
        rel: 'noopener',
        class: 'inline-flex items-center gap-1 text-sm font-medium text-fg underline-offset-4 hover:underline',
        onClick: e => e.stopPropagation(),
      }, [h(Download, { size: 14, 'aria-hidden': 'true' }), row.original.estado === 'emitido' ? 'Descargar' : 'Descargar anterior'])
      : h('span', { class: 'text-xs text-muted-fg' }, 'sin emitir')),
  },
];

// Visación del borrador vigente y un punto por semana con su informe.
const VISACION_PASOS = 3;
const draft = computed(() => rows.value.find(r => r.estado !== 'emitido') || null);
const timeline = computed(() => {
  const byWeek = new Map((data.value?.reports || []).map(r => [r.semana, r]));
  return [...(data.value?.weeks || [])]
    .sort((a, b) => Number(a.numero) - Number(b.numero))
    .map(w => {
      const r = byWeek.get(w.id);
      const estado = r ? (r.estado === 'emitido' ? 'emitido' : 'borrador') : 'sin';
      return { ...w, estado, label: { emitido: 'Emitido', borrador: 'Borrador', sin: 'Sin informe' }[estado] };
    });
});
const DOT = { emitido: 'bg-[var(--ok)]', borrador: 'bg-[var(--warn)]', sin: 'border border-border-strong bg-card' };
const autor = r => r.autor?.name || r.autor_nombre || (typeof r.autor === 'string' ? r.autor : '') || '—';

const filters = [{ id: 'estado', label: 'Estado', options: [{ label: 'Borrador', value: 'Borrador' }, { label: 'Emitido', value: 'Emitido' }] }];
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Informes semanales" domain="avance" :icon="FileText" :meta="data ? `${rows.length} informes` : ''">
      <template v-if="data?.editable" #actions>
        <div v-if="freeWeeks.length" class="flex flex-wrap items-center gap-2">
          <Label for="informe-semana" class="text-sm font-normal text-muted-fg">Nuevo informe de</Label>
          <select
            id="informe-semana"
            v-model="week"
            class="h-8 w-auto min-w-24 rounded-none border-0 border-b border-input bg-field py-1.5 pl-2 pr-8 text-sm leading-[1.25] text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option v-for="w in freeWeeks" :key="w.id" :value="w.id">Semana {{ w.numero }} · {{ fecha(w.fecha_fin) }}</option>
          </select>
          <Button :disabled="creating || !week" @click="create">
            <Plus aria-hidden="true" />
            Crear informe
          </Button>
        </div>
        <span v-else class="text-sm text-muted-fg">Todas las semanas tienen informe.</span>
      </template>
    </PageHeader>

    <ErrorState v-if="error && data" :message="error" @retry="load" />
    <TocalLoader v-else-if="error" variante="bloque" texto="Cargando informes" texto-error="No se pudieron cargar los informes" :error="error" volver @reintentar="load" />

    <section
      v-if="data && timeline.length"
      aria-label="Estado de los informes"
      class="dom-avance grid gap-4 rounded-lg border border-border bg-card p-4 sm:grid-cols-[auto_1fr] sm:items-center sm:gap-8"
    >
      <div class="flex items-center gap-3">
        <ProgressRing
          :value="draft ? Number(draft.visacion_aprobados || 0) : VISACION_PASOS"
          :max="VISACION_PASOS"
          :size="56"
          :stroke="6"
          :show-value="false"
          :label="draft ? `Visación del borrador S${draft.numero}` : 'Visación'"
        />
        <div class="flex flex-col gap-0.5">
          <span class="text-xs text-muted-fg">{{ draft ? `Visación del borrador S${draft.numero ?? ''}` : 'Visación' }}</span>
          <span class="text-xl font-semibold tabular-nums text-fg">
            {{ draft ? `${num(draft.visacion_aprobados || 0)}/${VISACION_PASOS}` : 'Sin borradores' }}
          </span>
          <span v-if="draft?.visacion_label" class="text-xs text-muted-fg">{{ draft.visacion_label.replace(/^\d+\/\d+\s*/, '') }}</span>
        </div>
      </div>
      <div class="flex min-w-0 flex-col gap-3">
        <ol class="report-line relative grid" :style="{ gridTemplateColumns: `repeat(${timeline.length}, minmax(0, 1fr))` }">
          <li v-for="w in timeline" :key="w.id" class="relative flex flex-col items-center gap-1.5 text-center">
            <span :class="['relative z-10 size-3 rounded-full', DOT[w.estado]]" aria-hidden="true" />
            <span class="font-mono text-xs font-medium tabular-nums text-fg">S{{ w.numero }}</span>
            <span class="text-xs text-muted-fg">{{ w.label }}</span>
          </li>
        </ol>
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-fg">
          <span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-full bg-[var(--ok)]" aria-hidden="true" />Emitido</span>
          <span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-full bg-[var(--warn)]" aria-hidden="true" />Borrador</span>
          <span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-full border border-border-strong bg-card" aria-hidden="true" />Sin informe</span>
        </div>
      </div>
    </section>

    <DataTable
      v-if="data || !error"
      :columns="columns"
      :data="rows"
      :filters="filters"
      :loading="!data"
      loading-text="Cargando informes"
      search-placeholder="Buscar informe"
      export-filename="informes-semanales"
      caption="Informes semanales de la obra"
      empty-title="Sin informes"
      empty-description="Crea el informe de la semana para empezar."
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="r => router.push(editPath(r.id))"
    />
  </div>
</template>

<style scoped>
/* Línea horizontal que une los puntos de las semanas, a la altura del punto. */
.report-line::before {
  content: '';
  position: absolute;
  top: 5px;
  left: 12%;
  right: 12%;
  height: 1px;
  background: var(--border);
}
</style>
