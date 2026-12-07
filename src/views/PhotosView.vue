<script setup>
// Fotografías por semana de obra, con lightbox y subida.
// Endpoints: GET /fotos, POST /fotos/subir, GET/PUT/DELETE /registros/fotos/:id.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { vEntrada } from '@/lib/motionCore';
import ErrorState from '@/components/app/ErrorState.vue';
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { toast } from 'vue-sonner';
import { Camera, Pin } from '@lucide/vue';
import { api } from '../lib/api';
import { daysFrom } from '../lib/format';
import { state } from '../lib/state';
import PhotoThumb from '@/components/app/PhotoThumb.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import EditorForm from '../components/EditorForm.vue';
import PhotoLightbox from './photos/PhotoLightbox.vue';
import PhotoDropzone from './photos/PhotoDropzone.vue';

const route = useRoute();
const router = useRouter();
const data = ref(null);
// Partidas del avance para etiquetar las fotos por partida.
const partidas = ref([]);
const error = ref('');
const saving = ref(false);
const filter = ref('');
const lightboxIndex = ref(-1);
const selected = ref(null);
const editOpen = ref(false);
const confirmDelete = ref(false);
watch(editOpen, () => { confirmDelete.value = false; });
const flagTarget = ref(null);
const flagNote = ref('');
const flagError = ref('');

const base = computed(() => `/obras/${route.params.obraId}`);
const editable = computed(() => Boolean(data.value?.editable));
const choices = computed(() => data.value?.choices || []);
const photos = computed(() => data.value?.photos || []);
const flagged = computed(() => new Set((data.value?.alertas_lunes || []).filter(a => !a.resuelta && a.foto_id).map(a => String(a.foto_id))));

// Semana de obra: termina en su fecha de corte y abarca los 7 días previos. Fuera de las semanas conocidas, se calcula desde el inicio del contrato.
const obra = computed(() => state.obras.find(o => String(o.id) === String(route.params.obraId)) || null);
const inicio = computed(() => obra.value?.inicio_contrato || null);
const weeks = ref([]);
const iso = d => String(d || '').slice(0, 10);
function obraWeek(fecha) {
  if (!fecha) return null;
  const f = iso(fecha);
  const sorted = [...weeks.value].filter(w => w.fecha_fin && w.numero != null).sort((a, b) => iso(a.fecha_fin).localeCompare(iso(b.fecha_fin)));
  for (const w of sorted) {
    const fin = iso(w.fecha_fin);
    if (f <= fin && -daysFrom(f, new Date(`${fin}T12:00:00`)) < 7) return Number(w.numero);
  }
  if (!inicio.value) return null;
  const dias = -daysFrom(inicio.value, new Date(`${f}T12:00:00`));
  return dias >= 0 ? Math.floor(dias / 7) + 1 : null;
}
const currentWeek = computed(() => obraWeek(new Date().toISOString().slice(0, 10)));

// Grupos por semana de obra, de la más reciente a la más antigua.
const groups = computed(() => {
  const map = new Map();
  photos.value.forEach((photo, index) => {
    const w = obraWeek(photo.fecha);
    const key = w ?? -1;
    if (!map.has(key)) map.set(key, { key, label: w ? `Semana ${w}` : 'Sin semana', items: [] });
    map.get(key).items.push({ photo, index });
  });
  // La semana en curso aparece aunque no tenga fotos, con su estado vacío.
  if (!filter.value && currentWeek.value && !map.has(currentWeek.value) && photos.value.length) {
    map.set(currentWeek.value, { key: currentWeek.value, label: `Semana ${currentWeek.value}`, items: [] });
  }
  return [...map.values()].sort((a, b) => b.key - a.key);
});

// Conteo por semana; la semana en curso sin fotos va en ámbar.
const perWeek = computed(() => {
  const list = groups.value.filter(g => g.key > 0).slice(0, 12).reverse();
  return {
    labels: list.map(g => `S${g.key}`),
    unit: 'fotos',
    series: [{ name: 'Fotos', values: list.map(g => g.items.length), colors: list.map(g => (g.items.length ? null : 'var(--warn)')) }],
    count: list.length,
  };
});

const perWeekMax = computed(() => Math.max(1, ...perWeek.value.series[0].values));

async function load() {
  error.value = '';
  try {
    const [fotos, informes] = await Promise.all([
      api.get(`${base.value}/fotos${filter.value ? `?etiqueta=${filter.value}` : ''}`),
      api.get(`${base.value}/informes`).catch(() => null),
    ]);
    data.value = fotos;
    weeks.value = informes?.weeks || [];
  } catch (e) {
    error.value = e.message || 'No fue posible cargar las fotografías.';
  }
}

watch(() => [route.params.obraId, filter.value], load, { immediate: true });

async function loadPartidas() {
  const av = await api.get(`${base.value}/avance`).catch(() => null);
  partidas.value = (av?.activities || []).filter(a => !a.group && a.obj).map(a => [a.obj.item, a.obj.descripcion].filter(Boolean).join(' '));
}
watch(() => route.params.obraId, loadPartidas, { immediate: true });

