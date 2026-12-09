<script setup>
// Acceso a "Mis pendientes". El contador son los vencidos de lib/pendientes, la misma cifra del panel.
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { Inbox } from '@lucide/vue';
import { SidebarMenuItem, SidebarMenuButton, SidebarMenuBadge, useSidebar } from '@/components/ui/sidebar';
import { usePendientes } from '@/lib/pendientes';

const route = useRoute();
const { vencidos } = usePendientes();
const { setOpenMobile } = useSidebar();
const active = computed(() => route.path === '/pendientes');
const count = computed(() => vencidos.value.length);
</script>

<template>
  <SidebarMenuItem>
    <SidebarMenuButton
      as-child
      :is-active="active"
      tooltip="Mis pendientes"
      class="relative h-8 rounded-none text-fg-2 hover:bg-surface-2 hover:text-fg data-[active=true]:bg-surface-2 data-[active=true]:font-semibold data-[active=true]:text-fg group-data-[collapsible=icon]:mx-auto"
    >
      <RouterLink to="/pendientes" :aria-current="active ? 'page' : undefined" @click="setOpenMobile(false)">
        <span
          v-if="active"
          aria-hidden="true"
          class="absolute inset-y-0 left-0 w-[3px] bg-naranjo"
        />
        <span :class="['relative -m-1 grid size-6 shrink-0 place-items-center', active ? 'text-fg' : 'text-muted-fg']" aria-hidden="true">
          <Inbox :size="15" />
        </span>
        <span class="relative ml-1 truncate">Mis pendientes</span>
      </RouterLink>
    </SidebarMenuButton>
    <SidebarMenuBadge v-if="count > 0" class="text-bad" :aria-label="`${count} vencidos`">{{ count }}</SidebarMenuBadge>
  </SidebarMenuItem>
</template>
