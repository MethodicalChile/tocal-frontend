<script setup>
import { reactiveOmit } from "@vueuse/core";
import { cn } from "@/lib/utils";
import { TabsIndicator, TabsList } from "reka-ui";

const props = defineProps({
  loop: { type: Boolean, required: false },
  asChild: { type: Boolean, required: false },
  as: { type: [String, Object, Function], required: false },
  class: {
    type: [Boolean, null, String, Object, Array],
    required: false,
    skipCheck: true,
  },
});

const delegatedProps = reactiveOmit(props, "class");
</script>

<template>
  <TabsList
    data-slot="tabs-list"
    v-bind="delegatedProps"
    :class="
      cn(
        'bg-muted text-muted-foreground relative inline-flex h-8 w-fit items-center justify-center rounded-md p-0.75',
        props.class,
      )
    "
  >
    <!-- Fondo de la pestaña activa: se desliza entre pestañas (220 ms, ease enfático). -->
    <TabsIndicator
      data-slot="tabs-indicator"
      class="absolute top-0.75 bottom-0.75 left-0 w-(--reka-tabs-indicator-size) translate-x-(--reka-tabs-indicator-position) rounded-md border border-border bg-background transition-[width,translate] duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] dark:border-input dark:bg-input"
    />
    <slot />
  </TabsList>
</template>
