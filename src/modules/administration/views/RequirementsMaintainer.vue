<script setup>
// Requisitos documentales por cargo y obra. Sin cargo aplica a todos; sin obra, a todas.
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, h, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { Plus, Printer, RefreshCw } from '@lucide/vue';
import { documentsApi } from '../services/documentsApi';
import { workforceApi } from '../services/workforceApi';
import { worksApi } from '../services/worksApi';
import { printTable } from '../components/download';
import FormField from '../components/FormField.vue';
import DataTable from '@/components/app/DataTable.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const props = defineProps({ empresaId: String, canCreate: Boolean, canEdit: Boolean });

const types = ref([]);
const cargos = ref([]);
const obras = ref([]);
const rules = ref([]);
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const sheetOpen = ref(false);
const empty = () => ({ tipo_documento_id: '', cargo_id: '', obra_id: '', obligatorio: true });
const form = ref(empty());
let requestId = 0;

// Referencia de carpetas habituales por familia de cargos (guía, no regla).
const KITS = [
  ['Carpeta base de todo trabajador', 'Jornal, maestro, capataz, administrativo', ['Contrato de trabajo o anexo vigente', 'Cédula de identidad o permiso de trabajo', 'Inducción ODI / hombre nuevo (DS 44)', 'Recepción del RIOHS', 'Registro de entrega de EPP', 'Certificado de afiliación AFP y salud']],
  ['Trabajo en altura y montaje', 'Maestro primera, carpintero, enfierrador, montajista', ['Examen ocupacional de altura física (vigencia 1 año)', 'Difusión PTS trabajo en altura y uso de arnés', 'Check-list preoperacional de arnés y cabo de vida']],
  ['Maquinaria e izaje', 'Operador de maquinaria, chofer, rigger', ['Licencia de conducir clase D / A4 vigente', 'Examen psicosensotécnico (vigencia 1 año)', 'Difusión PTS excavaciones, zanjas e izaje']],
  ['Especialistas SEC y soldadura', 'Eléctrico, soldador piping, gásfiter', ['Licencia SEC o calificación de soldador', 'Difusión PTS trabajos en caliente y riesgo eléctrico', 'Examen ocupacional espacios confinados / humos metálicos']],
];

const available = computed(() => types.value.filter(t => t.activo && t.categoria === 'trabajador'));
const typeName = id => types.value.find(t => t.id === id)?.nombre || 'Tipo no disponible';
const cargoName = id => (id ? cargos.value.find(c => String(c.id) === String(id))?.nombre || id : 'Todos los cargos');
const obraName = id => (id ? obras.value.find(o => String(o.id) === String(id))?.nombre || id : 'Todas las obras');

const rows = computed(() =>
  rules.value
    .filter(r => types.value.some(t => t.id === r.tipo_documento_id && t.categoria === 'trabajador'))
    .map(r => ({ ...r, _tipo: typeName(r.tipo_documento_id), _cargo: cargoName(r.cargo_id), _obra: obraName(r.obra_id) })),
);

const uniq = list => [...new Set(list)].sort((a, b) => a.localeCompare(b, 'es')).map(v => ({ label: v, value: v }));
const filters = computed(() => [
  { id: '_cargo', label: 'Cargo', options: uniq(rows.value.map(r => r._cargo)) },
  { id: '_obra', label: 'Obra', options: uniq(rows.value.map(r => r._obra)) },
  { id: 'estado', label: 'Estado', options: [{ label: 'Activo', value: 'Activo' }, { label: 'Inactivo', value: 'Inactivo' }] },
]);

