<script setup>
// Compromiso de visita: evidencia, historial y ciclo Abierto → Respondido → Cerrado, con reapertura.
import { computed, ref, watch } from 'vue';
import { MessageSquare, Paperclip } from '@lucide/vue';
import { fecha } from '@/lib/format';
import KeyValueList from '@/components/app/KeyValueList.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import FormField from '@/modules/administration/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { db, obraNombre, estadoCompromiso, agregarEvidencia, cambiarEstadoCompromiso, isGerencia } from '../store';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({ compromisoId: { type: String, default: '' } });

const c = computed(() => db.compromisos.find(x => x.id === props.compromisoId) || null);
const visita = computed(() => db.visitas.find(v => v.id === c.value?.visitaId) || null);
const estado = computed(() => (c.value ? estadoCompromiso(c.value) : null));
const gerente = computed(() => isGerencia());

const comentario = ref('');
const reabriendo = ref(false);
const motivo = ref('');
const motivoTouched = ref(false);
const fileInput = ref(null);

watch(open, v => {
  if (v) { comentario.value = ''; reabriendo.value = false; motivo.value = ''; motivoTouched.value = false; }
});

const items = computed(() => c.value ? [
  { label: 'Obra', value: obraNombre(c.value.obraId) },
  { label: 'Visita', value: visita.value ? `${fecha(visita.value.fecha)} · ${visita.value.gerente}` : '' },
  { label: 'Origen', value: c.value.origen },
  { label: 'Responsable', value: c.value.responsable },
  { label: 'Plazo', value: fecha(c.value.plazo), mono: true },
] : []);

function comentar() {
  if (!comentario.value.trim()) return;
  agregarEvidencia(c.value, 'comentario', comentario.value.trim());
  comentario.value = '';
}

function adjuntar(e) {
  const file = e.target.files?.[0];
  // En la maqueta solo se guarda el nombre del archivo: no se sube nada.
  if (file) agregarEvidencia(c.value, 'foto', file.name);
  e.target.value = '';
}

function reabrir() {
  motivoTouched.value = true;
  if (!motivo.value.trim()) return;
  cambiarEstadoCompromiso(c.value, 'abierto', motivo.value.trim());
  reabriendo.value = false;
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[520px]">
      <template v-if="c">
        <SheetHeader class="border-b border-border">
          <SheetTitle class="pr-6">{{ c.item }}</SheetTitle>
          <SheetDescription class="flex items-center gap-2">
            <StatusPill v-bind="estado" />
            <span>Maqueta · datos de ejemplo</span>
          </SheetDescription>
        </SheetHeader>

        <div class="flex flex-1 flex-col gap-6 overflow-y-auto p-4">
          <KeyValueList :items="items" :columns="1" />

          <section aria-labelledby="ev-title" class="flex flex-col gap-3">
            <h3 id="ev-title" class="text-sm font-semibold text-fg">Evidencia <span class="font-normal text-muted-fg tabular-nums">· {{ c.evidencia.length }}</span></h3>
            <ul v-if="c.evidencia.length" class="flex flex-col divide-y divide-border rounded-md border border-border">
              <li v-for="(e, i) in c.evidencia" :key="i" class="flex items-start gap-2 px-3 py-2">
                <component :is="e.tipo === 'foto' ? Paperclip : MessageSquare" class="mt-0.5 size-4 shrink-0 text-muted-fg" aria-hidden="true" />
                <div class="flex min-w-0 flex-col">
                  <span class="text-sm text-fg" :class="e.tipo === 'foto' && 'font-mono text-xs'">{{ e.texto }}</span>
                  <span class="text-xs text-muted-fg">{{ e.tipo === 'foto' ? 'Foto' : 'Comentario' }} · {{ e.autor }} · {{ fecha(e.fecha) }}</span>
                </div>
              </li>
            </ul>
            <p v-else class="text-sm text-muted-fg">Sin evidencia. Para responder el compromiso agrega una foto o un comentario.</p>

            <div v-if="c.estado !== 'cerrado'" class="flex flex-col gap-2">
              <FormField label="Comentario" for="ev-comentario">
                <Textarea id="ev-comentario" v-model="comentario" rows="2" placeholder="Qué se hizo y cuándo" />
              </FormField>
              <div class="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" :disabled="!comentario.trim()" @click="comentar">
                  <MessageSquare aria-hidden="true" />
                  Agregar comentario
                </Button>
                <Button variant="outline" size="sm" @click="fileInput?.click()">
                  <Paperclip aria-hidden="true" />
                  Adjuntar foto
                </Button>
                <input ref="fileInput" type="file" accept="image/*" class="sr-only" tabindex="-1" aria-hidden="true" @change="adjuntar">
              </div>
            </div>
          </section>

          <section aria-labelledby="hist-title" class="flex flex-col gap-2">
            <h3 id="hist-title" class="text-sm font-semibold text-fg">Historial</h3>
            <ol class="flex flex-col gap-2 border-l border-border pl-3">
              <li v-for="(hItem, i) in c.historial" :key="i" class="flex flex-col">
                <span class="text-sm text-fg">{{ hItem.accion }}</span>
                <span class="text-xs text-muted-fg">{{ hItem.autor }} · {{ fecha(hItem.fecha) }}</span>
                <span v-if="hItem.nota" class="text-xs text-fg-2">{{ hItem.nota }}</span>
              </li>
            </ol>
          </section>

          <div v-if="reabriendo" class="flex flex-col gap-2">
            <FormField label="Motivo de la reapertura" for="reabrir-motivo" required :error="motivoTouched && !motivo.trim() ? 'Indica por qué se reabre.' : ''">
              <Textarea id="reabrir-motivo" v-model="motivo" rows="2" />
            </FormField>
            <div class="flex gap-2">
              <Button size="sm" @click="reabrir">Reabrir compromiso</Button>
              <Button size="sm" variant="ghost" @click="reabriendo = false">Cancelar</Button>
            </div>
          </div>
        </div>

        <SheetFooter class="flex-row flex-wrap justify-end gap-2 border-t border-border">
          <p v-if="!gerente && c.estado !== 'abierto'" class="mr-auto self-center text-xs text-muted-fg">Solo el gerente cierra o reabre.</p>
          <Button
            v-if="c.estado === 'abierto'"
            :disabled="!c.evidencia.length"
            :title="c.evidencia.length ? undefined : 'Agrega evidencia antes de responder'"
            @click="cambiarEstadoCompromiso(c, 'respondido')"
          >
            Marcar respondido
          </Button>
          <template v-if="gerente">
            <Button v-if="c.estado !== 'abierto' && !reabriendo" variant="outline" @click="reabriendo = true">Reabrir</Button>
            <Button v-if="c.estado === 'respondido'" @click="cambiarEstadoCompromiso(c, 'cerrado')">Cerrar compromiso</Button>
          </template>
        </SheetFooter>
      </template>
    </SheetContent>
  </Sheet>
</template>
