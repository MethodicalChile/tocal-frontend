<script setup>
// Loader con el isotipo Tocal armándose como una obra (1,8 s, solo CSS). El JS maneja umbral de 250 ms, aviso a los 8 s, error y sin conexión.
// Variantes: pantalla (64 px), bloque (32 px) y linea (16 px).
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { RouterLink } from 'vue-router';
import { carga, enRelevo } from '@/lib/carga';

const props = defineProps({
  variante: { type: String, default: 'bloque' },
  texto: { type: String, default: 'Cargando' },
  error: { type: [String, Boolean, Object], default: '' },
  // Mensaje concreto del error; sin él se arma desde el texto: "Cargando EDP" → "No se pudo cargar EDP".
  textoError: { type: String, default: '' },
  volver: { type: Boolean, default: false },
  retraso: { type: Number, default: 250 },
  alto: { type: String, default: '' },
});
const emit = defineEmits(['reintentar']);

const CICLO = 1800;
const LENTO = 8000;
const id = Symbol('carga');
const raiz = ref(null);
const visible = ref(props.retraso <= 0 || (props.variante !== 'linea' && enRelevo()));
const lento = ref(false);
const enLinea = ref(typeof navigator === 'undefined' || navigator.onLine !== false);
const oculto = ref(false);
const fuera = ref(false);
let tVisible = 0;
let tLento = 0;
let inicio = 0;
let io = null;

const linea = computed(() => props.variante === 'linea');
const hayError = computed(() => Boolean(props.error));
const detalle = computed(() => (typeof props.error === 'string' ? props.error : props.error?.message || ''));
const tituloError = computed(() => props.textoError || (/^cargando\s/i.test(props.texto)
  ? props.texto.replace(/^cargando\s+/i, 'No se pudo cargar ')
  : 'No se pudo cargar'));
const animado = computed(() => visible.value && !hayError.value && !linea.value);
// Si varias partes cargan juntas, solo la primera dibuja el logo; el resto guarda su alto.
const lider = computed(() => linea.value || hayError.value || carga.activos[0] === id);

function soltar() {
  const i = carga.activos.indexOf(id);
  if (i >= 0) carga.activos.splice(i, 1);
}
watch(animado, si => {
  if (si) {
    inicio = performance.now();
    if (!carga.activos.includes(id)) carga.activos.push(id);
  } else soltar();
}, { immediate: true });

function armarLento() {
  window.clearTimeout(tLento);
  lento.value = false;
  if (!linea.value && !hayError.value) tLento = window.setTimeout(() => { lento.value = true; }, LENTO);
}
watch(hayError, armarLento);

function reintentar() {
  emit('reintentar');
  armarLento();
}
const alVolver = () => {
  const reintentarSolo = !enLinea.value;
  enLinea.value = true;
  if (reintentarSolo && !linea.value) reintentar();
};
const alCaer = () => { enLinea.value = false; };
const alCambiarPestana = () => { oculto.value = document.hidden; };

onMounted(() => {
  if (!visible.value) tVisible = window.setTimeout(() => { visible.value = true; }, props.retraso);
  armarLento();
  window.addEventListener('online', alVolver);
  window.addEventListener('offline', alCaer);
  document.addEventListener('visibilitychange', alCambiarPestana);
  if (!linea.value && 'IntersectionObserver' in window) {
    io = new IntersectionObserver(([e]) => { fuera.value = !e.isIntersecting; });
    io.observe(raiz.value);
  }
});