const columns = computed(() => [
  { accessorKey: '_tipo', header: 'Documento', enableHiding: false },
  { accessorKey: '_cargo', header: 'Cargo' },
  { accessorKey: '_obra', header: 'Obra' },
  { id: 'exigencia', accessorFn: r => (r.obligatorio ? 'Obligatorio' : 'Opcional'), header: 'Exigencia', cell: ({ getValue }) => h('span', { class: getValue() === 'Obligatorio' ? 'text-fg' : 'text-muted-foreground' }, getValue()) },
  { id: 'estado', accessorFn: r => (r.activo ? 'Activo' : 'Inactivo'), header: 'Estado', cell: ({ row }) => h(StatusPill, { label: row.original.activo ? 'Activo' : 'Inactivo', tone: row.original.activo ? 'ok' : 'muted' }) },
  ...(props.canEdit
    ? [{
        id: 'acciones',
        header: '',
        enableSorting: false,
        enableHiding: false,
        meta: { export: false },
        cell: ({ row }) => h('div', { class: 'flex justify-end gap-1' }, [
          h(Button, { size: 'xs', variant: 'ghost', disabled: saving.value, onClick: () => update(row.original, { obligatorio: !row.original.obligatorio }) }, () => (row.original.obligatorio ? 'Hacer opcional' : 'Hacer obligatorio')),
          h(Button, { size: 'xs', variant: 'ghost', disabled: saving.value, onClick: () => update(row.original, { activo: !row.original.activo }) }, () => (row.original.activo ? 'Desactivar' : 'Activar')),
        ]),
      }]
    : []),
]);

async function load() {
  const company = props.empresaId;
  const seq = ++requestId;
  types.value = []; cargos.value = []; obras.value = []; rules.value = [];
  error.value = '';
  if (!company) return;
  loading.value = true;
  const results = await Promise.allSettled([
    documentsApi.types(company), documentsApi.requirements(company), workforceApi.cargos(company), worksApi.list(),
  ]);
  if (seq !== requestId || company !== props.empresaId) return;
  const failed = results.filter(r => r.status === 'rejected');
  if (failed.length) error.value = failed.map(r => r.reason?.message || 'Error de carga').join(' · ');
  if (results[0].status === 'fulfilled') types.value = results[0].value;
  if (results[1].status === 'fulfilled') rules.value = results[1].value;
  if (results[2].status === 'fulfilled') cargos.value = results[2].value;
  if (results[3].status === 'fulfilled') obras.value = results[3].value.results || [];
  loading.value = false;
}
watch(() => props.empresaId, load, { immediate: true });

function openCreate() {
  form.value = empty();
  sheetOpen.value = true;
}

async function create() {
  if (!props.canCreate || saving.value || !props.empresaId || !form.value.tipo_documento_id) return;
  const company = props.empresaId;
  saving.value = true;
  error.value = '';
  try {
    const dup = rules.value.some(r => r.activo && r.tipo_documento_id === form.value.tipo_documento_id
      && String(r.cargo_id || '') === form.value.cargo_id && String(r.obra_id || '') === form.value.obra_id);
    if (dup) throw new Error('Ya existe una regla activa para este tipo, cargo y obra.');
    await documentsApi.createRequirement(company, {
      tipo_documento_id: form.value.tipo_documento_id,
      cargo_id: form.value.cargo_id || null,
      obra_id: form.value.obra_id || null,
      obligatorio: form.value.obligatorio,
      activo: true,
    });
    if (company !== props.empresaId) return;
    sheetOpen.value = false;
    await load();
    toast.success('Requisito creado.');
  } catch (e) {
    if (company === props.empresaId) error.value = e.message;
  } finally {
    saving.value = false;
  }
}

async function update(rule, changes) {
  if (!props.canEdit || saving.value) return;
  const company = props.empresaId;
  saving.value = true;
  error.value = '';
  try {
    await documentsApi.updateRequirement(company, rule.id, changes);
    if (company !== props.empresaId) return;
    await load();
    toast.success('Requisito actualizado.');
  } catch (e) {
    if (company === props.empresaId) error.value = e.message;
  } finally {
    saving.value = false;
  }
}

