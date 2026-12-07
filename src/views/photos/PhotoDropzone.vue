<script setup>
// Subir fotografías con etiqueta, sector y fecha. POST /fotos/subir.
import { onBeforeUnmount, ref } from 'vue';
import { ImagePlus, X } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const props = defineProps({
  choices: { type: Array, default: () => [] },
  saving: { type: Boolean, default: false },
  // Partidas del avance de la obra ("1.2 Excavación") para etiquetar la foto por partida.
  partidas: { type: Array, default: () => [] },
});
const emit = defineEmits(['upload']);

const files = ref([]);
const previews = ref([]);
const dragging = ref(false);
const meta = ref({ etiqueta: props.choices[0]?.[0] || 'avance', sector: '', fecha: '' });
const inputEl = ref(null);
const error = ref('');

function clearPreviews() {
  previews.value.forEach(u => URL.revokeObjectURL(u));
  previews.value = [];
}

function setFiles(list) {
  const images = Array.from(list || []).filter(f => f.type.startsWith('image/'));
  error.value = list?.length && !images.length ? 'Solo se aceptan imágenes.' : '';
  clearPreviews();
  files.value = images;
  previews.value = images.slice(0, 12).map(f => URL.createObjectURL(f));
}

function onDrop(e) {
  dragging.value = false;
  setFiles(e.dataTransfer?.files);
}

function reset() {
  setFiles([]);
  if (inputEl.value) inputEl.value.value = '';
}

function submit() {
  if (!files.value.length) {
    error.value = 'Elige al menos una fotografía.';
    return;
  }
  emit('upload', { meta: { ...meta.value }, files: files.value, done: reset });
}

onBeforeUnmount(clearPreviews);
</script>

<template>
  <section aria-labelledby="subir-title" class="flex flex-col gap-3">
    <h2 id="subir-title" class="text-base font-semibold text-fg">Subir fotografías</h2>
    <label
      for="fotos-input"
      class="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-center transition-colors duration-100"
      :class="dragging ? 'border-primary bg-surface-2' : 'border-border-strong bg-card hover:bg-surface-2'"
      @dragover.prevent="dragging = true"
      @dragleave.prevent="dragging = false"
      @drop.prevent="onDrop"
    >
      <ImagePlus :size="20" class="text-muted-fg" aria-hidden="true" />
      <span class="text-sm text-fg">Arrastra las fotos aquí o <span class="font-medium text-naranjo-ink underline underline-offset-4">elige archivos</span></span>
      <span class="text-xs text-muted-fg">JPG o PNG, varias a la vez</span>
      <input id="fotos-input" ref="inputEl" type="file" accept="image/*" multiple class="sr-only" @change="setFiles($event.target.files)" />
    </label>

    <ul v-if="previews.length" class="grid grid-cols-4 gap-2 sm:grid-cols-8" aria-label="Fotos seleccionadas">
      <li v-for="(url, i) in previews" :key="url" class="aspect-square overflow-hidden rounded-sm bg-muted">
        <img :src="url" :alt="`Seleccionada ${i + 1}`" class="size-full object-cover" />
      </li>
    </ul>

    <form class="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)_10rem_auto] sm:items-end" novalidate @submit.prevent="submit">
      <div class="grid gap-1.5">
        <Label for="fotos-etiqueta">Etiqueta</Label>
        <select
          id="fotos-etiqueta"
          v-model="meta.etiqueta"
          class="h-8 min-w-24 rounded-none border-0 border-b border-input bg-field py-1.5 pl-2 pr-8 text-sm leading-[1.25] text-fg outline-none focus-visible:ring-2 focus-visible:ring-ring dark:bg-input/30"
        >
          <option v-for="[value, label] in choices" :key="value" :value="value">{{ label }}</option>
        </select>
      </div>
      <div class="grid gap-1.5">
        <Label for="fotos-sector">Partida o sector</Label>
        <Input id="fotos-sector" v-model="meta.sector" list="fotos-partidas" placeholder="Elige una partida o escribe el sector" />
        <datalist id="fotos-partidas">
          <option v-for="p in partidas" :key="p" :value="p" />
        </datalist>
      </div>
      <div class="grid gap-1.5">
        <Label for="fotos-fecha">Fecha</Label>
        <Input id="fotos-fecha" v-model="meta.fecha" type="date" />
      </div>
      <div class="flex gap-2">
        <Button v-if="files.length" type="button" variant="ghost" size="icon" aria-label="Quitar selección" @click="reset">
          <X aria-hidden="true" />
        </Button>
        <Button type="submit" :pending="saving">
          {{ files.length ? `Subir ${files.length}` : 'Subir' }}
        </Button>
      </div>
    </form>
    <p v-if="error" role="alert" class="text-sm text-bad">{{ error }}</p>
  </section>
</template>
