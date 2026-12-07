<script setup>
// Maqueta del informe semanal: Borrador → En revisión → Emitido. No toca la API del informe.
import { computed, ref, watch } from 'vue';
import { Check, Send } from '@lucide/vue';
import { cn } from '@/lib/utils';
import { fecha, plural } from '@/lib/format';
import StatusPill from '@/components/app/StatusPill.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import FormField from '@/modules/administration/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import MaquetaPill from './MaquetaPill.vue';
import { revisionInforme, guardado, hoyIso, usuarioActual, nuevoId } from '../store';
import { fechaHora } from '../fechas';

const props = defineProps({
  reportId: { type: [String, Number], required: true },
  sections: { type: Array, default: () => [] },
  emitted: { type: Boolean, default: false },
});

const rev = revisionInforme(props.reportId);
if (props.emitted && rev.estado !== 'emitido') {
  rev.estado = 'emitido';
  rev.envios = [{ fecha: new Date().toISOString(), destinatarios: [...rev.destinatarios], por: 'Verónica Lagos' }];
}

const PASOS = [
  { value: 'borrador', label: 'Borrador' },
  { value: 'en_revision', label: 'En revisión' },
  { value: 'emitido', label: 'Emitido' },
];
const pasoIdx = computed(() => PASOS.findIndex(p => p.value === rev.estado));

// La cabecera del informe muestra este mismo estado (pill y acción principal).
const emit = defineEmits(['state']);
watch(() => rev.estado, v => emit('state', v), { immediate: true });

const seccion = ref(props.sections[0]?.id || '');
const texto = ref('');
const nuevoDest = ref('');
const tituloSeccion = id => props.sections.find(s => s.id === id)?.title || id;
const abiertos = computed(() => rev.comentarios.filter(c => !c.resuelto).length);

function comentar() {
  if (!texto.value.trim()) return;
  rev.comentarios.push({ id: nuevoId('rc'), seccion: seccion.value, autor: usuarioActual(), fecha: hoyIso(), texto: texto.value.trim(), resuelto: false });
  texto.value = '';
  guardado('Comentario agregado a la sección.');
}
function resolver(c) {
  c.resuelto = !c.resuelto;
  guardado(c.resuelto ? 'Comentario resuelto.' : 'Comentario reabierto.');
}
function agregarDest() {
  const v = nuevoDest.value.trim();
  if (!v || rev.destinatarios.includes(v)) return;
  rev.destinatarios.push(v);
  nuevoDest.value = '';
}
function quitarDest(d) {
  rev.destinatarios = rev.destinatarios.filter(x => x !== d);
}
function aRevision() {
  rev.estado = 'en_revision';
  rev.enviadoARevision = { fecha: hoyIso(), por: usuarioActual() };
  guardado('Informe enviado a revisión del administrador.');
}
function devolver() {
  rev.estado = 'borrador';
  guardado('Informe devuelto a borrador con los comentarios.');
}
function emitir() {
  rev.estado = 'emitido';
  rev.envios.push({ fecha: new Date().toISOString(), destinatarios: [...rev.destinatarios], por: usuarioActual() });
  guardado(`Envío registrado a ${rev.destinatarios.length} destinatarios.`);
}
</script>

