<script setup>
// Obras de la empresa: lista con mandante, equipo y contrato, y edición en Sheet.
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, h, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { toast } from 'vue-sonner';
import { Building2, Plus, Printer } from '@lucide/vue';
import { state, can, refreshSession, selectCompany } from '../../../lib/state';
import { worksApi } from '../services/worksApi';
import { printTable } from '../components/download';
import { fmtDate } from '../components/workerFormat';
import WorkSheet from '../components/WorkSheet.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import DataTable from '@/components/app/DataTable.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { num } from '@/lib/format';
import { api } from '@/lib/api';
import { obraColor } from '@/lib/palette';
import ProgressRing from '@/components/app/ProgressRing.vue';
import { confirmar } from '@/lib/confirm';

const DEFAULT_CATALOGS = {
  mandantes: [],
  responsables: [],
  // Valores que ya están guardados en obras existentes: no cambiar su texto.
  servicios: ['Construcción y Obras Civiles', 'Edificación Industrial y Galpones', 'Montaje Estructural y Metálico', 'Urbanización, Movimiento de Tierras y Pavimentación', 'Habilitación Comercial e Institucional', 'Obras Hidráulicas y Sanitarias', 'Infraestructura Energética', 'Remodelación y Mantención Mayor'],
  mutualidades: ['ACHS (Asociación Chilena de Seguridad)', 'Mutual de Seguridad CChC', 'IST (Instituto de Seguridad del Trabajo)', 'ISL (Instituto de Seguridad Laboral)'],
};

const companyId = computed(() => state.activeCompanyId);
const canCreate = computed(() => can('obras.crear'));
const canEdit = computed(() => can('obras.editar'));

const obras = ref([]);
const catalogos = ref({ ...DEFAULT_CATALOGS });
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const formError = ref('');

async function load() {
  error.value = '';
  obras.value = [];
  if (!companyId.value && state.companies?.length) {
    selectCompany(state.companies[0].id);
  }
  if (!companyId.value) {
    if (state.obras?.length) {
      obras.value = [...state.obras];
    }
    return;
  }
  loading.value = true;
  try {
    const res = await worksApi.list();
    if (res.results?.length) {
      obras.value = res.results;
    } else if (state.obras?.length) {
      obras.value = [...state.obras];
    } else {
      obras.value = [];
    }
    const c = res.catalogos || {};
    catalogos.value = {
      mandantes: c.mandantes || [],
      responsables: c.responsables || [],
      servicios: c.servicios?.length ? c.servicios : DEFAULT_CATALOGS.servicios,
      mutualidades: c.mutualidades?.length ? c.mutualidades : DEFAULT_CATALOGS.mutualidades,
    };
  } catch (e) {
    if (state.obras?.length) {
      obras.value = [...state.obras];
    } else {
      error.value = e?.message || 'No fue posible cargar las obras.';
    }
  } finally {
    loading.value = false;
  }
}
watch(companyId, load, { immediate: true });

// Avance real por obra: lo informa el panel (mesa de control y tarjetas). Solo lectura.
const avance = ref(new Map());
async function loadAvance() {
  try {
    const d = await api.getCached('/dashboard', 45000);
    const map = new Map();
    (d?.cards || []).forEach(c => { if (c.obra?.id != null && c.state?.real != null) map.set(String(c.obra.id), Number(c.state.real) * 100); });
    (d?.mesa_control_lunes || []).forEach(m => { if (m.avance_real_pct != null) map.set(String(m.obra_id), Number(m.avance_real_pct)); });
    avance.value = map;
  } catch {
    avance.value = new Map();
  }
}
watch(companyId, loadAvance, { immediate: true });

