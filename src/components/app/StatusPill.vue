<script>
// Mapa estado → etiqueta y tono. El color siempre va acompañado de texto.
export const STATUS = {
  borrador: { label: 'Borrador', tone: 'neutral' },
  en_revision: { label: 'En revisión', tone: 'warn' },
  emitido: { label: 'Emitido', tone: 'ok' },
  pendiente: { label: 'Pendiente', tone: 'warn' },
  recibido: { label: 'Recibido', tone: 'neutral' },
  observado: { label: 'Observado', tone: 'bad' },
  validado: { label: 'Validado', tone: 'ok' },
  vencido: { label: 'Vencido', tone: 'bad' },
  no_aplica: { label: 'No aplica', tone: 'muted' },
  abierto: { label: 'Abierto', tone: 'warn' },
  cerrado: { label: 'Cerrado', tone: 'neutral' },
};

// Tag: relleno gris sin borde y texto oscuro; el tono vive solo en el punto.
export const TONES = {
  neutral: 'bg-tag text-fg',
  ok: 'bg-tag text-fg',
  warn: 'bg-tag text-fg',
  bad: 'bg-tag text-fg',
  accent: 'bg-tag text-fg',
  muted: 'bg-transparent text-muted-foreground',
};

export const DOTS = {
  neutral: 'bg-neutral-dot',
  ok: 'bg-sev-ok',
  warn: 'bg-sev-warn',
  bad: 'bg-sev-bad',
  accent: 'bg-naranjo',
  muted: 'bg-neutral-dot',
};

export function normalizeStatus(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[\s-]+/g, '_');
}
</script>

<script setup>
import { computed } from 'vue';
import { cn } from '@/lib/utils';

const props = defineProps({
  status: { type: String, default: '' },
  // Permite forzar tono o texto cuando el estado no está en el mapa.
  tone: { type: String, default: '' },
  label: { type: String, default: '' },
  class: { type: [String, Array, Object], default: '' },
});

const entry = computed(() => STATUS[normalizeStatus(props.status)]);
const tone = computed(() => props.tone || entry.value?.tone || 'neutral');
const text = computed(() => props.label || entry.value?.label || props.status || 'Sin estado');
</script>

<template>
  <span
    data-slot="status-pill"
    :data-tone="tone"
    :class="cn(
      'inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-xs leading-none',
      TONES[tone] || TONES.neutral,
      props.class,
    )"
  >
    <span aria-hidden="true" :class="['size-2 shrink-0 rounded-full', DOTS[tone] || DOTS.neutral]" />
    {{ text }}
  </span>
</template>