// ⌘K "Subir fotografías": lleva a la zona de subida y abre el selector de archivos.
watch(data, d => {
  if (!d || !route.query.subir) return;
  router.replace({ query: {} });
  requestAnimationFrame(() => {
    document.getElementById('subir-title')?.scrollIntoView({ block: 'center' });
    document.getElementById('fotos-sector')?.focus();
  });
});

async function upload({ meta, files, done }) {
  saving.value = true;
  try {
    const form = new FormData();
    Object.entries(meta).forEach(([k, v]) => form.append(k, v || ''));
    for (const file of files) form.append('fotos', file);
    const res = await api.post(`${base.value}/fotos/subir`, form);
    toast.success(`${res?.created ?? files.length} fotografías subidas`);
    done();
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible subir las fotografías.');
  } finally {
    saving.value = false;
  }
}

async function edit(photo) {
  try {
    selected.value = await api.get(`${base.value}/registros/fotos/${photo.id}`);
    lightboxIndex.value = -1;
    editOpen.value = true;
  } catch (e) {
    toast.error(e.message || 'No fue posible abrir la fotografía.');
  }
}

async function save(values) {
  saving.value = true;
  try {
    await api.put(`${base.value}/registros/fotos/${selected.value.record.id}`, values);
    editOpen.value = false;
    toast.success('Fotografía actualizada');
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible guardar la fotografía.');
    if (e.details?.form) selected.value = { ...selected.value, schema: e.details.form };
  } finally {
    saving.value = false;
  }
}

async function remove() {
  saving.value = true;
  try {
    await api.del(`${base.value}/registros/fotos/${selected.value.record.id}`);
    editOpen.value = false;
    toast.success('Fotografía eliminada');
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible eliminar la fotografía.');
  } finally {
    saving.value = false;
  }
}

function askFlag(photo) {
  flagTarget.value = photo;
  flagNote.value = photo.caption ? `Revisar en terreno: ${photo.caption}` : '';
  flagError.value = '';
}

