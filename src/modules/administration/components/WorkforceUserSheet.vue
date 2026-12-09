<script setup>
// Cuenta web y, opcionalmente, ficha de trabajador. Contraseña temporal con crypto.getRandomValues.
import { ref, watch } from 'vue';
import { RefreshCw } from '@lucide/vue';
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
  roles: { type: Array, default: () => [] },
  obras: { type: Array, default: () => [] },
  canSensitive: Boolean,
  saving: Boolean,
  error: { type: String, default: '' },
});
const emit = defineEmits(['submit']);

function tempPassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789#$!%*';
  const buf = new Uint32Array(14);
  crypto.getRandomValues(buf);
  return Array.from(buf, n => chars[n % chars.length]).join('');
}
const blank = () => ({ nombre: '', email: '', password: tempPassword(), rol_id: props.roles[0]?.id ? String(props.roles[0].id) : '', obra_id: '', crear_trabajador: false, rut: '' });
const form = ref(blank());
watch(open, v => { if (v) form.value = blank(); });

function submit() {
  if (form.value.crear_trabajador && form.value.rut && !isValidRut(form.value.rut)) return;
  const f = form.value;
  const payload = { nombre: f.nombre.trim(), email: f.email.trim(), password: f.password };
  if (f.rol_id) payload.rol_id = Number(f.rol_id);
  if (f.obra_id) payload.obra_id = Number(f.obra_id) || f.obra_id;
  if (f.crear_trabajador) {
    payload.crear_trabajador = true;
    if (props.canSensitive && f.rut) payload.rut = f.rut.trim();
  }
  emit('submit', payload);
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[480px]">
      <SheetHeader class="border-b border-border">
        <SheetTitle>Crear cuenta web</SheetTitle>
        <SheetDescription>La persona podrá entrar a la intranet con este correo. Entrega la contraseña temporal por un canal privado.</SheetDescription>
      </SheetHeader>
      <form id="wu-form" class="flex flex-1 flex-col gap-4 overflow-y-auto p-4" @submit.prevent="submit">
        <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
        <FormField label="Nombre" for="wu-nombre" required>
          <Input id="wu-nombre" v-model="form.nombre" required maxlength="150" autocomplete="off" />
        </FormField>
        <FormField label="Correo" for="wu-email" required>
          <Input id="wu-email" v-model="form.email" type="email" placeholder="nombre@empresa.cl" required autocomplete="off" />
        </FormField>
        <FormField label="Contraseña temporal" for="wu-pass" required>
          <div class="flex gap-2">
            <Input id="wu-pass" v-model="form.password" required minlength="10" class="font-mono" autocomplete="new-password" />
            <Button type="button" variant="outline" size="icon" aria-label="Generar otra contraseña" @click="form.password = tempPassword()">
              <RefreshCw aria-hidden="true" />
            </Button>
          </div>
        </FormField>
        <FormField label="Rol" for="wu-rol">
          <NativeSelect id="wu-rol" v-model="form.rol_id" placeholder="Sin rol" :options="roles.map(r => [String(r.id), r.nombre || r.name || r.codigo])" class="w-full" />
        </FormField>
        <FormField label="Obra" for="wu-obra">
          <NativeSelect id="wu-obra" v-model="form.obra_id" placeholder="Toda la empresa" :options="obras.map(o => [String(o.id), o.nombre])" class="w-full" />
        </FormField>
        <div class="flex items-center gap-2">
          <Checkbox id="wu-trab" v-model="form.crear_trabajador" />
          <Label for="wu-trab">Crear también su ficha de trabajador</Label>
        </div>
        <FormField v-if="form.crear_trabajador && canSensitive" label="RUT" for="wu-rut" :error="form.rut && !isValidRut(form.rut) ? 'RUT no válido.' : ''">
          <Input id="wu-rut" v-model="form.rut" class="font-mono" placeholder="12.345.678-9" autocomplete="off" @blur="form.rut = formatRut(form.rut)" />
        </FormField>
      </form>
      <SheetFooter class="flex-row justify-end border-t border-border">
        <Button variant="ghost" @click="open = false">Cancelar</Button>
        <Button type="submit" form="wu-form" :disabled="saving" :pending="saving">Crear cuenta</Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
