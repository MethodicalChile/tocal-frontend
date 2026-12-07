<script setup>
// Detalle de un EDP: partidas, cálculo UF a CLP, aprobación e historial. Al enviarlo, el monto en la API pasa a ser el subtotal.
import { computed, reactive, ref } from 'vue';
import { toast } from 'vue-sonner';
import { Plus, Send, Check, X, Undo2, Trash2 } from '@lucide/vue';
import { api } from '@/lib/api';
import { state } from '@/lib/state';
import { clp, num, uf } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import NumberInput from '@/components/app/NumberInput.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import EventTimeline from '@/components/app/EventTimeline.vue';
import { EDP_ESTADOS, edpLocal, guardarEdpLocal, moverEdp, totalesEdp, confirmado } from '@/maquetas/flujos';

const props = defineProps({
  obraId: { type: String, required: true },
  recordId: { type: [String, Number], required: true },
  values: { type: Object, required: true }, // numero, periodo, monto_uf…
  payments: { type: Object, default: null },
  apiBase: { type: String, required: true },
});
const emit = defineEmits(['changed']);

const p = props.payments || {};
// Sin partidas, el monto UF del EDP entra como partida única.
const montoInformado = Number(props.values.monto_uf) || 0;
const defaults = {
  numero: props.values.numero,
  periodo: props.values.periodo,
  partidas: montoInformado > 0 ? [{ id: 'pt-monto', descripcion: `Monto informado${props.values.periodo ? ` de ${String(props.values.periodo).toLowerCase()}` : ''}`, montoUf: montoInformado }] : [],
  ufValor: Number(p.uf_valor_clp) || '',
  retencionPct: p.cursado && p.retencion_uf ? Math.round((p.retencion_uf / p.cursado) * 1000) / 10 : 5,
  anticipoPct: p.contrato && p.anticipo ? Math.round((p.anticipo / p.contrato) * 1000) / 10 : 0,
};

const edp = computed(() => edpLocal(props.obraId, props.recordId));
const data = computed(() => edp.value || defaults);
// Estado: sin flujo local manda el de la API.
const API_ESTADOS = {
  en_revision: { label: 'En revisión', tone: 'warn' },
  facturado: { label: 'Facturado', tone: 'ok' },
  pagado: { label: 'Pagado', tone: 'ok' },
};
const apiEstado = computed(() => String(props.values.estado || ''));
const estado = computed(() => edp.value?.estado || (['facturado', 'pagado'].includes(apiEstado.value) ? apiEstado.value : 'borrador'));
const estadoPill = computed(() => (estado.value === 'borrador'
  ? API_ESTADOS[apiEstado.value] || EDP_ESTADOS.borrador
  : EDP_ESTADOS[estado.value] || API_ESTADOS[estado.value] || EDP_ESTADOS.borrador));
const editable = computed(() => estado.value === 'borrador' || estado.value === 'rechazado');
const totales = computed(() => totalesEdp(data.value));

function persist(patch, accion) {
  guardarEdpLocal(props.obraId, props.recordId, { numero: props.values.numero, periodo: props.values.periodo, ...data.value, ...patch }, accion);
}

// Partida nueva
const nueva = reactive({ descripcion: '', montoUf: '' });
const nuevaError = ref('');
function agregarPartida() {
  nuevaError.value = '';
  if (!nueva.descripcion.trim()) { nuevaError.value = 'Escribe la descripción de la partida.'; return; }
  const monto = Number(nueva.montoUf);
  if (!Number.isFinite(monto) || monto <= 0) { nuevaError.value = 'El monto debe ser mayor que cero.'; return; }
  const partida = { id: `pt-${Date.now()}`, descripcion: nueva.descripcion.trim(), montoUf: monto };
  persist({ partidas: [...data.value.partidas, partida] }, `Partida agregada: ${partida.descripcion}`);
  nueva.descripcion = '';
  nueva.montoUf = '';
}

