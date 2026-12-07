<script setup>
// Registrar o editar un trabajador (alta en 4 pasos). El RUT solo va con permiso y se valida con módulo 11.
import { computed, ref, watch } from 'vue';
import { Check } from '@lucide/vue';
import { formatRut, isValidRut, fecha } from '@/lib/format';
import FormField from './FormField.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  worker: { type: Object, default: null },
  // Datos para precargar un registro nuevo (por ejemplo, una recontratación).
  prefill: { type: Object, default: null },
  members: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  cargos: { type: Array, default: () => [] },
  canSensitive: Boolean,
  saving: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['submit']);

// Documentos que se piden al ingreso. "vence" indica si llevan fecha de vencimiento.
const DOCS_INGRESO = [
  { tipo: 'Cédula de identidad', vence: true },
  { tipo: 'Examen preocupacional', vence: true },
  { tipo: 'Obligación de informar (ODI)', vence: false },
  { tipo: 'Certificado de afiliación AFP', vence: false },
  { tipo: 'Inducción de seguridad', vence: true },
];

const blank = () => ({ nombres: '', apellido_paterno: '', apellido_materno: '', rut: '', usuario_id: '' });
const form = ref(blank());
const ingreso = ref({ obraId: '', cargo: '', fecha: '' });
const docs = ref([]);
const step = ref(0);
const tried = ref(false);
const isNew = computed(() => !props.worker);

watch(open, isOpen => {
  if (!isOpen) return;
  const w = props.worker || props.prefill;
  form.value = w
    ? { nombres: w.nombres || '', apellido_paterno: w.apellido_paterno || '', apellido_materno: w.apellido_materno || '', rut: w.rut || '', usuario_id: w.usuario_id ? String(w.usuario_id) : '' }
    : blank();
  ingreso.value = { obraId: '', cargo: '', fecha: new Date().toISOString().slice(0, 10) };
  docs.value = DOCS_INGRESO.map(d => ({ ...d, recibido: false, fecha_vencimiento: '' }));
  step.value = 0;
  tried.value = false;
});

const rutError = computed(() => (form.value.rut && !isValidRut(form.value.rut) ? 'RUT no válido: revisa el dígito verificador.' : ''));
const memberOptions = computed(() => props.members.map(m => [String(m.usuario_id), m.name && m.name !== m.username ? `${m.name} · ${m.email || m.username}` : m.email || m.username]));
const obraOptions = computed(() => props.obras.map(o => [String(o.id), o.nombre]));
const cargoOptions = computed(() => props.cargos.map(c => (typeof c === 'string' ? c : c.nombre)).filter(Boolean).map(n => [n, n]));

// Si se elige una cuenta y aún no hay nombre, se propone a partir del nombre de la cuenta.
watch(() => form.value.usuario_id, id => {
  if (props.worker || !id || form.value.nombres || form.value.apellido_paterno) return;
  const m = props.members.find(x => String(x.usuario_id) === String(id));
  const parts = (m?.name && m.name !== m.username ? m.name : '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 3) {
    form.value.apellido_materno = parts.pop();
    form.value.apellido_paterno = parts.pop();
    form.value.nombres = parts.join(' ');
  } else if (parts.length === 2) {
    [form.value.nombres, form.value.apellido_paterno] = parts;
  } else if (parts.length === 1) {
    form.value.nombres = parts[0];
  }
});

const STEPS = ['Datos personales', 'Cargo y obra', 'Documentos', 'Revisión'];
const stepErrors = computed(() => {
  const e = {};
  if (!form.value.nombres.trim()) e.nombres = 'Obligatorio';
  if (!form.value.apellido_paterno.trim()) e.apellido_paterno = 'Obligatorio';
  if (rutError.value) e.rut = rutError.value;
  return e;
});
const docErrors = computed(() => docs.value.map(d => (d.recibido && d.vence && !d.fecha_vencimiento ? 'Indica el vencimiento' : '')));
const stepValid = i => (i === 0 ? !Object.keys(stepErrors.value).length : i === 2 ? !docErrors.value.some(Boolean) : true);

