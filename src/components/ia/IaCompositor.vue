<script setup>
// Compositor del asistente: campo de consulta, selector de obra y enviar. Sin adjuntos ni voz (el backend no los admite).
import { ref } from 'vue';
import { ArrowUp, ChevronDown } from '@lucide/vue';

const text = defineModel({ type: String, default: '' });
const obra = defineModel('obra', { type: [String, Number], default: 'todas' });
defineProps({
  obraOptions: { type: Array, default: () => [] },
  disabled: { type: Boolean, default: false },
  loading: { type: Boolean, default: false },
  describedby: { type: String, default: '' },
});
const emit = defineEmits(['submit']);

const field = ref(null);
const obraSelect = ref(null);

function onKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    emit('submit');
  }
}

// La píldora de la pantalla de inicio abre este selector.
function abrirObra() {
  const el = obraSelect.value;
  if (!el || el.disabled) return;
  el.focus();
  try { el.showPicker?.(); } catch { /* sin gesto de usuario o navegador sin showPicker */ }
}

defineExpose({ abrirObra, focus: () => field.value?.focus() });
</script>

<template>
  <form
    class="ia-compositor flex w-full flex-col gap-2 rounded-[14px] border border-border bg-surface px-4 pt-3.5 pb-3 transition-colors duration-100 focus-within:border-border-strong"
    @submit.prevent="emit('submit')"
  >
    <label for="ia-input" class="sr-only">Consulta</label>
    <textarea
      id="ia-input"
      ref="field"
      v-model="text"
      rows="2"
      maxlength="4000"
      placeholder="¿En qué te ayudo hoy?"
      class="max-h-48 min-h-12 w-full resize-none rounded-none border-0 bg-transparent p-0 text-base leading-6 text-fg outline-none [field-sizing:content] placeholder:text-muted-fg hover:border-0 focus-visible:shadow-none disabled:cursor-not-allowed disabled:bg-transparent"
      :disabled="disabled || loading"
      :aria-describedby="describedby || undefined"
      @keydown="onKeydown"
    />
    <div class="flex items-center justify-between gap-3">
      <p class="hidden truncate text-xs text-muted-fg sm:block">Enter envía, Shift + Enter agrega una línea</p>
      <div class="ml-auto flex min-w-0 items-center gap-2">
        <label for="ia-obra" class="sr-only">Obra de contexto</label>
        <span class="relative min-w-0">
          <select
            id="ia-obra"
            ref="obraSelect"
            v-model="obra"
            :disabled="disabled"
            class="block h-8 min-h-8 w-auto max-w-[13rem] cursor-pointer appearance-none truncate rounded-md border-0 bg-transparent bg-none py-0 pl-2 pr-7 leading-8 text-sm font-medium text-fg-2 outline-none transition-colors duration-100 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed"
          >
            <option v-for="[value, label] in obraOptions" :key="String(value)" :value="value">{{ label }}</option>
          </select>
          <ChevronDown class="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-muted-fg" aria-hidden="true" />
        </span>
        <button
          type="submit"
          class="inline-flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          :class="text.trim() && !loading && !disabled ? 'bg-naranjo text-white hover:bg-naranjo-hover' : 'cursor-not-allowed bg-tag text-muted-fg'"
          :disabled="!text.trim() || loading || disabled"
          aria-label="Enviar consulta"
        >
          <ArrowUp class="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  </form>
</template>

<style>
/* Sombra suave del compositor. Sin scoped: el selector .dark tiene que alcanzar el <html>. */
.ia-compositor { --ia-sombra: rgb(22 22 22 / 0.08); box-shadow: 0 1px 2px rgb(22 22 22 / 0.04), 0 8px 28px -6px var(--ia-sombra); }
.dark .ia-compositor { --ia-sombra: rgb(0 0 0 / 0.4); }
</style>