// Plazo: posición de hoy entre inicio y término (0..1). Sin fechas, null.
const DAY = 86400000;
function plazo(o) {
  const a = Date.parse(o.inicio_contrato || '');
  const b = Date.parse(o.termino_contrato || '');
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
  const hoy = Math.min(1, Math.max(0, (Date.now() - a) / (b - a)));
  return { hoy, dias: Math.round((b - a) / DAY), restantes: Math.max(0, Math.round((b - Date.now()) / DAY)) };
}
function plazoCell(o) {
  const p = plazo(o);
  if (!p) return muted('—');
  const label = p.hoy >= 1 ? 'Plazo cumplido' : `${num(Math.round(p.hoy * 100))} % del plazo, quedan ${num(p.restantes)} días`;
  return h('div', { class: 'flex min-w-28 items-center gap-2', title: label, role: 'img', 'aria-label': label }, [
    h('div', { class: 'relative h-1.5 w-24 rounded-full bg-muted' }, [
      h('div', { class: 'absolute inset-y-0 left-0 rounded-full', style: { width: `${p.hoy * 100}%`, backgroundColor: obraColor(o.id), opacity: 0.45 } }),
      h('div', { class: 'absolute -top-1 h-3.5 w-0.5 rounded-xs bg-fg', style: { left: `calc(${p.hoy * 100}% - 1px)` } }),
    ]),
    h('span', { class: 'font-mono text-xs tabular-nums text-muted-fg' }, p.hoy >= 1 ? 'Cumplido' : `${num(p.restantes)} d`),
  ]);
}

// Monto contractual total dividido por obra (barra apilada con el color de cada obra).
const montoSegments = computed(() => {
  const total = obras.value.reduce((acc, o) => acc + Number(o.monto_contractual_uf || 0), 0);
  if (!total) return [];
  return obras.value
    .filter(o => Number(o.monto_contractual_uf) > 0)
    .map(o => ({ id: o.id, nombre: o.nombre, uf: Number(o.monto_contractual_uf), pct: (Number(o.monto_contractual_uf) / total) * 100, activa: o.activa }))
    .sort((a, b) => b.uf - a.uf);
});

const uf = v => (v ? num(v, 2) : '—');
const muted = t => h('span', { class: 'text-muted-foreground' }, t);

const columns = computed(() => [
  {
    accessorKey: 'nombre',
    header: 'Obra',
    enableHiding: false,
    // El identificador interno queda en el tooltip; la celda muestra solo el nombre.
    cell: ({ row }) => h('span', { class: 'flex items-center gap-2' }, [
      h('span', { class: 'h-5 w-[3px] shrink-0 rounded-xs', style: { backgroundColor: obraColor(row.original.id) }, 'aria-hidden': 'true' }),
      h(RouterLink, {
        to: `/obras/${encodeURIComponent(row.original.id)}`,
        title: `Identificador: ${row.original.id}`,
        class: 'font-medium text-fg hover:underline',
        onClick: e => e.stopPropagation(),
      }, () => row.original.nombre),
    ]),
  },
  { id: 'mandante', accessorFn: o => o.mandante || o.razon_social || '', header: 'Mandante', cell: ({ getValue }) => getValue() || muted('—') },
  {
    accessorKey: 'servicio',
    header: 'Servicio',
    cell: ({ row }) => (row.original.servicio
      ? h('span', { class: 'line-clamp-2 block min-w-40 max-w-56 whitespace-normal', title: row.original.servicio }, row.original.servicio)
      : muted('—')),
  },
  { accessorKey: 'adm_contrato', header: 'Administrador', cell: ({ row }) => row.original.adm_contrato || muted('—') },
  { accessorKey: 'asesor_pdr', header: 'Prevención', cell: ({ row }) => row.original.asesor_pdr || muted('—') },
  { accessorKey: 'inicio_contrato', header: 'Inicio', meta: { mono: true, csv: o => fmtDate(o.inicio_contrato) }, cell: ({ row }) => fmtDate(row.original.inicio_contrato) },
  { accessorKey: 'termino_contrato', header: 'Término', meta: { mono: true, csv: o => fmtDate(o.termino_contrato) }, cell: ({ row }) => (row.original.termino_contrato ? fmtDate(row.original.termino_contrato) : muted('En curso')) },
  { id: 'plazo', accessorFn: o => plazo(o)?.hoy ?? -1, header: 'Plazo', meta: { csv: o => (plazo(o) ? `${Math.round(plazo(o).hoy * 100)} %` : '') }, cell: ({ row }) => plazoCell(row.original) },
  {
    id: 'avance',
    accessorFn: o => avance.value.get(String(o.id)) ?? -1,
    header: 'Avance',
    meta: { align: 'right', csv: o => (avance.value.has(String(o.id)) ? num(avance.value.get(String(o.id)), 1) : '') },
    cell: ({ row }) => {
      const v = avance.value.get(String(row.original.id));
      if (v == null) return muted('—');
      return h('span', { class: 'inline-flex items-center justify-end gap-2' }, [
        h(ProgressRing, { value: v, size: 20, stroke: 3, showValue: false, color: obraColor(row.original.id), label: `Avance de ${row.original.nombre}` }),
        h('span', { class: 'tabular-nums' }, `${num(v, 1)} %`),
      ]);
    },
  },
  { id: 'monto', accessorFn: o => Number(o.monto_contractual_uf || 0), header: 'Monto UF', meta: { align: 'right' }, cell: ({ getValue }) => uf(getValue()) },
  { id: 'estado', accessorFn: o => (o.activa ? 'Activa' : 'Cerrada'), header: 'Estado', cell: ({ getValue }) => h(StatusPill, { label: getValue(), tone: getValue() === 'Activa' ? 'ok' : 'muted' }) },
  ...(canEdit.value
    ? [{
        id: 'acciones', header: '', enableSorting: false, enableHiding: false, meta: { export: false },
        cell: ({ row }) => h('div', { class: 'flex justify-end', onClick: e => e.stopPropagation() }, h(Button, { size: 'xs', variant: 'ghost', disabled: saving.value, onClick: () => toggleActive(row.original) }, () => (row.original.activa ? 'Cerrar' : 'Reabrir'))),
      }]
    : []),
]);

