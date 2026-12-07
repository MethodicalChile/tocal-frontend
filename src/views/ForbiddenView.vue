<script setup>
// Sin permiso: qué se intentó abrir, qué rol tiene la cuenta y a quién pedir acceso.
import { computed } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, Lock } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { state } from '@/lib/state';

const route = useRoute();
const desde = computed(() => String(route.query.desde || ''));
const permiso = computed(() => String(route.query.permiso || ''));
const rol = computed(() => state.user?.role || 'sin rol');
</script>

<template>
  <section class="mx-auto flex max-w-xl flex-col items-start gap-4 py-12" aria-labelledby="np-title">
    <span class="grid size-10 place-items-center text-muted-fg" aria-hidden="true">
      <Lock :size="20" />
    </span>
    <p class="font-mono text-sm tabular-nums text-muted-fg">Error 403</p>
    <h1 id="np-title" class="text-2xl font-semibold tracking-[-0.02em] text-fg">No tienes acceso a esta sección</h1>
    <p class="text-sm text-fg-2">
      <template v-if="desde">Intentaste abrir <code class="rounded-xs bg-surface-2 px-1 font-mono text-xs">{{ desde }}</code>. </template>
      Tu rol es <span class="font-medium text-fg">{{ rol }}</span><template v-if="permiso"> y la sección pide el permiso <code class="rounded-xs bg-surface-2 px-1 font-mono text-xs">{{ permiso }}</code></template>.
      Si lo necesitas, pídelo a quien administra los accesos de la empresa.
    </p>
    <Button as-child>
      <RouterLink to="/">
        <ArrowLeft aria-hidden="true" />
        Volver al Panel
      </RouterLink>
    </Button>
  </section>
</template>
