<script setup>
import { renderInPdfViewer } from '@/lib/pdfViewer';
import { ref, computed, watch, onBeforeUnmount } from 'vue';
import { useRoute } from 'vue-router';
import { ChevronLeft, ChevronRight } from 'lucide-vue-next';
import { api } from '../lib/api';
import { notice } from '../lib/state';
import { date } from '../lib/format';
import StatTile from '../components/StatTile.vue';
import EditorForm from '../components/EditorForm.vue';
import PageCard from '../components/PageCard.vue';

const route = useRoute();
const data = ref(null);
const error = ref('');
const saving = ref(false);
const upload = ref({ etiqueta: 'avance', sector: '', fecha: '' });
const files = ref([]);
const previews = ref([]);
const selected = ref(null);
const lightboxIndex = ref(-1);
const filter = ref('');
const frontFilter = ref('todos');
const flaggingPhotoId = ref(null);

const FRENTES_CONSTRUCTIVOS_TOCAL = [
  { key: 'todos', label: 'Todos los Frentes', match: () => true },
  {
    key: 'general',
    label: '1. Vista General de Obra',
    sectorPreset: '1. Vista General de Obra',
    match: p => /general|panor|vista/i.test(`${p.sector || ''} ${p.caption || ''}`),
  },
  {
    key: 'estanques_piping',
    label: '2. Estanques y Piping Subterráneo',
    sectorPreset: '2. Estanques y Piping Subterráneo',
    match: p => /estanque|piping|surtidor|combustible|tierra|fosa/i.test(`${p.sector || ''} ${p.caption || ''}`),
  },
  {
    key: 'estructura_canopy',
    label: '3. Estructura Metálica y Marquesina/Canopy',
    sectorPreset: '3. Estructura Metálica y Marquesina/Canopy',
    match: p => /estructura|marquesina|canopy|metalic|cubierta|pilar/i.test(`${p.sector || ''} ${p.caption || ''}`),
  },
  {
    key: 'edificio_tienda',
    label: '4. Edificio Tienda y Fundaciones',
    sectorPreset: '4. Edificio de Tienda y Fundaciones',
    match: p => /edificio|tienda|fundacion|radier|losa|muro|tabique|baño/i.test(`${p.sector || ''} ${p.caption || ''}`),
  },
  {
    key: 'accesos_all',
    label: '5. Accesos Viales y Cámaras ALL',
    sectorPreset: '5. Accesos Viales, Pavimentos y Aguas Lluvias',
    match: p => /acceso|vial|pavimento|camara|lluvia|all|calzada|vereda/i.test(`${p.sector || ''} ${p.caption || ''}`),
  },
  {
    key: 'faenas_pdr',
    label: '6. Instalación de Faenas y Seguridad',
    sectorPreset: '6. Instalación de Faenas y Seguridad PDR',
    match: p => p.etiqueta === 'pdr' || /faena|seguridad|bodega|cierre|señaletica|epp/i.test(`${p.sector || ''} ${p.caption || ''}`),
  },
  {
    key: 'problemas_talud',
    label: '7. Posibles Problemas / Taludes',
    sectorPreset: '7. Posibles Problemas / Taludes y Hallazgos',
    match: p => p.etiqueta === 'problema' || /problema|talud|hallazgo|interferencia|napa|roca/i.test(`${p.sector || ''} ${p.caption || ''}`),
  },
];

const base = computed(() => `/obras/${route.params.obraId}`);
const rawPhotosList = computed(() => data.value?.photos || []);
const photosList = computed(() => {
  const activeFront = FRENTES_CONSTRUCTIVOS_TOCAL.find(f => f.key === frontFilter.value);
  if (!activeFront || activeFront.key === 'todos') return rawPhotosList.value;
  return rawPhotosList.value.filter(activeFront.match);
});
const frontCounts = computed(() => {
  const counts = {};
  for (const f of FRENTES_CONSTRUCTIVOS_TOCAL) {
    counts[f.key] = f.key === 'todos' ? rawPhotosList.value.length : rawPhotosList.value.filter(f.match).length;
  }
  return counts;
});
const flaggedPhotoIds = computed(() => {
  const set = new Set();
  for (const a of data.value?.alertas_lunes || []) {
    if (!a.resuelta && a.foto_id) set.add(String(a.foto_id));
  }
  return set;
});

