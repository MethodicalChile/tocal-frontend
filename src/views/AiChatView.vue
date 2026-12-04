<script setup>
import { ref, computed, onMounted, nextTick } from 'vue';
import {
  Sparkles,
  Send,
  Plus,
  Trash2,
  Copy,
  Check,
  Bot,
  User,
  Building2,
  HardHat,
  FileText,
  ShieldCheck,
  RefreshCw,
  HelpCircle,
} from 'lucide-vue-next';
import { api } from '../lib/api';
import { state } from '../lib/state';

const messages = ref([]);
const inputText = ref('');
const loading = ref(false);
const chatContainer = ref(null);
const copiedId = ref(null);
const aiConfig = ref({ configured: false, provider: 'demo_engine', model_name: 'Motor Local TOCAL' });

const selectedObra = ref('todas');
const savedChats = ref([
  { id: '1', title: 'Avance y dotación de faenas', date: 'Hoy' },
  { id: '2', title: 'Auditoría preventiva DS 44', date: 'Ayer' },
  { id: '3', title: 'Vencimientos contractuales Art. 159', date: '28-11-2026' },
]);
const activeChatId = ref('nuevo');

const promptCards = [
  {
    icon: Building2,
    title: 'Control de Obras',
    desc: 'Avances, dotación y estado de faenas activas.',
    prompt: '¿Cuál es el estado actual de avance y dotación de las obras activas de TOCAL?',
  },
  {
    icon: HardHat,
    title: 'Auditoría Laboral',
    desc: 'Vencimientos de contratos y alertas Art. 159 Nº 4.',
    prompt: '¿Qué alertas de contratos y vencimientos laborales tenemos en los próximos 30 días?',
  },
  {
    icon: ShieldCheck,
    title: 'Prevención DS 44',
    desc: 'Cumplimiento normativo, PTS, EPP y Dossier FUF.',
    prompt: '¿Cómo se encuentra el cumplimiento preventivo del Decreto Supremo 44 y el Dossier FUF?',
  },
  {
    icon: FileText,
    title: 'Legislación Laboral',
    desc: 'Condiciones de transformación a contrato indefinido.',
    prompt: '¿Cuáles son las reglas legales según el Art. 159 Nº 4 del Código del Trabajo para la reconversión a indefinido?',
  },
];

async function loadConfig() {
  try {
    const res = await api.get('/ai/config');
    if (res) {
      aiConfig.value = res;
    }
  } catch (err) {
    // Modo local por defecto
  }
}

function scrollToBottom() {
  nextTick(() => {
    if (chatContainer.value) {
      chatContainer.value.scrollTop = chatContainer.value.scrollHeight;
    }
  });
}

function selectPrompt(prompt) {
  inputText.value = prompt;
  sendMessage();
}

function startNewChat() {
  messages.value = [];
  activeChatId.value = 'nuevo';
  inputText.value = '';
}

async function sendMessage() {
  const text = inputText.value.trim();
  if (!text || loading.value) return;

  const userMsg = {
    id: 'u_' + Date.now(),
    role: 'user',
    content: text,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };

  messages.value.push(userMsg);
  inputText.value = '';
  loading.value = true;
  scrollToBottom();

  try {
    const payload = {
      message: text,
      history: messages.value.slice(-8).map(m => ({ role: m.role, content: m.content })),
      empresa_id: state.activeCompanyId,
      obra_id: selectedObra.value !== 'todas' ? selectedObra.value : null,
    };

    const res = await api.post('/ai/chat', payload);
    const assistantMsg = {
      id: 'a_' + Date.now(),
      role: 'assistant',
      content: res.reply || 'Sin respuesta del motor de IA.',
      provider: res.provider || aiConfig.value.provider,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    messages.value.push(assistantMsg);
  } catch (err) {
    messages.value.push({
      id: 'err_' + Date.now(),
      role: 'assistant',
      content: 'No se pudo comunicar con el servicio de IA. Verifica la conexión con el backend.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isError: true,
    });
  } finally {
    loading.value = false;
    scrollToBottom();
  }
}

function copyMessage(id, text) {
  navigator.clipboard.writeText(text);
  copiedId.value = id;
  setTimeout(() => {
    if (copiedId.value === id) copiedId.value = null;
  }, 2000);
}

function handleKeydown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
}

