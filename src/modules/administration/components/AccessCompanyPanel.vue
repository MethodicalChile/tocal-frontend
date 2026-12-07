<script setup>
// Datos de la empresa activa y alta de una empresa nueva.
import { computed, ref, watch } from 'vue';
import { formatRut, isValidRut } from '@/lib/format';
import FormField from './FormField.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const props = defineProps({
  company: { type: Object, default: null },
  obrasCount: { type: Number, default: 0 },
  membersCount: { type: Number, default: 0 },
  canEdit: Boolean,
  canCreate: Boolean,
  working: Boolean,
});
const emit = defineEmits(['save', 'create']);

const form = ref({ nombre: '', rut: '', activa: true });
watch(() => props.company, c => {
  form.value = c ? { nombre: c.nombre || '', rut: c.rut || '', activa: Boolean(c.activa) } : { nombre: '', rut: '', activa: true };
}, { immediate: true });
const rutError = computed(() => (form.value.rut && !isValidRut(form.value.rut) ? 'RUT no válido.' : ''));

const fresh = ref({ nombre: '', rut: '', sembrar_catalogos: true });
const freshRutError = computed(() => (fresh.value.rut && !isValidRut(fresh.value.rut) ? 'RUT no válido.' : ''));
function create() {
  emit('create', { ...fresh.value }, () => { fresh.value = { nombre: '', rut: '', sembrar_catalogos: true }; });
}
</script>

<template>
  <div class="grid gap-8 lg:grid-cols-2">
    <section aria-labelledby="emp-titulo" class="flex flex-col gap-4">
      <h2 id="emp-titulo" class="text-base font-semibold">Empresa activa</h2>
      <KeyValueList
        v-if="company"
        :columns="1"
        :items="[
          { label: 'ID', value: company.id, mono: true },
          { label: 'Obras', value: String(company.total_obras ?? obrasCount), mono: true },
          { label: 'Miembros activos', value: String(company.total_miembros_activos ?? membersCount), mono: true },
        ]"
      />
      <p v-else class="text-sm text-muted-foreground">No fue posible leer los datos de la empresa.</p>
      <form v-if="company" class="flex max-w-md flex-col gap-4" @submit.prevent="!rutError && emit('save', { ...form })">
        <FormField label="Razón social" for="emp-nombre" required>
          <Input id="emp-nombre" v-model.trim="form.nombre" required maxlength="200" :disabled="!canEdit || working" />
        </FormField>
        <FormField label="RUT" for="emp-rut" :error="rutError">
          <Input id="emp-rut" v-model.trim="form.rut" maxlength="14" class="font-mono" placeholder="12.345.678-9" :disabled="!canEdit || working" @blur="form.rut = formatRut(form.rut)" />
        </FormField>
        <div class="flex items-center gap-2">
          <Checkbox id="emp-activa" v-model="form.activa" :disabled="!canEdit || working" />
          <Label for="emp-activa">Empresa activa</Label>
        </div>
        <div v-if="canEdit">
          <Button type="submit" :disabled="working || !!rutError" :pending="working">Guardar cambios</Button>
        </div>
      </form>
    </section>

    <section v-if="canCreate" aria-labelledby="emp-nueva" class="flex flex-col gap-4">
      <div class="flex flex-col gap-1">
        <h2 id="emp-nueva" class="text-base font-semibold">Crear otra empresa</h2>
        <p class="max-w-prose text-sm text-muted-foreground">Se crea con los roles base y queda seleccionada como empresa activa.</p>
      </div>
      <form class="flex max-w-md flex-col gap-4" @submit.prevent="!freshRutError && create()">
        <FormField label="Razón social" for="emp-n-nombre" required>
          <Input id="emp-n-nombre" v-model.trim="fresh.nombre" required maxlength="200" :disabled="working" />
        </FormField>
        <FormField label="RUT" for="emp-n-rut" :error="freshRutError">
          <Input id="emp-n-rut" v-model.trim="fresh.rut" maxlength="14" class="font-mono" placeholder="12.345.678-9" :disabled="working" @blur="fresh.rut = formatRut(fresh.rut)" />
        </FormField>
        <div class="flex items-center gap-2">
          <Checkbox id="emp-n-cat" v-model="fresh.sembrar_catalogos" :disabled="working" />
          <Label for="emp-n-cat">Cargar catálogos base de cargos, documentos y EPP</Label>
        </div>
        <div>
          <Button type="submit" variant="outline" :disabled="working || !fresh.nombre || !!freshRutError">Crear empresa</Button>
        </div>
      </form>
    </section>
  </div>
</template>
