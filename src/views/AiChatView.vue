<script setup>
// Asistente IA. Sin motor configurado, el compositor queda deshabilitado con un aviso.
import TocalLoader from '@/components/brand/TocalLoader.vue';
import TocalLogo from '@/components/brand/TocalLogo.vue';
import IaFondo from '@/components/ia/IaFondo.vue';
import IaRespuesta from '@/components/ia/IaRespuesta.vue';
import IaCompositor from '@/components/ia/IaCompositor.vue';
import { computed, nextTick, onMounted, ref } from 'vue';
import { Check, Copy, FileSignature, Plus, RotateCcw, ShieldCheck, TrendingUp, Users } from '@lucide/vue';
import { api } from '../lib/api';
import { num, plural } from '../lib/format';
import { documentsApi } from '../modules/administration/services/documentsApi';
import { state } from '../lib/state';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';

const messages = ref([]);
const inputText = ref('');
const loading = ref(false);
const feedEnd = ref(null);
const compositor = ref(null);
const copiedId = ref(null);
const aiConfig = ref(null);
const notConfigured = ref(false);
const selectedObra = ref('todas');

const SUGGESTIONS = [
  ['Avance y dotación', '¿Cuál es el estado actual de avance y dotación de las obras activas?', TrendingUp],
  ['Vencimientos laborales', '¿Qué alertas de contratos y vencimientos laborales tenemos en los próximos 30 días?', Users],
  ['Cumplimiento DS 44', '¿Cómo se encuentra el cumplimiento preventivo del DS 44 y el dossier FUF?', ShieldCheck],
  ['Art. 159 N.º 4', '¿Cuáles son las reglas del Art. 159 N.º 4 del Código del Trabajo para la conversión a contrato indefinido?', FileSignature],
];

// Dato vivo de cada sugerencia, de las fuentes del panel; si falla, muestra la consulta.
const hints = ref({});
async function loadHints() {
  const id = state.activeCompanyId;
  const [dash, venc, comp] = await Promise.all([
    api.getCached('/dashboard', 45000).catch(() => null),
    id ? documentsApi.weeklyExpirations(id, { dias: 30 }).catch(() => null) : null,
    id ? documentsApi.complianceDashboard(id).catch(() => null) : null,
  ]);
  const h = {};
  const activas = (dash?.cards || []).filter(c => c.obra?.activa !== false && c.state);
  if (activas.length) {
    const bajo = activas.filter(c => Number(c.state.variacion) < -0.0005).length;
    h['Avance y dotación'] = { text: bajo ? `${plural(bajo, 'obra', 'obras')} bajo lo programado` : 'Obras en línea con lo programado', tone: bajo ? 'bad' : '' };
  }
  const lista = Array.isArray(venc?.vencimientos) ? venc.vencimientos : null;
  if (lista) {
    const vencidos = lista.filter(v => Number(v.dias_restantes) < 0).length;
    const prox = lista.filter(v => Number(v.dias_restantes) >= 0 && Number(v.dias_restantes) <= 30).length;
    h['Vencimientos laborales'] = { text: `${plural(prox, 'contrato vence', 'contratos vencen')} en 30 días${vencidos ? ` · ${num(vencidos)} vencido${vencidos === 1 ? '' : 's'}` : ''}`, tone: vencidos ? 'bad' : '' };
    if (venc?.en_zona_riesgo != null) h['Art. 159 N.º 4'] = { text: `${plural(Number(venc.en_zona_riesgo), 'trabajador', 'trabajadores')} en zona de riesgo`, tone: Number(venc.en_zona_riesgo) ? 'bad' : '' };
  }
  const k = comp?.kpis;
  if (k?.trabajadores_evaluados) {
    h['Cumplimiento DS 44'] = { text: `${num(k.trabajadores_habilitados_prev ?? 0)} de ${plural(Number(k.trabajadores_evaluados), 'trabajador habilitado', 'trabajadores habilitados')}`, tone: (k.trabajadores_habilitados_prev ?? 0) < k.trabajadores_evaluados ? 'warn' : '' };
  }
  hints.value = h;
}

const obraOptions = computed(() => [['todas', 'Toda la empresa'], ...state.obras.map(o => [o.id, o.nombre])]);
const obraLabel = computed(() => obraOptions.value.find(([v]) => String(v) === String(selectedObra.value))?.[1] || 'Toda la empresa');

