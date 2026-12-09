<script setup>
import { computed } from 'vue';
import { RouterLink } from 'vue-router';
import { PanelLeft, Search, Sun, Moon } from '@lucide/vue';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { Button } from '@/components/ui/button';
import { useSidebar } from '@/components/ui/sidebar';
import { useTheme } from '../../lib/theme';
import { useShellNavigation, commandOpen } from './navigation';
import CompanySwitcher from './CompanySwitcher.vue';
import UserMenu from './UserMenu.vue';
import NotificationsBell from './NotificationsBell.vue';

const { toggleSidebar, isMobile, state: sidebarState, openMobile } = useSidebar();
const { crumbs } = useShellNavigation();
const { isDark, toggleDark } = useTheme();

function openCommand() {
  commandOpen.value = true;
}

const isMac =typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
const shortcut = isMac ? '⌘K' : 'Ctrl K';

const menuExpanded = computed(() => (isMobile.value ? openMobile.value : sidebarState.value === 'expanded'));
const menuLabel = computed(() => {
  if (isMobile.value) return 'Abrir menú';
  return sidebarState.value === 'expanded' ? 'Contraer menú lateral' : 'Expandir menú lateral';
});
</script>

<template>
  <header
    class="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b bg-surface px-3 md:px-4 print:hidden"
  >
    <Button
      variant="ghost"
      size="icon"
      class="-ml-1 text-fg-2"
      :aria-label="menuLabel"
      :aria-expanded="menuExpanded"
      data-testid="sidebar-toggle"
      @click="toggleSidebar"
    >
      <PanelLeft />
    </Button>

    <Breadcrumb class="min-w-0 flex-1">
      <BreadcrumbList class="flex-nowrap gap-1.5 overflow-hidden sm:gap-1.5">
        <template v-for="(crumb, index) in crumbs" :key="`${index}-${crumb.label}`">
          <BreadcrumbItem :class="index < crumbs.length - 1 ? 'hidden shrink-0 md:inline-flex' : 'min-w-0'">
            <BreadcrumbLink v-if="crumb.to" as-child class="max-w-48 truncate">
              <RouterLink :to="crumb.to">{{ crumb.label }}</RouterLink>
            </BreadcrumbLink>
            <BreadcrumbPage v-else class="truncate font-medium">{{ crumb.label }}</BreadcrumbPage>
          </BreadcrumbItem>
          <BreadcrumbSeparator v-if="index < crumbs.length - 1" class="hidden text-muted-fg md:block" />
        </template>
      </BreadcrumbList>
    </Breadcrumb>

    <div class="ml-auto flex shrink-0 items-center gap-1">
      <!-- Búsqueda: campo en la capa interna con línea inferior; abre ⌘K. -->
      <Button
        variant="ghost"
        class="hidden w-56 justify-start gap-2 rounded-none border-b border-input bg-surface-2 px-2.5 font-normal text-muted-fg hover:bg-layer-hover md:inline-flex"
        @click="openCommand"
      >
        <Search />
        <span>Buscar…</span>
        <kbd class="ml-auto rounded-xs bg-tag px-1.5 font-mono text-xs leading-5 text-muted-fg">{{ shortcut }}</kbd>
      </Button>
      <Button variant="ghost" size="icon" class="text-fg-2 md:hidden" aria-label="Buscar" @click="openCommand">
        <Search />
      </Button>

      <NotificationsBell />

      <CompanySwitcher />

      <Button
        variant="ghost"
        size="icon"
        class="hidden text-fg-2 sm:inline-flex"
        :aria-label="isDark ? 'Usar tema claro' : 'Usar tema oscuro'"
        :aria-pressed="isDark"
        @click="toggleDark()"
      >
        <Sun v-if="isDark" />
        <Moon v-else />
      </Button>

      <UserMenu />
    </div>
  </header>
</template>
