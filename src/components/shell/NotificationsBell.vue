<script setup>
// Campana de la topbar: eventos recientes y vencimientos sin leer.
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Bell } from '@lucide/vue';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import { DOMAINS } from '@/lib/palette';
import { dateTime } from '@/lib/format';
import { useMaquetasDiferidas } from '@/lib/maquetasDiferidas';
import { usePendingAlerts, alertDueLabel } from './session';

const router = useRouter();
const open = ref(false);
const { unreadCount, recent } = usePendingAlerts();
// Eventos de los flujos (maquetas): se cargan después del primer pintado.
const maq = useMaquetasDiferidas();
const eventosNoLeidos = computed(() => maq.value?.flujos.eventosNoLeidos.value || 0);
const marcarEventosLeidos = () => maq.value?.flujos.marcarEventosLeidos();

const items = computed(() => {
  const docs = recent.value.slice(0, 3).map(a => ({
    id: `al-${a.id}`,
    titulo: a.titulo,
    detalle: `${a.obra_nombre || 'General'} · ${alertDueLabel(a)}`,
    fecha: a.creada_en,
    to: a.trabajador_id ? `/administracion/trabajadores/${a.trabajador_id}` : '/administracion/ajustes?tab=alertas',
    dominio: 'personas',
    leido: false,
  }));
  return [...(maq.value?.flujos.flujos.eventos.slice(0, 8) || []), ...docs].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
});
const total = computed(() => eventosNoLeidos.value + unreadCount.value);

function go(item) {
  item.leido = true;
  open.value = false;
  if (item.to) router.push(item.to);
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        class="relative text-fg-2"
        :aria-label="total ? `Notificaciones, ${total} sin leer` : 'Notificaciones'"
        data-testid="notificaciones"
      >
        <Bell />
        <span v-if="total" class="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" aria-hidden="true" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" class="w-[min(22rem,calc(100vw-1rem))] p-0">
      <div class="flex items-center justify-between gap-2 border-b px-3 py-2">
        <p class="text-sm font-medium text-fg">Notificaciones</p>
        <Button v-if="eventosNoLeidos" variant="ghost" size="xs" @click="marcarEventosLeidos">Marcar todo como leído</Button>
      </div>
      <ul v-if="items.length" class="max-h-80 overflow-y-auto" aria-label="Eventos recientes">
        <li v-for="item in items" :key="item.id" class="border-b last:border-b-0">
          <button
            type="button"
            class="grid w-full grid-cols-[8px_minmax(0,1fr)] gap-x-2.5 px-3 py-2 text-left outline-none hover:bg-surface-2 focus-visible:bg-surface-2"
            :class="DOMAINS[item.dominio]?.className"
            @click="go(item)"
          >
            <span class="mt-1.5 size-2 rounded-full" :class="item.leido ? 'bg-border-strong' : 'bg-dom'" aria-hidden="true" />
            <span class="flex min-w-0 flex-col gap-0.5">
              <span class="text-sm leading-snug" :class="item.leido ? 'text-fg-2' : 'font-medium text-fg'">{{ item.titulo }}</span>
              <span class="truncate text-xs text-muted-fg">{{ item.detalle }}<template v-if="item.fecha"> · {{ dateTime(item.fecha) }}</template></span>
            </span>
          </button>
        </li>
      </ul>
      <p v-else class="px-3 py-4 text-sm text-muted-fg">Sin eventos recientes.</p>
      <div class="border-t p-2">
        <Button variant="ghost" size="sm" class="w-full" @click="open = false; router.push('/pendientes')">Ir a Mis pendientes</Button>
      </div>
    </PopoverContent>
  </Popover>
</template>
