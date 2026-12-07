<script setup>
// Lista clave-valor para fichas. items: [{ label, value, mono?, hint? }]; slots `value-<índice>` para valores enriquecidos.
import { cn } from '@/lib/utils';
import NumText from './NumText.vue';

const props = defineProps({
  items: { type: Array, default: () => [] },
  columns: { type: Number, default: 2 },
  empty: { type: String, default: 'Sin dato' },
  class: { type: [String, Array, Object], default: '' },
});

const isEmpty = v => v === null || v === undefined || v === '';
</script>

<template>
  <dl
    :class="cn(
      'grid gap-x-8 gap-y-0',
      props.columns > 1 ? 'sm:grid-cols-2' : 'grid-cols-1',
      props.class,
    )"
  >
    <div
      v-for="(item, idx) in items"
      :key="item.label"
      class="grid grid-cols-[minmax(8rem,40%)_1fr] items-baseline gap-3 border-b border-border py-2"
    >
      <dt class="text-xs font-medium text-muted-foreground">{{ item.label }}</dt>
      <dd
        :class="cn(
          'min-w-0 break-words text-sm text-foreground',
          isEmpty(item.value) && !$slots[`value-${idx}`] && 'text-muted-foreground',
        )"
      >
        <!-- Mono solo para los números del valor ("86 días", "-3,6 pp"); unidades y conectores en sans. -->
        <span :class="item.mono && !isEmpty(item.value) && 'tabular-nums'">
          <slot :name="`value-${idx}`" :item="item">
            <NumText v-if="item.mono && !isEmpty(item.value) && typeof item.value !== 'object'" :text="item.value" />
            <template v-else>{{ isEmpty(item.value) ? empty : item.value }}</template>
          </slot>
        </span>
        <span v-if="item.hint" class="block font-sans text-xs text-muted-foreground">{{ item.hint }}</span>
      </dd>
    </div>
  </dl>
</template>
