<script setup>
// Maqueta: accidente como línea de tiempo, de Reporte a Cierre, con DIAT/DIEP en 24 h. Salud tras permiso.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { RouterLink, useRoute } from 'vue-router';
import { ArrowLeft, Circle, CircleCheck, CircleDot, Lock, Plus, TriangleAlert } from '@lucide/vue';
import { fecha } from '@/lib/format';
import { can } from '@/lib/state';
import PageHeader from '@/components/app/PageHeader.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import EmptyState from '@/components/app/EmptyState.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import FormField from '@/modules/administration/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import MaquetaPill from '../components/MaquetaPill.vue';
import DiatDialog from '../components/DiatDialog.vue';
import DetailMenu from '@/components/app/DetailMenu.vue';
import { usePageTitle } from '@/lib/pageTitle';
import { TIPOS, GRAVEDAD } from '../data/accidentes';
import { OBRAS } from '../data/obras';
import {
  db, eventoPorId, obraNombre, esGrave, tipoDenuncia, estadoEvento, registrarPaso, agregarMedida, cumplirMedida,
  registrarAccesoSalud, usuarioActual, hoyIso, diasHasta,
} from '../store';
import { MEDIDA_ESTADO } from '../status';
import { fechaHora, duracion } from '../fechas';

const route = useRoute();
const ev = computed(() => eventoPorId(route.params.id));
usePageTitle(() => (ev.value ? [ev.value.folio, 'Accidentes'] : null));
// Exportar sin los datos de salud: esos quedan tras permiso en la ficha del evento.
const exportEvento = () => {
  const { salud, ...rest } = ev.value || {};
  void salud;
  return rest;
};

// Reloj para el contador de 24 h.
const now = ref(Date.now());
let timer = null;
onMounted(() => { timer = window.setInterval(() => { now.value = Date.now(); }, 30000); });
onBeforeUnmount(() => window.clearInterval(timer));

const denuncia = computed(() => (ev.value ? tipoDenuncia(ev.value) : null));
const limite = computed(() => (ev.value ? new Date(ev.value.fechaHora).getTime() + 24 * 3600 * 1000 : 0));
const contador = computed(() => {
  if (!ev.value || ev.value.pasos.denuncia) return null;
  const diff = limite.value - now.value;
  return diff >= 0
    ? { tone: diff < 6 * 3600 * 1000 ? 'bad' : 'warn', label: `Quedan ${duracion(diff)}` }
    : { tone: 'bad', label: `Plazo vencido hace ${duracion(diff)}` };
});

const medidasPendientes = computed(() => (ev.value?.pasos.medidas || []).filter(m => m.estado !== 'cumplida').length);

// Pasos de la línea de tiempo (según tipo y gravedad).
const pasos = computed(() => {
  const e = ev.value;
  if (!e) return [];
  const p = e.pasos;
  const list = [
    { key: 'reporte', titulo: 'Reporte del evento', hecho: true, detalle: `${fechaHora(e.fechaHora)} · ${e.reportadoPor}` },
    { key: 'alerta', titulo: 'Alerta a gerencia', hecho: Boolean(p.alerta), detalle: p.alerta ? `${fechaHora(p.alerta.fecha)} · a ${p.alerta.a.join(', ')}` : 'Avisar de inmediato a gerencia y al jefe de prevención.' },
  ];
  if (esGrave(e)) {
    list.push({
      key: 'autoridad',
      titulo: 'Suspensión de faena y aviso a la autoridad',
      hecho: Boolean(p.autoridad),
      detalle: p.autoridad
        ? `${fechaHora(p.autoridad.fecha)} · ${p.autoridad.organismos.join(' y ')}`
        : 'Accidente grave o fatal: suspender la faena afectada y avisar de inmediato a la Inspección del Trabajo y a la Seremi de Salud.',
    });
  }
  if (denuncia.value) {
    list.push({
      key: 'denuncia',
      titulo: `${denuncia.value} a la mutual`,
      hecho: Boolean(p.denuncia),
      detalle: p.denuncia ? `Presentada el ${fechaHora(p.denuncia.presentada)} · ${p.denuncia.folio}` : `Plazo: ${fechaHora(new Date(limite.value).toISOString())} (24 h desde el evento).`,
    });
  }
  list.push(
    { key: 'investigacion', titulo: 'Investigación de causas', hecho: Boolean(p.investigacion), detalle: p.investigacion ? `${fecha(p.investigacion.fecha)} · ${p.investigacion.metodo}` : 'Identificar las causas del evento.' },
    { key: 'medidas', titulo: 'Medidas correctivas', hecho: Boolean(p.investigacion) && p.medidas.length > 0 && medidasPendientes.value === 0, detalle: p.medidas.length ? `${p.medidas.length - medidasPendientes.value} de ${p.medidas.length} cumplidas` : 'Cada medida con responsable y plazo.' },
    { key: 'cierre', titulo: 'Cierre', hecho: Boolean(p.cierre), detalle: p.cierre ? `${fecha(p.cierre.fecha)} · ${p.cierre.por}` : 'Se cierra con la investigación hecha y las medidas cumplidas.' },
  );
  const actual = list.find(s => !s.hecho)?.key;
  return list.map(s => ({ ...s, actual: s.key === actual }));
});

