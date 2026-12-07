<script setup>
// Ítem del checklist DS 44: evidencia (local, no se sube), hallazgo con acción correctiva y cierre. El hallazgo va a "Mis pendientes".
import { computed, reactive, ref, watch } from 'vue';
import { toast } from 'vue-sonner';
import { ImagePlus, X, CircleCheck, TriangleAlert } from '@lucide/vue';
import { fecha } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import StatusPill from '@/components/app/StatusPill.vue';
import EventTimeline from '@/components/app/EventTimeline.vue';
import { flujos, evidenciasItem, adjuntarEvidencia, quitarEvidencia, hallazgoDeItem, guardarHallazgo, cerrarHallazgo, confirmado } from '@/maquetas/flujos';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  obraId: { type: String, required: true },
  semana: { type: [String, Number], required: true },
  answer: { type: Object, default: null },
  editable: { type: Boolean, default: true },
});

const itemId = computed(() => props.answer?.item?.id ?? props.answer?.id);
const codigo = computed(() => props.answer?.item?.codigo || '');
const evidencias = computed(() => (itemId.value == null ? [] : evidenciasItem(props.obraId, String(props.semana), itemId.value)));
const hallazgo = computed(() => (itemId.value == null ? null : hallazgoDeItem(props.obraId, String(props.semana), itemId.value)));
const ESTADO_LABEL = { cumple: 'Cumple', no_cumple: 'No cumple', no_aplica: 'No aplica' };

const fileEl = ref(null);
function onFiles(e) {
  const files = [...(e.target.files || [])].filter(f => f.type.startsWith('image/'));
  if (!files.length) return;
  adjuntarEvidencia(props.obraId, String(props.semana), itemId.value, files);
  toast.success(files.length === 1 ? 'Evidencia adjunta' : `${files.length} evidencias adjuntas`, { description: `Ítem ${codigo.value}` });
  e.target.value = '';
}
function quitar(ev) {
  quitarEvidencia(props.obraId, String(props.semana), itemId.value, ev.id);
  toast('Evidencia quitada', { description: ev.nombre });
}

const form = reactive({ descripcion: '', accion: '', responsable: '', plazo: '' });
const tried = ref(false);
watch(() => [open.value, itemId.value], () => {
  tried.value = false;
  Object.assign(form, { descripcion: props.answer?.observacion || '', accion: '', responsable: '', plazo: '' });
});
const errors = computed(() => ({
  descripcion: tried.value && !form.descripcion.trim() ? 'Describe el hallazgo.' : '',
  accion: tried.value && !form.accion.trim() ? 'Indica la acción correctiva.' : '',
  responsable: tried.value && !form.responsable.trim() ? 'Indica un responsable.' : '',
  plazo: tried.value && !form.plazo ? 'Indica un plazo.' : '',
}));

function registrar() {
  tried.value = true;
  if (Object.values(errors.value).some(Boolean)) return;
  const h = guardarHallazgo(props.obraId, {
    semana: String(props.semana),
    itemId: itemId.value,
    codigo: `H-${codigo.value}`,
    item: props.answer?.item?.texto || '',
    descripcion: form.descripcion.trim(),
    accion: { descripcion: form.accion.trim(), responsable: form.responsable.trim(), plazo: form.plazo },
  });
  confirmado(`Hallazgo ${h.codigo} registrado`, {
    descripcion: `${h.accion.responsable} · plazo ${fecha(h.accion.plazo)}. Quedó en Mis pendientes.`,
    deshacer: () => {
      const list = hallazgoLista();
      const i = list.indexOf(h);
      if (i >= 0) list.splice(i, 1);
    },
  });
}
// Lista de la obra (para deshacer el registro).
const hallazgoLista = () => flujos.hallazgos[props.obraId] || [];

const notaCierre = ref('');
function cerrar() {
  if (!evidencias.value.length) {
    toast.error('Adjunta una foto de evidencia antes de cerrar el hallazgo.');
    return;
  }
  cerrarHallazgo(hallazgo.value, notaCierre.value.trim() || 'Acción correctiva verificada en terreno');
  notaCierre.value = '';
}

