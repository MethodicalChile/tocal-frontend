<script setup>
// Dotación de la semana en línea, con los campos del esquema de la API.
import { computed, reactive, ref, watch } from 'vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const props = defineProps({
  schema: { type: Object, default: null },
  disabled: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
  saved: { type: Boolean, default: false },
});
const emit = defineEmits(['submit']);

const values = reactive({});
const touched = ref(false);
const fields = computed(() => props.schema?.fields || []);
const numberFields = computed(() => fields.value.filter(f => f.type === 'number'));
const otherFields = computed(() => fields.value.filter(f => f.type !== 'number'));

watch(fields, next => {
  for (const f of next) values[f.name] = f.value ?? '';
  touched.value = false;
}, { immediate: true });

function fieldError(f) {
  const v = values[f.name];
  const apiErrors = f.errors?.length ? f.errors.join(' ') : '';
  if (!touched.value) return apiErrors;
  if (f.required && (v === '' || v === null || v === undefined)) return 'Obligatorio';
  if (f.type === 'number' && v !== '' && Number(v) < 0) return 'No puede ser negativo';
  return apiErrors;
}

function submit() {
  touched.value = true;
  if (fields.value.some(f => fieldError(f) && !f.errors?.length)) return;
  emit('submit', { ...values });
}
</script>

<template>
  <form class="flex flex-col gap-3" novalidate @submit.prevent="submit">
    <p v-if="schema?.errors?.length" role="alert" class="notice notice-bad">
      {{ schema.errors.join(' · ') }}
    </p>
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      <div v-for="f in numberFields" :key="f.name" class="grid content-start gap-1.5">
        <Label :for="`dot-${f.name}`" class="text-xs">{{ f.label }}</Label>
        <Input
          :id="`dot-${f.name}`"
          v-model="values[f.name]"
          type="number"
          min="0"
          step="any"
          inputmode="numeric"
          class="text-right font-mono tabular-nums"
          :disabled="disabled"
          :aria-invalid="Boolean(fieldError(f)) || undefined"
          :aria-describedby="fieldError(f) ? `dot-${f.name}-err` : undefined"
        />
        <p v-if="fieldError(f)" :id="`dot-${f.name}-err`" class="text-xs text-bad">{{ fieldError(f) }}</p>
      </div>
    </div>
    <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
      <div v-for="f in otherFields" :key="f.name" class="grid flex-1 gap-1.5">
        <Label :for="`dot-${f.name}`" class="text-xs">{{ f.label }}</Label>
        <Input :id="`dot-${f.name}`" v-model="values[f.name]" :disabled="disabled" />
      </div>
      <Button v-if="!disabled" type="submit" variant="outline" :pending="saving" :saved="saved">
        Registrar dotación
      </Button>
    </div>
  </form>
</template>
