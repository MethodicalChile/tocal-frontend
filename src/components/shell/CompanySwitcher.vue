<script setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import { Building, ChevronsUpDown } from '@lucide/vue';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Button } from '@/components/ui/button';
import { state, notice, selectCompany } from '../../lib/state';

const router = useRouter();

const activeName = computed(() =>
  state.companies.find(c => c.id === state.activeCompanyId)?.nombre || 'Sin empresa',
);
const disabled = computed(() => state.companyLoading || !state.companies.length);

function changeCompany(empresaId) {
  if (!empresaId || empresaId === state.activeCompanyId) return;
  if (!state.companies.some(c => c.id === empresaId)) {
    notice('La empresa seleccionada no está disponible.');
    return;
  }
  selectCompany(empresaId);
  // Evita conservar rutas de obras de la empresa anterior.
  router.push('/');
}
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child :disabled="disabled">
      <Button
        variant="ghost"
        class="max-w-56 gap-2 px-2 text-fg-2"
        :aria-label="`Empresa activa: ${activeName}. Cambiar empresa`"
      >
        <Building class="text-muted-fg" />
        <span class="hidden truncate lg:inline">{{ activeName }}</span>
        <ChevronsUpDown class="hidden text-muted-fg lg:block" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-64">
      <DropdownMenuLabel class="text-xs font-medium text-muted-fg">Empresa activa</DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuRadioGroup :model-value="state.activeCompanyId" @update:model-value="changeCompany">
        <DropdownMenuRadioItem v-for="company in state.companies" :key="company.id" :value="company.id">
          <span class="truncate">{{ company.nombre }}</span>
        </DropdownMenuRadioItem>
      </DropdownMenuRadioGroup>
      <p v-if="!state.companies.length" class="px-2 py-1.5 text-sm text-muted-fg">Sin empresas asignadas.</p>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
