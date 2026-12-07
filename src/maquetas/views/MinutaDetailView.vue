<script setup>
// Maqueta: minuta de gerencia. "Enviar a terreno" convierte un tema en compromiso de visita.
import { computed, h, ref } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import DetailMenu from '@/components/app/DetailMenu.vue';
import { usePageTitle } from '@/lib/pageTitle';
import { ArrowLeft, MapPin, NotebookPen, Plus, Presentation, Send } from '@lucide/vue';
import { fecha } from '@/lib/format';
import PageHeader from '@/components/app/PageHeader.vue';
import DataTable from '@/components/app/DataTable.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import PageTabs from '@/modules/administration/components/PageTabs.vue';
import FormField from '@/modules/administration/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import MaquetaPill from '../components/MaquetaPill.vue';
import {
  minutaPorId, crearMinuta, obraNombre, obrasMaqueta, diasHasta, db,
  setMinutaEstado, agregarTema, actualizarTema, agregarAlerta, setAsistencia, enviarATerreno,
} from '../store';
import { MINUTA_ESTADO, TEMA_ESTADO, ASISTENTE_ESTADO, options } from '../status';

const route = useRoute();
const minuta = computed(() => minutaPorId(route.params.id));
const router = useRouter();
usePageTitle(() => (minuta.value ? [`Minuta N.º ${minuta.value.numero}`, 'Gerencia'] : null));
// Duplicar: una minuta nueva que hereda los temas abiertos (igual que "Nueva minuta").
function duplicarMinuta() {
  router.push(`/gerencia/minutas/${crearMinuta()}`);
}
const editable = computed(() => minuta.value && minuta.value.estado !== 'firmada');
const tab = ref('temas');

const tabs = computed(() => [
  { value: 'temas', label: 'Temas', count: minuta.value?.temas.length ?? 0 },
  { value: 'alertas', label: 'Alertas de obra', count: minuta.value?.alertas.length ?? 0 },
  // Mismo criterio que la lista de minutas: convocados, sin los de difusión.
  { value: 'asistentes', label: 'Asistentes', count: minuta.value?.asistentes.filter(a => a.estado !== 'difusion').length ?? 0 },
]);

const meta = computed(() => {
  const m = minuta.value;
  if (!m) return '';
  return `Reunión ${m.tipo.toLowerCase()} · ${fecha(m.fecha)} · ${m.lugar}`;
});

// Temas agrupados por obra, en el orden de las obras de la maqueta.
const grupos = computed(() => {
  const m = minuta.value;
  if (!m) return [];
  const ids = [...new Set([...obrasMaqueta().map(o => o.id), ...m.temas.map(t => t.obraId)])];
  return ids
    .map(id => ({ id, nombre: obraNombre(id), temas: m.temas.filter(t => t.obraId === id) }))
    .filter(g => g.temas.length);
});

const compromisoDe = tema => db.compromisos.find(c => c.id === tema.compromisoId) || null;

function plazoCell(t) {
  if (!t.plazo) return h('span', { class: 'text-muted-fg' }, '—');
  const d = diasHasta(t.plazo);
  const vencido = d !== null && d < 0 && (t.estado === 'nuevo' || t.estado === 'pendiente');
  return h('span', { class: vencido ? 'text-bad' : '' }, [fecha(t.plazo), vencido ? h('span', { class: 'sr-only' }, ' (vencido)') : null]);
}