const today = new Date().toISOString().slice(0, 10);
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="dom-prevencion w-full gap-0 sm:max-w-[520px]" data-testid="checklist-item-sheet">
      <SheetHeader class="border-b border-border">
        <SheetTitle>Ítem {{ codigo }}</SheetTitle>
        <SheetDescription>{{ answer?.item?.texto }}</SheetDescription>
      </SheetHeader>

      <div v-if="answer" class="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
        <div class="flex items-center gap-2 text-sm text-fg-2">
          Respuesta de la semana
          <StatusPill :status="answer.estado" :label="ESTADO_LABEL[answer.estado] || 'Sin responder'" :tone="answer.estado === 'no_cumple' ? 'bad' : answer.estado === 'cumple' ? 'ok' : 'neutral'" />
        </div>

        <section class="flex flex-col gap-2" aria-labelledby="ev-title">
          <div class="flex items-center justify-between gap-2">
            <h3 id="ev-title" class="text-sm font-medium text-fg">Evidencia</h3>
            <Button v-if="editable" variant="outline" size="sm" @click="fileEl?.click()">
              <ImagePlus aria-hidden="true" />
              Adjuntar foto
            </Button>
            <input ref="fileEl" type="file" accept="image/*" multiple class="sr-only" aria-label="Adjuntar foto de evidencia" data-testid="evidencia-input" @change="onFiles" />
          </div>
          <ul v-if="evidencias.length" v-auto-animate class="grid grid-cols-3 gap-2" data-testid="evidencias">
            <li v-for="ev in evidencias" :key="ev.id" class="relative flex flex-col gap-1">
              <img :src="ev.url" :alt="`Evidencia ${ev.nombre}`" class="aspect-square w-full rounded-sm object-cover" />
              <span class="truncate text-xs text-muted-fg">{{ ev.nombre }}</span>
              <Button v-if="editable" variant="outline" size="icon-xs" class="absolute top-1 right-1 bg-card" :aria-label="`Quitar ${ev.nombre}`" @click="quitar(ev)">
                <X aria-hidden="true" />
              </Button>
            </li>
          </ul>
          <p v-else class="text-sm text-muted-fg">Sin fotos de evidencia. Se usan para respaldar el ítem y para cerrar hallazgos.</p>
        </section>

        <section v-if="hallazgo" class="flex flex-col gap-3 border-t border-border pt-4" aria-labelledby="hz-title" data-testid="hallazgo">
          <div class="flex items-center justify-between gap-2">
            <h3 id="hz-title" class="text-sm font-medium text-fg">Hallazgo {{ hallazgo.codigo }}</h3>
            <StatusPill :status="hallazgo.estado" :tone="hallazgo.estado === 'cerrado' ? 'ok' : 'warn'" :label="hallazgo.estado === 'cerrado' ? 'Cerrado' : 'Abierto'" data-testid="hallazgo-estado" />
          </div>
          <p class="text-sm text-fg">{{ hallazgo.descripcion }}</p>
          <dl class="grid grid-cols-3 gap-2 rounded-md bg-surface-2 p-3 text-sm">
            <div class="col-span-3 flex flex-col">
              <dt class="text-xs text-muted-fg">Acción correctiva</dt>
              <dd class="text-fg">{{ hallazgo.accion.descripcion }}</dd>
            </div>
            <div class="col-span-2 flex flex-col">
              <dt class="text-xs text-muted-fg">Responsable</dt>
              <dd class="text-fg">{{ hallazgo.accion.responsable }}</dd>
            </div>
            <div class="flex flex-col">
              <dt class="text-xs text-muted-fg">Plazo</dt>
              <dd class="font-mono tabular-nums text-fg">{{ fecha(hallazgo.accion.plazo) }}</dd>
            </div>
          </dl>
          <form v-if="hallazgo.estado !== 'cerrado' && editable" class="grid gap-2" @submit.prevent="cerrar">
            <Label for="hz-cierre" class="text-xs">Nota de cierre</Label>
            <Input id="hz-cierre" v-model="notaCierre" placeholder="Qué se hizo y cómo se verificó" />
            <div>
              <Button type="submit">
                <CircleCheck aria-hidden="true" />
                Cerrar hallazgo
              </Button>
            </div>
          </form>
          <EventTimeline :items="hallazgo.historial" label="Historial del hallazgo" />
        </section>

        <form v-else-if="editable" class="flex flex-col gap-3 border-t border-border pt-4" novalidate @submit.prevent="registrar">
          <h3 class="flex items-center gap-2 text-sm font-medium text-fg">
            <TriangleAlert :size="16" class="text-bad" aria-hidden="true" />
            Registrar hallazgo
          </h3>
          <div class="grid gap-1.5">
            <Label for="hz-desc">Hallazgo</Label>
            <Textarea id="hz-desc" v-model="form.descripcion" rows="2" placeholder="Qué se observó en terreno" :aria-invalid="Boolean(errors.descripcion)" />
            <p v-if="errors.descripcion" class="text-xs text-bad">{{ errors.descripcion }}</p>
          </div>
          <div class="grid gap-1.5">
            <Label for="hz-accion">Acción correctiva</Label>
            <Textarea id="hz-accion" v-model="form.accion" rows="2" placeholder="Qué hay que hacer para corregirlo" :aria-invalid="Boolean(errors.accion)" />
            <p v-if="errors.accion" class="text-xs text-bad">{{ errors.accion }}</p>
          </div>
          <div class="grid grid-cols-[minmax(0,1fr)_10rem] gap-2">
            <div class="grid gap-1.5">
              <Label for="hz-resp">Responsable</Label>
              <Input id="hz-resp" v-model="form.responsable" placeholder="Nombre" :aria-invalid="Boolean(errors.responsable)" />
              <p v-if="errors.responsable" class="text-xs text-bad">{{ errors.responsable }}</p>
            </div>
            <div class="grid gap-1.5">
              <Label for="hz-plazo">Plazo</Label>
              <Input id="hz-plazo" v-model="form.plazo" type="date" :min="today" :aria-invalid="Boolean(errors.plazo)" />
              <p v-if="errors.plazo" class="text-xs text-bad">{{ errors.plazo }}</p>
            </div>
          </div>
          <div>
            <Button type="submit">Registrar hallazgo</Button>
          </div>
        </form>
      </div>

      <SheetFooter class="border-t border-border">
        <Button variant="ghost" @click="open = false">Cerrar</Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>
</template>
