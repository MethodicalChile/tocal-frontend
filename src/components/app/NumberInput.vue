<script setup>
// Monto con máscara es-CL (52.394.000; 39.100,25). El modelo es un número o '' si está vacío.
import { ref, watch } from 'vue';
import { cn } from '@/lib/utils';
import { num, parseNumberInput } from '@/lib/format';

defineOptions({ inheritAttrs: false });

const props = defineProps({
  modelValue: { type: [Number, String, null], default: '' },
  decimals: { type: Number, default: 2 },
  class: { type: [Boolean, null, String, Object, Array], default: '', skipCheck: true },
});
const emit = defineEmits(['update:modelValue']);

const intFmt = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });

// Da formato a lo escrito sin perder una coma o decimales a medio escribir.
function format(raw) {
  const s = String(raw ?? '');
  if (s === '') return '';
  const negative = s.trim().startsWith('-');
  const [intPart, ...rest] = s.replace(/[^0-9,]/g, '').split(',');
  const dec = rest.join('').slice(0, props.decimals);
  const int = intPart ? intFmt.format(Number(intPart)) : (rest.length ? '0' : '');
  const hasComma = props.decimals > 0 && s.includes(',');
  return `${negative ? '-' : ''}${int}${hasComma ? `,${dec}` : ''}`;
}
// Fuera de foco el monto se muestra completo, con sus decimales (1.340,00), igual que en las listas.
const fromModel = v => (v === '' || v == null || Number.isNaN(Number(v)) ? '' : num(Number(v), props.decimals));

const text = ref(fromModel(props.modelValue));
watch(() => props.modelValue, v => {
  if (parseNumberInput(text.value) !== (v === '' || v == null ? '' : Number(v))) text.value = fromModel(v);
});

function onInput(event) {
  const el = event.target;
  const fromEnd = el.value.length - (el.selectionStart ?? el.value.length);
  text.value = format(el.value);
  el.value = text.value;
  const pos = Math.max(0, text.value.length - fromEnd);
  el.setSelectionRange?.(pos, pos);
  emit('update:modelValue', parseNumberInput(text.value));
}

function onBlur() {
  const n = parseNumberInput(text.value);
  if (n !== '') text.value = num(n, props.decimals);
}
</script>

<template>
  <input
    v-bind="$attrs"
    :value="text"
    type="text"
    inputmode="decimal"
    autocomplete="off"
    data-slot="input"
    :class="cn(
      'h-8 w-full min-w-0 rounded-none border-0 border-b border-input bg-field px-3 py-1 text-right font-mono text-sm tabular-nums text-fg outline-none transition-[color,box-shadow] placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive',
      props.class,
    )"
    @input="onInput"
    @blur="onBlur"
  />
</template>