async function flagPhotoForMondayReview(photo) {
  const defaultNote = photo.caption
    ? `Revisar en terreno: ${photo.caption}`
    : `Verificar frente ${photo.sector || photo.etiqueta} en reunión de lunes`;
  const observacion = window.prompt(
    'Marcar fotografía para revisión de Gerencia / Terreno (Reunión de Lunes):\nIngresa la observación o tarea para el Administrador de Obra:',
    defaultNote
  );
  if (!observacion || !observacion.trim()) return;
  flaggingPhotoId.value = photo.id;
  error.value = '';
  try {
    await api.post(`/obras/${route.params.obraId}/resumen`, {
      action: 'marcar_alerta_foto',
      foto_id: photo.id,
      sector: photo.sector || photo.etiqueta || 'Terreno',
      observacion: observacion.trim(),
      storage_path: photo.storage_path || '',
    });
    notice('Fotografía marcada en la Bitácora de Reunión de Lunes y Compromisos de Terreno.');
    await load();
  } catch (e) {
    error.value = e.message;
  } finally {
    flaggingPhotoId.value = null;
  }
}
const lightboxPhoto = computed(() =>
  lightboxIndex.value >= 0 && lightboxIndex.value < photosList.value.length
    ? photosList.value[lightboxIndex.value]
    : null
);

function openLightbox(idx) {
  lightboxIndex.value = idx;
}

function printPhotosFrontDossier() {
  if (!photosList.value.length) return;
  const activeFront = FRENTES_CONSTRUCTIVOS_TOCAL.find(f => f.key === frontFilter.value);
  const frontTitle = activeFront ? activeFront.label : 'Todos los Frentes';
  const win = window.open('', '_blank', 'width=980,height=880');
  if (!win) return;
  const cardsHtml = photosList.value.slice(0, 24).map(p => `<div class="card">
    <img src="${api.file(p.storage_path)}" alt="${p.caption || 'Foto'}" />
    <div class="meta">
      <strong>${p.sector || p.etiqueta}</strong> · ${p.fecha || ''}${flaggedPhotoIds.value.has(String(p.id)) ? ' · <span style="color:#dc2626">[ALERTA LUNES]</span>' : ''}
      <div>${p.caption || 'Registro visual de avance en terreno'}</div>
    </div>
  </div>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html>
<html lang="es"><head><meta charset="utf-8"><title>Dossier Fotográfico de Obra — ${frontTitle}</title>
<style>
  body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; font-size: 11.5px; }
  h1 { font-size: 16px; margin: 0 0 4px; text-transform: uppercase; }
  .sub { color: #475569; font-size: 11px; margin-bottom: 14px; border-bottom: 2px solid #ea580c; padding-bottom: 8px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
  .card { border: 1px solid #94a3b8; border-radius: 6px; overflow: hidden; break-inside: avoid; }
  .card img { width: 100%; height: 210px; object-fit: cover; display: block; border-bottom: 1px solid #cbd5e1; }
  .meta { padding: 8px 10px; }
\x3c/style>\x3c/head><body>
  <h1>CONSTRUCTORA TOCAL LTDA. · DOSSIER FOTOGRÁFICO POR FRENTE CONSTRUCTIVO</h1>
  <div class="sub">Obra: ${route.params.obraId} · Frente Seleccionado: <strong>${frontTitle}</strong> (${photosList.value.length} fotografías) · Fecha Emisión: ${new Date().toLocaleDateString('es-CL')}</div>
  <div class="grid">${cardsHtml}</div>
</body></html>`));
  win.document.close();
  win.focus();
}

