<script setup>
// Formulario por esquema de la API ({ fields, errors }). Valida en línea y muestra los errores del servidor.
import { computed, reactive, ref, watch } from 'vue';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import NumberInput from '@/components/app/NumberInput.vue';

const p = defineProps({
  schema: Object,
  disabled: Boolean,
  saving: Boolean,
  allowDelete: Boolean,
  columns: { type: Number, default: 2 },
  formId: { type: String, default: 'editor-form' },
  hideActions: Boolean,
  submitLabel: { type: String, default: 'Guardar' },
  // Variante del botón Guardar: 'default' (acción principal) u 'outline' si la pantalla ya tiene otra principal.
  submitVariant: { type: String, default: 'default' },
});
const emit = defineEmits(['submit', 'delete', 'cancel']);

const values = reactive({});
const touched = reactive({});
const submitted = ref(false);
const fields = computed(() => p.schema?.fields || []);

watch(fields, next => {
  for (const f of next) {
    values[f.name] = f.type === 'checkbox' ? Boolean(f.value) : f.value ?? '';
    touched[f.name] = false;
  }
  submitted.value = false;
}, { immediate: true });

const isMoney = f => /monto|_uf$|_clp$|valor|afecto|uf_dia/.test(f.name);
// Montos con máscara es-CL (miles con punto); el resto de los números, input numérico.
const masked = f => f.type === 'number' && isMoney(f);

function localError(f) {
  const v = values[f.name];
  const empty = v === '' || v === null || v === undefined;
  if (f.required && f.type !== 'checkbox' && empty) return 'Obligatorio';
  if (f.type === 'number' && !empty) {
    const n = Number(v);
    if (!Number.isFinite(n)) return 'Ingresa un número';
    if (isMoney(f) && n < 0 && !/monto_uf/.test(f.name)) return 'No puede ser negativo';
  }
  return '';
}

function errorFor(f) {
  const show = submitted.value || touched[f.name];
  const local = show ? localError(f) : '';
  return local || (f.errors?.length ? f.errors.join(' ') : '');
}

const inputId = f => `${p.formId}-${f.name}`;
const errorId = f => `${inputId(f)}-error`;
const describedBy = f => [f.help ? `${inputId(f)}-help` : '', errorFor(f) ? errorId(f) : ''].filter(Boolean).join(' ') || undefined;
const wide = f => f.type === 'textarea' || p.columns === 1;

function submit() {
  submitted.value = true;
  if (fields.value.some(f => localError(f))) return;
  emit('submit', { ...values });
}

// setValues permite que un asistente externo (p. ej. consulta de RUT) complete campos sin perder lo escrito.
function setValues(patch) {
  for (const [k, v] of Object.entries(patch || {})) if (k in values) values[k] = v;
}

defineExpose({ submit, values, setValues });
</script>

<template>
  <form :id="formId" class="flex flex-col gap-4" novalidate @submit.prevent="submit">
    <p v-if="schema?.errors?.length" role="alert" class="notice notice-bad">
      {{ schema.errors.join(' · ') }}
    </p>

    <div :class="cn('grid gap-x-4 gap-y-3', columns > 1 && 'sm:grid-cols-2')">
      <div
        v-for="field in fields"
        :key="field.name"
        :class="cn('grid content-start gap-1.5', wide(field) && 'sm:col-span-2')"
      >
        <div v-if="field.type === 'checkbox'" class="flex items-center gap-2 pt-1">
          <Checkbox :id="inputId(field)" v-model="values[field.name]" :disabled="disabled" />
          <Label :for="inputId(field)">{{ field.label }}</Label>
        </div>
        <template v-else>
          <Label :for="inputId(field)">
            <!-- Casi todo es obligatorio: se marca solo lo opcional (el lector oye aria-required). -->
            {{ field.label }}<span v-if="!field.required" class="font-normal text-muted-fg"> (opcional)</span>
          </Label>
          <select
            v-if="field.type === 'select'"
            :id="inputId(field)"
            v-model="values[field.name]"
            :disabled="disabled"
            :aria-invalid="Boolean(errorFor(field)) || undefined"
            :aria-describedby="describedBy(field)"
            :aria-required="field.required || undefined"
            class="h-8 w-full rounded-none border-0 border-b border-input bg-field py-1.5 pl-2 pr-8 text-sm leading-[1.25] text-fg outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-invalid:border-destructive dark:bg-input/30"
            @blur="touched[field.name] = true"
          >
            <option value="" :disabled="field.required">Seleccionar…</option>
            <option v-for="[value, label] in field.choices" :key="String(value)" :value="value">{{ label }}</option>
          </select>
          <Textarea
            v-else-if="field.type === 'textarea'"
            :id="inputId(field)"
            v-model="values[field.name]"
            rows="4"
            :aria-required="field.required || undefined"
            :disabled="disabled"
            :aria-invalid="Boolean(errorFor(field)) || undefined"
            :aria-describedby="describedBy(field)"
            @blur="touched[field.name] = true"
          />
          <NumberInput
            v-else-if="masked(field)"
            :id="inputId(field)"
            v-model="values[field.name]"
            :aria-required="field.required || undefined"
            :disabled="disabled"
            :aria-invalid="Boolean(errorFor(field)) || undefined"
            :aria-describedby="describedBy(field)"
            @blur="touched[field.name] = true"
          />
          <Input
            v-else
            :id="inputId(field)"
            v-model="values[field.name]"
            :type="field.type || 'text'"
            :aria-required="field.required || undefined"
            :step="field.type === 'number' ? 'any' : undefined"
            :inputmode="field.type === 'number' ? 'decimal' : undefined"
            :class="field.type === 'number' && 'text-right font-mono tabular-nums'"
            :disabled="disabled"
            :aria-invalid="Boolean(errorFor(field)) || undefined"
            :aria-describedby="describedBy(field)"
            @blur="touched[field.name] = true"
          />
        </template>
        <p v-if="field.help" :id="`${inputId(field)}-help`" class="text-xs text-muted-fg">{{ field.help }}</p>
        <!-- Aviso de presentación (p. ej. plazo vencido): en rojo, no bloquea el guardado. -->
        <p v-if="field.alert" class="text-xs font-medium text-bad">{{ field.alert }}</p>
        <p v-if="errorFor(field)" :id="errorId(field)" class="text-xs text-bad">{{ errorFor(field) }}</p>
      </div>
    </div>

    <div v-if="!disabled && !hideActions" class="flex flex-wrap items-center gap-2">
      <Button type="submit" :variant="submitVariant" :disabled="saving" :pending="saving">{{ submitLabel }}</Button>
      <Button v-if="allowDelete" type="button" variant="ghost" class="text-bad hover:text-bad" @click="emit('delete')">Eliminar</Button>
    </div>
  </form>
</template>