// Saludo según la hora de Chile y el nombre de pila de la sesión (solo se muestra al mismo usuario).
const saludo = computed(() => {
  const h = Number(new Intl.DateTimeFormat('es-CL', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/Santiago' }).format(new Date()));
  const base = h >= 5 && h < 12 ? 'Buenos días' : h >= 12 && h < 20 ? 'Buenas tardes' : 'Buenas noches';
  const nombre = String(state.user?.name || '').trim().split(/\s+/)[0];
  return nombre ? `${base}, ${nombre}` : base;
});

const NO_KEY = /api[ _-]?key|no est[aá] configurad|not[_ ]configured/i;

// Sin API key: configured=false y sin motor alternativo (el motor local "demo_engine" sí responde).
function isUnconfigured(cfg) {
  if (!cfg) return false;
  if (cfg.configured === false && (!cfg.provider || cfg.provider === 'none')) return true;
  return NO_KEY.test(String(cfg.error || cfg.detail || ''));
}

async function loadConfig() {
  try {
    aiConfig.value = await api.get('/ai/config');
    notConfigured.value = isUnconfigured(aiConfig.value);
  } catch (err) {
    if (err?.status === 503 || NO_KEY.test(err?.message || '')) notConfigured.value = true;
  }
}
// Configuración y datos de las sugerencias en paralelo.
onMounted(() => { loadConfig(); loadHints(); });

const now = () => new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Santiago' });
const scrollToEnd = () => nextTick(() => feedEnd.value?.scrollIntoView({ block: 'end' }));

// Pide la respuesta con el historial actual (el último mensaje es la consulta del usuario).
async function ask(content) {
  loading.value = true;
  scrollToEnd();
  try {
    const res = await api.post('/ai/chat', {
      message: content,
      history: messages.value.slice(-8).map(m => ({ role: m.role, content: m.content })),
      empresa_id: state.activeCompanyId,
      obra_id: selectedObra.value !== 'todas' ? selectedObra.value : null,
    });
    messages.value.push({ id: `a_${Date.now()}`, role: 'assistant', content: res.reply || 'Sin respuesta del asistente.', provider: res.provider, time: now() });
  } catch (err) {
    if (NO_KEY.test(err?.message || '')) {
      notConfigured.value = true;
      return;
    }
    messages.value.push({ id: `e_${Date.now()}`, role: 'assistant', content: 'No fue posible comunicarse con el asistente. Intenta de nuevo en unos minutos.', time: now(), isError: true });
  } finally {
    loading.value = false;
    scrollToEnd();
  }
}

function sendMessage(text = inputText.value) {
  const content = String(text || '').trim();
  if (!content || loading.value || notConfigured.value) return;
  messages.value.push({ id: `u_${Date.now()}`, role: 'user', content, time: now() });
  inputText.value = '';
  ask(content);
}

// Reintentar: quita la respuesta y vuelve a preguntar la consulta que la originó.
function retry(msg) {
  if (loading.value) return;
  const i = messages.value.indexOf(msg);
  const prev = messages.value.slice(0, i).reverse().find(m => m.role === 'user');
  if (i < 0 || !prev) return;
  messages.value.splice(i, 1);
  ask(prev.content);
}

function reset() {
  messages.value = [];
  inputText.value = '';
  nextTick(() => compositor.value?.focus());
}

async function copyMessage(msg) {
  try {
    await navigator.clipboard.writeText(msg.content);
    copiedId.value = msg.id;
    setTimeout(() => { if (copiedId.value === msg.id) copiedId.value = null; }, 2000);
  } catch {
    // Sin permiso de portapapeles: no se marca como copiado.
  }
}

const vacio = computed(() => !messages.value.length);
</script>

<template>
  <div class="ia relative -mx-4 -mt-4 -mb-10 flex min-h-[calc(100svh-3rem)] flex-col md:-mx-6 md:-mt-6 md:-mb-12">
    <IaFondo />

    <div class="relative z-[1] flex flex-1 flex-col px-4 md:px-6">
      <h1 class="sr-only">Asistente IA</h1>

      <div v-if="!vacio" class="sticky top-12 z-[2] flex justify-end pt-3">
        <Button variant="outline" size="sm" class="bg-surface" @click="reset">
          <Plus aria-hidden="true" />
          Nueva consulta
        </Button>
      </div>

      <section :class="cn('mx-auto flex w-full max-w-[760px] flex-1 flex-col', vacio ? 'justify-center gap-8 py-12 md:py-16' : 'pt-4')">
        <!-- Inicio: píldora, saludo y compositor centrados. -->
        <div v-if="vacio" class="flex flex-col items-center gap-5 text-center">
          <p class="inline-flex h-7 max-w-full items-center gap-2 rounded-full border border-border bg-surface px-3 text-xs text-muted-fg">
            <TocalLogo variant="isotipo" :size="14" />
            <span class="truncate">Asistente Tocal</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              class="truncate font-medium text-link underline-offset-2 hover:underline focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-ring disabled:no-underline"
              :disabled="notConfigured"
              data-native-picker
              @click="compositor?.abrirObra()"
            >{{ obraLabel }}<span class="sr-only">, cambiar obra de contexto</span></button>
          </p>
          <p class="text-[28px] leading-9 font-light tracking-[-0.02em] text-fg md:text-[42px] md:leading-[3.25rem]">{{ saludo }}</p>
        </div>

        <!-- Conversación: columna de 720px. -->
        <ol v-else v-auto-animate class="mx-auto flex w-full max-w-[720px] flex-1 flex-col gap-6 pb-6" aria-live="polite">
          <li v-for="msg in messages" :key="msg.id" :class="cn('group flex flex-col gap-1.5', msg.role === 'user' && 'items-end')">
            <template v-if="msg.role === 'user'">
              <span class="sr-only">Tú, {{ msg.time }}</span>
              <p class="max-w-[85%] whitespace-pre-wrap rounded-lg border border-border bg-surface px-4 py-2.5 text-sm leading-relaxed text-fg">{{ msg.content }}</p>
            </template>
            <template v-else>
              <div class="flex items-center gap-2 text-xs">
                <TocalLogo variant="isotipo" :size="20" />
                <span class="font-medium text-fg">Asistente Tocal</span>
                <span class="tabular-nums text-muted-fg">{{ msg.time }}</span>
              </div>
              <div class="rounded-lg bg-surface px-4 py-3">
                <p v-if="msg.isError" class="whitespace-pre-wrap text-sm leading-relaxed text-bad-ink">{{ msg.content }}</p>
                <IaRespuesta v-else class="text-fg-2" :texto="msg.content" />
              </div>
              <div class="flex gap-1 transition-opacity duration-100 md:opacity-0 md:group-hover:opacity-100 md:focus-within:opacity-100">
                <Button v-if="!msg.isError" variant="ghost" size="xs" class="text-muted-fg" @click="copyMessage(msg)">
                  <Check v-if="copiedId === msg.id" aria-hidden="true" />
                  <Copy v-else aria-hidden="true" />
                  {{ copiedId === msg.id ? 'Copiado' : 'Copiar' }}
                </Button>
                <Button variant="ghost" size="xs" class="text-muted-fg" :disabled="loading" @click="retry(msg)">
                  <RotateCcw aria-hidden="true" />
                  Reintentar
                </Button>
              </div>
            </template>
          </li>
          <li v-if="loading" class="flex flex-col gap-1.5" aria-busy="true">
            <div class="flex items-center gap-2 text-xs">
              <span class="inline-flex size-5 items-center justify-center text-brand-orange"><TocalLoader variante="linea" :retraso="0" /></span>
              <span class="font-medium text-fg">Asistente Tocal</span>
            </div>
            <p class="text-sm text-muted-fg">Consultando datos</p>
          </li>
        </ol>
        <div v-if="!vacio" ref="feedEnd" class="scroll-mb-48" />

        <!-- Compositor: centrado al inicio y fijo abajo con conversación. -->
        <div :class="cn('flex flex-col gap-2', !vacio && 'sticky bottom-0 z-[2] pb-4')">
          <IaCompositor
            ref="compositor"
            v-model="inputText"
            v-model:obra="selectedObra"
            :obra-options="obraOptions"
            :disabled="notConfigured"
            :loading="loading"
            describedby="ia-hint"
            @submit="sendMessage()"
          />
          <p v-if="notConfigured" role="status" class="rounded-lg bg-surface px-4 py-2.5 text-sm text-fg-2">
            El asistente no tiene un motor configurado. Pide a un administrador que agregue la clave.
          </p>
          <p id="ia-hint" class="px-1 text-xs text-muted-fg">
            No incluyas RUT ni datos de salud en la consulta.
            <span v-if="aiConfig?.model_name && !notConfigured" class="whitespace-nowrap">{{ /^motor\b/i.test(aiConfig.model_name) ? aiConfig.model_name : `Motor ${aiConfig.model_name}` }}.</span>
          </p>
        </div>

        <!-- Inicio rápido: 2 × 2 en escritorio, una columna en móvil. -->
        <div v-if="vacio && !notConfigured" class="flex flex-col gap-3">
          <h2 class="px-1 text-sm font-medium text-muted-fg">Inicio rápido</h2>
          <ul class="grid gap-3 md:grid-cols-2">
            <li v-for="[title, prompt, icon] in SUGGESTIONS" :key="title">
              <button
                type="button"
                class="flex h-full w-full items-start gap-3 rounded-xl border border-border bg-surface p-4 text-left transition-colors duration-100 hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                :disabled="loading"
                @click="sendMessage(prompt)"
              >
                <!-- Icono monocromo de 16 px sin cuadrito de fondo, alineado con la línea del título. -->
                <component :is="icon" class="mt-0.5 size-4 shrink-0 text-muted-fg" aria-hidden="true" />
                <span class="flex min-w-0 flex-col gap-1">
                  <span class="text-sm font-medium text-fg">{{ title }}</span>
                  <span class="line-clamp-2 text-sm text-muted-fg">
                    <template v-if="hints[title]">
                      <span
                        v-if="hints[title].tone"
                        :class="['mr-1.5 inline-block size-1.5 -translate-y-px rounded-full align-middle', hints[title].tone === 'bad' ? 'bg-bad' : 'bg-warn']"
                        aria-hidden="true"
                      />
                      <span class="tabular-nums">{{ hints[title].text }}</span>
                    </template>
                    <template v-else>{{ prompt }}</template>
                  </span>
                </span>
              </button>
            </li>
          </ul>
        </div>
      </section>
    </div>
  </div>
</template>
