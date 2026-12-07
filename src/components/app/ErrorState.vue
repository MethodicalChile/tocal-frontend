<script setup>
// Error de carga: dice qué falló y ofrece reintentar. Sin el botón si no hay @retry.
import { getCurrentInstance } from 'vue';
import { RotateCw } from '@lucide/vue';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

const props = defineProps({
  message: { type: String, default: 'No fue posible cargar los datos.' },
  class: { type: [String, Array, Object], default: '' },
});
const emit = defineEmits(['retry']);
const canRetry = Boolean(getCurrentInstance()?.vnode.props?.onRetry);
</script>

<template>
  <div
    role="alert"
    :class="cn('flex flex-wrap items-center justify-between gap-x-4 gap-y-2 notice notice-bad', props.class)"
  >
    <p class="min-w-0">{{ message }}</p>
    <Button v-if="canRetry" variant="outline" size="sm" class="bg-surface text-fg" @click="emit('retry')">
      <RotateCw aria-hidden="true" />
      Reintentar
    </Button>
  </div>
</template>
