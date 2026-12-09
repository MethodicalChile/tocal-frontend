<script setup>
// Consulta en terreno: buscar por RUT, nombre o credencial y ver si la persona puede trabajar hoy.
import { computed, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { toast } from 'vue-sonner';
import { QrCode, Search } from '@lucide/vue';
import { state, can } from '../../../lib/state';
import { documentsApi } from '../services/documentsApi';
import { worksApi } from '../services/worksApi';
import { entityStatus } from '../components/entityStatus';
import { extractIdentifier, useQrScanner } from '../components/useQrScanner';
import CrewTalkSheet from '../components/CrewTalkSheet.vue';
import PageHeader from '@/components/app/PageHeader.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import NumText from '@/components/app/NumText.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { percent, rut as fmtRut } from '@/lib/format';

const companyId = computed(() => state.activeCompanyId);
const canCreate = computed(() => can('documentos.crear'));

const query = ref('');
const obraId = ref('');
const obras = ref([]);
const results = ref([]);
const pts = ref([]);
const loading = ref(false);
const error = ref('');
const searched = ref(false);

async function search() {
  const id = companyId.value;
  if (!id) return;
  loading.value = true;
  error.value = '';
  try {
    const res = await documentsApi.fieldLookupFull(id, { q: query.value.trim(), obra_id: obraId.value || '' });
    if (id !== companyId.value) return;
    results.value = res?.results || [];
    pts.value = res?.resumen_pts || [];
    searched.value = true;
  } catch (e) {
    error.value = e?.message || 'No fue posible hacer la consulta.';
  } finally {
    loading.value = false;
  }
}

watch(companyId, async id => {
  results.value = [];
  obras.value = [];
  if (!id) return;
  obras.value = (await worksApi.list().catch(() => ({ results: [] }))).results || [];
  search();
}, { immediate: true });
watch(obraId, search);

// Lector QR
const qrOpen = ref(false);
const qrText = ref('');
const qr = useQrScanner(value => {
  query.value = value;
  qrOpen.value = false;
  search();
});
function applyQr() {
  const value = extractIdentifier(qrText.value);
  if (!value) return;
  query.value = value;
  qrText.value = '';
  qrOpen.value = false;
  qr.stop();
  search();
}
function toggleQr() {
  qrOpen.value = !qrOpen.value;
  if (!qrOpen.value) qr.stop();
}

const obsList = w => (Array.isArray(w.observaciones) ? w.observaciones : w.observaciones ? [w.observaciones] : []);
// Requisitos de terreno como segmentos: cumple (verde) o falta (rojo), uno por exigencia.
const requisitos = w => [
  { key: 'doc', label: 'Documentos', ok: Number(w.documental?.aprobados ?? 0), total: Number(w.documental?.total_obligatorios ?? 0) },
  { key: 'cap', label: 'Capacitaciones', ok: Number(w.capacitaciones?.vigentes ?? 0), total: Number(w.capacitaciones?.total_obligatorias ?? 0) },
  { key: 'epp', label: 'EPP', ok: Number(w.epp?.vigentes ?? 0), total: Number(w.epp?.total_obligatorios ?? 0) },
];
const ptsTone = s => (s === 'verde' ? 'ok' : s === 'amarillo' ? 'warn' : 'bad');

// Charla de cuadrilla
const talkOpen = ref(false);
const talkSaving = ref(false);
const talkError = ref('');
async function saveTalk(payload) {
  talkSaving.value = true;
  talkError.value = '';
  try {
    const res = await documentsApi.registerCrewSafetyTalk(companyId.value, payload);
    talkOpen.value = false;
    toast.success(`Charla registrada para ${res?.registrados ?? payload.trabajador_ids.length} trabajadores.`);
    search();
  } catch (e) {
    talkError.value = e?.message || 'No fue posible registrar la charla.';
  } finally {
    talkSaving.value = false;
  }
}
</script>

<template>
  <div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
    <PageHeader domain="prevencion" :icon="Search" title="Consulta en terreno" meta="Verifica si una persona tiene sus documentos, capacitaciones y EPP al día antes de autorizar una tarea.">
      <template v-if="companyId && canCreate" #actions>
        <Button variant="outline" size="sm" :disabled="!results.length" @click="talkError = ''; talkOpen = true">Registrar charla</Button>
      </template>
    </PageHeader>

    <EmptyState v-if="!companyId" title="Sin empresa activa" description="Elige una empresa autorizada en el selector superior." />
    <template v-else>
      <form role="search" class="flex flex-col gap-3" @submit.prevent="search">
        <Label for="ct-q" class="sr-only">RUT, nombre o código de credencial</Label>
        <div class="flex gap-2">
          <div class="relative flex-1">
            <Search class="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input
              id="ct-q"
              v-model="query"
              type="search"
              inputmode="search"
              autocomplete="off"
              placeholder="RUT, nombre o credencial"
              class="h-12 bg-card pl-10 text-base"
            />
          </div>
          <Button type="submit" class="h-12 px-5" :disabled="loading" :pending="loading">Buscar</Button>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Label for="ct-obra" class="text-sm text-muted-foreground">Obra</Label>
          <NativeSelect id="ct-obra" v-model="obraId" placeholder="Todas las obras" :options="obras.map(o => [o.id, o.nombre])" class="w-56 max-w-full" />
          <Button type="button" variant="ghost" size="sm" class="ml-auto" :aria-expanded="qrOpen" @click="toggleQr">
            <QrCode aria-hidden="true" />
            {{ qrOpen ? 'Cerrar lector QR' : 'Leer QR de cédula o credencial' }}
          </Button>
        </div>
      </form>

      <section v-if="qrOpen" aria-label="Lector QR" class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <p class="text-sm text-fg-2">Apunta la cámara al QR de la cédula o de la credencial, o pega aquí lo que entrega un lector USB.</p>
        <div class="flex flex-wrap gap-2">
          <Button v-if="!qr.active.value" size="sm" @click="qr.start">Usar cámara</Button>
          <Button v-else size="sm" variant="outline" @click="qr.stop">Detener cámara</Button>
        </div>
        <video v-show="qr.active.value" :ref="el => { qr.video.value = el; }" muted playsinline class="aspect-video w-full max-w-sm rounded-md border border-border bg-muted" />
        <p v-if="qr.error.value" role="alert" class="text-sm text-bad">{{ qr.error.value }}</p>
        <form class="flex gap-2" @submit.prevent="applyQr">
          <Label for="ct-qr" class="sr-only">Contenido del QR</Label>
          <Input id="ct-qr" v-model="qrText" placeholder="Contenido del QR" class="flex-1 font-mono" />
          <Button type="submit" size="sm" variant="outline" :disabled="!qrText.trim()">Buscar</Button>
        </form>
      </section>

      <p v-if="error" role="alert" class="notice notice-bad">{{ error }}</p>

      <section v-if="results.length" aria-label="Resultados" class="flex flex-col gap-4" aria-live="polite">
        <p class="text-sm tabular-nums text-muted-foreground">{{ results.length }} {{ results.length === 1 ? 'persona' : 'personas' }}</p>
        <article v-for="w in results" :key="w.id" class="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <header class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex min-w-0 flex-col gap-0.5">
              <h2 class="text-base font-semibold">{{ w.nombre }}</h2>
              <p class="font-mono text-sm tabular-nums text-fg-2">
                {{ w.rut ? fmtRut(w.rut) : 'RUT no informado' }}<template v-if="w.qr_codigo"> · {{ w.qr_codigo }}</template>
              </p>
            </div>
            <StatusPill :label="w.estado_label || entityStatus(w.estado_habilitacion)[0]" :tone="entityStatus(w.estado_habilitacion)[1]" class="h-6 px-2 text-sm" />
          </header>
          <p class="text-sm">
            <template v-if="w.asignaciones_activas?.length">
              <span v-for="(a, i) in w.asignaciones_activas" :key="i" class="block">{{ a.cargo_nombre }} en {{ a.obra_nombre }}</span>
            </template>
            <span v-else class="text-muted-foreground">Sin obra asignada</span>
          </p>
          <!-- Una barra segmentada por requisito: verde lo que cumple, rojo lo que falta. -->
          <ul class="flex flex-col gap-2.5" aria-label="Requisitos de terreno">
            <li v-for="r in requisitos(w)" :key="r.key" class="grid grid-cols-[7.5rem_minmax(0,1fr)_auto] items-center gap-3">
              <span class="text-sm text-fg-2">{{ r.label }}</span>
              <span class="flex h-3 gap-0.5" role="img" :aria-label="`${r.label}: ${r.ok} de ${r.total} al día${r.total - r.ok ? `, faltan ${r.total - r.ok}` : ''}`">
                <span
                  v-for="i in Math.max(r.total, 1)"
                  :key="i"
                  class="h-full flex-1 rounded-xs"
                  :class="!r.total ? 'bg-muted' : i <= r.ok ? 'bg-ok' : 'bg-bad'"
                />
              </span>
              <span class="text-sm tabular-nums" :class="r.total - r.ok > 0 ? 'font-medium text-bad' : 'text-fg'">
                {{ r.ok }} de {{ r.total }}<template v-if="r.total - r.ok > 0"> · falta{{ r.total - r.ok === 1 ? '' : 'n' }} {{ r.total - r.ok }}</template>
              </span>
            </li>
          </ul>
          <ul v-if="obsList(w).length" class="flex flex-col gap-1 text-sm text-bad">
            <li v-for="(o, i) in obsList(w)" :key="i">{{ o }}</li>
          </ul>
          <div>
            <Button as-child variant="outline" size="sm">
              <RouterLink :to="{ name: 'trabajador-detalle', params: { trabajadorId: w.id } }">Abrir ficha</RouterLink>
            </Button>
          </div>
        </article>
      </section>
      <EmptyState v-else-if="searched && !loading" title="Sin resultados" description="Revisa el RUT o prueba con el nombre." />

      <section v-if="pts.length" aria-labelledby="ct-pts" class="flex flex-col gap-2">
        <h2 id="ct-pts" class="text-sm font-semibold">Cobertura de procedimientos de trabajo seguro</h2>
        <ul class="flex flex-col divide-y divide-border rounded-lg border border-border bg-card text-sm">
          <li v-for="p in pts" :key="p.id || p.nombre" class="flex items-center justify-between gap-3 px-3 py-2">
            <span class="min-w-0">{{ p.nombre }}</span>
            <span class="flex shrink-0 items-center gap-2">
              <NumText class="text-xs text-muted-foreground" :text="`${p.cubiertos} de ${p.total_trabajadores}`" />
              <StatusPill :label="percent(p.porcentaje)" :tone="ptsTone(p.semaforo)" />
            </span>
          </li>
        </ul>
      </section>
    </template>

    <CrewTalkSheet v-model:open="talkOpen" :workers="results" :obras="obras" :obra-id="obraId" :saving="talkSaving" :error="talkError" @submit="saveTalk" />
  </div>
</template>
