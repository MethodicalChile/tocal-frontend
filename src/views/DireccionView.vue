<script setup>
// Visión de Dirección: corte (Hoy | Semana anterior), pulso de la cartera, una fila por obra, adicionales, ventas, prevención e informes por aprobar.
// Todo sale de GET /api/direccion. Sin promedios entre obras.
import { computed, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import PageHeader from '@/components/app/PageHeader.vue';
import NoAccess from '@/components/app/NoAccess.vue';
import TocalLoader from '@/components/brand/TocalLoader.vue';
import { vEntrada } from '@/lib/motionCore';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import PulsoCartera from './direccion/PulsoCartera.vue';
import ObraFila from './direccion/ObraFila.vue';
import AdicionalesBloque from './direccion/AdicionalesBloque.vue';
import PrevencionBloque from './direccion/PrevencionBloque.vue';
import VentasBloque from './direccion/VentasBloque.vue';
import ResultadoPendiente from './direccion/ResultadoPendiente.vue';
import InformesBloque from './direccion/InformesBloque.vue';
import { useDireccion } from './direccion/useDireccion';
import { fechaLarga, fraseEstado, ordenarObras } from './direccion/formato';
import { useAccidentesEmpresa } from './direccion/useAccidentesEmpresa';
import { resumenAccidentes } from '@/lib/accidentesVentana';

// Content switcher: el corte activo va relleno en tinta y en semibold.
const CORTE_ON = 'data-[state=on]:border-fg data-[state=on]:bg-fg data-[state=on]:font-medium data-[state=on]:text-surface data-[state=on]:hover:bg-fg data-[state=on]:hover:text-surface';

const route = useRoute();
const router = useRouter();

// El corte vive en la URL (?corte=anterior) para poder compartir la vista de la semana anterior.
const modo = ref(route.query.corte === 'anterior' ? 'anterior' : 'hoy');
watch(modo, m => {
  const query = { ...route.query };
  if (m === 'anterior') query.corte = 'anterior';
  else delete query.corte;
  router.replace({ query });
});
watch(() => route.query.corte, c => { modo.value = c === 'anterior' ? 'anterior' : 'hoy'; });

const { data, hoy, loading, cambiando, error, recargar } = useDireccion(modo);

const ref_ = computed(() => data.value?.referencias || {});
const umbral = computed(() => Number(ref_.value.umbral_incidentes) || 3);
const ventana = computed(() => Number(ref_.value.semanas_ventana) || 4);
// Accidentes y días perdidos con la misma cuenta del resumen de obra; mientras llega la lista, los del corte.
const accidentes = useAccidentesEmpresa();
const obras = computed(() => {
  const lista = accidentes.value;
  const corte = data.value?.corte;
  const base = ordenarObras(data.value?.obras || []);
  if (!Array.isArray(lista) || !corte) return base;
  return base.map(o => {
    if (!o.prevencion) return o;
    const r = resumenAccidentes(lista, { hasta: corte, semanas: ventana.value, obraId: o.id });
    return { ...o, prevencion: { ...o.prevencion, accidentes_ventana: r.count, dias_perdidos: r.dias, dias_por_determinar: r.sinDias } };
  });
});
const frase = computed(() => fraseEstado(data.value));
const sinPermiso = computed(() => error.value?.status === 403);

const corteTexto = computed(() => {
  const d = data.value;
  if (!d) return '';
  return modo.value === 'anterior'
    ? `Semana anterior, corte al ${fechaLarga(d.corte)}`
    : `Corte al ${fechaLarga(d.corte)}`;
});

// Obra desplegada: guarda el id, así al cambiar de corte sigue abierta la misma obra.
const abiertaId = ref(null);
function alternar(obra) {
  abiertaId.value = String(abiertaId.value) === String(obra.id) ? null : obra.id;
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Dirección">
      <template #meta>
        <span v-if="corteTexto" data-testid="direccion-corte">{{ corteTexto }}</span>
      </template>
      <template #actions>
        <!-- Selección única que no se puede vaciar: un clic sobre el corte activo no lo apaga. -->
        <ToggleGroup
          :model-value="modo"
          type="single"
          variant="outline"
          size="default"
          aria-label="Corte"
          data-testid="direccion-cortes"
          @update:model-value="v => { if (v) modo = v; }"
        >
          <ToggleGroupItem value="hoy" :class="CORTE_ON" data-testid="corte-hoy">Hoy</ToggleGroupItem>
          <ToggleGroupItem value="anterior" :class="CORTE_ON" :disabled="!hoy?.corte_anterior" data-testid="corte-anterior">Semana anterior</ToggleGroupItem>
        </ToggleGroup>
      </template>
    </PageHeader>

    <NoAccess
      v-if="sinPermiso"
      class="rounded-lg border border-border bg-card"
      what="la visión de Dirección"
      permission="direccion"
      permission-label="Visión de Dirección"
    />
    <!-- Sin datos del corte: un solo loader para la vista; con error, el isotipo quieto. -->
    <TocalLoader
      v-else-if="!data"
      variante="pantalla"
      texto="Cargando visión de Dirección"
      texto-error="No se pudo cargar la visión de Dirección"
      :error="error ? error.message || true : ''"
      volver
      @reintentar="recargar"
    />

    <div v-else v-entrada class="contents">
        <!-- Frase de estado con los totales, para lectores de pantalla: lo visual va abajo. -->
        <p class="sr-only" aria-live="polite" data-testid="direccion-frase">{{ frase }}</p>

        <PulsoCartera :obras="obras" :totales="data?.totales || {}" />

        <section aria-labelledby="direccion-obras-title" :aria-busy="cambiando || undefined" class="flex flex-col gap-3">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="direccion-obras-title" class="text-base font-semibold text-fg">Obras</h2>
            <span class="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-fg">
              <span class="inline-flex items-center gap-1.5"><span class="h-3 w-1 rounded-full bg-sev-bad" aria-hidden="true" />Rojo</span>
              <span class="inline-flex items-center gap-1.5"><span class="h-3 w-1 rounded-full bg-sev-warn" aria-hidden="true" />Ámbar</span>
              <span class="inline-flex items-center gap-1.5"><span class="h-3 w-1 rounded-full bg-sev-ok" aria-hidden="true" />Verde</span>
              <span>Presiona una obra para ver su detalle</span>
            </span>
          </div>
          <TocalLoader v-if="(loading || cambiando) && !obras.length" variante="bloque" texto="Cargando obras" alto="240px" />
          <div v-else class="flex flex-col gap-2.5" data-testid="direccion-obras">
            <ObraFila
              v-for="o in obras"
              :key="o.id"
              :obra="o"
              :abierta="String(abiertaId) === String(o.id)"
              :ventana="ventana"
              :umbral="umbral"
              @alternar="alternar(o)"
            />
            <p v-if="!obras.length" class="rounded-lg border border-border bg-card p-6 text-center text-sm text-muted-fg">No hay obras en este corte.</p>
          </div>
        </section>

        <div class="grid gap-4 lg:grid-cols-3">
          <AdicionalesBloque :obras="obras" class="lg:col-span-2" />
          <VentasBloque :ventas="data?.ventas || null" />
        </div>

        <div class="grid gap-4 lg:grid-cols-3">
          <PrevencionBloque :obras="obras" :umbral="umbral" :ventana="ventana" class="lg:col-span-2" />
          <InformesBloque :obras="obras" />
        </div>

        <ResultadoPendiente :mensaje="data?.sin_datos?.resultado_obra || ''" />
    </div>
  </div>
</template>
