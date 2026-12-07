<script setup>
// Fecha dd-mm-aaaa en pantalla; el modelo sigue en ISO (aaaa-mm-dd), igual que el input nativo.
import { computed, ref, useAttrs, watch } from 'vue';
import { CalendarDays } from '@lucide/vue';
import { cn } from '@/lib/utils';

defineOptions({ inheritAttrs: false });

const props = defineProps({
  modelValue: { type: [String, Number, null], default: '' },
  class: { type: [Boolean, null, String, Object, Array], default: '', skipCheck: true },
});
const emit = defineEmits(['update:modelValue']);
const attrs = useAttrs();

const toDisplay = iso => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
};
const text = ref(toDisplay(props.modelValue));
watch(() => props.modelValue, v => {
  if (toIso(text.value) !== (v || '')) text.value = toDisplay(v);
});

function toIso(value) {
  const m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(String(value || '').trim());
  if (!m) return '';
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// Máscara: deja solo dígitos e inserta los guiones a medida que se escribe.
function onInput(event) {
  const digits = event.target.value.replace(/\D/g, '').slice(0, 8);
  const parts = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4, 8)].filter(Boolean);
  text.value = parts.join('-');
  event.target.value = text.value;
  const iso = toIso(text.value);
  if (iso || !text.value) emit('update:modelValue', iso);
}

const invalid = computed(() => Boolean(text.value) && !toIso(text.value));
function onBlur() {
  if (!text.value) emit('update:modelValue', '');
}

const picker = ref(null);
function openPicker() {
  const el = picker.value;
  if (!el || attrs.disabled) return;
  try {
    el.showPicker();
  } catch {
    el.focus();
  }
}
function onPick(event) {
  text.value = toDisplay(event.target.value);
  emit('update:modelValue', event.target.value || '');
}

// Atributos del input visible (id, required, aria-*, etc.) sin type ni class.
const inputAttrs = computed(() => {
  const { type, class: _c, style: _s, ...rest } = attrs;
  return rest;
});
</script>

<template>
  <div :class="cn('relative h-8 w-full', props.class)" :style="attrs.style">
    <input
      v-bind="inputAttrs"
      :value="text"
      type="text"
      inputmode="numeric"
      autocomplete="off"
      placeholder="dd-mm-aaaa"
      maxlength="10"
      data-slot="input"
      :aria-invalid="invalid || attrs['aria-invalid'] || undefined"
      class="h-full w-full min-w-0 rounded-none border-0 border-b border-input bg-field py-1 pl-3 pr-8 font-mono text-sm tabular-nums text-fg outline-none transition-[color,box-shadow] placeholder:font-sans placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive"
      @input="onInput"
      @blur="onBlur"
    />
    <button
      type="button"
      class="absolute inset-y-0 right-0 flex w-8 items-center justify-center rounded-r-md text-muted-foreground hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
      :disabled="attrs.disabled === true || attrs.disabled === ''"
      aria-label="Abrir calendario"
      data-native-picker
      @click="openPicker"
    >
      <CalendarDays class="size-4" aria-hidden="true" />
    </button>
    <input
      ref="picker"
      type="date"
      tabindex="-1"
      aria-hidden="true"
      class="pointer-events-none absolute bottom-0 right-0 size-px opacity-0"
      :value="modelValue || ''"
      :min="attrs.min"
      :max="attrs.max"
      @change="onPick"
    />
  </div>
</template>
