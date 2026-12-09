<script setup>
// Crear o actualizar el contrato vigente. Lo que no se completa no se envía.
import { ref, watch } from 'vue';
import FormField from './FormField.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  mode: { type: String, default: 'crear' }, // 'crear' | 'actualizar'
  contrato: { type: Object, default: null },
  cargos: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  saving: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['submit']);

const TIPOS = [['por_obra', 'Por obra o faena'], ['plazo_fijo', 'Plazo fijo'], ['indefinido', 'Indefinido']];
const MONEY = [['sueldo_base_clp', 'Sueldo base'], ['gratificacion_mensual_clp', 'Gratificación'], ['colacion_clp', 'Colación'], ['movilizacion_clp', 'Movilización']];
const TEXT = [['codigo_hito_obra', 'Hito de obra'], ['jornada', 'Jornada'], ['afp', 'AFP'], ['salud', 'Previsión de salud']];

const blank = () => ({
  cargo_id: '', obra_id: '', cargo_nombre: '', obra_nombre: '', tipo_contrato: 'por_obra', codigo_hito_obra: '',
  fecha_ingreso: new Date().toISOString().slice(0, 10), fecha_vencimiento_contrato: '',
  sueldo_base_clp: '', gratificacion_mensual_clp: '', colacion_clp: '', movilizacion_clp: '', afp: '', salud: '', jornada: '',
});
const form = ref(blank());

watch(open, isOpen => {
  if (!isOpen) return;
  const c = props.contrato || {};
  form.value = props.mode === 'actualizar'
    ? { ...blank(), ...Object.fromEntries(Object.keys(blank()).map(k => [k, c[k] ?? blank()[k]])) }
    : blank();
});

function submit() {
  const payload = Object.fromEntries(Object.entries(form.value).filter(([, v]) => v !== '' && v !== null));
  for (const [k] of MONEY) if (payload[k] != null) payload[k] = Number(payload[k]);
  if (props.mode === 'crear') {
    payload.cargo_nombre = props.cargos.find(c => String(c.id) === String(form.value.cargo_id))?.nombre || form.value.cargo_nombre;
    payload.obra_nombre = props.obras.find(o => String(o.id) === String(form.value.obra_id))?.nombre || form.value.obra_nombre;
  }
  emit('submit', payload);
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[520px]">
      <SheetHeader class="border-b border-border">
        <SheetTitle>{{ mode === 'crear' ? 'Nuevo contrato' : 'Editar contrato' }}</SheetTitle>
        <SheetDescription>{{ mode === 'crear' ? 'Un contrato por cargo, con su descriptor y anexos.' : 'Actualiza las condiciones del contrato vigente.' }}</SheetDescription>
      </SheetHeader>
      <form id="wc-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submit">
        <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
        <template v-if="mode === 'crear'">
          <FormField label="Cargo" for="wc-cargo" required>
            <NativeSelect id="wc-cargo" v-model="form.cargo_id" required placeholder="Selecciona un cargo" :options="cargos.map(c => [String(c.id), c.nombre])" class="w-full" />
          </FormField>
          <FormField label="Obra" for="wc-obra">
            <NativeSelect id="wc-obra" v-model="form.obra_id" placeholder="Casa matriz" :options="obras.map(o => [String(o.id), o.nombre])" class="w-full" />
          </FormField>
        </template>
        <FormField label="Tipo de contrato" for="wc-tipo">
          <NativeSelect id="wc-tipo" v-model="form.tipo_contrato" :options="TIPOS" class="w-full" />
        </FormField>
        <div class="grid grid-cols-2 gap-3">
          <FormField label="Ingreso" for="wc-ingreso" required>
            <Input id="wc-ingreso" v-model="form.fecha_ingreso" type="date" required />
          </FormField>
          <FormField label="Vencimiento" for="wc-venc">
            <Input id="wc-venc" v-model="form.fecha_vencimiento_contrato" type="date" />
          </FormField>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <FormField v-for="[key, label] in MONEY" :key="key" :label="`${label} ($)`" :for="`wc-${key}`">
            <Input :id="`wc-${key}`" v-model="form[key]" type="number" min="0" inputmode="numeric" class="text-right font-mono tabular-nums" />
          </FormField>
        </div>
        <FormField v-for="[key, label] in TEXT" :key="key" :label="label" :for="`wc-${key}`">
          <Input :id="`wc-${key}`" v-model="form[key]" maxlength="200" />
        </FormField>
      </form>
      <SheetFooter class="flex-row justify-end border-t border-border">
        <Button variant="ghost" @click="open = false">Cancelar</Button>
        <Button type="submit" form="wc-form" :disabled="saving || (mode === 'crear' && !form.cargo_id)" :pending="saving">Guardar</Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
