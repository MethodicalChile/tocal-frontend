<script setup>
import { RouterLink } from 'vue-router';
import PresencePanel from '@/components/app/PresencePanel.vue';
import {
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
} from '@/components/ui/sidebar';

const props = defineProps({
  item: { type: Object, required: true },
});

// Ítem activo en la capa interna, semibold y con barra izquierda naranja. Sin motion-v: el shell no lo carga.
</script>

<template>
  <SidebarMenuItem>
    <SidebarMenuButton
      as-child
      :is-active="item.active"
      :tooltip="item.label"
      class="relative h-8 rounded-none text-fg-2 hover:bg-surface-2 hover:text-fg active:bg-surface-2 data-[active=true]:bg-surface-2 data-[active=true]:font-semibold data-[active=true]:text-fg group-data-[collapsible=icon]:mx-auto"
    >
      <RouterLink :to="item.to" :aria-current="item.active ? 'page' : undefined">
        <span
          v-if="item.active"
          aria-hidden="true"
          class="absolute inset-y-0 left-0 w-[3px] bg-naranjo"
        />
        <span
          :class="['relative -m-1 grid size-6 shrink-0 place-items-center', item.active ? 'text-fg' : 'text-muted-fg']"
          aria-hidden="true"
        >
          <component :is="item.icon" :size="15" />
        </span>
        <span class="relative ml-1 truncate">{{ item.label }}</span>
      </RouterLink>
    </SidebarMenuButton>

    <!-- El grupo se expande con altura animada (160 ms) al entrar a la sección. -->
    <PresencePanel :open="Boolean(item.children?.length && item.active)">
      <SidebarMenuSub class="mr-0 border-border">
        <SidebarMenuSubItem v-for="child in item.children" :key="child.key">
          <SidebarMenuSubButton
            as-child
            :is-active="child.active"
            class="rounded-none text-fg-2 hover:bg-surface-2 hover:text-fg data-[active=true]:bg-surface-2 data-[active=true]:font-semibold data-[active=true]:text-fg"
          >
            <RouterLink :to="child.to" :aria-current="child.active ? 'page' : undefined">
              <span>{{ child.label }}</span>
            </RouterLink>
          </SidebarMenuSubButton>
        </SidebarMenuSubItem>
      </SidebarMenuSub>
    </PresencePanel>
  </SidebarMenuItem>
</template>
