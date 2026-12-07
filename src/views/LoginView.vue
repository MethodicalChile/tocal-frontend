<script setup>
import { computed, ref } from 'vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { api, token } from '../lib/api';
import { refreshSession } from '../lib/state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import TocalLogo from '@/components/brand/TocalLogo.vue';

const route = useRoute();
const router = useRouter();
const email = ref('');
const password = ref('');
const busy = ref(false);
const error = ref('');
const closedByInactivity = computed(() => route.query.reason === 'inactivity');

// Solo se vuelve a rutas internas de la app (evita redirecciones abiertas).
function safeRedirect(value) {
  const target = Array.isArray(value) ? value[0] : value;
  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/login')) return '/';
  return target;
}

async function submit() {
  busy.value = true;
  error.value = '';
  try {
    await token();
    await api.post('/auth/login', { email: email.value, password: password.value });
    await refreshSession();
    router.replace(safeRedirect(route.query.redirect));
  } catch (e) {
    error.value = e.message || 'No fue posible ingresar.';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="grid min-h-svh bg-canvas lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
    <!-- Foto de obra (public/hero-projects). Solo en desktop; lazy para no bajarla en móvil. -->
    <figure class="relative hidden overflow-hidden border-r bg-muted lg:block">
      <img
        src="/hero-projects/copec-chillan.jpg"
        alt="Vista aérea de la estación de servicio Copec Chillán"
        loading="lazy"
        decoding="async"
        class="absolute inset-0 size-full object-cover"
      />
      <figcaption class="absolute bottom-4 left-4 rounded-sm bg-surface px-2 py-1 text-xs text-fg-2">
        EDS Copec Chillán
      </figcaption>
    </figure>

    <div class="grid place-items-center px-4 py-12">
      <main class="w-full max-w-[360px]">
        <div class="mb-10 flex justify-center">
          <TocalLogo variant="completo" :size="96" label="Constructora Tocal" draw />
        </div>

        <h1 class="login-title text-xl font-semibold tracking-[-0.01em] text-fg">Ingresar</h1>
        <p class="login-reveal mt-1 text-sm text-muted-fg">Usa tu cuenta de la intranet de obra.</p>

        <p
          v-if="closedByInactivity && !error"
          role="status"
          class="mt-6 notice notice-warn"
        >
          Tu sesión se cerró por inactividad. Ingresa de nuevo para continuar.
        </p>

        <p v-if="error" role="alert" class="mt-6 notice notice-bad">
          {{ error }}
        </p>

        <form class="login-reveal login-reveal--form mt-6 grid gap-4" @submit.prevent="submit">
          <div class="grid gap-2">
            <Label for="email">Usuario</Label>
            <Input
              id="email"
              v-model="email"
              type="email"
              autocomplete="username"
              placeholder="nombre@empresa.cl"
              required
              autofocus
              class="bg-surface placeholder:text-muted-fg/60"
            />
          </div>
          <div class="grid gap-2">
            <Label for="password">Clave</Label>
            <Input
              id="password"
              v-model="password"
              type="password"
              autocomplete="current-password"
              required
              class="bg-surface"
              aria-describedby="password-help"
            />
            <p id="password-help" class="text-xs text-muted-fg">
              ¿Olvidaste tu clave? Pide una nueva a quien administra los accesos de tu empresa en la intranet.
            </p>
          </div>
          <Button type="submit" class="mt-2 w-full" :disabled="busy">
            {{ busy ? 'Ingresando…' : 'Ingresar' }}
          </Button>
        </form>

        <p class="login-reveal login-reveal--legal mt-8 border-t pt-4 text-xs leading-5 text-muted-fg">
          Constructora Tocal trata tus datos personales para fines laborales y de prevención de riesgos.
          <RouterLink to="/privacidad" class="text-fg-2 underline underline-offset-2 hover:text-fg">Privacidad y tus derechos</RouterLink>
        </p>
      </main>
    </div>
  </div>
</template>

<style scoped>
/* Entrada del login: el logo se dibuja, el título se enfoca y luego entra el formulario. */
@keyframes login-title-in {
  from { opacity: 0; filter: blur(6px); transform: translateY(4px); }
  to { opacity: 1; filter: blur(0); transform: none; }
}
@keyframes login-reveal-in {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: no-preference) {
  .login-title {
    animation: login-title-in 500ms cubic-bezier(0.16, 1, 0.3, 1) 700ms backwards;
  }
  .login-reveal {
    animation: login-reveal-in 220ms cubic-bezier(0.16, 1, 0.3, 1) 820ms backwards;
  }
  .login-reveal--form {
    animation-delay: 880ms;
  }
  .login-reveal--legal {
    animation-delay: 960ms;
  }
}
</style>
