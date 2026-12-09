<script setup>
// Seguimiento de RDI o adicional. Respuesta y resolución van a la API; asignación, cierre y notas son locales.
import { computed, reactive, ref } from 'vue';
import { toast } from 'vue-sonner';
import { UserRoundCheck, MessageSquareReply, CircleCheck, RotateCcw } from '@lucide/vue';
import { api } from '@/lib/api';
import { daysFrom, fecha, plural, uf } from '@/lib/format';
import { rdiFueraDePlazo } from '@/lib/rdi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import NumberInput from '@/components/app/NumberInput.vue';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import EventTimeline from '@/components/app/EventTimeline.vue';
import { seguimiento, seguimientoSiExiste, anotarSeguimiento, registrarEvento, confirmado } from '@/maquetas/flujos';
import { obraNombre } from '@/maquetas/store';

const props = defineProps({
  obraId: { type: String, required: true },
  module: { type: String, required: true }, // rdi | adicionales
  recordId: { type: [String, Number], required: true },
  values: { type: Object, required: true },
  apiBase: { type: String, required: true },
});
const emit = defineEmits(['changed']);

const esRdi = computed(() => props.module === 'rdi');
const nombre = computed(() => `${esRdi.value ? 'RDI' : 'Adicional'} N.º ${props.values.numero}`);
const seg = computed(() => seguimientoSiExiste(props.obraId, props.module, props.recordId));

// Estado del flujo: cerrado (local) > respondido (API o local) > asignado > abierto.
const estado = computed(() => {
  if (seg.value?.estado === 'cerrado') return 'cerrado';
  const resp = esRdi.value ? props.values.estado === 'respondida' : ['aprobado', 'rechazado'].includes(props.values.estado);
  if (resp || seg.value?.estado === 'respondido') return 'respondido';
  if (seg.value?.asignado) return 'asignado';
  return 'abierto';
});
// RDI sin respuesta con el plazo cumplido: la misma regla que la lista la marca "Vencida".
const diasVencida = computed(() => {
  if (!esRdi.value || !['abierto', 'asignado'].includes(estado.value) || !rdiFueraDePlazo(props.values)) return 0;
  return -daysFrom(props.values.fecha_tope_respuesta);
});
const PILL = {
  abierto: { label: 'Abierto', tone: 'warn' },
  asignado: { label: 'Asignado', tone: 'accent' },
  respondido: { label: esRdi.value ? 'Respondida' : 'Resuelto por el mandante', tone: 'ok' },
  cerrado: { label: 'Cerrado', tone: 'neutral' },
};

const timeline = computed(() => {
  const base = [];
  if (esRdi.value && props.values.fecha_envio) {
    base.push({ id: 'b1', fecha: props.values.fecha_envio, accion: `Enviada al mandante${props.values.medio ? ` por ${String(props.values.medio).toLowerCase()}` : ''}`, autor: props.values.responsable, nota: props.values.materia });
  }
  if (!esRdi.value && props.values.fecha_presentacion) {
    base.push({ id: 'b1', fecha: props.values.fecha_presentacion, accion: 'Presentado al mandante', nota: props.values.monto_uf ? `Monto presentado ${uf(props.values.monto_uf)}` : '' });
  }
  return [...base, ...(seg.value?.eventos || [])];
});

// Asignar
const asignado = ref(seg.value?.asignado || (esRdi.value ? props.values.responsable || '' : ''));
function asignar() {
  const persona = asignado.value.trim();
  if (!persona) return;
  const antes = seg.value?.asignado || '';
  anotarSeguimiento(props.obraId, props.module, props.recordId, `Asignado a ${persona}`, { patch: { asignado: persona, estado: seg.value?.estado === 'cerrado' ? 'cerrado' : 'asignado' } });
  registrarEvento(`${nombre.value} asignado a ${persona}`, { detalle: obraNombre(props.obraId), to: `/obras/${props.obraId}/${props.module}`, dominio: 'calidad' });
  confirmado(`${nombre.value} asignado a ${persona}`, {
    deshacer: () => anotarSeguimiento(props.obraId, props.module, props.recordId, 'Asignación deshecha', { patch: { asignado: antes } }),
  });
}

// Responder (RDI) o resolución (adicional)
const respuesta = reactive({ texto: '', resolucion: 'aprobado', montoAprobado: props.values.monto_uf ?? '' });
const guardando = ref(false);
async function responder() {
  if (!respuesta.texto.trim()) { toast.error('Escribe la respuesta antes de guardarla.'); return; }
  guardando.value = true;
  const hoy = new Date().toISOString().slice(0, 10);
  const patch = esRdi.value
    ? { estado: 'respondida', fecha_respuesta: hoy }
    : { estado: respuesta.resolucion, monto_aprobado_uf: respuesta.resolucion === 'aprobado' ? Number(respuesta.montoAprobado) || 0 : null };
  try {
    await api.put(`${props.apiBase}/${props.recordId}`, { ...props.values, ...patch });
    const accion = esRdi.value ? 'Respuesta registrada' : `Mandante ${respuesta.resolucion === 'aprobado' ? `aprobó ${uf(patch.monto_aprobado_uf)}` : 'rechazó el adicional'}`;
    anotarSeguimiento(props.obraId, props.module, props.recordId, accion, { nota: respuesta.texto.trim(), patch: { estado: 'respondido' } });
    registrarEvento(`${nombre.value}: ${accion.toLowerCase()}`, { detalle: obraNombre(props.obraId), to: `/obras/${props.obraId}/${props.module}`, dominio: 'calidad' });
    toast.success(accion, { description: nombre.value });
    respuesta.texto = '';
    emit('changed', patch);
  } catch (e) {
    toast.error(e.message || 'No fue posible guardar la respuesta.');
  } finally {
    guardando.value = false;
  }
}