// Salida: una copia quieta del loader se desvanece encima del contenido ya montado (160 ms).
function fundidoSalida() {
  const el = raiz.value;
  if (!animado.value || !lider.value || !el?.isConnected) return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const r = el.getBoundingClientRect();
  if (!r.height || r.bottom < 0 || r.top > window.innerHeight) return;
  const copia = el.cloneNode(true);
  copia.removeAttribute('role');
  copia.removeAttribute('aria-live');
  copia.setAttribute('aria-hidden', 'true');
  copia.classList.add('is-saliendo');
  copia.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;min-height:0;margin:0;z-index:5;pointer-events:none;--t:-${Math.round((performance.now() - inicio) % CICLO)}ms`;
  document.body.appendChild(copia);
  window.setTimeout(() => copia.remove(), 200);
}

onBeforeUnmount(() => {
  fundidoSalida();
  window.clearTimeout(tVisible);
  window.clearTimeout(tLento);
  window.removeEventListener('online', alVolver);
  window.removeEventListener('offline', alCaer);
  document.removeEventListener('visibilitychange', alCambiarPestana);
  io?.disconnect();
  soltar();
});
</script>

<template>
  <component
    :is="linea ? 'span' : 'div'"
    ref="raiz"
    role="status"
    aria-live="polite"
    :aria-busy="!hayError || undefined"
    :class="['tocal-loader', `tocal-loader--${variante}`, { 'is-visible': visible || hayError, 'is-error': hayError, 'is-pausado': oculto || fuera }]"
    :style="alto ? { minHeight: alto } : null"
    :data-carga="hayError ? 'error' : visible ? 'visible' : 'espera'"
  >
    <template v-if="visible || hayError">
      <svg v-if="lider" class="tocal-loader__logo" viewBox="26 4 113 158" aria-hidden="true" focusable="false">
        <g class="tl-obra">
          <path class="tl-remate" d="M78 25.2 116 4.5V74.4L89 59V31.2L78 37.4Z" />
          <path class="tl-c" d="M45 62.3 82 41.1V90.3L64 80V159.3H45Z" />
          <path class="tl-s" d="M89 65.3 126.5 85.6V159.3H107V98.3L89 88Z" />
          <path class="tl-o" d="M64 80 102 101.7V159.3H64Z" />
          <path class="tl-base" d="M27 161.5Q82.5 146.5 138 161.5 82.5 157.7 27 161.5Z" />
        </g>
      </svg>
      <template v-if="hayError">
        <p role="alert" class="tocal-loader__titulo">{{ enLinea ? tituloError : 'Sin conexión. Reintentaremos al volver' }}</p>
        <p v-if="enLinea && detalle && detalle !== tituloError" class="tocal-loader__texto">{{ detalle }}</p>
        <div class="tocal-loader__acciones">
          <button type="button" class="tl-boton" @click="reintentar">Reintentar</button>
          <RouterLink v-if="volver" to="/" class="tl-boton tl-boton--sec">Volver al panel</RouterLink>
        </div>
      </template>
      <template v-else-if="!linea">
        <p class="tocal-loader__texto">{{ enLinea ? texto : 'Sin conexión. Reintentaremos al volver' }}</p>
        <template v-if="lento && enLinea">
          <p class="tocal-loader__texto">Está tardando más de lo normal</p>
          <button type="button" class="tl-boton" @click="reintentar">Reintentar</button>
        </template>
      </template>
    </template>
  </component>
</template>

<style>
.tocal-loader { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 16px; text-align: center; color: var(--muted-fg); font-size: 14px; line-height: 20px; }
.tocal-loader--pantalla { min-height: max(320px, calc(100svh - 15rem)); gap: 12px; }
.tocal-loader--bloque { min-height: 160px; }
.tocal-loader--linea { display: inline-flex; flex: none; width: 16px; height: 16px; padding: 0; color: inherit; }
.tocal-loader__logo { display: block; width: auto; height: 64px; overflow: visible; }
.tocal-loader--bloque .tocal-loader__logo { height: 32px; }
.tocal-loader--linea .tocal-loader__logo { height: 16px; }
.tocal-loader p { margin: 0; max-width: 40ch; }
.tocal-loader__titulo { color: var(--fg); font-weight: 500; }
.tocal-loader__acciones { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
.tl-boton { display: inline-flex; align-items: center; height: 32px; padding: 0 12px; border: 1px solid var(--border); border-radius: 6px; background: var(--surface); color: var(--fg); font-weight: 500; cursor: pointer; }
.tl-boton:hover { background: var(--canvas); }
.tl-boton:focus-visible { outline: 2px solid var(--brand-orange); outline-offset: 2px; }
.tl-boton--sec { border-color: transparent; background: none; }

.tl-remate, .tl-o, .tl-base { fill: var(--brand-orange); }
.tl-c { fill: var(--brand-concrete); }
.tl-s { fill: var(--brand-steel); }
/* En un botón el isotipo va en el color del texto: sobre el naranjo primario no se perdería. */
.tocal-loader--linea path { fill: currentColor; }
.is-error .tl-obra path { fill: #a8a8a8; }
.dark .is-error .tl-obra path { fill: #6f6f6f; }

@media (prefers-reduced-motion: no-preference) {
  .tocal-loader.is-visible { animation: tocal-carga-entra 160ms cubic-bezier(0.2, 0, 0, 1) both; }
  .tocal-loader.is-saliendo { animation-direction: reverse; }
  .tl-obra, .tl-obra path { animation: 1800ms cubic-bezier(0.16, 1, 0.3, 1) var(--t, 0ms) infinite both; }
  /* Salida del ciclo: fundido limpio con el ease de salida, sin desarmar pieza por pieza. */
  .tl-obra { animation-name: tocal-carga-ciclo; animation-timing-function: cubic-bezier(0.2, 0, 0, 1); will-change: opacity; }
  .tl-obra .tl-base { animation-name: tocal-carga-terreno; }
  .tl-obra .tl-c { animation-name: tocal-carga-piso-1; }
  .tl-obra .tl-s { animation-name: tocal-carga-piso-2; }
  .tl-obra .tl-o { animation-name: tocal-carga-piso-3; }
  .tl-obra .tl-remate { animation-name: tocal-carga-remate; will-change: transform, opacity; }
  .is-error .tl-obra, .is-error .tl-obra path { animation: none; will-change: auto; }
  .is-pausado .tl-obra, .is-pausado path, .is-saliendo .tl-obra, .is-saliendo path { animation-play-state: paused; }
}

@media (prefers-reduced-motion: reduce) {
  .tocal-loader, .tocal-loader * { transition: none; }
}

/* 1,8 s: terreno, pisos, remate, pausa y fundido de salida. */
@keyframes tocal-carga-terreno {
  0% { clip-path: inset(0 100% 0 0); }
  20%, 100% { clip-path: inset(0 0 0 0); }
}
@keyframes tocal-carga-piso-1 {
  0%, 14% { clip-path: inset(100% 0 0 0); }
  36%, 100% { clip-path: inset(0 0 0 0); }
}
@keyframes tocal-carga-piso-2 {
  0%, 22% { clip-path: inset(100% 0 0 0); }
  44%, 100% { clip-path: inset(0 0 0 0); }
}
@keyframes tocal-carga-piso-3 {
  0%, 30% { clip-path: inset(100% 0 0 0); }
  52%, 100% { clip-path: inset(0 0 0 0); }
}
@keyframes tocal-carga-remate {
  0%, 50% { opacity: 0; transform: translateY(-14px); }
  66%, 100% { opacity: 1; transform: translateY(0); }
}
@keyframes tocal-carga-ciclo {
  0%, 84% { opacity: 1; }
  96%, 100% { opacity: 0; }
}
@keyframes tocal-carga-entra {
  from { opacity: 0; }
  to { opacity: 1; }
}
</style>