function quitarPartida(partida) {
  const antes = [...data.value.partidas];
  persist({ partidas: antes.filter(x => x.id !== partida.id) }, `Partida quitada: ${partida.descripcion}`);
  confirmado('Partida quitada', { descripcion: partida.descripcion, deshacer: () => persist({ partidas: antes }, `Partida restaurada: ${partida.descripcion}`) });
}

function ajustar(campo, valor, etiqueta) {
  if (Number(data.value[campo]) === Number(valor)) return;
  persist({ [campo]: valor }, `${etiqueta}: ${num(valor, campo === 'ufValor' ? 2 : 1)}`);
}

// Flujo de aprobación
const enviando = ref(false);
const rechazoOpen = ref(false);
const motivo = ref('');

async function enviar() {
  if (!data.value.partidas.length) { toast.error('Agrega al menos una partida antes de enviar.'); return; }
  enviando.value = true;
  try {
    if (!edp.value) persist({}, 'Borrador creado');
    // El monto del EDP en la lista queda con el subtotal de las partidas.
    await api.put(`${props.apiBase}/${props.recordId}`, { ...props.values, monto_uf: totales.value.subtotal });
    moverEdp(props.obraId, props.recordId, 'en_aprobacion', `Subtotal ${uf(totales.value.subtotal)}`);
    emit('changed');
  } catch (e) {
    toast.error(e.message || 'No fue posible enviar el EDP.');
  } finally {
    enviando.value = false;
  }
}

// Visación del ITO y aprobación del mandante: dos pasos separados, cada uno con su firma.
const mandante = computed(() => state.obras.find(o => String(o.id) === String(props.obraId))?.mandante || 'el mandante');
function visar() {
  moverEdp(props.obraId, props.recordId, 'visado_ito', 'Visación del ITO registrada');
  emit('changed');
}
function aprobar() {
  moverEdp(props.obraId, props.recordId, 'aprobado', `Aprobación de ${mandante.value}`);
  emit('changed');
}

function rechazar() {
  if (!motivo.value.trim()) return;
  moverEdp(props.obraId, props.recordId, 'rechazado', motivo.value.trim());
  rechazoOpen.value = false;
  motivo.value = '';
}

// Pasos del flujo para la franja de avance del EDP.
const PASOS = [
  { key: 'en_aprobacion', label: 'Presentado al ITO' },
  { key: 'visado_ito', label: 'Visado por el ITO' },
  { key: 'aprobado', label: 'Aprobado por el mandante' },
  { key: 'facturado', label: 'Facturado' },
];
const pasoActual = computed(() => {
  const i = PASOS.findIndex(s => s.key === estado.value);
  if (estado.value === 'pagado') return PASOS.length;
  return i;
});

function volverBorrador() {
  moverEdp(props.obraId, props.recordId, 'borrador');
}

// Descuentos con signo menos solo si hay monto: nunca "-0,00" ni "$-0".
const menos = v => (Math.abs(Number(v) || 0) < 0.005 ? 0 : -v);
const filas = computed(() => [
  ['Subtotal partidas', totales.value.subtotal, totales.value.subtotalClp, ''],
  [`Retención (${num(data.value.retencionPct, 1)} %)`, menos(totales.value.retencion), menos(totales.value.retencionClp), totales.value.retencion ? 'text-bad' : ''],
  [`Amortización anticipo (${num(data.value.anticipoPct, 1)} %)`, menos(totales.value.anticipo), menos(totales.value.anticipoClp), totales.value.anticipo ? 'text-bad' : ''],
]);
const sinUf = computed(() => !(Number(data.value.ufValor) > 0));
const clpOGuion = v => (sinUf.value ? '—' : clp(v));
</script>