const totalUf = computed(() => obras.value.reduce((acc, o) => acc + Number(o.monto_contractual_uf || 0), 0));
// Fila Total: monto contractual sumado y avance ponderado por monto (obras con avance).
const avancePonderado = computed(() => {
  const con = obras.value.filter(o => avance.value.has(String(o.id)) && Number(o.monto_contractual_uf) > 0);
  const peso = con.reduce((a, o) => a + Number(o.monto_contractual_uf), 0);
  return peso ? con.reduce((a, o) => a + avance.value.get(String(o.id)) * Number(o.monto_contractual_uf), 0) / peso : null;
});
const footer = computed(() => {
  if (!obras.value.length) return null;
  const f = { monto: uf(totalUf.value) };
  if (avancePonderado.value != null) f.avance = `${num(avancePonderado.value, 1)} %`;
  return f;
});

// Edición
const sheetOpen = ref(false);
const editing = ref(null);
function openSheet(o = null) {
  if (o ? !canEdit.value : !canCreate.value) return;
  editing.value = o;
  formError.value = '';
  sheetOpen.value = true;
}
async function save(payload) {
  saving.value = true;
  formError.value = '';
  try {
    if (editing.value) {
      const { id, ...patch } = payload;
      await worksApi.update(editing.value.id, patch);
    } else {
      await worksApi.create(payload);
    }
    sheetOpen.value = false;
    toast.success(editing.value ? 'Obra actualizada.' : 'Obra creada.');
    await Promise.all([load(), refreshSession()]);
  } catch (e) {
    formError.value = e?.message || 'No fue posible guardar la obra.';
  } finally {
    saving.value = false;
  }
}
async function toggleActive(o) {
  if (o.activa && !(await confirmar({ titulo: `Cerrar la obra ${o.nombre}`, descripcion: 'Deja de aparecer en el selector de obras. Su historial se conserva y se puede reabrir.', accion: 'Cerrar obra' }))) return;
  saving.value = true;
  try {
    await worksApi.update(o.id, { activa: !o.activa });
    toast.success(o.activa ? 'Obra cerrada.' : 'Obra reabierta.');
    await Promise.all([load(), refreshSession()]);
  } catch (e) {
    toast.error(e?.message || 'No fue posible cambiar el estado.');
  } finally {
    saving.value = false;
  }
}