const ahora = () => new Date(now.value).toISOString();
function alertar() {
  const obra = OBRAS.find(o => o.id === ev.value.obraId);
  registrarPaso(ev.value, 'alerta', { fecha: ahora(), a: ['Gonzalo Castillo', 'Verónica Lagos', obra?.prevencionista || 'Alejandro Nilo'] }, 'Alerta enviada a gerencia.');
}
function avisarAutoridad() {
  registrarPaso(ev.value, 'autoridad', { fecha: ahora(), organismos: ['Inspección del Trabajo', 'Seremi de Salud'] }, 'Suspensión y aviso a la autoridad registrados.');
}
const folio = ref('');
const folioTouched = ref(false);
const diatOpen = ref(false);
// DIAT simulada: la mutual devuelve el folio y la presentación queda registrada.
function diatPresentada(numero) {
  folio.value = numero;
  presentarDenuncia();
}
function presentarDenuncia() {
  folioTouched.value = true;
  if (!folio.value.trim()) return;
  registrarPaso(ev.value, 'denuncia', { presentada: ahora(), folio: `${denuncia.value} ${folio.value.trim()}` }, `${denuncia.value} registrada.`);
}
const inv = ref({ metodo: 'Árbol de causas', causas: '' });
const invTouched = ref(false);
function investigar() {
  invTouched.value = true;
  const causas = inv.value.causas.split('\n').map(s => s.trim()).filter(Boolean);
  if (!causas.length) return;
  registrarPaso(ev.value, 'investigacion', { fecha: hoyIso(), metodo: inv.value.metodo, causas }, 'Investigación registrada.');
}
const medida = ref({ medida: '', responsable: '', plazo: '' });
const medidaTouched = ref(false);
function nuevaMedida() {
  medidaTouched.value = true;
  if (!medida.value.medida.trim() || !medida.value.responsable.trim() || !medida.value.plazo) return;
  agregarMedida(ev.value, { ...medida.value, medida: medida.value.medida.trim() });
  medida.value = { medida: '', responsable: '', plazo: '' };
  medidaTouched.value = false;
}
const puedeCerrar = computed(() => {
  const p = ev.value?.pasos;
  return p && p.alerta && p.investigacion && medidasPendientes.value === 0 && (!denuncia.value || p.denuncia) && (!esGrave(ev.value) || p.autoridad);
});
function cerrar() {
  registrarPaso(ev.value, 'cierre', { fecha: hoyIso(), por: usuarioActual() }, 'Caso cerrado.');
}

// ---- Datos del evento y de la persona
const eventoItems = computed(() => ev.value ? [
  { label: 'Tipo', value: TIPOS[ev.value.tipo].largo },
  { label: 'Obra', value: obraNombre(ev.value.obraId) },
  { label: 'Lugar', value: ev.value.lugar },
  { label: 'Días perdidos', value: ev.value.diasPerdidos == null ? 'Por determinar' : String(ev.value.diasPerdidos), mono: ev.value.diasPerdidos != null, hint: ev.value.diasPerdidos == null ? 'Se sabrá con la licencia médica.' : '' },
  { label: 'Qué pasó', value: ev.value.descripcion },
] : []);

const puedeVerSalud = computed(() => can('empleados.ver_sensibles'));
const saludVisible = ref(false);
const consulta = computed(() => db.accesosSalud.filter(a => a.eventoId === ev.value?.id).at(-1) || null);
function mostrarSalud() {
  registrarAccesoSalud(ev.value);
  saludVisible.value = true;
}
const saludItems = computed(() => ev.value?.salud ? [
  { label: 'Lesión', value: ev.value.salud.lesion },
  { label: 'Centro de atención', value: ev.value.salud.centro },
  { label: 'Reposo', value: ev.value.salud.reposo },
] : []);
</script>

