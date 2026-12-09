<script setup>
// Ítem DS 44: aplica (con motivo si no), responsable, historial y Validar/Observar para el jefe de prevención.
import { computed, ref, watch } from 'vue';
import { fecha } from '@/lib/format';
import KeyValueList from '@/components/app/KeyValueList.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import FormField from '@/modules/administration/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { ESTADOS_DS44 } from '../data/ds44';
import { actualizarItemDs44, isJefePrevencion } from '../store';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({ item: { type: Object, default: null } });

const ESTADO = Object.fromEntries(ESTADOS_DS44.map(e => [e.value, e]));
const jefe = computed(() => isJefePrevencion());

const form = ref({ aplica: 'si', motivo: '', responsable: '', compromiso: '', observacion: '' });
const errors = ref({});

watch([open, () => props.item], ([v]) => {
  if (!v || !props.item) return;
  const i = props.item;
  form.value = {
    aplica: i.aplica === true ? 'si' : i.aplica === false ? 'no' : 'evaluar',
    motivo: i.motivoNoAplica || '',
    responsable: i.responsable || '',
    compromiso: i.compromiso || '',
    observacion: '',
  };
  errors.value = {};
}, { immediate: true });

const items = computed(() => props.item ? [
  { label: 'Tema', value: props.item.tema },
  { label: 'Ítem FUF', value: props.item.itemFuf, mono: true },
  { label: 'Artículos DS 44', value: props.item.art, mono: true },
  { label: 'Cuándo aplica', value: props.item.criterioAplica },
  { label: 'Contenido', value: props.item.contenido },
  { label: 'Vigente hasta', value: props.item.vigenteHasta ? fecha(props.item.vigenteHasta) : 'Sin vencimiento', mono: Boolean(props.item.vigenteHasta) },
] : []);

function guardar() {
  errors.value = {};
  const f = form.value;
  if (f.aplica === 'no' && !f.motivo.trim()) {
    errors.value.motivo = 'Indica el motivo por el que no aplica.';
    return;
  }
  const aplica = f.aplica === 'si' ? true : f.aplica === 'no' ? false : null;
  const patch = { aplica, responsable: f.responsable.trim(), compromiso: f.compromiso, motivoNoAplica: aplica === false ? f.motivo.trim() : '' };
  let estado = '';
  if (aplica === false && props.item.estado !== 'no_aplica') estado = 'no_aplica';
  if (aplica !== false && props.item.estado === 'no_aplica') estado = 'pendiente';
  actualizarItemDs44(props.item, patch, estado ? { estado, nota: aplica === false ? f.motivo.trim() : 'Vuelve a evaluarse como aplicable.' } : {});
  open.value = false;
}

function validar() {
  actualizarItemDs44(props.item, {}, { estado: 'validado' });
  open.value = false;
}

function observar() {
  errors.value = {};
  if (!form.value.observacion.trim()) {
    errors.value.observacion = 'Describe la observación para la obra.';
    return;
  }
  actualizarItemDs44(props.item, {}, { estado: 'observado', nota: form.value.observacion.trim() });
  open.value = false;
}

function recibir() {
  actualizarItemDs44(props.item, {}, { estado: 'recibido', nota: 'Documento cargado (simulado).' });
}
</script>