const columns = computed(() => [
  {
    accessorKey: 'titulo',
    header: 'Tema',
    cell: ({ row }) => h('div', { class: 'flex flex-col gap-0.5 py-1.5 whitespace-normal' }, [
      h('span', { class: 'text-fg' }, row.original.titulo),
      row.original.detalle ? h('span', { class: 'text-xs text-muted-fg' }, row.original.detalle) : null,
      row.original.origen ? h('span', { class: 'text-xs text-muted-fg' }, `Heredado de la ${row.original.origen.toLowerCase()}`) : null,
    ]),
  },
  {
    accessorKey: 'estado',
    header: 'Estado',
    cell: ({ row }) => editable.value
      ? h(NativeSelect, {
        modelValue: row.original.estado,
        size: 'sm',
        options: options(TEMA_ESTADO),
        'aria-label': `Estado de ${row.original.titulo}`,
        'onUpdate:modelValue': v => actualizarTema(row.original, { estado: v }),
      })
      : h(StatusPill, TEMA_ESTADO[row.original.estado]),
  },
  { accessorKey: 'responsable', header: 'Responsable', cell: ({ row }) => row.original.responsable || '—' },
  { accessorKey: 'plazo', header: 'Plazo', meta: { mono: true }, cell: ({ row }) => plazoCell(row.original) },
  {
    id: 'terreno',
    header: 'Terreno',
    enableSorting: false,
    cell: ({ row }) => {
      const t = row.original;
      const c = compromisoDe(t);
      if (c) {
        return h(RouterLink, { to: `/obras/${encodeURIComponent(t.obraId)}/visitas`, class: 'inline-flex items-center gap-1 text-sm text-fg-2 underline-offset-4 hover:underline' },
          () => [h(MapPin, { class: 'size-3.5', 'aria-hidden': 'true' }), 'En visita']);
      }
      if (t.estado !== 'nuevo' && t.estado !== 'pendiente') return h('span', { class: 'text-muted-fg' }, '—');
      return h(Button, { variant: 'outline', size: 'xs', onClick: () => enviarATerreno(minuta.value, t) },
        () => [h(Send, { 'aria-hidden': 'true' }), 'Enviar a terreno']);
    },
  },
]);

// ---- Tema nuevo
const temaOpen = ref(false);
const temaForm = ref({});
const temaTouched = ref(false);
function abrirTema() {
  temaForm.value = { obraId: obrasMaqueta()[0]?.id || '', titulo: '', responsable: '', plazo: '' };
  temaTouched.value = false;
  temaOpen.value = true;
}
function guardarTema() {
  temaTouched.value = true;
  if (!temaForm.value.titulo.trim()) return;
  agregarTema(minuta.value, { ...temaForm.value, titulo: temaForm.value.titulo.trim() });
  temaOpen.value = false;
}

// ---- Alerta nueva
const alertaOpen = ref(false);
const alertaForm = ref({});
const alertaTouched = ref(false);
const alertaErrores = computed(() => ({
  indicador: alertaTouched.value && !alertaForm.value.indicador?.trim() ? 'Indica qué está bajo el estándar.' : '',
  causa: alertaTouched.value && !alertaForm.value.causa?.trim() ? 'La causa es obligatoria.' : '',
  plan: alertaTouched.value && !alertaForm.value.plan?.trim() ? 'El plan de recuperación es obligatorio.' : '',
}));
function abrirAlerta() {
  alertaForm.value = { obraId: obrasMaqueta()[0]?.id || '', indicador: '', valor: '', causa: '', plan: '', responsable: '', plazo: '' };
  alertaTouched.value = false;
  alertaOpen.value = true;
}
function guardarAlerta() {
  alertaTouched.value = true;
  if (Object.values(alertaErrores.value).some(Boolean)) return;
  agregarAlerta(minuta.value, { ...alertaForm.value });
  alertaOpen.value = false;
}

const alertaItems = a => [
  { label: 'Indicador', value: a.valor },
  { label: 'Causa', value: a.causa },
  { label: 'Plan de recuperación', value: a.plan },
  { label: 'Responsable', value: a.responsable },
  { label: 'Plazo', value: a.plazo ? fecha(a.plazo) : '', mono: true },
];
</script>

