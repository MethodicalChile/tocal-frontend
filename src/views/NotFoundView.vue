<script setup>
// 404: la dirección no existe o el registro no está asignado a la cuenta. Salida al Panel.
import { computed } from 'vue';
import { RouterLink, useRoute, useRouter } from 'vue-router';
import { ArrowLeft, SearchX } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { commandOpen } from '@/components/shell/navigation';

const route = useRoute();
const router = useRouter();
const path = computed(() => (route.query.ruta ? String(route.query.ruta) : route.fullPath));
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col items-start gap-4 py-12" aria-labelledby="nf-title">
    <span class="grid size-10 place-items-center rounded-md bg-surface-2 text-fg-2" aria-hidden="true">
      <SearchX :size="20" />
    </span>
    <p class="font-mono text-sm tabular-nums text-muted-fg">Error 404</p>
    <h1 id="nf-title" class="text-2xl font-semibold tracking-[-0.02em] text-fg">No encontramos esta página</h1>
    <p class="text-sm text-fg-2">
      La dirección <code class="rounded-xs bg-surface-2 px-1 font-mono text-xs">{{ path }}</code> no existe,
      el registro fue eliminado o la obra no está asignada a tu cuenta.
    </p>
    <div class="flex flex-wrap gap-2">
      <Button as-child>
        <RouterLink to="/">
          <ArrowLeft aria-hidden="true" />
          Volver al Panel
        </RouterLink>
      </Button>
      <Button variant="outline" @click="commandOpen = true">Buscar</Button>
      <Button variant="ghost" @click="router.back()">Página anterior</Button>
    </div>
  </section>
</template>