<template>
  <section class="dom-finanzas flex flex-col gap-4 border-t border-border pt-4" aria-label="Partidas y aprobación del EDP" data-testid="edp-panel">
    <div class="flex items-center justify-between gap-2">
      <h3 class="text-base font-semibold text-fg">Partidas del EDP N.º {{ values.numero }}</h3>
      <StatusPill :status="estado" :label="estadoPill.label" :tone="estadoPill.tone" data-testid="edp-estado" />
    </div>

    <ul v-if="data.partidas.length" v-auto-animate class="flex flex-col divide-y divide-border rounded-md border border-border" data-testid="edp-partidas">
      <li v-for="pt in data.partidas" :key="pt.id" class="flex h-9 items-center gap-2 px-3 text-sm">
        <span class="min-w-0 flex-1 truncate text-fg">{{ pt.descripcion }}</span>
        <span class="font-mono tabular-nums text-fg">{{ uf(pt.montoUf) }}</span>
        <Button v-if="editable" variant="ghost" size="icon-sm" :aria-label="`Quitar partida ${pt.descripcion}`" @click="quitarPartida(pt)">
          <Trash2 aria-hidden="true" />
        </Button>
      </li>
    </ul>
    <p v-else class="rounded-md border border-dashed border-border px-3 py-3 text-sm text-muted-fg">Sin partidas. Agrega la primera para calcular el estado de pago.</p>

    <form v-if="editable" class="grid grid-cols-[minmax(0,1fr)_8rem_auto] items-end gap-2" @submit.prevent="agregarPartida">
      <div class="grid gap-1.5">
        <Label for="edp-partida" class="text-xs">Partida</Label>
        <Input id="edp-partida" v-model="nueva.descripcion" placeholder="Ej.: Radier de islas" />
      </div>
      <div class="grid gap-1.5">
        <Label for="edp-partida-uf" class="text-xs">Monto UF</Label>
        <NumberInput id="edp-partida-uf" v-model="nueva.montoUf" />
      </div>
      <Button type="submit" variant="outline">
        <Plus aria-hidden="true" />
        Agregar
      </Button>
      <p v-if="nuevaError" role="alert" class="col-span-3 text-xs text-bad">{{ nuevaError }}</p>
    </form>

    <div class="grid grid-cols-3 gap-2">
      <div class="grid gap-1.5">
        <Label for="edp-uf" class="text-xs">Valor UF (CLP)</Label>
        <NumberInput id="edp-uf" :model-value="data.ufValor" :disabled="!editable" @update:model-value="v => ajustar('ufValor', v, 'Valor UF')" />
      </div>
      <div class="grid gap-1.5">
        <Label for="edp-ret" class="text-xs">Retención %</Label>
        <NumberInput id="edp-ret" :decimals="1" :model-value="data.retencionPct" :disabled="!editable" @update:model-value="v => ajustar('retencionPct', v, 'Retención %')" />
      </div>
      <div class="grid gap-1.5">
        <Label for="edp-ant" class="text-xs">Anticipo %</Label>
        <NumberInput id="edp-ant" :decimals="1" :model-value="data.anticipoPct" :disabled="!editable" @update:model-value="v => ajustar('anticipoPct', v, 'Anticipo %')" />
      </div>
    </div>

    <table class="w-full text-sm" data-testid="edp-totales">
      <caption class="sr-only">Cálculo del estado de pago en UF y pesos</caption>
      <thead>
        <tr class="text-xs text-muted-fg">
          <th scope="col" class="py-1 text-left font-normal">Concepto</th>
          <th scope="col" class="py-1 text-right font-normal">UF</th>
          <th scope="col" class="py-1 text-right font-normal">CLP</th>
        </tr>
      </thead>
      <tbody class="tabular-nums">
        <tr v-for="[label, u, c, cls] in filas" :key="label" class="border-t border-border">
          <th scope="row" class="py-1.5 text-left font-normal text-fg-2">{{ label }}</th>
          <td class="py-1.5 text-right font-mono" :class="cls">{{ num(u, 2) }}</td>
          <td class="py-1.5 text-right font-mono" :class="cls">{{ clpOGuion(c) }}</td>
        </tr>
        <tr class="border-t border-border-strong">
          <th scope="row" class="py-1.5 text-left font-medium text-fg">Neto a pagar</th>
          <td class="py-1.5 text-right font-mono font-semibold text-fg" data-testid="edp-neto-uf">{{ num(totales.neto, 2) }}</td>
          <td class="py-1.5 text-right font-mono font-semibold text-fg">{{ clpOGuion(totales.netoClp) }}</td>
        </tr>
        <tr class="text-xs text-muted-fg">
          <th scope="row" class="py-1 text-left font-normal">IVA 19 % · total con IVA</th>
          <td />
          <td class="py-1 text-right font-mono">{{ clpOGuion(totales.ivaClp) }} · {{ clpOGuion(totales.totalClp) }}</td>
        </tr>
      </tbody>
    </table>

    <!-- Flujo: presentado al ITO, visado, aprobado por el mandante y facturado. -->
    <ol class="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4" aria-label="Flujo de aprobación del EDP" data-testid="edp-flujo">
      <li v-for="(s, i) in PASOS" :key="s.key" class="flex min-w-0 flex-col gap-1.5">
        <span
          class="h-1 rounded-full"
          :class="pasoActual >= i && pasoActual >= 0 ? 'bg-dom' : 'bg-muted'"
          aria-hidden="true"
        />
        <span class="text-xs" :class="pasoActual === i ? 'font-medium text-fg' : 'text-muted-fg'">
          {{ s.label }}<span v-if="pasoActual === i" class="sr-only"> (paso actual)</span>
        </span>
      </li>
    </ol>
    <p v-if="estado === 'rechazado'" class="text-xs text-bad">El ITO lo devolvió con observaciones. Corrige las partidas y vuelve a presentarlo.</p>

    <div class="flex flex-wrap gap-2">
      <Button v-if="editable" :disabled="enviando || !data.partidas.length" :pending="enviando" aria-describedby="edp-envio-aviso" @click="enviar">
        <Send aria-hidden="true" />
        Presentar al ITO
      </Button>
      <p v-if="editable && !data.partidas.length" id="edp-envio-aviso" class="self-center text-xs text-muted-fg">Agrega al menos una partida para presentarlo.</p>
      <Button v-if="estado === 'en_aprobacion'" @click="visar">
        <Check aria-hidden="true" />
        Registrar visación del ITO
      </Button>
      <Button v-if="estado === 'visado_ito'" @click="aprobar">
        <Check aria-hidden="true" />
        Registrar aprobación del mandante
      </Button>
      <Button v-if="estado === 'en_aprobacion' || estado === 'visado_ito'" variant="outline" @click="rechazoOpen = !rechazoOpen">
        <X aria-hidden="true" />
        Devolver con observaciones
      </Button>
      <Button v-if="estado === 'en_aprobacion'" variant="ghost" @click="volverBorrador">
        <Undo2 aria-hidden="true" />
        Retirar presentación
      </Button>
    </div>
    <p v-if="estado === 'visado_ito'" class="text-xs text-muted-fg">Falta la aprobación de {{ mandante }} para facturar.</p>
    <form v-if="rechazoOpen" class="grid gap-2" @submit.prevent="rechazar">
      <Label for="edp-motivo" class="text-xs">Observaciones del ITO o del mandante</Label>
      <Textarea id="edp-motivo" v-model="motivo" rows="2" placeholder="Qué hay que corregir" />
      <div class="flex gap-2">
        <Button type="submit" variant="outline" :disabled="!motivo.trim()">Confirmar devolución</Button>
        <Button type="button" variant="ghost" @click="rechazoOpen = false">Cancelar</Button>
      </div>
    </form>

    <EventTimeline :items="edp?.historial || []" label="Historial del EDP" empty-text="Aún no hay movimientos. Agrega partidas y preséntalo al ITO." />
  </section>
</template>