<template>
  <Sheet v-model:open="open">
    <SheetContent class="w-full gap-0 sm:max-w-[560px]">
      <template v-if="item">
        <SheetHeader class="border-b border-border">
          <SheetTitle class="pr-6">{{ item.nombre }}</SheetTitle>
          <SheetDescription class="flex flex-wrap items-center gap-2">
            <span class="font-mono text-xs">{{ item.codigo }}</span>
            <StatusPill :tone="ESTADO[item.estado].tone" :label="ESTADO[item.estado].label" />
            <span>Maqueta · datos de ejemplo</span>
          </SheetDescription>
        </SheetHeader>

        <form id="ds44-item-form" class="flex flex-1 flex-col gap-6 overflow-y-auto p-4" novalidate @submit.prevent="guardar">
          <KeyValueList :items="items" :columns="1" />

          <fieldset class="flex flex-col gap-2">
            <legend class="mb-2 text-sm font-medium text-fg">¿Aplica a la obra?</legend>
            <RadioGroup v-model="form.aplica" class="flex flex-wrap gap-4">
              <div class="flex items-center gap-2">
                <RadioGroupItem id="aplica-si" value="si" />
                <Label for="aplica-si">Aplica</Label>
              </div>
              <div class="flex items-center gap-2">
                <RadioGroupItem id="aplica-no" value="no" />
                <Label for="aplica-no">No aplica</Label>
              </div>
              <div class="flex items-center gap-2">
                <RadioGroupItem id="aplica-evaluar" value="evaluar" />
                <Label for="aplica-evaluar">Por evaluar</Label>
              </div>
            </RadioGroup>
          </fieldset>

          <FormField v-if="form.aplica === 'no'" label="Motivo de no aplica" for="ds44-motivo" required :error="errors.motivo">
            <Textarea id="ds44-motivo" v-model="form.motivo" rows="2" :aria-invalid="Boolean(errors.motivo) || undefined" placeholder="Por qué este requisito no corresponde a la obra" />
          </FormField>

          <div class="grid gap-3 sm:grid-cols-2">
            <FormField label="Responsable" for="ds44-resp">
              <Input id="ds44-resp" v-model="form.responsable" />
            </FormField>
            <FormField label="Compromiso de entrega" for="ds44-comp">
              <Input id="ds44-comp" v-model="form.compromiso" type="date" />
            </FormField>
          </div>

          <section aria-labelledby="ds44-hist" class="flex flex-col gap-2">
            <h3 id="ds44-hist" class="text-sm font-semibold text-fg">Revisiones</h3>
            <ol v-if="item.historial.length" class="flex flex-col divide-y divide-border rounded-md border border-border">
              <li v-for="r in [...item.historial].reverse()" :key="r.rev" class="flex items-start gap-3 px-3 py-2">
                <span class="w-8 shrink-0 font-mono text-xs tabular-nums text-fg">{{ r.rev }}</span>
                <div class="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div class="flex flex-wrap items-center gap-2">
                    <StatusPill :tone="ESTADO[r.estado].tone" :label="ESTADO[r.estado].label" />
                    <span class="text-xs text-muted-fg">{{ r.autor }} · {{ fecha(r.fecha) }}</span>
                  </div>
                  <span v-if="r.nota" class="text-sm text-fg-2">{{ r.nota }}</span>
                </div>
              </li>
            </ol>
            <p v-else class="text-sm text-muted-fg">Sin revisiones: la obra aún no carga el documento.</p>
          </section>

          <section v-if="jefe && item.estado !== 'no_aplica'" aria-labelledby="ds44-rev" class="flex flex-col gap-2 border-t border-border pt-4">
            <h3 id="ds44-rev" class="text-sm font-semibold text-fg">Revisión del jefe de prevención</h3>
            <FormField label="Observación" for="ds44-obs" :error="errors.observacion" hint="Obligatoria para observar.">
              <Textarea id="ds44-obs" v-model="form.observacion" rows="2" />
            </FormField>
            <div class="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" @click="observar">Observar</Button>
              <Button type="button" variant="outline" size="sm" :disabled="item.estado === 'validado'" @click="validar">Validar</Button>
            </div>
          </section>
          <p v-else-if="!jefe" class="text-xs text-muted-fg">Validar y observar quedan disponibles solo para el jefe de prevención.</p>
        </form>

        <SheetFooter class="flex-row flex-wrap justify-end gap-2 border-t border-border">
          <Button v-if="item.estado === 'pendiente' || item.estado === 'observado'" type="button" variant="outline" class="mr-auto" @click="recibir">Registrar recepción</Button>
          <Button type="button" variant="ghost" @click="open = false">Cancelar</Button>
          <Button type="submit" form="ds44-item-form">Guardar</Button>
        </SheetFooter>
      </template>
    </SheetContent>
  </Sheet>
</template>
