<script setup>
// Campo de formulario: etiqueta, control (slot), ayuda y error.
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';

const props = defineProps({
  label: { type: String, required: true },
  for: { type: String, default: '' },
  hint: { type: String, default: '' },
  error: { type: String, default: '' },
  required: { type: Boolean, default: false },
  class: { type: [String, Array, Object], default: '' },
});
</script>

<template>
  <div :class="cn('flex min-w-0 flex-col gap-1.5', props.class)">
    <Label :for="props.for || undefined">
      {{ label }}<span v-if="required" class="text-muted-foreground"> (obligatorio)</span>
    </Label>
    <slot />
    <p v-if="hint" class="text-xs text-muted-foreground">{{ hint }}</p>
    <p v-if="error" role="alert" class="text-xs text-bad">{{ error }}</p>
  </div>
</template>
