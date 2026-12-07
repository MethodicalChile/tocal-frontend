<script setup>
// Bitácora de auditoría: quién hizo qué, sobre qué entidad y cuándo. Detalle en un Sheet.
import { computed, h, ref } from 'vue';
import { Copy } from '@lucide/vue';
import { fmtDateTime } from './workerFormat';
import DataTable from '@/components/app/DataTable.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({
  logs: { type: Array, default: () => [] },
  members: { type: Array, default: () => [] },
  loading: Boolean,
});

const ENTITY_LABELS = {
  alertavencimiento: 'Alerta de vencimiento',
  documentoempresa: 'Documento de empresa',
  documento_empresa: 'Documento de empresa',
  documentoequipo: 'Documento de equipo',
  documento_equipo: 'Documento de equipo',
  documentotrabajador: 'Documento de trabajador',
  documento_trabajador: 'Documento de trabajador',
  checklistinspeccion: 'Checklist de inspección',
  capacitaciontrabajador: 'Capacitación',
  entregaepptrabajador: 'Entrega de EPP',
  rol: 'Rol',
  asignacionrol: 'Asignación de rol',
  membresiaempresa: 'Membresía',
  empresa: 'Empresa',
  obra: 'Obra',
  trabajador: 'Trabajador',
};
const DETAIL_LABELS = {
  leida: 'Lectura',
  estado: 'Nuevo estado',
  estado_anterior: 'Estado anterior',
  observacion_revision: 'Observación',
  observacion: 'Observación',
  codigo: 'Código',
  nombre: 'Nombre',
  rol: 'Rol',
  obra_id: 'Obra',
  usuario_id: 'Usuario',
  empresa_id: 'Empresa',
  documento_id: 'Documento',
  nivel: 'Nivel de alerta',
  umbral_dias: 'Umbral (días)',
  dias_restantes: 'Días restantes',
};

const entityLabel = e => (e ? ENTITY_LABELS[String(e).toLowerCase()] || String(e).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ') : 'General');
const actionLabel = a => {
  const s = String(a || '').replace(/[._]/g, ' ').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Sin acción';
};
const actionTone = a => {
  const s = String(a || '').toLowerCase();
  if (/rechaz|revoc|elimin|desactiv/.test(s)) return 'bad';
  if (/aprob|crea|activ|habilit/.test(s)) return 'ok';
  if (/revision|pendiente|actualiz/.test(s)) return 'warn';
  return 'neutral';
};

function actor(log) {
  const m = props.members.find(x => (log.actor_id && String(x.usuario_id) === String(log.actor_id)) || (log.actor_username && x.username === log.actor_username));
  const name = log.actor_name || (m?.name && m.name !== m.username ? m.name : '');
  const email = log.actor_email || m?.email || '';
  if (name || email) return { primary: name || email, secondary: name ? email : '' };
  if (log.actor_username) return { primary: log.actor_username, secondary: '' };
  return { primary: 'Proceso automático', secondary: '' };
}

const detailValue = (k, v) => {
  if (v === true) return k === 'leida' ? 'Leída' : 'Sí';
  if (v === false) return k === 'leida' ? 'No leída' : 'No';
  if (Array.isArray(v)) return v.length ? v.join(', ') : 'Vacío';
  if (v && typeof v === 'object') return JSON.stringify(v);
  return String(v);
};
const detailItems = d => Object.entries(d && typeof d === 'object' ? d : {})
  .filter(([, v]) => v !== null && v !== undefined && v !== '')
  .map(([k, v]) => ({ label: DETAIL_LABELS[k] || k.replace(/_/g, ' '), value: detailValue(k, v) }));

const rows = computed(() => props.logs.map(l => {
  const a = actor(l);
  return {
    ...l,
    fecha: l.creado_en || '',
    actor: a.primary,
    actorSec: a.secondary,
    accionLabel: actionLabel(l.accion),
    entidadLabel: entityLabel(l.entidad),
    detalleTexto: detailItems(l.detalle).map(i => `${i.label}: ${i.value}`).join(' | '),
  };
}));

const filters = computed(() => [
  { id: 'entidadLabel', label: 'Entidad', options: [...new Set(rows.value.map(r => r.entidadLabel))].sort().map(v => ({ label: v, value: v })) },
  { id: 'actor', label: 'Persona', options: [...new Set(rows.value.map(r => r.actor))].sort().map(v => ({ label: v, value: v })) },
]);

const columns = [
  { accessorKey: 'fecha', header: 'Fecha', meta: { mono: true, csv: r => fmtDateTime(r.fecha) }, cell: ({ row }) => fmtDateTime(row.original.fecha) },
  {
    accessorKey: 'actor',
    header: 'Persona',
    cell: ({ row }) => h('span', { class: 'flex flex-col leading-tight' }, [
      h('span', row.original.actor),
      row.original.actorSec ? h('span', { class: 'text-xs text-muted-foreground' }, row.original.actorSec) : null,
    ]),
  },
  { accessorKey: 'accionLabel', header: 'Acción', cell: ({ row }) => h(StatusPill, { label: row.original.accionLabel, tone: actionTone(row.original.accion) }) },
  { accessorKey: 'entidadLabel', header: 'Entidad' },
  { accessorKey: 'detalleTexto', header: 'Detalle', cell: ({ row }) => h('span', { class: 'block max-w-sm truncate text-fg-2', title: row.original.detalleTexto }, row.original.detalleTexto || '—') },
];

const active = ref(null);
const open = ref(false);
function show(r) {
  active.value = r;
  open.value = true;
}
const copied = ref(false);
async function copyId() {
  try {
    await navigator.clipboard.writeText(String(active.value?.entidad_id || ''));
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 1600);
  } catch { /* el portapapeles puede no estar disponible */ }
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <p class="text-sm text-muted-foreground">Últimos 100 movimientos de la empresa. La bitácora no se puede editar.</p>
    <DataTable
      :columns="columns"
      :data="rows"
      :filters="filters"
      :loading="loading"
      loading-text="Cargando auditoría de accesos"
      search-placeholder="Buscar en la bitácora"
      export-filename="bitacora_auditoria"
      caption="Bitácora de auditoría"
      empty-title="Sin movimientos registrados"
      class="[&_tbody_tr]:cursor-pointer"
      @row-click="show"
    />

    <Sheet v-model:open="open">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>{{ active?.accionLabel }}</SheetTitle>
          <SheetDescription>{{ active ? `${active.entidadLabel} · ${fmtDateTime(active.fecha)}` : '' }}</SheetDescription>
        </SheetHeader>
        <div v-if="active" class="flex flex-col gap-4 overflow-y-auto p-4">
          <KeyValueList
            :columns="1"
            :items="[
              { label: 'Persona', value: active.actor, hint: active.actorSec },
              { label: 'Código de acción', value: active.accion, mono: true },
              { label: 'Entidad', value: active.entidadLabel },
              { label: 'ID de la entidad', value: active.entidad_id, mono: true },
            ]"
          />
          <Button v-if="active.entidad_id" variant="outline" size="sm" class="self-start" @click="copyId">
            <Copy aria-hidden="true" />
            {{ copied ? 'ID copiado' : 'Copiar ID' }}
          </Button>
          <div v-if="detailItems(active.detalle).length" class="flex flex-col gap-2">
            <h3 class="text-sm font-semibold">Detalle</h3>
            <KeyValueList :columns="1" :items="detailItems(active.detalle)" />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  </div>
</template>
