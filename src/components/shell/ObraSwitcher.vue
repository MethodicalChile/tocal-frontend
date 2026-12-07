<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { Check, ChevronsUpDown } from '@lucide/vue';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton, useSidebar } from '@/components/ui/sidebar';
import { state } from '../../lib/state';
import { obraColor } from '../../lib/palette';
import { useShellNavigation } from './navigation';

const router = useRouter();
const { activeObra, selectObra } = useShellNavigation();
const { state: sidebarState, isMobile } = useSidebar();
const open = ref(false);

// Inicial de la obra sin el prefijo de tipo ("EDS Copec Linares" → C).
function initial(obra) {
  const name = String(obra?.nombre || '').replace(/^EDS\s+/i, '').trim();
  return name ? name[0].toUpperCase() : '·';
}
// El estado de la obra usa colores semánticos, nunca el naranjo (acento de acción).
function isClosed(obra) {
  return obra?.activa === false;
}

function choose(obra) {
  open.value = false;
  router.push(selectObra(obra.id));
}
</script>

<template>
  <SidebarMenu>
    <SidebarMenuItem>
      <Popover v-model:open="open">
        <PopoverTrigger as-child>
          <SidebarMenuButton
            size="lg"
            role="combobox"
            :aria-expanded="open"
            aria-label="Cambiar obra activa"
            :title="activeObra?.nombre"
            class="h-11 rounded-none border-0 border-b border-input bg-surface-2 hover:bg-layer-hover data-[state=open]:bg-layer-hover group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:p-2!"
          >
            <span class="relative grid size-6 shrink-0 place-items-center rounded-sm bg-tag text-xs font-semibold text-fg" aria-hidden="true">
              {{ initial(activeObra) }}
              <span v-if="activeObra" class="absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-surface-2" :style="{ backgroundColor: obraColor(activeObra.id) }" />
            </span>
            <span class="grid min-w-0 flex-1 text-left leading-tight">
              <span class="truncate text-sm font-medium text-fg">{{ activeObra?.nombre || 'Sin obra' }}</span>
              <span class="truncate text-xs text-muted-fg">{{ isClosed(activeObra) ? 'Cerrada · ' : '' }}{{ activeObra?.mandante || activeObra?.servicio || 'Elige una obra' }}</span>
            </span>
            <ChevronsUpDown class="ml-auto text-muted-fg" />
          </SidebarMenuButton>
        </PopoverTrigger>
        <!-- Entra con escala de 0,98 a 1 y opacidad, en 120 ms. -->
        <PopoverContent
          :side="sidebarState === 'collapsed' && !isMobile ? 'right' : 'bottom'"
          align="start"
          class="w-(--reka-popover-trigger-width) min-w-60 p-0 duration-120 ease-[cubic-bezier(0.16,1,0.3,1)] data-[state=open]:zoom-in-98 data-[state=closed]:zoom-out-98 data-[side=bottom]:slide-in-from-top-0 data-[side=right]:slide-in-from-left-0"
        >
          <Command>
            <CommandInput placeholder="Buscar obra" aria-label="Buscar obra" />
            <CommandList>
              <CommandEmpty class="text-muted-fg">Sin obras que coincidan.</CommandEmpty>
              <CommandGroup heading="Obras asignadas">
                <CommandItem
                  v-for="obra in state.obras"
                  :key="obra.id"
                  :value="String(obra.id)"
                  @select="choose(obra)"
                >
                  <span
                    class="size-2.5 shrink-0 rounded-xs"
                    :class="isClosed(obra) ? 'opacity-40' : ''"
                    :style="{ backgroundColor: obraColor(obra.id) }"
                    aria-hidden="true"
                  />
                  <span class="min-w-0 flex-1 truncate" :class="isClosed(obra) ? 'text-muted-fg' : ''">
                    {{ obra.nombre }}<span v-if="isClosed(obra)" class="sr-only"> (cerrada)</span>
                  </span>
                  <Check v-if="String(obra.id) === String(activeObra?.id)" class="text-fg" />
                </CommandItem>
              </CommandGroup>
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  </SidebarMenu>
</template>
