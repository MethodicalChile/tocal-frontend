<script setup>
// Charla de 5 minutos / AST con la asistencia de la cuadrilla consultada.
import { ref, watch } from 'vue';
import FormField from './FormField.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  workers: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  obraId: { type: [String, Number], default: '' },
  saving: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['submit']);

const form = ref({});
watch(open, v => {
  if (!v) return;
  form.value = { tema: '', obra_id: props.obraId || '', relator: '', riesgos_criticos: '', fecha: new Date().toISOString().slice(0, 10), trabajador_ids: props.workers.map(w => w.id) };
});

function toggle(id, checked) {
  const set = new Set(form.value.trabajador_ids);
  if (checked) set.add(id);
  else set.delete(id);
  form.value.trabajador_ids = [...set];
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[520px]">
      <SheetHeader class="border-b border-border">
        <SheetTitle>Registrar charla de 5 minutos</SheetTitle>
        <SheetDescription>Queda en la carpeta de cada asistente como difusión de riesgos (DS 44).</SheetDescription>
      </SheetHeader>
      <form id="ch-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="emit('submit', { ...form, obra_id: form.obra_id || null })">
        <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
        <FormField label="Tema" for="ch-tema" required>
          <Input id="ch-tema" v-model.trim="form.tema" required maxlength="200" placeholder="Por ejemplo, trabajo en altura en canopy" />
        </FormField>
        <div class="grid grid-cols-2 gap-3">
          <FormField label="Obra" for="ch-obra">
            <NativeSelect id="ch-obra" v-model="form.obra_id" placeholder="General" :options="obras.map(o => [o.id, o.nombre])" class="w-full" />
          </FormField>
          <FormField label="Fecha" for="ch-fecha" required>
            <Input id="ch-fecha" v-model="form.fecha" type="date" required />
          </FormField>
        </div>
        <FormField label="Relator" for="ch-rel">
          <Input id="ch-rel" v-model.trim="form.relator" maxlength="150" />
        </FormField>
        <FormField label="Riesgos y controles revisados" for="ch-riesgos">
          <Textarea id="ch-riesgos" v-model="form.riesgos_criticos" rows="3" maxlength="1000" />
        </FormField>
        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1 text-sm font-medium">Asistentes ({{ form.trabajador_ids?.length || 0 }} de {{ workers.length }})</legend>
          <div class="flex flex-col divide-y divide-border rounded-md border border-border">
            <div v-for="w in workers" :key="w.id" class="flex items-center gap-2 px-3 py-2">
              <Checkbox :id="`ch-w-${w.id}`" :model-value="form.trabajador_ids?.includes(w.id)" @update:model-value="v => toggle(w.id, v === true)" />
              <Label :for="`ch-w-${w.id}`" class="font-normal">{{ w.nombre }}</Label>
            </div>
          </div>
        </fieldset>
      </form>
      <SheetFooter class="flex-row justify-end border-t border-border">
        <Button variant="ghost" @click="open = false">Cancelar</Button>
        <Button type="submit" form="ch-form" :disabled="!form.tema || !form.trabajador_ids?.length" :pending="saving">
          Registrar asistencia
        </Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
