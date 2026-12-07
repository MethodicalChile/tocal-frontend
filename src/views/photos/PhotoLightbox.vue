<script setup>
// Lightbox: flechas, Esc para cerrar y pie con fecha, sector y autor.
import { computed } from 'vue';
import { ChevronLeft, ChevronRight, Pencil, Pin } from '@lucide/vue';
import { api } from '@/lib/api';
import { fecha } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import StatusPill from '@/components/app/StatusPill.vue';

const props = defineProps({
  photos: { type: Array, default: () => [] },
  flagged: { type: Object, default: () => new Set() },
  editable: { type: Boolean, default: false },
});
const index = defineModel('index', { type: Number, default: -1 });
const emit = defineEmits(['edit', 'flag']);

const open = computed({
  get: () => index.value >= 0 && index.value < props.photos.length,
  set: v => { if (!v) index.value = -1; },
});
const photo = computed(() => (open.value ? props.photos[index.value] : null));
const author = computed(() => photo.value?.autor || photo.value?.subida_por || photo.value?.usuario_nombre || '');

function step(delta) {
  const n = props.photos.length;
  if (!n) return;
  index.value = (index.value + delta + n) % n;
}

function onKeydown(e) {
  if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
}
import PhotoThumb from '@/components/app/PhotoThumb.vue';
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent
      class="grid max-h-[calc(100svh-2rem)] w-full gap-0 overflow-hidden p-0 sm:max-w-5xl"
      data-testid="lightbox"
      @keydown="onKeydown"
    >
      <template v-if="photo">
        <div class="relative flex min-h-0 items-center justify-center bg-fg">
          <PhotoThumb
            :key="photo.id"
            :src="api.file(photo.storage_path)"
            :alt="photo.caption || 'Fotografía de obra'"
            loading="eager"
            class="aspect-video max-h-[70svh] w-full object-contain"
          />
          <Button
            v-if="photos.length > 1"
            variant="outline"
            size="icon"
            class="absolute top-1/2 left-3 -translate-y-1/2 bg-surface"
            aria-label="Foto anterior"
            @click="step(-1)"
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <Button
            v-if="photos.length > 1"
            variant="outline"
            size="icon"
            class="absolute top-1/2 right-3 -translate-y-1/2 bg-surface"
            aria-label="Foto siguiente"
            @click="step(1)"
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        <footer class="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border px-4 py-3 pr-12">
          <div class="flex min-w-0 flex-1 flex-col gap-0.5">
            <DialogTitle class="truncate text-sm font-medium">{{ photo.caption || photo.sector || 'Fotografía' }}</DialogTitle>
            <DialogDescription class="text-xs">
              <span class="font-mono tabular-nums">{{ fecha(photo.fecha) }}</span>
              <template v-if="photo.sector"> · {{ photo.sector }}</template>
              <template v-if="author"> · {{ author }}</template>
              <span class="ml-2 font-mono tabular-nums">{{ index + 1 }} / {{ photos.length }}</span>
            </DialogDescription>
          </div>
          <StatusPill v-if="flagged.has(String(photo.id))" tone="warn" label="Marcada para el lunes" />
          <Button v-if="editable && !flagged.has(String(photo.id))" variant="ghost" size="sm" @click="emit('flag', photo)">
            <Pin aria-hidden="true" />
            Marcar para revisión
          </Button>
          <Button v-if="editable" variant="outline" size="sm" @click="emit('edit', photo)">
            <Pencil aria-hidden="true" />
            Editar
          </Button>
        </footer>
      </template>
    </DialogContent>
  </Dialog>
</template>