async function confirmFlag() {
  if (!flagNote.value.trim()) {
    flagError.value = 'Escribe qué hay que revisar.';
    return;
  }
  const photo = flagTarget.value;
  saving.value = true;
  try {
    await api.post(`/obras/${route.params.obraId}/resumen`, {
      action: 'marcar_alerta_foto',
      foto_id: photo.id,
      sector: photo.sector || photo.etiqueta || 'Terreno',
      observacion: flagNote.value.trim(),
      storage_path: photo.storage_path || '',
    });
    flagTarget.value = null;
    toast.success('Foto marcada para la reunión del lunes');
    await load();
  } catch (e) {
    toast.error(e.message || 'No fue posible marcar la fotografía.');
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="flex flex-col gap-8">
    <PageHeader title="Fotografías" domain="avance" :icon="Camera" :meta="data ? `${photos.length} fotos${filter ? ' con esta etiqueta' : ''}` : ''">
      <template v-if="choices.length" #tabs>
        <nav aria-label="Filtrar por etiqueta" class="flex flex-wrap gap-4">
          <button
            v-for="[value, label] in [['', 'Todas'], ...choices]"
            :key="value || 'todas'"
            type="button"
            :aria-pressed="filter === value"
            class="-mb-px border-b-2 px-0.5 pb-2 text-sm transition-colors duration-100"
            :class="filter === value ? 'border-primary font-medium text-fg' : 'border-transparent text-muted-fg hover:text-fg'"
            @click="filter = value"
          >
            {{ label }}
          </button>
        </nav>
      </template>
    </PageHeader>

    <ErrorState v-if="error && data" :message="error" @retry="load" />
    <TocalLoader v-else-if="!data" variante="pantalla" texto="Cargando fotografías" texto-error="No se pudieron cargar las fotografías" :error="error" volver @reintentar="load" />

    <div v-if="data" v-entrada class="contents">
        <!-- Tira compacta de 60 px junto al título: una columna por semana (ámbar si quedó sin fotos). -->
        <figure v-if="perWeek.count > 1" class="dom-avance flex flex-wrap items-end justify-between gap-x-6 gap-y-3 rounded-lg border border-border bg-card px-4 py-3">
          <figcaption class="flex min-w-0 flex-col gap-0.5">
            <span class="flex items-center gap-2">
              <span class="text-sm font-semibold text-fg">Fotos por semana</span>
            </span>
            <span class="text-xs text-muted-fg">{{ filter ? 'Solo las fotos con la etiqueta elegida.' : 'El informe semanal necesita fotos de cada semana de obra.' }}</span>
          </figcaption>
          <div class="flex h-[60px] items-end gap-2" role="img" :aria-label="`Fotografías por semana de obra: ${perWeek.labels.map((l, i) => `${l}, ${perWeek.series[0].values[i]}`).join('; ')}`">
            <div v-for="(l, i) in perWeek.labels" :key="l" class="flex h-full w-8 flex-col items-center justify-end gap-0.5">
              <span class="text-xs leading-none tabular-nums text-fg">{{ perWeek.series[0].values[i] }}</span>
              <span
                class="w-full rounded-t-xs"
                :class="perWeek.series[0].values[i] ? 'bg-dom' : 'bg-[var(--warn)]'"
                :style="{ height: `${Math.max(2, (perWeek.series[0].values[i] / perWeekMax) * 30)}px` }"
              />
              <span class="text-xs leading-none tabular-nums text-muted-fg">{{ l }}</span>
            </div>
          </div>
        </figure>
        <div v-if="groups.length" class="flex flex-col gap-6">
          <section v-for="g in groups" :key="g.key" :aria-label="`${g.label} · ${g.items.length} fotos`" class="flex flex-col gap-2">
            <h2 class="text-sm font-semibold text-fg">
              {{ g.label }} <span class="font-normal text-muted-fg">· {{ g.items.length ? `${g.items.length} ${g.items.length === 1 ? 'foto' : 'fotos'}` : 'sin fotos esta semana' }}</span>
            </h2>
            <p v-if="!g.items.length" class="rounded-md border border-dashed border-border px-3 py-4 text-sm text-muted-fg">Sin fotos esta semana.</p>
            <ul v-else class="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-2 sm:grid-cols-[repeat(auto-fill,minmax(160px,1fr))]">
              <li v-for="{ photo, index } in g.items" :key="photo.id">
                <button
                  type="button"
                  class="group relative block aspect-[4/3] w-full overflow-hidden rounded-sm bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  data-testid="photo-thumb"
                  @click="lightboxIndex = index"
                >
                  <!-- El nombre del botón sale del alt de la miniatura (también si el archivo falta). -->
                  <PhotoThumb
                    :src="api.file(photo.storage_path)"
                    :alt="`Abrir: ${photo.caption || photo.sector || 'fotografía'}`"
                    class="size-full rounded-sm transition-opacity duration-100 group-hover:opacity-90"
                  />
                  <span
                    v-if="flagged.has(String(photo.id))"
                    class="absolute top-1 right-1 inline-flex size-5 items-center justify-center rounded-xs bg-surface text-warn"
                    title="Marcada para revisión"
                  >
                    <Pin :size="12" aria-hidden="true" />
                    <span class="sr-only">Marcada para revisión</span>
                  </span>
                </button>
                <p class="mt-1 truncate text-xs text-muted-fg" :title="photo.caption || ''">{{ photo.caption || photo.sector || 'Sin descripción' }}</p>
              </li>
            </ul>
          </section>
        </div>
        <EmptyState
          v-else
          brand
          title="Sin fotografías"
          :description="filter ? 'No hay fotos con esta etiqueta.' : 'Sube las primeras fotos de la obra.'"
          class="rounded-lg border border-border bg-card"
        />

        <PhotoDropzone v-if="editable" :choices="choices" :partidas="partidas" :saving="saving" @upload="upload" />
    </div>

    <PhotoLightbox
      v-model:index="lightboxIndex"
      :photos="photos"
      :flagged="flagged"
      :editable="editable"
      @edit="edit"
      @flag="askFlag"
    />

    <Dialog :open="Boolean(flagTarget)" @update:open="v => { if (!v) flagTarget = null; }">
      <DialogContent class="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Marcar para revisión en terreno</DialogTitle>
          <DialogDescription>Queda en la lista de la reunión del lunes y en el resumen de la obra.</DialogDescription>
        </DialogHeader>
        <form id="flag-form" class="grid gap-1.5" novalidate @submit.prevent="confirmFlag">
          <Label for="flag-note">Qué hay que revisar</Label>
          <Textarea id="flag-note" v-model="flagNote" rows="3" :aria-invalid="Boolean(flagError) || undefined" />
          <p v-if="flagError" class="text-xs text-bad">{{ flagError }}</p>
        </form>
        <DialogFooter>
          <Button variant="ghost" @click="flagTarget = null">Cancelar</Button>
          <Button type="submit" form="flag-form" :disabled="saving">Marcar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Sheet v-model:open="editOpen">
      <SheetContent class="w-full gap-0 sm:max-w-[480px]">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Editar fotografía</SheetTitle>
          <SheetDescription>{{ selected?.record?.caption || 'Datos de la fotografía' }}</SheetDescription>
        </SheetHeader>
        <div class="flex-1 overflow-y-auto p-4">
          <PhotoThumb
            v-if="selected?.record?.storage_path"
            :src="api.file(selected.record.storage_path)"
            class="mb-4 aspect-video w-full rounded-sm"
          />
          <EditorForm
            v-if="selected"
            form-id="foto-form"
            :schema="selected.schema"
            :disabled="!selected.editable"
            :saving="saving"
            :columns="1"
            hide-actions
            @submit="save"
          />
        </div>
        <SheetFooter v-if="selected?.editable" class="flex-row justify-between border-t border-border">
          <Button
            variant="ghost"
            class="text-bad hover:text-bad"
            :disabled="saving"
            @click="confirmDelete ? remove() : (confirmDelete = true)"
          >
            {{ confirmDelete ? 'Confirmar eliminación' : 'Eliminar' }}
          </Button>
          <Button type="submit" form="foto-form" :disabled="saving" :pending="saving">Guardar</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  </div>
</template>
