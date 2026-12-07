<script setup>
// Cifra animada: cuenta de 0 al valor la primera vez (en sincronía con su gráfico si hay `entrada`) y luego transiciona con NumberFlow.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import NumberFlow from '@number-flow/vue';
import { num } from '@/lib/format';
import { EASE_CSS, countTo, useReducedMotion } from '@/lib/motion';
import { DATA } from '@/lib/chartMotion';

const props = defineProps({
  value: { type: Number, default: null },
  decimals: { type: Number, default: 0 },
  prefix: { type: String, default: '' },
  suffix: { type: String, default: '' },
  // false: no cuenta desde 0 al montar (solo anima cambios).
  fromZero: { type: Boolean, default: true },
  // Entrada compartida con un gráfico ({ mostrar, animar, retraso }).
  entrada: { type: Object, default: null },
  // Duración de la cuenta (ms): la del gráfico que acompaña.
  duration: { type: Number, default: DATA },
});

const reduced = useReducedMotion();
const has = computed(() => typeof props.value === 'number' && Number.isFinite(props.value));
const conEntrada = computed(() => Boolean(props.entrada));
const listo = () => (conEntrada.value ? props.entrada.mostrar.value : true);

// La cuenta de entrada ocurre una vez: con entrada, si el gráfico está entrando; sin ella, si fromZero.
const debeContar = () => (conEntrada.value ? props.entrada.animar.value : props.fromZero && !reduced.value);
const pendiente = ref(conEntrada.value ? !props.entrada.mostrar.value || props.entrada.animar.value : props.fromZero && !reduced.value);
const contando = ref(pendiente.value);
const cuenta = ref(0);
const shown = ref(pendiente.value ? 0 : props.value ?? 0);
let control = null;
let asignado = !pendiente.value && has.value;
let turno = 0;

function sync() {
  if (!has.value || !listo()) return;
  if (pendiente.value) {
    pendiente.value = false;
    if (debeContar() && props.value !== 0) {
      contando.value = true;
      const delay = conEntrada.value ? props.entrada.retraso.value : 0;
      const mio = ++turno;
      control = countTo(0, props.value, v => { cuenta.value = v; }, props.duration / 1000, delay / 1000);
      const fin = () => {
        if (mio !== turno) return;
        shown.value = props.value;
        contando.value = false;
      };
      const termina = control?.finished || control;
      if (termina?.then) termina.then(fin, fin);
      else fin();
      asignado = true;
      return;
    }
    shown.value = props.value;
    contando.value = false;
    asignado = true;
    return;
  }
  if (!asignado) {
    // Primer valor de un gráfico que ya entró (volver a la vista): aparece fijo.
    shown.value = props.value;
    asignado = true;
    return;
  }
  if (contando.value) {
    // Si llega otro valor durante la cuenta, sigue desde donde va hasta el nuevo.
    control?.stop?.();
    const mio = ++turno;
    control = countTo(cuenta.value, props.value, v => { cuenta.value = v; }, (props.duration * 0.6) / 1000, 0);
    const fin = () => {
      if (mio !== turno) return;
      shown.value = props.value;
      contando.value = false;
    };
    const termina = control?.finished || control;
    if (termina?.then) termina.then(fin, fin);
    else fin();
    return;
  }
  requestAnimationFrame(() => { shown.value = props.value; });
}
onMounted(sync);
watch(() => props.value, sync);
if (props.entrada) watch(props.entrada.mostrar, sync);
onBeforeUnmount(() => control?.stop?.());

const format = computed(() => ({
  minimumFractionDigits: props.decimals,
  maximumFractionDigits: props.decimals,
}));
// Actualizaciones: la duración de datos con el ease enfático de la casa.
const timing = computed(() => ({ duration: props.duration, easing: EASE_CSS }));
const opacityTiming = { duration: 350, easing: 'ease-out' };
const text = computed(() => (has.value ? `${props.prefix}${num(props.value, props.decimals)}${props.suffix}` : '—'));
const textoCuenta = computed(() => `${props.prefix}${num(cuenta.value, props.decimals)}${props.suffix}`);
</script>

<template>
  <span v-if="has" class="animated-number tabular-nums" :data-value="text">
    <span class="sr-only">{{ text }}</span>
    <span v-if="contando" aria-hidden="true">{{ textoCuenta }}</span>
    <NumberFlow
      v-else
      aria-hidden="true"
      :value="shown"
      locales="es-CL"
      :format="format"
      :prefix="prefix"
      :suffix="suffix"
      :transform-timing="timing"
      :spin-timing="timing"
      :opacity-timing="opacityTiming"
      :will-change="false"
    />
  </span>
  <span v-else>—</span>
</template>

<style scoped>
.animated-number {
  display: inline-flex;
  align-items: baseline;
}
</style>
