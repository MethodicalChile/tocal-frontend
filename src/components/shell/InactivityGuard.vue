<script setup>
// Cierre de sesión por inactividad (VITE_INACTIVITY_* o la sesión; por defecto 5 min con aviso a los 10 s).
import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { api } from '../../lib/api';
import { state } from '../../lib/state';
import { useSignOut } from './session';

const signOut = useSignOut();

const envTimeoutSec = Number(
  import.meta.env.VITE_INACTIVITY_TIMEOUT_SECONDS
    || (import.meta.env.VITE_INACTIVITY_TIMEOUT_MINUTES
      ? Number(import.meta.env.VITE_INACTIVITY_TIMEOUT_MINUTES) * 60
      : 0),
);
const envWarningSec = Number(import.meta.env.VITE_INACTIVITY_WARNING_SECONDS || 0);

const totalSeconds = computed(() => {
  if (envTimeoutSec > 0) return envTimeoutSec;
  const fromSession = Number(state.user?.inactivity_timeout_seconds || 0);
  return fromSession > 0 ? fromSession : 300;
});

const warningSeconds = computed(() => {
  if (envWarningSec > 0) return envWarningSec;
  const fromSession = Number(state.user?.inactivity_warning_seconds || 0);
  return fromSession > 0 ? fromSession : 10;
});

const lastActivityAt = ref(Date.now());
const remaining = ref(300);
const warningOpen = ref(false);
let intervalId = null;
let lastUpdateMs = 0;

const progress = computed(() =>
  Math.min(100, Math.max(0, (remaining.value / warningSeconds.value) * 100)),
);

function registerActivity() {
  if (!state.user || warningOpen.value) return;
  const now = Date.now();
  if (now - lastUpdateMs < 400) return;
  lastUpdateMs = now;
  lastActivityAt.value = now;
  remaining.value = totalSeconds.value;
}

async function stayActive() {
  lastActivityAt.value = Date.now();
  remaining.value = totalSeconds.value;
  warningOpen.value = false;
  try {
    await api.get('/session');
  } catch {
    // El keep-alive es best effort.
  }
}

function endNow() {
  warningOpen.value = false;
  signOut();
}

function tick() {
  if (!state.user) {
    warningOpen.value = false;
    return;
  }
  const elapsed = Math.floor((Date.now() - lastActivityAt.value) / 1000);
  remaining.value = Math.max(0, totalSeconds.value - elapsed);
  if (remaining.value <= 0) {
    warningOpen.value = false;
    signOut({ byInactivity: true });
    return;
  }
  if (remaining.value <= warningSeconds.value) warningOpen.value = true;
}

const EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll', 'click'];

onMounted(() => {
  lastActivityAt.value = Date.now();
  remaining.value = totalSeconds.value;
  EVENTS.forEach(evt => window.addEventListener(evt, registerActivity, { passive: true }));
  intervalId = window.setInterval(tick, 1000);
});

onBeforeUnmount(() => {
  EVENTS.forEach(evt => window.removeEventListener(evt, registerActivity));
  if (intervalId) window.clearInterval(intervalId);
  intervalId = null;
});

const preventClose = event => event.preventDefault();
</script>

<template>
  <Dialog :open="warningOpen">
    <DialogContent
      :show-close-button="false"
      class="sm:max-w-sm"
      role="alertdialog"
      @escape-key-down="preventClose"
      @pointer-down-outside="preventClose"
      @interact-outside="preventClose"
    >
      <DialogHeader>
        <DialogTitle>Tu sesión está por cerrarse</DialogTitle>
        <DialogDescription>
          Por seguridad la sesión se cierra tras {{ Math.round(totalSeconds / 60) || 1 }} min sin actividad.
          Quedan <span class="font-medium tabular-nums text-fg">{{ remaining }} s</span>.
        </DialogDescription>
      </DialogHeader>
      <div class="h-1 overflow-hidden rounded-sm bg-muted" aria-hidden="true">
        <div class="h-full bg-bad transition-[width] duration-[220ms] ease-out" :style="{ width: `${progress}%` }" />
      </div>
      <DialogFooter>
        <Button variant="outline" @click="endNow">Cerrar sesión</Button>
        <Button autofocus @click="stayActive">Seguir conectado</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