<template>
  <div class="flex flex-col gap-6">
    <template v-if="ev">
      <PageHeader domain="prevencion" :icon="TriangleAlert" :title="`${ev.folio} · ${TIPOS[ev.tipo].label}`" :meta="`${GRAVEDAD[ev.gravedad].label} · ${obraNombre(ev.obraId)} · ${fechaHora(ev.fechaHora)}`">
        <template #status>
          <StatusPill v-bind="estadoEvento(ev)" />
          <MaquetaPill />
        </template>
        <template #actions>
          <Button as-child variant="ghost">
            <RouterLink to="/prevencion/accidentes">
              <ArrowLeft aria-hidden="true" />
              Accidentes
            </RouterLink>
          </Button>
          <DetailMenu
            :label="`Evento ${ev.folio}`"
            :archive-key="`accidente:${ev.id}`"
            :export-data="exportEvento"
            :export-name="ev.folio"
          />
        </template>
      </PageHeader>

      <div class="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-labelledby="timeline-title" class="flex min-w-0 flex-col gap-3">
          <h2 id="timeline-title" class="text-base font-semibold text-fg">Seguimiento</h2>
          <ol class="flex flex-col">
            <li v-for="(s, i) in pasos" :key="s.key" :data-paso="s.key" class="relative flex gap-3 pb-6 last:pb-0">
              <span v-if="i < pasos.length - 1" aria-hidden="true" class="absolute top-6 bottom-0 left-[9px] w-px bg-border" />
              <component
                :is="s.hecho ? CircleCheck : s.actual ? CircleDot : Circle"
                class="relative mt-0.5 size-[19px] shrink-0 bg-canvas"
                :class="s.hecho ? 'text-ok' : s.actual ? 'text-fg' : 'text-border-strong'"
                aria-hidden="true"
              />
              <div class="flex min-w-0 flex-1 flex-col gap-2">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="text-sm font-semibold" :class="s.hecho || s.actual ? 'text-fg' : 'text-muted-fg'">{{ s.titulo }}</h3>
                  <span class="sr-only">{{ s.hecho ? 'Hecho' : s.actual ? 'Paso actual' : 'Pendiente' }}</span>
                  <StatusPill v-if="s.key === 'denuncia' && contador" :tone="contador.tone" :label="contador.label" data-contador />
                </div>
                <p class="text-sm text-fg-2">{{ s.detalle }}</p>

                <!-- Acciones del paso -->
                <div v-if="s.key === 'alerta' && s.actual">
                  <Button size="sm" @click="alertar">Registrar alerta a gerencia</Button>
                </div>
                <div v-if="s.key === 'autoridad' && s.actual">
                  <Button size="sm" @click="avisarAutoridad">Registrar suspensión y aviso</Button>
                </div>
                <form v-if="s.key === 'denuncia' && s.actual" class="flex flex-wrap items-end gap-2" novalidate @submit.prevent="presentarDenuncia">
                  <FormField :label="`Folio de la ${denuncia}`" for="den-folio" :error="folioTouched && !folio.trim() ? 'Indica el folio entregado por la mutual.' : ''">
                    <Input id="den-folio" v-model="folio" class="w-48" placeholder="2026-000000" />
                  </FormField>
                  <Button type="submit" size="sm" variant="outline">Registrar presentación</Button>
                  <span class="self-center text-xs text-muted-fg">o</span>
                  <Button type="button" size="sm" @click="diatOpen = true">Generar {{ denuncia }}</Button>
                </form>

                <template v-if="s.key === 'investigacion'">
                  <ul v-if="ev.pasos.investigacion" class="list-disc pl-5 text-sm text-fg-2">
                    <li v-for="c in ev.pasos.investigacion.causas" :key="c">{{ c }}</li>
                  </ul>
                  <form v-else-if="s.actual" class="flex flex-col gap-2" novalidate @submit.prevent="investigar">
                    <div class="grid gap-2 sm:grid-cols-[12rem_minmax(0,1fr)]">
                      <FormField label="Método" for="inv-metodo">
                        <NativeSelect id="inv-metodo" v-model="inv.metodo" :options="['Árbol de causas', 'Cinco porqués', 'Análisis de incidente']" class="w-full" />
                      </FormField>
                      <FormField label="Causas (una por línea)" for="inv-causas" :error="invTouched && !inv.causas.trim() ? 'Indica al menos una causa.' : ''">
                        <Textarea id="inv-causas" v-model="inv.causas" rows="2" />
                      </FormField>
                    </div>
                    <Button type="submit" size="sm" variant="outline" class="w-fit">Registrar investigación</Button>
                  </form>
                </template>

                <template v-if="s.key === 'medidas'">
                  <ul v-if="ev.pasos.medidas.length" class="flex flex-col divide-y divide-border rounded-md border border-border bg-card">
                    <li v-for="m in ev.pasos.medidas" :key="m.id" class="flex flex-wrap items-center gap-3 px-3 py-2">
                      <Checkbox
                        :id="`medida-${m.id}`"
                        :model-value="m.estado === 'cumplida'"
                        :disabled="Boolean(ev.pasos.cierre)"
                        @update:model-value="cumplirMedida(m)"
                      />
                      <label :for="`medida-${m.id}`" class="flex min-w-0 flex-1 flex-col">
                        <span class="text-sm text-fg">{{ m.medida }}</span>
                        <span class="text-xs text-muted-fg">
                          {{ m.responsable }} · <span :class="m.estado !== 'cumplida' && diasHasta(m.plazo) < 0 ? 'text-bad' : ''">{{ fecha(m.plazo) }}</span>
                        </span>
                      </label>
                      <StatusPill v-bind="m.estado !== 'cumplida' && diasHasta(m.plazo) < 0 ? { tone: 'bad', label: 'Vencida' } : MEDIDA_ESTADO[m.estado]" />
                    </li>
                  </ul>
                  <form v-if="s.actual" class="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_9.5rem_auto] sm:items-end" novalidate @submit.prevent="nuevaMedida">
                    <FormField label="Medida" for="md-medida" :error="medidaTouched && !medida.medida.trim() ? 'Describe la medida.' : ''">
                      <Input id="md-medida" v-model="medida.medida" />
                    </FormField>
                    <FormField label="Responsable" for="md-resp" :error="medidaTouched && !medida.responsable.trim() ? 'Obligatorio.' : ''">
                      <Input id="md-resp" v-model="medida.responsable" />
                    </FormField>
                    <FormField label="Plazo" for="md-plazo" :error="medidaTouched && !medida.plazo ? 'Obligatorio.' : ''">
                      <Input id="md-plazo" v-model="medida.plazo" type="date" />
                    </FormField>
                    <Button type="submit" size="sm" variant="outline">
                      <Plus aria-hidden="true" />
                      Agregar
                    </Button>
                  </form>
                </template>

                <div v-if="s.key === 'cierre' && s.actual" class="flex flex-wrap items-center gap-2">
                  <Button size="sm" :disabled="!puedeCerrar" @click="cerrar">Cerrar caso</Button>
                  <span v-if="!puedeCerrar" class="text-xs text-muted-fg">Faltan pasos anteriores o medidas por cumplir.</span>
                </div>
              </div>
            </li>
          </ol>
        </section>

        <aside class="flex flex-col gap-6">
          <section aria-labelledby="evento-title" class="flex flex-col gap-2">
            <h2 id="evento-title" class="text-sm font-semibold text-fg">Evento</h2>
            <KeyValueList :items="eventoItems" :columns="1" />
          </section>

          <section aria-labelledby="persona-title" class="flex flex-col gap-2">
            <h2 id="persona-title" class="text-sm font-semibold text-fg">Persona afectada</h2>
            <template v-if="ev.trabajador">
              <KeyValueList :items="[{ label: 'Nombre', value: ev.trabajador.nombre }, { label: 'Cargo', value: ev.trabajador.cargo }]" :columns="1" />

              <div class="flex flex-col gap-2 rounded-md border border-border bg-surface-2 p-3">
                <div class="flex items-center gap-2">
                  <Lock class="size-4 text-muted-fg" aria-hidden="true" />
                  <h3 class="text-sm font-medium text-fg">Datos de salud</h3>
                </div>
                <p v-if="!puedeVerSalud" class="text-sm text-muted-fg">Requieren el permiso de datos sensibles. Pídelo al administrador de accesos.</p>
                <template v-else-if="!saludVisible">
                  <p class="text-sm text-fg-2">Cada consulta queda registrada con tu usuario, la fecha y la hora.</p>
                  <Button variant="outline" size="sm" class="w-fit" @click="mostrarSalud">Mostrar datos de salud</Button>
                </template>
                <template v-else>
                  <KeyValueList :items="saludItems" :columns="1" />
                  <p v-if="consulta" class="text-xs text-muted-fg">Consulta registrada: {{ consulta.usuario }} · {{ fechaHora(consulta.fecha) }}</p>
                </template>
              </div>
            </template>
            <p v-else class="text-sm text-muted-fg">Sin persona lesionada.</p>
          </section>
        </aside>
      </div>
    </template>

    <template v-else>
      <PageHeader domain="prevencion" :icon="TriangleAlert" title="Evento no encontrado">
        <template #status><MaquetaPill /></template>
      </PageHeader>
      <EmptyState title="El evento no existe en la maqueta" description="Los datos de ejemplo se reinician al recargar la página.">
        <Button as-child variant="outline"><RouterLink to="/prevencion/accidentes">Volver a accidentes</RouterLink></Button>
      </EmptyState>
    </template>
    <DiatDialog v-if="ev && denuncia" v-model:open="diatOpen" :ev="ev" :tipo="denuncia" @presentada="diatPresentada" />
  </div>
</template>