function printMatrix() {
  printTable({
    title: `Requisitos documentales por cargo y obra (${rows.value.length})`,
    columns: ['Documento', 'Cargo', 'Obra', 'Exigencia', 'Estado'],
    rows: rows.value.map(r => [r._tipo, r._cargo, r._obra, r.obligatorio ? 'Obligatorio' : 'Opcional', r.activo ? 'Activo' : 'Inactivo']),
  });
}
</script>

<template>
  <div class="flex min-w-0 flex-col gap-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <p class="max-w-prose text-sm text-muted-foreground">
        Define qué documentos se piden a cada trabajador. Una regla sin cargo aplica a todos los cargos; sin obra, a todas las obras.
        Los documentos de empresa y equipos se configuran aparte.
      </p>
      <Button v-if="canCreate" :disabled="!available.length" @click="openCreate">
        <Plus aria-hidden="true" />
        Crear requisito
      </Button>
    </div>

    <ErrorState v-if="error" :message="error" @retry="load" />

    <DataTable
      :columns="columns"
      :data="rows"
      :filters="filters"
      :loading="loading"
      loading-text="Cargando requisitos"
      search-placeholder="Buscar documento"
      export-filename="requisitos_documentales"
      caption="Requisitos documentales por cargo y obra"
      empty-title="Aún no hay requisitos para trabajadores"
    >
      <template #toolbar>
        <Button variant="ghost" size="sm" :disabled="loading" aria-label="Actualizar requisitos" @click="load">
          <RefreshCw aria-hidden="true" />
        </Button>
        <Button variant="outline" size="sm" :disabled="!rows.length" @click="printMatrix">
          <Printer aria-hidden="true" />
          Imprimir PDF
        </Button>
      </template>
    </DataTable>

    <Collapsible class="border-t border-border pt-3">
      <CollapsibleTrigger as-child>
        <Button variant="ghost" size="sm" class="-ml-2">Ver carpetas de referencia por familia de cargos</Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div class="grid gap-x-8 gap-y-4 pt-3 sm:grid-cols-2">
          <div v-for="[title, aplica, docs] in KITS" :key="title" class="flex flex-col gap-1 text-sm">
            <span class="font-medium text-fg">{{ title }}</span>
            <span class="text-xs text-muted-foreground">Aplica a: {{ aplica }}</span>
            <ul class="list-disc pl-4 text-fg-2">
              <li v-for="d in docs" :key="d">{{ d }}</li>
            </ul>
          </div>
        </div>
      </CollapsibleContent>
    </Collapsible>

    <Sheet v-model:open="sheetOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Crear requisito</SheetTitle>
          <SheetDescription>Documento que se pedirá a los trabajadores del cargo y la obra elegidos.</SheetDescription>
        </SheetHeader>
        <form id="req-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="create">
          <FormField label="Tipo documental" for="req-tipo" required>
            <NativeSelect id="req-tipo" v-model="form.tipo_documento_id" required placeholder="Selecciona un tipo" :options="available.map(t => [t.id, t.nombre])" class="w-full" />
          </FormField>
          <FormField label="Cargo" for="req-cargo">
            <NativeSelect id="req-cargo" v-model="form.cargo_id" placeholder="Todos los cargos" :options="cargos.map(c => [String(c.id), c.nombre])" class="w-full" />
          </FormField>
          <FormField label="Obra" for="req-obra">
            <NativeSelect id="req-obra" v-model="form.obra_id" placeholder="Todas las obras" :options="obras.map(o => [String(o.id), o.nombre])" class="w-full" />
          </FormField>
          <div class="flex items-center gap-2">
            <Checkbox id="req-oblig" v-model="form.obligatorio" />
            <Label for="req-oblig">Obligatorio</Label>
          </div>
        </form>
        <SheetFooter class="flex-row justify-end border-t border-border">
          <Button variant="ghost" @click="sheetOpen = false">Cancelar</Button>
          <Button type="submit" form="req-form" :disabled="saving || !form.tipo_documento_id" :pending="saving">Crear requisito</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
