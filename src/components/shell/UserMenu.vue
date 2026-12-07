<script setup>
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { LogOut, Shield, UserRound, IdCard } from '@lucide/vue';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '../../lib/api';
import { state, notice } from '../../lib/state';
import { useSignOut } from './session';

const router = useRouter();
const signOut = useSignOut();

const initials = computed(() => {
  const n = (state.user?.name || state.user?.email || 'U').trim();
  const parts = n.split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return n.slice(0, 2).toUpperCase();
});

const roleLabel = computed(() => (state.user?.role || 'usuario').replaceAll('_', ' '));

const myWorkerProfile = computed(() => {
  const empId = state.activeCompanyId;
  if (!empId || !state.user?.fichas_trabajador) return null;
  return state.user.fichas_trabajador[empId] || null;
});

// Edición de la cuenta propia (nombre y clave).
const accountOpen = ref(false);
const form = ref({ name: '', current_password: '', new_password: '' });
const saving = ref(false);
const error = ref('');

function openAccount() {
  form.value = { name: state.user?.name || '', current_password: '', new_password: '' };
  error.value = '';
  accountOpen.value = true;
}

async function saveAccount() {
  if (saving.value) return;
  saving.value = true;
  error.value = '';
  try {
    const res = await api.post('/auth/perfil', { ...form.value, name: String(form.value.name || '').trim() });
    if (res?.user && state.user) state.user.name = res.user.name;
    form.value.current_password = '';
    form.value.new_password = '';
    accountOpen.value = false;
    notice('Tus datos de cuenta se actualizaron.');
  } catch (e) {
    error.value = e.message || 'No fue posible actualizar tu cuenta.';
  } finally {
    saving.value = false;
  }
}

function goWorkerProfile() {
  if (myWorkerProfile.value) {
    router.push({ name: 'trabajador-detalle', params: { trabajadorId: myWorkerProfile.value.id } });
  }
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" size="icon">
        <span class="grid size-7 place-items-center rounded-md bg-muted text-xs font-medium text-fg" aria-hidden="true">{{ initials }}</span>
        <span class="sr-only">Menú de {{ state.user?.name || 'usuario' }}</span>
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-64">
      <DropdownMenuLabel class="grid gap-0.5 font-normal">
        <span class="truncate text-sm font-medium text-fg">{{ state.user?.name || 'Usuario' }}</span>
        <span class="truncate text-xs text-muted-fg">{{ state.user?.email }}</span>
        <span class="text-xs text-muted-fg first-letter:uppercase">{{ roleLabel }} · {{ state.permissions.length }} permisos</span>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem v-if="myWorkerProfile" @select="goWorkerProfile">
          <IdCard />
          Mi ficha de trabajador
        </DropdownMenuItem>
        <DropdownMenuItem @select="openAccount">
          <UserRound />
          Mi cuenta
        </DropdownMenuItem>
        <DropdownMenuItem @select="router.push('/privacidad')">
          <Shield />
          Privacidad y datos personales
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" @select="signOut()">
        <LogOut />
        Cerrar sesión
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>

  <Dialog v-model:open="accountOpen">
    <DialogContent class="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Mi cuenta</DialogTitle>
        <DialogDescription>Para cambiar la clave ingresa la actual. La nueva debe tener al menos 12 caracteres.</DialogDescription>
      </DialogHeader>
      <form id="account-form" class="grid gap-4" @submit.prevent="saveAccount">
        <div class="grid gap-2">
          <Label for="account-name">Nombre</Label>
          <Input id="account-name" v-model="form.name" required maxlength="160" autocomplete="name" />
        </div>
        <div class="grid gap-2">
          <Label for="account-current">Clave actual</Label>
          <Input id="account-current" v-model="form.current_password" type="password" autocomplete="current-password" />
        </div>
        <div class="grid gap-2">
          <Label for="account-new">Clave nueva</Label>
          <Input id="account-new" v-model="form.new_password" type="password" minlength="12" autocomplete="new-password" />
        </div>
        <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>
      </form>
      <DialogFooter>
        <Button variant="outline" type="button" @click="accountOpen = false">Cancelar</Button>
        <Button type="submit" form="account-form" :disabled="saving" :pending="saving">Guardar</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