function next() {
  tried.value = true;
  if (!stepValid(step.value)) return;
  tried.value = false;
  step.value = Math.min(STEPS.length - 1, step.value + 1);
}
function back() {
  step.value = Math.max(0, step.value - 1);
}

const nombre = computed(() => [form.value.nombres, form.value.apellido_paterno, form.value.apellido_materno].filter(Boolean).join(' '));
const obraNombre = computed(() => props.obras.find(o => String(o.id) === String(ingreso.value.obraId))?.nombre || '');

function submit() {
  if (isNew.value && step.value < STEPS.length - 1) { next(); return; }
  tried.value = true;
  if (rutError.value || Object.keys(stepErrors.value).length) { step.value = 0; return; }
  const data = { ...form.value };
  if (!props.canSensitive || !String(data.rut || '').trim()) delete data.rut;
  if (!props.worker && !String(data.usuario_id || '').trim()) delete data.usuario_id;
  const extra = isNew.value
    ? { nombre: nombre.value, obraId: ingreso.value.obraId, obra: obraNombre.value, cargo: ingreso.value.cargo, fecha: ingreso.value.fecha, documentos: docs.value.filter(d => d.recibido).map(d => ({ tipo: d.tipo, vence: d.vence ? d.fecha_vencimiento : '' })) }
    : null;
  emit('submit', data, extra);
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[520px]">
      <SheetHeader class="border-b border-border">
        <SheetTitle>{{ worker ? 'Editar trabajador' : 'Nuevo ingreso' }}</SheetTitle>
        <SheetDescription v-if="worker">Ficha base. Cargo y obra se asignan en la pestaña Asignaciones.</SheetDescription>
        <SheetDescription v-else>Paso {{ step + 1 }} de {{ STEPS.length }}: {{ STEPS[step].toLowerCase() }}.</SheetDescription>
        <ol v-if="isNew" class="mt-2 grid grid-cols-4 gap-1" aria-label="Pasos del ingreso">
          <li v-for="(label, i) in STEPS" :key="label" class="flex flex-col gap-1">
            <span class="h-1 rounded-full transition-colors duration-160" :class="i <= step ? 'bg-primary' : 'bg-muted'" aria-hidden="true" />
            <span class="truncate text-xs" :class="i === step ? 'font-medium text-fg' : 'text-muted-fg'" :aria-current="i === step ? 'step' : undefined">{{ label }}</span>
          </li>
        </ol>
      </SheetHeader>
      <form id="wf-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" novalidate @submit.prevent="submit">
        <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>

        <template v-if="!isNew || step === 0">
          <FormField label="Nombres" for="wf-nombres" required :error="tried ? stepErrors.nombres : ''">
            <Input id="wf-nombres" v-model="form.nombres" required maxlength="120" autocomplete="off" />
          </FormField>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Apellido paterno" for="wf-ap" required :error="tried ? stepErrors.apellido_paterno : ''">
              <Input id="wf-ap" v-model="form.apellido_paterno" required maxlength="80" autocomplete="off" />
            </FormField>
            <FormField label="Apellido materno" for="wf-am">
              <Input id="wf-am" v-model="form.apellido_materno" maxlength="80" autocomplete="off" />
            </FormField>
          </div>
          <FormField v-if="canSensitive" label="RUT" for="wf-rut" :error="rutError" hint="Dato personal: solo visible para quien tiene permiso de datos sensibles.">
            <Input id="wf-rut" v-model="form.rut" class="font-mono" placeholder="12.345.678-9" autocomplete="off" :aria-invalid="Boolean(rutError) || undefined" @blur="form.rut = formatRut(form.rut)" />
          </FormField>
          <FormField label="Cuenta web" for="wf-user" hint="Opcional. Vincula al trabajador con un usuario de la intranet.">
            <NativeSelect id="wf-user" v-model="form.usuario_id" placeholder="Sin cuenta (solo ficha de terreno)" :options="memberOptions" class="w-full" />
          </FormField>
        </template>

        <template v-else-if="step === 1">
          <FormField label="Obra" for="wf-obra" hint="Donde se presenta a trabajar.">
            <NativeSelect id="wf-obra" v-model="ingreso.obraId" placeholder="Casa matriz" :options="obraOptions" class="w-full" />
          </FormField>
          <FormField label="Cargo" for="wf-cargo">
            <NativeSelect v-if="cargoOptions.length" id="wf-cargo" v-model="ingreso.cargo" placeholder="Elige el cargo" :options="cargoOptions" class="w-full" />
            <Input v-else id="wf-cargo" v-model="ingreso.cargo" placeholder="Ej.: Maestro primera" />
          </FormField>
          <FormField label="Fecha de ingreso" for="wf-fecha">
            <Input id="wf-fecha" v-model="ingreso.fecha" type="date" />
          </FormField>
        </template>

        <template v-else-if="step === 2">
          <p class="text-sm text-fg-2">Marca lo que entregó y anota el vencimiento de los que vencen. Los vencimientos quedan en la ficha y en Mis pendientes.</p>
          <ul class="flex flex-col divide-y divide-border rounded-md border border-border" data-testid="docs-ingreso">
            <li v-for="(d, i) in docs" :key="d.tipo" class="grid grid-cols-[auto_minmax(0,1fr)_9.5rem] items-center gap-3 px-3 py-2">
              <Checkbox :id="`wf-doc-${i}`" v-model="d.recibido" :aria-label="`Recibido: ${d.tipo}`" />
              <label :for="`wf-doc-${i}`" class="text-sm text-fg">{{ d.tipo }}</label>
              <div v-if="d.vence" class="flex flex-col gap-0.5">
                <Input v-model="d.fecha_vencimiento" type="date" :disabled="!d.recibido" :aria-label="`Vencimiento de ${d.tipo}`" />
                <span v-if="tried && docErrors[i]" class="text-xs text-bad">{{ docErrors[i] }}</span>
              </div>
              <span v-else class="text-xs text-muted-fg">No vence</span>
            </li>
          </ul>
        </template>

        <template v-else>
          <dl class="grid grid-cols-[9rem_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm" data-testid="wf-revision">
            <dt class="text-muted-fg">Nombre</dt><dd class="text-fg">{{ nombre }}</dd>
            <template v-if="form.rut"><dt class="text-muted-fg">RUT</dt><dd class="font-mono text-fg">{{ form.rut }}</dd></template>
            <dt class="text-muted-fg">Obra</dt><dd class="text-fg">{{ obraNombre || 'Casa matriz' }}</dd>
            <dt class="text-muted-fg">Cargo</dt><dd class="text-fg">{{ ingreso.cargo || '—' }}</dd>
            <dt class="text-muted-fg">Ingreso</dt><dd class="font-mono tabular-nums text-fg">{{ fecha(ingreso.fecha) }}</dd>
            <dt class="text-muted-fg">Documentos</dt>
            <dd class="flex flex-col gap-0.5 text-fg">
              <span v-for="d in docs.filter(x => x.recibido)" :key="d.tipo" class="flex items-center gap-1.5">
                <Check :size="14" class="text-ok" aria-hidden="true" />{{ d.tipo }}<template v-if="d.vence"> · vence {{ fecha(d.fecha_vencimiento) }}</template>
              </span>
              <span v-if="!docs.some(x => x.recibido)" class="text-muted-fg">Ninguno recibido todavía</span>
            </dd>
          </dl>
        </template>
      </form>
      <SheetFooter class="flex-row justify-end border-t border-border">
        <Button v-if="isNew && step > 0" variant="ghost" class="mr-auto" @click="back">Atrás</Button>
        <Button variant="ghost" @click="open = false">Cancelar</Button>
        <Button type="submit" form="wf-form" :disabled="saving || !!rutError" :pending="saving">
          {{ worker ? 'Guardar' : step < STEPS.length - 1 ? 'Siguiente' : 'Registrar ingreso' }}
        </Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
