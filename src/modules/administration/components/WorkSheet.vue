<script setup>
// Sheet para crear o editar una obra: identificación, mandante, equipo y contrato.
import { computed, ref, watch } from 'vue';
import { formatRut, isValidRut } from '@/lib/format';
import FormField from './FormField.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  obra: { type: Object, default: null },
  catalogos: { type: Object, default: () => ({}) },
  count: { type: Number, default: 0 },
  saving: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['submit']);

const today = () => new Date().toISOString().slice(0, 10);
const blank = () => ({
  id: '', nombre: '', razon_social: '', rut: '', direccion: '', mandante: '', servicio: props.catalogos.servicios?.[0] || '',
  adm_contrato: '', asesor_pdr: '', asesor_mutual: '', inicio_contrato: today(), termino_contrato: '',
  monto_contractual_uf: 0, anticipo_uf: 0, activa: true,
});
const form = ref(blank());
const idTouched = ref(false);
const mandantePreset = ref('');

watch(open, isOpen => {
  if (!isOpen) return;
  const o = props.obra;
  idTouched.value = Boolean(o);
  mandantePreset.value = '';
  form.value = o
    ? { ...blank(), ...Object.fromEntries(Object.keys(blank()).map(k => [k, o[k] ?? blank()[k]])), monto_contractual_uf: Number(o.monto_contractual_uf || 0), anticipo_uf: Number(o.anticipo_uf || 0), activa: Boolean(o.activa) }
    : blank();
});

// El identificador se propone a partir del nombre mientras no se edite a mano.
function slug(nombre) {
  const clean = String(nombre || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28);
  return clean ? `OBRA-${clean}-${String(props.count + 1).padStart(3, '0')}` : '';
}
watch(() => form.value.nombre, n => { if (!props.obra && !idTouched.value) form.value.id = slug(n); });

watch(mandantePreset, name => {
  const m = (props.catalogos.mandantes || []).find(x => x.mandante === name);
  if (!m) return;
  form.value.mandante = m.mandante;
  if (m.razon_social) form.value.razon_social = m.razon_social;
  if (m.rut) form.value.rut = m.rut;
});

const rutError = computed(() => (form.value.rut && !isValidRut(form.value.rut) ? 'RUT no válido.' : ''));
// Opciones del catálogo; si la obra trae un valor fuera del catálogo, se conserva como opción.
const options = (list, current = '') => {
  const opts = (list || []).map(x => (typeof x === 'string' ? [x, x] : [x.nombre || x.value, x.nombre || x.label]));
  return current && !opts.some(o => o[0] === current) ? [[current, current], ...opts] : opts;
};

