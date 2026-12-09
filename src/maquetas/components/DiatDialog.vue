<script setup>
// DIAT/DIEP simulada: arma la denuncia para revisarla e imprimirla. No sale nada del navegador.
import { computed, ref } from 'vue';
import { Printer, Send } from '@lucide/vue';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import TocalLogo from '@/components/brand/TocalLogo.vue';
import { printElement } from '@/lib/printDocument';
import { generarDiat } from '../flujos';
import { obraNombre } from '../store';
import { TIPOS } from '../data/accidentes';
import { fechaHora } from '../fechas';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  ev: { type: Object, required: true },
  tipo: { type: String, default: 'DIAT' },
});
const emit = defineEmits(['presentada']);

const docEl = ref(null);
const filas = computed(() => [
  ['A. Empleador', [
    ['Razón social', 'Constructora Tocal Ltda.'],
    ['RUT', '76.022.955-5'],
    ['Organismo administrador', 'Mutual de Seguridad CChC'],
    ['Centro de trabajo', obraNombre(props.ev.obraId)],
  ]],
  ['B. Trabajador', [
    ['Nombre', props.ev.trabajador?.nombre || 'Por completar'],
    ['RUT', props.ev.trabajador?.rut || 'Por completar'],
    ['Cargo u oficio', props.ev.trabajador?.cargo || 'Por completar'],
  ]],
  ['C. Accidente', [
    ['Tipo', TIPOS[props.ev.tipo]?.largo || props.ev.tipo],
    ['Fecha y hora', fechaHora(props.ev.fechaHora)],
    ['Lugar', props.ev.lugar || 'Por completar'],
    ['Qué pasó', props.ev.descripcion],
    ['Diagnóstico', 'Lo completa la mutual'],
  ]],
  ['D. Denunciante', [
    ['Nombre', props.ev.reportadoPor],
    ['Calidad', 'Empleador (jefe de obra)'],
  ]],
]);

function presentar() {
  const d = generarDiat(props.ev);
  emit('presentada', d.folio);
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90vh] overflow-y-auto sm:max-w-2xl" data-testid="diat-dialog">
      <DialogHeader>
        <DialogTitle>{{ tipo }} generada</DialogTitle>
        <DialogDescription>Revisa los datos antes de presentarla. Es una simulación: la mutual devuelve un folio de ejemplo.</DialogDescription>
      </DialogHeader>
      <article ref="docEl" class="doc-paper flex flex-col gap-4 rounded-md border border-border bg-white p-6 text-[13px] text-[#1a1a1a]">
        <header class="flex items-start justify-between gap-4 border-b border-[#d9d5cc] pb-3">
          <TocalLogo variant="completo" :size="36" label="Constructora Tocal" />
          <div class="text-right text-xs text-[#5c5a55]">
            <p class="font-medium text-[#1a1a1a]">Denuncia individual de {{ tipo === 'DIEP' ? 'enfermedad profesional' : 'accidente del trabajo' }}</p>
            <p>Ley 16.744 · Evento {{ ev.folio }}</p>
          </div>
        </header>
        <section v-for="[titulo, campos] in filas" :key="titulo" class="doc-avoid flex flex-col gap-1">
          <h3 class="text-sm font-semibold">{{ titulo }}</h3>
          <table class="w-full border-collapse">
            <tbody>
              <tr v-for="[k, v] in campos" :key="k">
                <th scope="row" class="w-2/5 border border-[#d9d5cc] bg-[#f4f2ed] px-2 py-1 text-left font-normal text-[#5c5a55]">{{ k }}</th>
                <td class="border border-[#d9d5cc] px-2 py-1">{{ v }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </article>
      <DialogFooter class="gap-2">
        <Button variant="ghost" @click="open = false">Cancelar</Button>
        <Button variant="outline" @click="printElement(docEl, `${tipo} ${ev.folio}`)">
          <Printer aria-hidden="true" />
          Imprimir
        </Button>
        <Button @click="presentar">
          <Send aria-hidden="true" />
          Presentar a la mutual
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