<template>
  <section aria-labelledby="revision-title" class="flex flex-col gap-6 rounded-lg border border-border bg-card p-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="revision-title" class="text-base font-semibold text-fg">Revisión y envío</h2>
        <MaquetaPill />
      </div>
      <div class="flex flex-wrap gap-2">
        <Button v-if="rev.estado === 'borrador'" variant="outline" size="sm" @click="aRevision">
          <Send aria-hidden="true" />
          Enviar a revisión
        </Button>
        <template v-else-if="rev.estado === 'en_revision'">
          <Button variant="outline" size="sm" @click="devolver">Devolver a borrador</Button>
          <Button size="sm" :disabled="!rev.destinatarios.length" @click="emitir">
            <Check aria-hidden="true" />
            Aprobar y registrar envío
          </Button>
        </template>
      </div>
    </div>

    <ol aria-label="Estado del informe" class="grid grid-cols-3 gap-2">
      <li v-for="(p, i) in PASOS" :key="p.value" :aria-current="i === pasoIdx ? 'step' : undefined" class="flex flex-col gap-1.5">
        <span :class="cn('h-1 w-full', i <= pasoIdx ? 'bg-primary' : 'bg-muted')" aria-hidden="true" />
        <span :class="cn('text-sm', i === pasoIdx ? 'font-medium text-fg' : 'text-muted-fg')">{{ p.label }}</span>
      </li>
    </ol>
    <p v-if="rev.estado === 'en_revision' && rev.enviadoARevision" class="-mt-3 text-xs text-muted-fg">
      Enviado a revisión por {{ rev.enviadoARevision.por }} el {{ fecha(rev.enviadoARevision.fecha) }}.
    </p>

    <div class="grid gap-6 lg:grid-cols-2">
      <section aria-labelledby="comentarios-title" class="flex flex-col gap-3">
        <h3 id="comentarios-title" class="text-sm font-semibold text-fg">
          Comentarios del administrador <span class="font-normal text-muted-fg tabular-nums">· {{ plural(abiertos, 'abierto') }}</span>
        </h3>
        <ul v-if="rev.comentarios.length" class="flex flex-col divide-y divide-border rounded-md border border-border">
          <li v-for="c in rev.comentarios" :key="c.id" class="flex items-start gap-3 px-3 py-2">
            <div class="flex min-w-0 flex-1 flex-col gap-0.5">
              <span class="text-xs font-medium text-fg-2">{{ tituloSeccion(c.seccion) }}</span>
              <span class="strike-done text-sm" :data-done="c.resuelto" :class="c.resuelto ? 'text-muted-fg' : 'text-fg'">{{ c.texto }}</span>
              <span class="text-xs text-muted-fg">{{ c.autor }} · {{ fecha(c.fecha) }}</span>
            </div>
            <Button variant="ghost" size="xs" @click="resolver(c)">{{ c.resuelto ? 'Reabrir' : 'Resolver' }}</Button>
          </li>
        </ul>
        <p v-else class="text-sm text-muted-fg">Sin comentarios.</p>
        <form v-if="rev.estado !== 'emitido'" class="flex flex-col gap-2" novalidate @submit.prevent="comentar">
          <div class="grid gap-2 sm:grid-cols-[12rem_minmax(0,1fr)]">
            <FormField label="Sección" for="rc-seccion">
              <NativeSelect id="rc-seccion" v-model="seccion" :options="sections.map(s => [s.id, `${s.n}. ${s.title}`])" class="w-full" />
            </FormField>
            <FormField label="Comentario" for="rc-texto">
              <Textarea id="rc-texto" v-model="texto" rows="2" />
            </FormField>
          </div>
          <Button type="submit" variant="outline" size="sm" class="w-fit" :disabled="!texto.trim()">Comentar</Button>
        </form>
      </section>

      <section aria-labelledby="envio-title" class="flex flex-col gap-3">
        <h3 id="envio-title" class="text-sm font-semibold text-fg">Registro de envío</h3>
        <div class="flex flex-col gap-2">
          <span class="text-xs font-medium text-muted-fg">Destinatarios</span>
          <ul class="flex flex-wrap gap-1.5">
            <li v-for="d in rev.destinatarios" :key="d" class="inline-flex h-6 items-center gap-1 rounded-sm bg-muted pl-2 text-xs text-fg-2">
              {{ d }}
              <button
                v-if="rev.estado !== 'emitido'"
                type="button"
                class="grid size-6 place-items-center rounded-sm text-muted-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                :aria-label="`Quitar a ${d}`"
                @click="quitarDest(d)"
              >×</button>
              <span v-else class="w-2" />
            </li>
          </ul>
          <form v-if="rev.estado !== 'emitido'" class="flex gap-2" @submit.prevent="agregarDest">
            <label for="dest-nuevo" class="sr-only">Agregar destinatario</label>
            <Input id="dest-nuevo" v-model="nuevoDest" placeholder="Nombre o cargo" class="h-7 max-w-64" />
            <Button type="submit" variant="outline" size="sm" :disabled="!nuevoDest.trim()">Agregar</Button>
          </form>
        </div>
        <ul v-if="rev.envios.length" class="flex flex-col divide-y divide-border rounded-md border border-border">
          <li v-for="(e, i) in rev.envios" :key="i" class="flex flex-col gap-0.5 px-3 py-2">
            <div class="flex flex-wrap items-center gap-2">
              <StatusPill tone="ok" label="Enviado" />
              <span class="font-mono text-xs tabular-nums text-fg">{{ fechaHora(e.fecha) }}</span>
              <span class="text-xs text-muted-fg">por {{ e.por }}</span>
            </div>
            <span class="text-sm text-fg-2">{{ e.destinatarios.join(', ') }}</span>
          </li>
        </ul>
        <p v-else class="text-sm text-muted-fg">El envío se registra al aprobar el informe.</p>
      </section>
    </div>
  </section>
</template>