function submit() {
  if (rutError.value) return;
  const payload = { ...form.value, monto_contractual_uf: Number(form.value.monto_contractual_uf || 0), anticipo_uf: Number(form.value.anticipo_uf || 0) };
  if (!payload.id.trim() && payload.nombre.trim()) payload.id = slug(payload.nombre);
  if (!payload.razon_social.trim() && payload.mandante.trim()) payload.razon_social = payload.mandante.trim();
  if (!payload.termino_contrato) payload.termino_contrato = null;
  emit('submit', payload);
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[560px]">
      <SheetHeader class="border-b border-border">
        <SheetTitle>{{ obra ? 'Editar obra' : 'Crear obra' }}</SheetTitle>
        <SheetDescription>{{ obra ? obra.nombre : 'La obra queda vinculada a la empresa activa.' }}</SheetDescription>
      </SheetHeader>
      <form id="obra-form" class="flex flex-1 flex-col gap-6 overflow-y-auto p-4" @submit.prevent="submit">
        <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>

        <fieldset class="flex flex-col gap-4">
          <legend class="mb-2 text-sm font-semibold">Identificación</legend>
          <FormField label="Nombre de la obra" for="ob-nombre" required>
            <Input id="ob-nombre" v-model="form.nombre" required maxlength="200" />
          </FormField>
          <FormField label="Identificador" for="ob-id" required :hint="obra ? 'El identificador no se puede cambiar.' : 'Se propone a partir del nombre.'">
            <Input id="ob-id" v-model.trim="form.id" required maxlength="60" class="font-mono" :disabled="!!obra" @input="idTouched = true" />
          </FormField>
          <FormField label="Dirección" for="ob-dir">
            <Input id="ob-dir" v-model="form.direccion" maxlength="250" />
          </FormField>
          <FormField label="Servicio" for="ob-serv">
            <NativeSelect id="ob-serv" v-model="form.servicio" placeholder="Selecciona" :options="options(catalogos.servicios, form.servicio)" class="w-full" />
          </FormField>
        </fieldset>

        <fieldset class="flex flex-col gap-4">
          <legend class="mb-2 text-sm font-semibold">Mandante</legend>
          <FormField v-if="catalogos.mandantes?.length" label="Usar un mandante registrado" for="ob-preset">
            <NativeSelect id="ob-preset" v-model="mandantePreset" placeholder="Ingresar a mano" :options="catalogos.mandantes.map(m => [m.mandante, m.mandante])" class="w-full" />
          </FormField>
          <FormField label="Mandante" for="ob-mand">
            <Input id="ob-mand" v-model="form.mandante" maxlength="200" />
          </FormField>
          <div class="grid grid-cols-[1fr_10rem] gap-3">
            <FormField label="Razón social" for="ob-rs">
              <Input id="ob-rs" v-model="form.razon_social" maxlength="200" />
            </FormField>
            <FormField label="RUT" for="ob-rut" :error="rutError">
              <Input id="ob-rut" v-model="form.rut" maxlength="14" class="font-mono" placeholder="12.345.678-9" @blur="form.rut = formatRut(form.rut)" />
            </FormField>
          </div>
        </fieldset>

        <fieldset class="flex flex-col gap-4">
          <legend class="mb-2 text-sm font-semibold">Equipo</legend>
          <FormField label="Administrador de contrato" for="ob-adm">
            <Input id="ob-adm" v-model="form.adm_contrato" maxlength="150" list="ob-responsables" />
          </FormField>
          <FormField label="Asesor de prevención" for="ob-pdr">
            <Input id="ob-pdr" v-model="form.asesor_pdr" maxlength="150" list="ob-responsables" />
          </FormField>
          <datalist id="ob-responsables">
            <option v-for="r in catalogos.responsables || []" :key="typeof r === 'string' ? r : r.nombre" :value="typeof r === 'string' ? r : r.nombre" />
          </datalist>
          <FormField label="Mutualidad" for="ob-mut">
            <NativeSelect id="ob-mut" v-model="form.asesor_mutual" placeholder="Selecciona" :options="options(catalogos.mutualidades, form.asesor_mutual)" class="w-full" />
          </FormField>
        </fieldset>

        <fieldset class="flex flex-col gap-4">
          <legend class="mb-2 text-sm font-semibold">Contrato</legend>
          <div class="grid grid-cols-2 gap-3">
            <FormField label="Inicio" for="ob-ini">
              <Input id="ob-ini" v-model="form.inicio_contrato" type="date" />
            </FormField>
            <FormField label="Término" for="ob-ter">
              <Input id="ob-ter" v-model="form.termino_contrato" type="date" />
            </FormField>
            <FormField label="Monto contractual (UF)" for="ob-monto">
              <Input id="ob-monto" v-model="form.monto_contractual_uf" type="number" min="0" step="0.01" class="font-mono" />
            </FormField>
            <FormField label="Anticipo (UF)" for="ob-ant">
              <Input id="ob-ant" v-model="form.anticipo_uf" type="number" min="0" step="0.01" class="font-mono" />
            </FormField>
          </div>
          <div class="flex items-center gap-2">
            <Checkbox id="ob-activa" v-model="form.activa" />
            <Label for="ob-activa">Obra activa</Label>
          </div>
        </fieldset>
      </form>
      <SheetFooter class="flex-row justify-end border-t border-border">
        <Button variant="ghost" @click="open = false">Cancelar</Button>
        <Button type="submit" form="obra-form" :disabled="saving || !form.nombre || !!rutError" :pending="saving">{{ obra ? 'Guardar' : 'Crear obra' }}</Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