onMounted(() => {
  loadConfig();
});
</script>

<template>
  <div class="ai-view">
    <!-- PANEL LATERAL DE CONVERSACIONES -->
    <aside class="ai-sidebar">
      <div class="ai-sidebar__header">
        <button class="ai-btn-new" @click="startNewChat">
          <Plus :size="16" />
          <span>Nueva consulta</span>
        </button>
      </div>

      <!-- FILTRO DE OBRA -->
      <div class="ai-sidebar__section">
        <label class="ai-sidebar__label">Filtro de contexto:</label>
        <select v-model="selectedObra" class="ai-select">
          <option value="todas">Toda la empresa (Global)</option>
          <option v-for="o in state.obras" :key="o.id" :value="o.id">
            {{ o.nombre }}
          </option>
        </select>
      </div>

      <!-- HISTORIAL RECIENTE -->
      <div class="ai-sidebar__history">
        <span class="ai-sidebar__label">Consultas frecuentes</span>
        <div class="ai-history-list">
          <button
            v-for="card in promptCards"
            :key="card.title"
            class="ai-history-item"
            @click="selectPrompt(card.prompt)"
          >
            <component :is="card.icon" :size="14" class="ai-history-item__icon" />
            <span class="ai-history-item__text">{{ card.title }}</span>
          </button>
        </div>
      </div>

      <!-- ESTADO DE CONEXION DEL MOTOR -->
      <div class="ai-sidebar__footer">
        <div class="ai-engine-status">
          <div class="ai-engine-status__indicator" :class="{ 'ai-engine-status__indicator--ready': true }" />
          <div>
            <div class="ai-engine-status__title">{{ aiConfig.model_name }}</div>
            <div class="ai-engine-status__subtitle">
              {{ aiConfig.configured ? 'API Externa Conectada' : 'Modo Operacional TOCAL' }}
            </div>
          </div>
        </div>
      </div>
    </aside>

    <!-- ÁREA PRINCIPAL DE CHAT -->
    <main class="ai-main">
      <!-- CABECERA PRINCIPAL -->
      <header class="ai-header">
        <div class="ai-header__left">
          <div class="ai-header__badge">
            <Sparkles :size="18" class="text-amber-500" />
            <span>Copiloto IA TOCAL</span>
          </div>
          <span class="ai-header__subtext">
            Asistencia en control operacional, cumplimiento DS 44 y ciclo laboral
          </span>
        </div>

        <div class="ai-header__right">
          <button
            v-if="messages.length > 0"
            class="ai-btn-ghost"
            title="Limpiar conversación actual"
            @click="startNewChat"
          >
            <Trash2 :size="15" />
            <span>Limpiar</span>
          </button>
        </div>
      </header>

      <!-- CONTENEDOR DE MENSAJES -->
      <div ref="chatContainer" class="ai-messages">
        <!-- ESTADO VACÍO / BIENVENIDA -->
        <div v-if="messages.length === 0" class="ai-welcome">
          <div class="ai-welcome__icon-wrap">
            <Bot :size="38" />
          </div>
          <h2 class="ai-welcome__title">¿En qué puedo ayudarte hoy?</h2>
          <p class="ai-welcome__desc">
            Consulta sobre el estado de avance de obras, dotaciones de faenas, control de contratos
            bajo el Art. 159 o requisitos de fiscalización del DS 44.
          </p>

          <div class="ai-cards-grid">
            <button
              v-for="card in promptCards"
              :key="card.title"
              class="ai-card"
              @click="selectPrompt(card.prompt)"
            >
              <div class="ai-card__icon-box">
                <component :is="card.icon" :size="20" />
              </div>
              <div class="ai-card__content">
                <div class="ai-card__title">{{ card.title }}</div>
                <div class="ai-card__desc">{{ card.desc }}</div>
              </div>
            </button>
          </div>
        </div>

        <!-- LISTA DE MENSAJES -->
        <div v-else class="ai-feed">
          <div
            v-for="msg in messages"
            :key="msg.id"
            class="ai-msg"
            :class="msg.role === 'user' ? 'ai-msg--user' : 'ai-msg--assistant'"
          >
            <!-- ICONO -->
            <div class="ai-msg__avatar">
              <User v-if="msg.role === 'user'" :size="16" />
              <Bot v-else :size="16" />
            </div>

            <!-- CUERPO DEL MENSAJE -->
            <div class="ai-msg__body">
              <div class="ai-msg__meta">
                <span class="ai-msg__author">
                  {{ msg.role === 'user' ? 'Tú' : 'Copiloto TOCAL' }}
                </span>
                <span class="ai-msg__time">{{ msg.timestamp }}</span>
                <span v-if="msg.provider" class="ai-msg__tag">{{ msg.provider }}</span>
              </div>

              <!-- CONTENIDO FORMATEADO -->
              <div class="ai-msg__text">
                <pre class="ai-msg__pre">{{ msg.content }}</pre>
              </div>

              <!-- ACCIONES -->
              <div v-if="msg.role === 'assistant'" class="ai-msg__actions">
                <button
                  class="ai-msg-act"
                  title="Copiar respuesta"
                  @click="copyMessage(msg.id, msg.content)"
                >
                  <Check v-if="copiedId === msg.id" :size="14" class="text-emerald-500" />
                  <Copy v-else :size="14" />
                  <span>{{ copiedId === msg.id ? 'Copiado' : 'Copiar' }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- INDICADOR DE CARGA / PENSANDO -->
          <div v-if="loading" class="ai-msg ai-msg--assistant">
            <div class="ai-msg__avatar">
              <Bot :size="16" />
            </div>
            <div class="ai-msg__body">
              <div class="ai-msg__meta">
                <span class="ai-msg__author">Copiloto TOCAL</span>
                <span class="ai-msg__time">Analizando información...</span>
              </div>
              <div class="ai-typing">
                <span class="ai-typing__dot" />
                <span class="ai-typing__dot" />
                <span class="ai-typing__dot" />
                <span class="ai-typing__text">Consultando datos del proyecto...</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- BARRA DE ENTRADA INFERIOR -->
      <footer class="ai-footer">
        <div class="ai-input-box">
          <textarea
            v-model="inputText"
            rows="1"
            placeholder="Escribe tu consulta aquí... (Shift + Enter para salto de línea)"
            class="ai-textarea"
            :disabled="loading"
            @keydown="handleKeydown"
          />
          <button
            class="ai-send-btn"
            :disabled="!inputText.trim() || loading"
            title="Enviar mensaje"
            @click="sendMessage"
          >
            <Send :size="16" />
          </button>
        </div>
        <div class="ai-footer__disclaimer">
          TOCAL Copilot IA &middot; Preparado para vinculación de modelos avanzados (Gemini / Claude / OpenAI) en producción.
        </div>
      </footer>
    </main>
  </div>
</template>

<style scoped>
.ai-view {
  display: flex;
  height: calc(100vh - 4.5rem);
  background: var(--surface-bg, #f8fafc);
  overflow: hidden;
  border-radius: 12px;
  border: 1px solid var(--border-color, #e2e8f0);
}

/* SIDEBAR */
.ai-sidebar {
  width: 270px;
  flex-shrink: 0;
  background: #ffffff;
  border-right: 1px solid var(--border-color, #e2e8f0);
  display: flex;
  flex-direction: column;
}

.ai-sidebar__header {
  padding: 1rem;
  border-bottom: 1px solid var(--border-color, #e2e8f0);
}

.ai-btn-new {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.65rem 1rem;
  background: #ea580c;
  color: #ffffff;
  border: none;
  border-radius: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease;
}

.ai-btn-new:hover {
  background: #c2410c;
}

.ai-sidebar__section {
  padding: 0.85rem 1rem;
  border-bottom: 1px solid var(--border-color, #e2e8f0);
}

.ai-sidebar__label {
  display: block;
  font-size: 0.75rem;
  font-weight: 600;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin-bottom: 0.5rem;
}

.ai-select {
  width: 100%;
  padding: 0.45rem 0.6rem;
  font-size: 0.85rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  background: #ffffff;
  color: #1e293b;
}

.ai-sidebar__history {
  flex: 1;
  overflow-y: auto;
  padding: 1rem;
}

.ai-history-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
}

.ai-history-item {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.65rem;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: #334155;
  font-size: 0.825rem;
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ai-history-item:hover {
  background: #f1f5f9;
  border-color: #e2e8f0;
}

.ai-history-item__icon {
  color: #ea580c;
  flex-shrink: 0;
}

.ai-history-item__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-sidebar__footer {
  padding: 0.85rem 1rem;
  border-top: 1px solid var(--border-color, #e2e8f0);
  background: #f8fafc;
}

.ai-engine-status {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.ai-engine-status__indicator {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #10b981;
}

.ai-engine-status__title {
  font-size: 0.8rem;
  font-weight: 600;
  color: #0f172a;
}

.ai-engine-status__subtitle {
  font-size: 0.7rem;
  color: #64748b;
}

/* MAIN CHAT CANVAS */
.ai-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  background: #ffffff;
  overflow: hidden;
}

/* HEADER */
.ai-header {
  padding: 0.85rem 1.5rem;
  border-bottom: 1px solid var(--border-color, #e2e8f0);
  display: flex;
  justify-content: space-between;
  align-items: center;
  background: #ffffff;
}

.ai-header__badge {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.05rem;
  font-weight: 700;
  color: #0f172a;
}

.ai-header__subtext {
  font-size: 0.8rem;
  color: #64748b;
  margin-top: 0.1rem;
  display: block;
}

.ai-btn-ghost {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.4rem 0.75rem;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  background: #ffffff;
  color: #475569;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ai-btn-ghost:hover {
  background: #fee2e2;
  border-color: #fca5a5;
  color: #b91c1c;
}

/* MESSAGES FEED */
.ai-messages {
  flex: 1;
  overflow-y: auto;
  padding: 1.5rem;
  display: flex;
  flex-direction: column;
}

/* WELCOME / EMPTY STATE */
.ai-welcome {
  max-width: 760px;
  margin: auto;
  text-align: center;
  padding: 2rem 1rem;
}

.ai-welcome__icon-wrap {
  width: 64px;
  height: 64px;
  margin: 0 auto 1.25rem;
  border-radius: 16px;
  background: #fff7ed;
  color: #ea580c;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid #fed7aa;
}

.ai-welcome__title {
  font-size: 1.6rem;
  font-weight: 700;
  color: #0f172a;
  margin-bottom: 0.5rem;
}

.ai-welcome__desc {
  font-size: 0.925rem;
  color: #64748b;
  line-height: 1.5;
  margin-bottom: 2rem;
}

.ai-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  gap: 0.85rem;
  text-align: left;
}

.ai-card {
  display: flex;
  align-items: flex-start;
  gap: 0.85rem;
  padding: 1rem;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.2s ease;
}

.ai-card:hover {
  background: #ffffff;
  border-color: #ea580c;
  box-shadow: 0 4px 12px rgba(234, 88, 12, 0.08);
  transform: translateY(-2px);
}

.ai-card__icon-box {
  width: 38px;
  height: 38px;
  border-radius: 8px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  color: #ea580c;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ai-card__title {
  font-size: 0.9rem;
  font-weight: 600;
  color: #0f172a;
  margin-bottom: 0.2rem;
}

.ai-card__desc {
  font-size: 0.775rem;
  color: #64748b;
  line-height: 1.35;
}

/* FEED MESSAGES */
.ai-feed {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  max-width: 900px;
  width: 100%;
  margin: 0 auto;
}

.ai-msg {
  display: flex;
  gap: 0.85rem;
  width: 100%;
}

.ai-msg--user {
  flex-direction: row-reverse;
}

.ai-msg__avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.ai-msg--user .ai-msg__avatar {
  background: #0f172a;
  color: #ffffff;
}

.ai-msg--assistant .ai-msg__avatar {
  background: #fff7ed;
  color: #ea580c;
  border: 1px solid #fed7aa;
}

.ai-msg__body {
  max-width: 82%;
  display: flex;
  flex-direction: column;
}

.ai-msg--user .ai-msg__body {
  align-items: flex-end;
}

.ai-msg__meta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.3rem;
  font-size: 0.75rem;
  color: #64748b;
}

.ai-msg__author {
  font-weight: 600;
  color: #334155;
}

.ai-msg__tag {
  background: #e2e8f0;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  font-size: 0.675rem;
  text-transform: uppercase;
}

.ai-msg__text {
  padding: 0.85rem 1.15rem;
  border-radius: 12px;
  font-size: 0.9rem;
  line-height: 1.55;
}

.ai-msg--user .ai-msg__text {
  background: #ea580c;
  color: #ffffff;
  border-bottom-right-radius: 2px;
}

.ai-msg--assistant .ai-msg__text {
  background: #f8fafc;
  color: #1e293b;
  border: 1px solid #e2e8f0;
  border-bottom-left-radius: 2px;
}

.ai-msg__pre {
  margin: 0;
  white-space: pre-wrap;
  font-family: inherit;
  font-size: inherit;
}

.ai-msg__actions {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.35rem;
}

.ai-msg-act {
  display: flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.25rem 0.5rem;
  border: 1px solid #e2e8f0;
  border-radius: 4px;
  background: #ffffff;
  color: #64748b;
  font-size: 0.725rem;
  cursor: pointer;
  transition: all 0.15s ease;
}

.ai-msg-act:hover {
  background: #f1f5f9;
  color: #0f172a;
}

/* TYPING INDICATOR */
.ai-typing {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.75rem 1rem;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  border-bottom-left-radius: 2px;
}

.ai-typing__dot {
  width: 6px;
  height: 6px;
  background: #ea580c;
  border-radius: 50%;
  animation: ai-pulse 1.4s infinite ease-in-out both;
}

.ai-typing__dot:nth-child(1) { animation-delay: -0.32s; }
.ai-typing__dot:nth-child(2) { animation-delay: -0.16s; }

.ai-typing__text {
  margin-left: 0.4rem;
  font-size: 0.8rem;
  color: #64748b;
}

@keyframes ai-pulse {
  0%, 80%, 100% { transform: scale(0); opacity: 0.3; }
  40% { transform: scale(1); opacity: 1; }
}

/* FOOTER INPUT */
.ai-footer {
  padding: 1rem 1.5rem;
  border-top: 1px solid var(--border-color, #e2e8f0);
  background: #ffffff;
}

.ai-input-box {
  display: flex;
  align-items: flex-end;
  gap: 0.6rem;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  padding: 0.5rem 0.75rem;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.ai-input-box:focus-within {
  border-color: #ea580c;
  box-shadow: 0 0 0 3px rgba(234, 88, 12, 0.12);
  background: #ffffff;
}

.ai-textarea {
  flex: 1;
  border: none;
  background: transparent;
  outline: none;
  font-family: inherit;
  font-size: 0.9rem;
  color: #0f172a;
  resize: none;
  max-height: 120px;
  line-height: 1.4;
  padding: 0.25rem 0;
}

.ai-send-btn {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 8px;
  background: #ea580c;
  color: #ffffff;
  cursor: pointer;
  transition: background 0.15s ease, opacity 0.15s ease;
  flex-shrink: 0;
}

.ai-send-btn:hover:not(:disabled) {
  background: #c2410c;
}

.ai-send-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.ai-footer__disclaimer {
  margin-top: 0.5rem;
  text-align: center;
  font-size: 0.725rem;
  color: #94a3b8;
}

@media (max-width: 860px) {
  .ai-sidebar {
    display: none;
  }
}
</style>