function exportPhotosInventoryCsv() {
  if (!photosList.value.length) return;
  const lines = ['ID_Foto;Fecha;Sector_Frente_Constructivo;Etiqueta;Descripcion_Hallazgo;Marcada_Alerta_Lunes;Archivo'];
  for (const p of photosList.value) {
    lines.push([
      p.id || '',
      p.fecha || '',
      String(p.sector || '').replace(/;/g, ','),
      p.etiqueta || '',
      String(p.caption || '').replace(/;/g, ','),
      flaggedPhotoIds.value.has(String(p.id)) ? 'SI (REVISAR TERRENO)' : 'NO',
      p.storage_path || '',
    ].join(';'));
  }
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `inventario_fotografico_frentes_${route.params.obraId}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function prevPhoto() {
  if (!photosList.value.length) return;
  lightboxIndex.value = (lightboxIndex.value - 1 + photosList.value.length) % photosList.value.length;
}

function nextPhoto() {
  if (!photosList.value.length) return;
  lightboxIndex.value = (lightboxIndex.value + 1) % photosList.value.length;
}

function clearPreviews() {
  previews.value.forEach(u => URL.revokeObjectURL(u));
  previews.value = [];
}

function onSelectFiles(e) {
  clearPreviews();
  files.value = Array.from(e.target?.files || []);
  previews.value = files.value.slice(0, 12).map(f => URL.createObjectURL(f));
}

async function load() {
  error.value = '';
  try {
    data.value = await api.get(base.value + '/fotos' + (filter.value ? '?etiqueta=' + filter.value : ''));
  } catch (e) {
    error.value = e.message;
  }
}

watch(() => [route.params.obraId, filter.value], load, { immediate: true });

async function send() {
  saving.value = true;
  error.value = '';
  try {
    const form = new FormData();
    Object.entries(upload.value).forEach(([k, v]) => form.append(k, v || ''));
    for (const file of files.value) form.append('fotos', file);
    const res = await api.post(base.value + '/fotos/subir', form);
    notice(`${res.created} fotografías subidas`);
    files.value = [];
    clearPreviews();
    await load();
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

async function edit(photo) {
  try {
    selected.value = await api.get(base.value + '/registros/fotos/' + photo.id);
  } catch (e) {
    error.value = e.message;
  }
}

async function save(values) {
  saving.value = true;
  try {
    await api.put(base.value + '/registros/fotos/' + selected.value.record.id, values);
    selected.value = null;
    notice('Fotografía actualizada');
    await load();
  } catch (e) {
    error.value = e.message;
  } finally {
    saving.value = false;
  }
}

async function remove() {
  if (!confirm('¿Eliminar esta fotografía del registro?')) return;
  try {
    await api.del(base.value + '/registros/fotos/' + selected.value.record.id);
    selected.value = null;
    notice('Fotografía eliminada');
    await load();
  } catch (e) {
    error.value = e.message;
  }
}

onBeforeUnmount(clearPreviews);
</script>

<template>
  <div class="stack">
    <div class="page-heading page-heading--module">
      <div class="page-heading__titles">
        <h2 class="page-title display">Fotografías</h2>
        <p class="page-description">Registro visual de obras para informes semanales</p>
      </div>
      <div v-if="photosList.length" class="page-actions">
        <button type="button" class="btn btn-ghost btn-sm" @click="printPhotosFrontDossier">
          Ver Dossier del Frente Activo (PDF) ({{ photosList.length }})
        </button>
        <button type="button" class="btn btn-ghost btn-sm" @click="exportPhotosInventoryCsv">
          Exportar Inventario Fotográfico (CSV)
        </button>
      </div>
    </div>

    <p v-if="error" role="alert" class="notice bad">{{ error }}</p>

    <!-- TARJETAS DE INDICADORES DE FOTOGRAFÍAS -->
    <div v-if="data?.tiles?.length" class="stat-grid cols-5">
      <StatTile
        v-for="(t, idx) in data.tiles"
        :key="idx"
        :label="t.label"
        :value="t.value"
        :hint="t.hint"
        :tone="t.tone"
        :focal="t.focal"
      />
    </div>

    <!-- CAJÓN DESPLEGABLE DE CARGA -->
    <details v-if="data?.editable" class="create-drawer">
      <summary class="create-drawer__trigger">
        Cargar fotografías de obra (JPG, PNG, HEIC — hasta 30 por carga)
      </summary>
      <form class="stack-sm" @submit.prevent="send">
        <div class="form-grid">
          <div class="field">
            <label>Imágenes</label>
            <input type="file" accept="image/*,.heic,.heif" multiple required @change="onSelectFiles" />
          </div>
          <div class="field">
            <label>Etiqueta</label>
            <select v-model="upload.etiqueta">
              <option v-for="[key, label] in data.choices" :key="key" :value="key">{{ label }}</option>
            </select>
          </div>
          <div class="field">
            <label>Sector / Frente Constructivo</label>
            <input v-model="upload.sector" list="tocal-frentes-obra-list" maxlength="80" placeholder="Ej: 2. Estanques y Piping Subterráneo" />
            <datalist id="tocal-frentes-obra-list">
              <option v-for="fr in FRENTES_CONSTRUCTIVOS_TOCAL.slice(1)" :key="fr.key" :value="fr.sectorPreset" />
            </datalist>
          </div>
          <div class="field">
            <label>Fecha (opcional)</label>
            <input v-model="upload.fecha" type="date" />
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
          <small class="muted" style="font-size:0.75rem">Frentes estándar Informes TOCAL:</small>
          <button
            v-for="fr in FRENTES_CONSTRUCTIVOS_TOCAL.slice(1)"
            :key="fr.key"
            type="button"
            class="btn btn-ghost btn-sm"
            style="font-size:0.72rem;padding:2px 8px"
            @click="upload.sector = fr.sectorPreset"
          >
            {{ fr.label }}
          </button>
        </div>
        <div v-if="previews.length" style="display:flex;gap:8px;flex-wrap:wrap;padding:6px 0">
          <img
            v-for="(src, idx) in previews"
            :key="idx"
            :src="src"
            alt="Previsualización"
            style="width:72px;height:54px;object-fit:cover;border-radius:8px;border:1px solid #cbd5e1"
          />
        </div>
        <div class="form-actions">
          <button :disabled="saving || !files.length" class="btn btn-primary">
            {{ saving ? 'Subiendo…' : `Subir ${files.length} fotografía(s)` }}
          </button>
        </div>
      </form>
    </details>

    <!-- FILTROS POR ETIQUETA Y POR FRENTE CONSTRUCTIVO TOCAL -->
    <div class="stack-sm">
      <div class="pills record-filters">
        <button class="pill" :aria-current="filter === '' ? 'page' : undefined" @click="filter = ''">
          Todas las etiquetas
        </button>
        <button
          v-for="[key, label] in data?.choices || []"
          :key="key"
          class="pill"
          :aria-current="filter === key ? 'page' : undefined"
          @click="filter = key"
        >
          {{ label }}
        </button>
      </div>

      <div class="card" style="padding:12px 16px;background:#f8fafc;border:1px solid #e2e8f0">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
          <strong style="font-size:0.8rem;color:#0f172a">
            Frentes Constructivos de Informe Semanal (EDS COPEC / Aramco / Strip Center)
          </strong>
          <small class="muted" style="font-size:0.74rem">
            Estructura estándar de capítulos fotográficos TOCAL + Marcación rápida para Reunión de Lunes
          </small>
        </div>
        <div class="pills" style="gap:6px">
          <button
            v-for="fr in FRENTES_CONSTRUCTIVOS_TOCAL"
            :key="fr.key"
            type="button"
            class="pill"
            :aria-current="frontFilter === fr.key ? 'page' : undefined"
            style="font-size:0.75rem;padding:4px 10px"
            @click="frontFilter = fr.key"
          >
            {{ fr.label }} ({{ frontCounts[fr.key] || 0 }})
          </button>
        </div>
      </div>
    </div>

    <PageCard v-if="selected" title="Editar fotografía">
      <EditorForm
        :schema="selected.schema"
        :disabled="!selected.editable"
        :saving="saving"
        allow-delete
        @submit="save"
        @delete="remove"
      />
      <button class="btn btn-ghost" style="margin-top:8px" @click="selected = null">Cerrar</button>
    </PageCard>

    <!-- GALERÍA FOTOGRÁFICA -->
    <div
      class="photo-grid"
      style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:18px"
    >
      <article
        v-for="(photo, idx) in photosList"
        :key="photo.id"
        class="card"
        style="overflow:hidden"
      >
        <div style="position:relative">
          <img
            :src="api.file(photo.storage_path)"
            :alt="photo.caption || 'Fotografía de obra'"
            style="width:100%;aspect-ratio:4/3;object-fit:cover;cursor:zoom-in"
            loading="lazy"
            @click="openLightbox(idx)"
          />
          <span
            class="badge"
            style="position:absolute;top:10px;left:10px;background:rgba(15,23,42,0.78);color:#fff;border:none"
          >
            {{ photo.etiqueta }}
          </span>
          <span
            v-if="flaggedPhotoIds.has(String(photo.id))"
            class="badge"
            style="position:absolute;top:10px;right:10px;background:#dc2626;color:#fff;border:none;font-weight:700"
          >
            Alerta Lunes
          </span>
        </div>
        <div style="padding:14px 16px">
          <h3 class="card__title" style="font-size:0.92rem;margin:0 0 4px">{{ photo.sector || photo.etiqueta }}</h3>
          <p class="muted" style="font-size:0.76rem;margin:0 0 6px">{{ date(photo.fecha) }}</p>
          <p style="font-size:0.82rem;margin:0 0 10px;color:#334155">{{ photo.caption || 'Sin descripción' }}</p>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn btn-ghost btn-sm" type="button" @click="openLightbox(idx)">Ampliar</button>
            <button v-if="data?.editable" class="btn btn-sm" type="button" @click="edit(photo)">Editar</button>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              style="color:#b45309;border-color:#fde68a;background:#fffbeb"
              :disabled="flaggingPhotoId === photo.id"
              @click="flagPhotoForMondayReview(photo)"
            >
              {{ flaggedPhotoIds.has(String(photo.id)) ? 'Nueva Alerta Lunes' : 'Alerta Lunes' }}
            </button>
          </div>
        </div>
      </article>
    </div>

    <p v-if="data && !photosList.length" class="notice">Aún no hay fotografías en esta categoría.</p>

    <!-- LIGHTBOX CON NAVEGACIÓN ANTERIOR / SIGUIENTE -->
    <div
      v-if="lightboxPhoto"
      class="command-backdrop"
      style="display:flex;align-items:center;justify-content:center;padding:24px"
      @click.self="lightboxIndex = -1"
    >
      <div class="card stack-sm" style="max-width:960px;width:100%;padding:20px;background:#fff">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <div>
            <h3 style="margin:0">{{ lightboxPhoto.sector || lightboxPhoto.etiqueta }}</h3>
            <small class="muted">
              {{ date(lightboxPhoto.fecha) }} · Categoría: {{ lightboxPhoto.etiqueta }}
              {{ lightboxPhoto.caption ? `— ${lightboxPhoto.caption}` : '' }}
              · ({{ lightboxIndex + 1 }} / {{ photosList.length }})
            </small>
          </div>
          <div style="display:flex;gap:8px;align-items:center">
            <button type="button" class="btn btn-ghost btn-sm" @click="prevPhoto">
              <ChevronLeft :size="16" /> Anterior
            </button>
            <button type="button" class="btn btn-ghost btn-sm" @click="nextPhoto">
              Siguiente <ChevronRight :size="16" />
            </button>
            <a :href="api.file(lightboxPhoto.storage_path)" target="_blank" rel="noopener" class="btn btn-ghost btn-sm">
              Abrir original
            </a>
            <button type="button" class="btn btn-primary btn-sm" @click="lightboxIndex = -1">Cerrar</button>
          </div>
        </div>
        <img
          :src="api.file(lightboxPhoto.storage_path)"
          :alt="lightboxPhoto.caption || 'Fotografía de obra'"
          style="width:100%;max-height:72vh;object-fit:contain;border-radius:10px;background:#0f172a"
        />
      </div>
    </div>
  </div>
</template>
