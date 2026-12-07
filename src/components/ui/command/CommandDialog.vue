<script setup>
import { useForwardPropsEmits } from "reka-ui";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import Command from "./Command.vue";

const props = defineProps({
  open: { type: Boolean, required: false },
  defaultOpen: { type: Boolean, required: false },
  modal: { type: Boolean, required: false },
  unmountOnHide: { type: Boolean, required: false },
  title: { type: String, required: false, default: "Command Palette" },
  description: {
    type: String,
    required: false,
    default: "Search for a command to run...",
  },
});
const emits = defineEmits(["update:open"]);

const forwarded = useForwardPropsEmits(props, emits);

// ⌘K: el diálogo entra con escala y opacidad en 120 ms y los resultados escalonados.
</script>

<template>
  <Dialog v-slot="slotProps" v-bind="forwarded">
    <DialogContent class="command-dialog overflow-hidden p-0 duration-120 ease-[cubic-bezier(0.16,1,0.3,1)] data-[state=open]:zoom-in-98 data-[state=closed]:zoom-out-98">
      <DialogHeader class="sr-only">
        <DialogTitle>{{ title }}</DialogTitle>
        <DialogDescription>{{ description }}</DialogDescription>
      </DialogHeader>
      <Command>
        <slot v-bind="slotProps" />
      </Command>
    </DialogContent>
  </Dialog>
</template>

<style>
@keyframes command-item-in {
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: no-preference) {
  .command-dialog [data-slot='command-item'] {
    animation: command-item-in 160ms cubic-bezier(0.16, 1, 0.3, 1) backwards;
  }
  .command-dialog [data-slot='command-group']:nth-of-type(1) [data-slot='command-item']:nth-child(2) { animation-delay: 20ms; }
  .command-dialog [data-slot='command-group']:nth-of-type(1) [data-slot='command-item']:nth-child(3) { animation-delay: 40ms; }
  .command-dialog [data-slot='command-group']:nth-of-type(1) [data-slot='command-item']:nth-child(4) { animation-delay: 60ms; }
  .command-dialog [data-slot='command-group']:nth-of-type(1) [data-slot='command-item']:nth-child(n + 5) { animation-delay: 80ms; }
  .command-dialog [data-slot='command-group']:nth-of-type(n + 2) [data-slot='command-item'] { animation-delay: 100ms; }
}
</style>