// Cerrar y reabrir
const notaCierre = ref('');
function cerrar() {
  anotarSeguimiento(props.obraId, props.module, props.recordId, 'Cerrado', { nota: notaCierre.value.trim(), patch: { estado: 'cerrado' } });
  registrarEvento(`${nombre.value} cerrado`, { detalle: obraNombre(props.obraId), to: `/obras/${props.obraId}/${props.module}`, dominio: 'calidad' });
  confirmado(`${nombre.value} cerrado`, { deshacer: reabrir });
  notaCierre.value = '';
  emit('changed');
}
function reabrir() {
  seguimiento(props.obraId, props.module, props.recordId);
  anotarSeguimiento(props.obraId, props.module, props.recordId, 'Reabierto', { patch: { estado: 'respondido' } });
  emit('changed');
}
</script>

<template>
  <section class="dom-calidad flex flex-col gap-4 border-t border-border pt-4" :aria-label="`Seguimiento de ${nombre}`" data-testid="seguimiento-panel">
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-base font-semibold text-fg">Seguimiento</h3>
      <StatusPill
        :label="diasVencida ? `Vencida · ${PILL[estado].label.toLowerCase()}` : PILL[estado].label"
        :tone="diasVencida ? 'bad' : PILL[estado].tone"
        data-testid="seguimiento-estado"
      />
    </div>
    <p v-if="diasVencida" class="notice notice-bad" data-testid="seguimiento-vencida">
      Vencida hace {{ plural(diasVencida, 'día', 'días') }}: el plazo de respuesta era el {{ fecha(values.fecha_tope_respuesta) }}.
    </p>

    <template v-if="estado !== 'cerrado'">
      <form class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2" @submit.prevent="asignar">
        <div class="grid gap-1.5">
          <Label for="seg-asignado" class="text-xs">Asignar a</Label>
          <Input id="seg-asignado" v-model="asignado" placeholder="Nombre de quien lo gestiona" list="seg-personas" />
          <datalist id="seg-personas">
            <option value="Andrés Morales" />
            <option value="Rodrigo Fuentes" />
            <option value="Oficina técnica" />
          </datalist>
        </div>
        <Button type="submit" variant="outline" :disabled="!asignado.trim()">
          <UserRoundCheck aria-hidden="true" />
          Asignar
        </Button>
      </form>

      <form v-if="estado !== 'respondido'" class="grid gap-2" @submit.prevent="responder">
        <Label for="seg-respuesta" class="text-xs">{{ esRdi ? 'Respuesta del mandante' : 'Resolución del mandante' }}</Label>
        <Textarea id="seg-respuesta" v-model="respuesta.texto" rows="3" :placeholder="esRdi ? 'Qué respondió y por qué medio' : 'Detalle de la resolución'" />
        <div v-if="!esRdi" class="grid grid-cols-2 gap-2">
          <div class="grid gap-1.5">
            <Label for="seg-resolucion" class="text-xs">Resultado</Label>
            <NativeSelect id="seg-resolucion" v-model="respuesta.resolucion" :options="[['aprobado', 'Aprobado'], ['rechazado', 'Rechazado']]" />
          </div>
          <div v-if="respuesta.resolucion === 'aprobado'" class="grid gap-1.5">
            <Label for="seg-monto" class="text-xs">Monto aprobado UF</Label>
            <NumberInput id="seg-monto" v-model="respuesta.montoAprobado" />
          </div>
        </div>
        <div>
          <Button type="submit" :disabled="guardando" :pending="guardando">
            <MessageSquareReply aria-hidden="true" />
            {{ esRdi ? 'Registrar respuesta' : 'Registrar resolución' }}
          </Button>
        </div>
      </form>

      <form v-else class="grid gap-2" @submit.prevent="cerrar">
        <Label for="seg-cierre" class="text-xs">Nota de cierre (opcional)</Label>
        <Input id="seg-cierre" v-model="notaCierre" placeholder="Ej.: se incorporó al plano rev C" />
        <div>
          <Button type="submit">
            <CircleCheck aria-hidden="true" />
            Cerrar {{ esRdi ? 'RDI' : 'adicional' }}
          </Button>
        </div>
      </form>
    </template>
    <div v-else>
      <Button variant="outline" @click="reabrir">
        <RotateCcw aria-hidden="true" />
        Reabrir
      </Button>
    </div>

    <EventTimeline :items="timeline" :label="`Línea de tiempo de ${esRdi ? 'la RDI' : 'el adicional'}`" />
  </section>
</template>
