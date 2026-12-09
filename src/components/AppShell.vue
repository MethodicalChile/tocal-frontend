<script setup>
// Shell de la intranet: sidebar, topbar, ⌘K y aviso de inactividad. Empresas, obras y permisos viven en lib/state.js.
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useLocalStorage } from '@vueuse/core';
import { SidebarProvider } from '@/components/ui/sidebar';
import { state } from '../lib/state';
import AppSidebar from './shell/AppSidebar.vue';
import AppTopbar from './shell/AppTopbar.vue';
import RouteProgress from './shell/RouteProgress.vue';
import CommandMenu from './shell/CommandMenu.vue';
import InactivityGuard from './shell/InactivityGuard.vue';
import TocalLogo from './brand/TocalLogo.vue';
import PageHeader from './app/PageHeader.vue';
import { obraColor } from '../lib/palette';

const route = useRoute();

// Estado del sidebar persistido (misma clave que la versión anterior).
const sidebarMode = useLocalStorage('tocal.sidebar', 'expanded');
const sidebarOpen = computed({
  get: () => sidebarMode.value !== 'collapsed',
  set: value => { sidebarMode.value = value ? 'expanded' : 'collapsed'; },
});

const obra = computed(() =>
  state.obras.find(item => String(item.id) === String(route.params.obraId)) || null,
);
// En el resumen la obra es el h1; en las demás vistas de obra queda como línea de contexto.
const obraIsTitle = computed(() => route.name === 'obra');
// Punto del color de la obra junto al título.
const obraMeta = computed(() =>
  [obra.value?.servicio, obra.value?.mandante].filter(Boolean).join(' · '),
);
</script>

<template>
  <SidebarProvider v-model:open="sidebarOpen" class="bg-canvas">
      <!-- Contenedor fijo propio: el enlace no queda debajo del sidebar fijo. -->
      <div class="fixed top-2 left-2 z-50">
        <a
          href="#main"
          class="sr-only rounded-md bg-surface px-3 py-1.5 text-sm text-fg focus:not-sr-only focus:block focus:ring-2 focus:ring-ring"
        >Ir al contenido</a>
      </div>

      <AppSidebar />

      <div class="flex min-h-svh min-w-0 flex-1 flex-col">
        <AppTopbar />
        <RouteProgress />

        <main
          id="main"
          tabindex="-1"
          :class="['mx-auto w-full min-w-0 flex-1 px-4 pt-4 pb-10 outline-none md:px-6 md:pt-6 md:pb-12', route.meta.fullBleed ? 'max-w-none' : 'max-w-[1440px]']"
        >
          <!-- Solo al imprimir o exportar a PDF: logo completo pequeño arriba a la izquierda. -->
          <div class="mb-4 hidden print:block">
            <TocalLogo variant="completo" :size="40" label="Constructora Tocal" />
          </div>

          <PageHeader v-if="obra && obraIsTitle" class="mb-6" :title="obra.nombre" :meta="obraMeta">
            <template #leading>
              <span class="size-3 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(obra.id) }" aria-hidden="true" />
            </template>
          </PageHeader>
          <p v-else-if="obra" class="mb-3 flex min-w-0 items-center gap-2 truncate text-sm">
            <span class="size-2 shrink-0 rounded-full" :style="{ backgroundColor: obraColor(obra.id) }" aria-hidden="true" />
            <span class="font-semibold text-fg">{{ obra.nombre }}</span>
            <span v-if="obraMeta" class="text-muted-fg"> · {{ obraMeta }}</span>
          </p>

          <slot />
        </main>
      </div>

      <CommandMenu />
      <InactivityGuard />
    </SidebarProvider>
</template>