function print() {
  printTable({
    title: 'Obras de la empresa',
    columns: ['Obra', 'Mandante', 'Administrador', 'Prevención', 'Inicio', 'Término', 'Monto UF', 'Estado'],
    rows: obras.value.map(o => [o.nombre, o.mandante || o.razon_social, o.adm_contrato, o.asesor_pdr, fmtDate(o.inicio_contrato), o.termino_contrato ? fmtDate(o.termino_contrato) : 'En curso', uf(o.monto_contractual_uf), o.activa ? 'Activa' : 'Cerrada']),
    landscape: true,
  });
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader domain="gerencia" :icon="Building2" :title="$route.meta.title" meta="Obras de la empresa, su mandante, equipo responsable y contrato.">
      <template v-if="companyId && canCreate" #actions>
        <Button @click="openSheet()">
          <Plus aria-hidden="true" />
          Crear obra
        </Button>
      </template>
    </PageHeader>

    <EmptyState v-if="!companyId" title="Sin empresa activa" description="Elige una empresa autorizada en el selector superior." />
    <template v-else>
      <ErrorState v-if="error" :message="error" @retry="load" />
      <section
        v-if="montoSegments.length"
        aria-labelledby="obras-monto"
        class="dom-finanzas flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
      >
        <div class="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="obras-monto" class="text-sm font-semibold text-fg">Monto contractual por obra</h2>
          <span class="text-xl font-semibold tabular-nums text-fg">{{ uf(totalUf) }} <span class="text-xs font-normal text-muted-fg">UF</span></span>
        </div>
        <div class="flex h-3 w-full gap-0.5 overflow-hidden rounded-xs" role="img" :aria-label="montoSegments.map(s => `${s.nombre} ${num(s.pct, 0)} %`).join(', ')">
          <span
            v-for="s in montoSegments"
            :key="s.id"
            class="h-full"
            :style="{ width: `${s.pct}%`, backgroundColor: obraColor(s.id), opacity: s.activa ? 1 : 0.45 }"
            :title="`${s.nombre}: ${uf(s.uf)} UF`"
          />
        </div>
        <ul class="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-fg">
          <li v-for="s in montoSegments" :key="s.id" class="inline-flex items-center gap-1.5">
            <span class="size-2 rounded-xs" :style="{ backgroundColor: obraColor(s.id), opacity: s.activa ? 1 : 0.45 }" aria-hidden="true" />
            <span class="text-fg">{{ s.nombre }}</span>
            <span class="tabular-nums">{{ uf(s.uf) }} UF · {{ num(s.pct, 0) }} %</span>
            <span v-if="!s.activa">(cerrada)</span>
          </li>
        </ul>
      </section>
      <DataTable
        :columns="columns"
        :data="obras"
        :loading="loading"
        loading-text="Cargando obras"
        :footer="footer"
        footer-label="Total · avance ponderado por monto"
        :hidden-columns="['servicio', 'asesor_pdr']"
        :filters="[{ id: 'estado', label: 'Estado', options: [{ label: 'Activa', value: 'Activa' }, { label: 'Cerrada', value: 'Cerrada' }] }]"
        search-placeholder="Buscar obra o mandante"
        export-filename="obras"
        caption="Obras de la empresa"
        empty-title="Sin obras registradas"
        :mobile-priority="{ title: 'nombre', status: 'estado', fields: ['mandante', 'termino_contrato', 'monto'] }"
        :class="canEdit && '[&_tbody_tr]:cursor-pointer'"
        @row-click="o => openSheet(o)"
      >
        <template #toolbar>
          <Button variant="outline" size="sm" :disabled="!obras.length" @click="print">
            <Printer aria-hidden="true" />
            Imprimir
          </Button>
        </template>
      </DataTable>
    </template>

    <WorkSheet v-model:open="sheetOpen" :obra="editing" :catalogos="catalogos" :count="obras.length" :saving="saving" :error="formError" @submit="save" />
  </div>
</template>
