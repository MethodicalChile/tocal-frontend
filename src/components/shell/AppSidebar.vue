<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, RouterLink } from 'vue-router';
import { X } from '@lucide/vue';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  useSidebar,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import TocalLogo from '@/components/brand/TocalLogo.vue';
import { version } from '../../../package.json';
import { useShellNavigation } from './navigation';
import SidebarNavLink from './SidebarNavLink.vue';
import ObraSwitcher from './ObraSwitcher.vue';
import PendingMenu from './PendingMenu.vue';

const route = useRoute();
const { groups } = useShellNavigation();
const { isMobile, setOpenMobile } = useSidebar();

// En móvil el Sheet se cierra al navegar.
watch(() => route.fullPath, () => setOpenMobile(false));

// Al cambiar de ruta el ítem activo queda a la vista; un desvanecido indica que hay más ítems abajo.
const navEl = ref(null);
const moreBelow = ref(false);
const contentEl = () => navEl.value?.closest('[data-sidebar="content"]') || null;
function measure() {
  const el = contentEl();
  moreBelow.value = Boolean(el) && el.scrollTop + el.clientHeight < el.scrollHeight - 4;
}
function revealActive() {
  nextTick(() => {
    navEl.value?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    measure();
  });
}
let observer = null;
onMounted(() => {
  const el = contentEl();
  el?.addEventListener('scroll', measure, { passive: true });
  if (el && typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(measure);
    observer.observe(el);
  }
  revealActive();
});
onBeforeUnmount(() => {
  contentEl()?.removeEventListener('scroll', measure);
  observer?.disconnect();
});
watch(() => route.fullPath, revealActive);
</script>

<template>
  <Sidebar collapsible="icon">
    <SidebarHeader class="h-12 shrink-0 flex-row items-center gap-2 border-b px-3 py-0 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
      <RouterLink
        to="/"
        class="flex min-w-0 items-center gap-2 rounded-md text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:justify-center"
      >
        <TocalLogo variant="isotipo" :size="22" />
        <span class="text-base font-semibold tracking-tight group-data-[collapsible=icon]:sr-only">Tocal</span>
        <span class="sr-only">, ir al panel</span>
      </RouterLink>
      <Button
        v-if="isMobile"
        variant="ghost"
        size="icon"
        class="ml-auto"
        aria-label="Cerrar menú"
        @click="setOpenMobile(false)"
      >
        <X />
      </Button>
    </SidebarHeader>

    <SidebarContent class="gap-0 py-1">
      <nav ref="navEl" aria-label="Navegación principal" class="contents">
      <SidebarGroup v-for="group in groups" :key="group.key" class="py-1">
        <SidebarGroupLabel class="h-7 text-muted-fg">{{ group.label }}</SidebarGroupLabel>
        <SidebarGroupContent class="grid gap-1">
          <ObraSwitcher v-if="group.kind === 'obra'" />
          <SidebarMenu class="gap-0.5">
            <template v-for="item in group.items" :key="item.key">
              <PendingMenu v-if="item.kind === 'pendientes'" />
              <SidebarNavLink v-else :item="item" />
            </template>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
      </nav>
      <div v-if="moreBelow" class="pointer-events-none sticky bottom-0 -mt-3 flex shrink-0 flex-col group-data-[collapsible=icon]:hidden" aria-hidden="true">
        <span class="h-1 bg-sidebar/30" />
        <span class="h-1 bg-sidebar/60" />
        <span class="h-1 bg-sidebar/90" />
      </div>
    </SidebarContent>

    <SidebarFooter class="border-t px-4 py-3 group-data-[collapsible=icon]:hidden">
      <p class="text-xs leading-4 text-muted-fg">
        Constructora Tocal · Linares
        <span class="block font-mono tabular-nums">v{{ version }}</span>
      </p>
    </SidebarFooter>
  </Sidebar>
</template>