<template>
  <div class="flex flex-col gap-6">
    <template v-if="minuta">
      <PageHeader domain="gerencia" :icon="NotebookPen" :title="`Minuta N.º ${minuta.numero}`" :meta="meta">
        <template #status>
          <StatusPill v-bind="MINUTA_ESTADO[minuta.estado]" />
          <MaquetaPill />
        </template>
        <template #actions>
          <Button as-child variant="ghost">
            <RouterLink to="/gerencia/minutas">
              <ArrowLeft aria-hidden="true" />
              Minutas
            </RouterLink>
          </Button>
          <Button as-child variant="outline">
            <RouterLink :to="`/gerencia/minutas/${minuta.id}/reunion`">
              <Presentation aria-hidden="true" />
              Modo reunión
            </RouterLink>
          </Button>
          <Button v-if="minuta.estado === 'borrador'" @click="setMinutaEstado(minuta, 'en_firma', 'La minuta quedó en firma.')">
            Enviar a firma
          </Button>
          <Button v-else-if="minuta.estado === 'en_firma'" @click="setMinutaEstado(minuta, 'firmada', 'Firma registrada.')">
            Registrar firma
          </Button>
          <DetailMenu
            :label="`Minuta N.º ${minuta.numero}`"
            :archive-key="`minuta:${minuta.id}`"
            :export-data="() => minuta"
            :export-name="`minuta-${minuta.numero}`"
            :duplicate="duplicarMinuta"
          />
        </template>
        <template #tabs>
          <PageTabs v-model="tab" :tabs="tabs" query label="Secciones de la minuta" id-prefix="minuta" />
        </template>
      </PageHeader>

      <section v-if="tab === 'temas'" id="minuta-temas-panel" role="tabpanel" aria-labelledby="minuta-temas" class="flex flex-col gap-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm text-muted-fg">
            Los temas nuevos o pendientes se heredan a la minuta siguiente. "Enviar a terreno" crea un compromiso en la próxima visita de la obra.
          </p>
          <Button v-if="editable" variant="outline" size="sm" @click="abrirTema">
            <Plus aria-hidden="true" />
            Agregar tema
          </Button>
        </div>

        <section v-for="g in grupos" :key="g.id" :aria-labelledby="`grupo-${g.id}`" class="flex flex-col gap-2">
          <h2 :id="`grupo-${g.id}`" class="text-base font-semibold text-fg">
            {{ g.nombre }} <span class="font-normal text-muted-fg tabular-nums">· {{ g.temas.length }}</span>
          </h2>
          <DataTable
            :columns="columns"
            :data="g.temas"
            :searchable="false"
            :column-toggle="false"
            :exportable="false"
            :caption="`Temas de ${g.nombre}`"
            animate-rows
            class="[&_table]:min-w-[760px] [&_table]:table-fixed [&_th:nth-child(2)]:w-36 [&_th:nth-child(3)]:w-44 [&_th:nth-child(4)]:w-28 [&_th:nth-child(5)]:w-40"
          />
        </section>

        <EmptyState v-if="!grupos.length" title="Sin temas" description="Agrega los temas que se tratarán en la reunión." class="rounded-lg border border-border bg-card" />
      </section>

      <section v-else-if="tab === 'alertas'" id="minuta-alertas-panel" role="tabpanel" aria-labelledby="minuta-alertas" class="flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm text-muted-fg">Obras bajo estándar: qué indicador, por qué y cómo se recupera.</p>
          <Button v-if="editable" variant="outline" size="sm" @click="abrirAlerta">
            <Plus aria-hidden="true" />
            Registrar alerta
          </Button>
        </div>
        <ul v-if="minuta.alertas.length" v-auto-animate class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
          <li v-for="a in minuta.alertas" :key="a.id" class="flex flex-col gap-2 p-4">
            <div class="flex flex-wrap items-center gap-2">
              <h2 class="text-sm font-semibold text-fg">{{ obraNombre(a.obraId) }}</h2>
              <StatusPill tone="bad" :label="`Bajo estándar · ${a.indicador}`" />
            </div>
            <KeyValueList :items="alertaItems(a)" :columns="1" />
          </li>
        </ul>
        <EmptyState v-else title="Sin alertas de obra" description="Ninguna obra quedó bajo estándar en esta reunión." class="rounded-lg border border-border bg-card" />
      </section>

      <section v-else id="minuta-asistentes-panel" role="tabpanel" aria-labelledby="minuta-asistentes" class="flex flex-col gap-3">
        <ul class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
          <li v-for="a in minuta.asistentes" :key="a.nombre" class="flex min-h-9 flex-wrap items-center justify-between gap-3 px-3 py-1.5">
            <div class="flex min-w-0 flex-col">
              <span class="text-sm text-fg">{{ a.nombre }}</span>
              <span class="text-xs text-muted-fg">{{ a.cargo }}</span>
            </div>
            <NativeSelect
              v-if="editable"
              :model-value="a.estado"
              size="sm"
              :options="options(ASISTENTE_ESTADO)"
              :aria-label="`Asistencia de ${a.nombre}`"
              @update:model-value="v => setAsistencia(a, v)"
            />
            <StatusPill v-else v-bind="ASISTENTE_ESTADO[a.estado]" />
          </li>
        </ul>
      </section>
    </template>

    <template v-else>
      <PageHeader domain="gerencia" :icon="NotebookPen" title="Minuta no encontrada">
        <template #status><MaquetaPill /></template>
      </PageHeader>
      <EmptyState title="La minuta no existe en la maqueta" description="Los datos de ejemplo se reinician al recargar la página.">
        <Button as-child variant="outline"><RouterLink to="/gerencia/minutas">Volver a minutas</RouterLink></Button>
      </EmptyState>
    </template>

    <Dialog v-model:open="temaOpen">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Agregar tema</DialogTitle>
          <DialogDescription>Queda como nuevo hasta que se resuelva o se marque informativo.</DialogDescription>
        </DialogHeader>
        <form id="tema-form" class="flex flex-col gap-4" novalidate @submit.prevent="guardarTema">
          <FormField label="Obra" for="tema-obra">
            <NativeSelect id="tema-obra" v-model="temaForm.obraId" :options="obrasMaqueta().map(o => [o.id, o.nombre])" class="w-full" />
          </FormField>
          <FormField label="Tema" for="tema-titulo" required :error="temaTouched && !temaForm.titulo?.trim() ? 'Describe el tema.' : ''">
            <Input id="tema-titulo" v-model="temaForm.titulo" :aria-invalid="(temaTouched && !temaForm.titulo?.trim()) || undefined" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Responsable" for="tema-resp">
              <Input id="tema-resp" v-model="temaForm.responsable" />
            </FormField>
            <FormField label="Plazo" for="tema-plazo">
              <Input id="tema-plazo" v-model="temaForm.plazo" type="date" />
            </FormField>
          </div>
        </form>
        <DialogFooter>
          <Button variant="ghost" @click="temaOpen = false">Cancelar</Button>
          <Button type="submit" form="tema-form">Agregar tema</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog v-model:open="alertaOpen">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Registrar alerta de obra</DialogTitle>
          <DialogDescription>La causa y el plan de recuperación son obligatorios.</DialogDescription>
        </DialogHeader>
        <form id="alerta-form" class="flex flex-col gap-4" novalidate @submit.prevent="guardarAlerta">
          <FormField label="Obra" for="alerta-obra">
            <NativeSelect id="alerta-obra" v-model="alertaForm.obraId" :options="obrasMaqueta().map(o => [o.id, o.nombre])" class="w-full" />
          </FormField>
          <div class="grid gap-3 sm:grid-cols-2">
            <FormField label="Indicador bajo estándar" for="alerta-ind" required :error="alertaErrores.indicador">
              <Input id="alerta-ind" v-model="alertaForm.indicador" placeholder="Avance físico" />
            </FormField>
            <FormField label="Valor" for="alerta-valor">
              <Input id="alerta-valor" v-model="alertaForm.valor" placeholder="−6,0 pp" />
            </FormField>
          </div>
          <FormField label="Causa" for="alerta-causa" required :error="alertaErrores.causa">
            <Textarea id="alerta-causa" v-model="alertaForm.causa" rows="2" />
          </FormField>
          <FormField label="Plan de recuperación" for="alerta-plan" required :error="alertaErrores.plan">
            <Textarea id="alerta-plan" v-model="alertaForm.plan" rows="2" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Responsable" for="alerta-resp">
              <Input id="alerta-resp" v-model="alertaForm.responsable" />
            </FormField>
            <FormField label="Plazo" for="alerta-plazo">
              <Input id="alerta-plazo" v-model="alertaForm.plazo" type="date" />
            </FormField>
          </div>
        </form>
        <DialogFooter>
          <Button variant="ghost" @click="alertaOpen = false">Cancelar</Button>
          <Button type="submit" form="alerta-form">Registrar alerta</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
