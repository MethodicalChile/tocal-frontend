<script setup>
// Wizard de anexo de prórroga: nueva fecha → revisión con avisos legales → confirmación.
import { computed, ref, watch } from 'vue';
import { fecha } from '@/lib/format';
import FormField from '@/modules/administration/components/FormField.vue';
import KeyValueList from '@/components/app/KeyValueList.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TIPOS_CONTRATO } from '../data/contratos';
import { agregarAnexo } from '../store';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({ contrato: { type: Object, default: null } });

const paso = ref(1);
const form = ref({ nuevoTermino: '', nota: '' });
const error = ref('');

const terminoActual = computed(() => props.contrato?.termino || props.contrato?.terminoEstimado || '');

watch(open, v => {
  if (!v) return;
  paso.value = 1;
  form.value = { nuevoTermino: '', nota: '' };
  error.value = '';
});

const prorrogasPrevias = computed(() => (props.contrato?.anexos || []).filter(a => a.tipo === 'Prórroga').length);
const mesesTotales = computed(() => {
  if (!props.contrato || !form.value.nuevoTermino) return 0;
  return (new Date(form.value.nuevoTermino) - new Date(props.contrato.inicio)) / (30.4375 * 86400000);
});

const avisos = computed(() => {
  const list = [];
  if (props.contrato?.tipo !== 'plazo_fijo') return list;
  if (prorrogasPrevias.value >= 1) {
    list.push('Esta sería la segunda renovación. Según el art. 159 N.º 4 del Código del Trabajo, el contrato pasa a ser indefinido.');
  }
  if (mesesTotales.value > 12) {
    list.push('La duración total supera un año. Según el art. 159 N.º 4 del Código del Trabajo, el plazo máximo es de un año (dos para gerentes o profesionales).');
  }
  return list;
});

function siguiente() {
  error.value = '';
  if (!form.value.nuevoTermino) { error.value = 'Indica la nueva fecha de término.'; return; }
  if (terminoActual.value && form.value.nuevoTermino <= terminoActual.value) { error.value = 'La nueva fecha debe ser posterior al término actual.'; return; }
  paso.value = 2;
}

function confirmar() {
  agregarAnexo(props.contrato, {
    tipo: 'Prórroga',
    nuevoTermino: props.contrato.tipo === 'plazo_fijo' ? form.value.nuevoTermino : '',
    nota: form.value.nota.trim() || (props.contrato.tipo === 'obra_faena' ? `Nuevo término estimado ${fecha(form.value.nuevoTermino)}.` : ''),
    convierteIndefinido: props.contrato.tipo === 'plazo_fijo' && prorrogasPrevias.value >= 1,
  });
  if (props.contrato.tipo === 'obra_faena') props.contrato.terminoEstimado = form.value.nuevoTermino;
  open.value = false;
}

const resumen = computed(() => props.contrato ? [
  { label: 'Trabajador', value: props.contrato.trabajador },
  { label: 'Tipo de contrato', value: TIPOS_CONTRATO[props.contrato.tipo] },
  { label: 'Término actual', value: terminoActual.value ? fecha(terminoActual.value) : '', mono: true },
  { label: 'Nuevo término', value: form.value.nuevoTermino ? fecha(form.value.nuevoTermino) : '', mono: true },
  { label: 'Prórrogas anteriores', value: String(prorrogasPrevias.value), mono: true },
] : []);
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>Registrar anexo de prórroga</DialogTitle>
        <DialogDescription>Paso {{ paso }} de 2 · {{ paso === 1 ? 'nueva fecha de término' : 'revisa antes de registrar' }}</DialogDescription>
      </DialogHeader>

      <form v-if="paso === 1" id="anexo-form" class="flex flex-col gap-4" novalidate @submit.prevent="siguiente">
        <p class="text-sm text-fg-2">
          {{ contrato?.trabajador }} · término actual
          <span class="font-mono text-xs">{{ terminoActual ? fecha(terminoActual) : 'sin fecha' }}</span>
        </p>
        <FormField :label="contrato?.tipo === 'obra_faena' ? 'Nuevo término estimado' : 'Nueva fecha de término'" for="anexo-fecha" required :error="error">
          <Input id="anexo-fecha" v-model="form.nuevoTermino" type="date" />
        </FormField>
        <FormField label="Motivo" for="anexo-nota">
          <Textarea id="anexo-nota" v-model="form.nota" rows="2" placeholder="Por qué se prorroga" />
        </FormField>
      </form>

      <div v-else class="flex flex-col gap-4">
        <KeyValueList :items="resumen" :columns="1" />
        <ul v-if="avisos.length" class="flex flex-col gap-2">
          <li v-for="a in avisos" :key="a" role="alert" class="notice notice-warn">{{ a }}</li>
        </ul>
      </div>

      <DialogFooter>
        <Button v-if="paso === 2" variant="ghost" class="sm:mr-auto" @click="paso = 1">Volver</Button>
        <Button variant="ghost" @click="open = false">Cancelar</Button>
        <Button v-if="paso === 1" type="submit" form="anexo-form">Continuar</Button>
        <Button v-else @click="confirmar">Registrar anexo</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
