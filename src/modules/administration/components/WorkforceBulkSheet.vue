<script setup>
// Carga masiva de trabajadores: una línea por persona, con obra y cargo opcionales.
import { ref, watch } from 'vue';
import FormField from './FormField.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';

const open = defineModel('open', { type: Boolean, default: false });
defineProps({
  obras: { type: Array, default: () => [] },
  cargos: { type: Array, default: () => [] },
  saving: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['submit']);

const form = ref({ lineas_texto: '', obra_id: '', cargo_id: '' });
watch(open, v => { if (v) form.value = { lineas_texto: '', obra_id: '', cargo_id: '' }; });

function submit() {
  if (!form.value.lineas_texto.trim()) return;
  emit('submit', { lineas_texto: form.value.lineas_texto, obra_id: form.value.obra_id || undefined, cargo_id: form.value.cargo_id || undefined });
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[520px]">
      <SheetHeader class="border-b border-border">
        <SheetTitle>Carga masiva</SheetTitle>
        <SheetDescription>Pega una fila por persona desde Excel o CSV: nombres; apellido paterno; apellido materno; RUT. Se acepta punto y coma, coma o tabulación.</SheetDescription>
      </SheetHeader>
      <form id="wb-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submit">
        <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
        <FormField label="Trabajadores" for="wb-lineas" required hint="Los RUT existentes se actualizan; los nuevos se crean.">
          <Textarea id="wb-lineas" v-model="form.lineas_texto" rows="10" class="font-mono text-xs" required />
        </FormField>
        <FormField label="Asignar a obra" for="wb-obra">
          <NativeSelect id="wb-obra" v-model="form.obra_id" placeholder="Sin asignar" :options="obras.map(o => [o.id, o.nombre])" class="w-full" />
        </FormField>
        <FormField label="Cargo en la obra" for="wb-cargo">
          <NativeSelect id="wb-cargo" v-model="form.cargo_id" placeholder="Sin cargo" :disabled="!form.obra_id" :options="cargos.filter(c => c.activo !== false).map(c => [c.id, c.nombre])" class="w-full" />
        </FormField>
      </form>
      <SheetFooter class="flex-row justify-end border-t border-border">
        <Button variant="ghost" @click="open = false">Cancelar</Button>
        <Button type="submit" form="wb-form" :disabled="saving || !form.lineas_texto.trim()" :pending="saving">Cargar trabajadores</Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
