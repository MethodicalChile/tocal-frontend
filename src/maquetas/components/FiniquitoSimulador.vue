<script setup>
// Simulador de finiquito. Obra o faena: 2,5 días por mes más vacaciones proporcionales (validar con RR.HH.).
import { computed, ref, watch } from 'vue';
import { clp, fecha, num } from '@/lib/format';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import FormField from '@/modules/administration/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { guardado, hoyIso } from '../store';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({ contrato: { type: Object, default: null } });

// Causales del Código del Trabajo. Las del art. 160 no dan derecho a indemnización por años de servicio.
const CAUSALES = [
  ['159_1', 'Art. 159 N.º 1, mutuo acuerdo de las partes'],
  ['159_2', 'Art. 159 N.º 2, renuncia del trabajador'],
  ['159_4', 'Art. 159 N.º 4, vencimiento del plazo'],
  ['159_5', 'Art. 159 N.º 5, conclusión de la obra o faena'],
  ['160_1', 'Art. 160 N.º 1, falta de probidad u otra conducta indebida grave'],
  ['160_3', 'Art. 160 N.º 3, no concurrencia a sus labores sin causa justificada'],
  ['160_7', 'Art. 160 N.º 7, incumplimiento grave de las obligaciones del contrato'],
  ['161', 'Art. 161, necesidades de la empresa'],
];

const form = ref({});
watch(open, v => {
  if (!v || !props.contrato) return;
  const c = props.contrato;
  form.value = {
    termino: c.termino || c.terminoEstimado || hoyIso(),
    causal: c.tipo === 'obra_faena' ? '159_5' : c.tipo === 'plazo_fijo' ? '159_4' : '161',
    tomados: 0,
    sueldo: c.sueldoBase,
    sinAviso: false,
  };
});

const calc = computed(() => {
  const c = props.contrato;
  const f = form.value;
  if (!c || !f.termino) return null;
  const sueldo = Number(f.sueldo) || 0;
  const valorDia = sueldo / 30;
  const dias = Math.max(0, (new Date(`${f.termino}T12:00:00`) - new Date(`${c.inicio}T12:00:00`)) / 86400000 + 1);
  const meses = dias / 30.4375;
  // Meses completos: la fracción superior a 15 días cuenta como mes.
  const mesesCompletos = Math.floor(meses) + (meses % 1 > 15 / 30.4375 ? 1 : 0);

  const habiles = Math.max(0, meses * 1.25 - (Number(f.tomados) || 0));
  const corridos = habiles * (7 / 5);
  const lineas = [
    {
      concepto: 'Remuneración de los días trabajados del mes',
      base: `${Number(f.termino.slice(8, 10))} días × ${clp(valorDia)}`,
      monto: Number(f.termino.slice(8, 10)) * valorDia,
    },
    {
      concepto: 'Feriado proporcional',
      base: `${num(habiles, 2)} días hábiles ≈ ${num(corridos, 2)} corridos × ${clp(valorDia)}`,
      monto: corridos * valorDia,
    },
  ];
  if (c.tipo === 'obra_faena' && f.causal === '159_5') {
    lineas.push({
      concepto: 'Indemnización por término de obra o faena',
      base: `2,5 días × ${mesesCompletos} meses × ${clp(valorDia)}`,
      monto: 2.5 * mesesCompletos * valorDia,
      validar: true,
    });
  }
  if (c.tipo === 'indefinido' && f.causal === '161') {
    const anios = Math.min(11, Math.floor(meses / 12) + ((meses % 12) > 6 ? 1 : 0));
    lineas.push({ concepto: 'Indemnización por años de servicio', base: `${anios} años × ${clp(sueldo)}`, monto: anios * sueldo, validar: true });
    if (f.sinAviso) lineas.push({ concepto: 'Indemnización sustitutiva del aviso previo', base: `1 mes × ${clp(sueldo)}`, monto: sueldo, validar: true });
  }
  return { meses, lineas, total: lineas.reduce((s, l) => s + l.monto, 0) };
});

// Coherencia entre el tipo de contrato y la causal elegida.
const causalAviso = computed(() => {
  const c = props.contrato;
  const k = form.value.causal || '';
  if (!c) return '';
  if (k.startsWith('160')) return 'Despido por causal del art. 160: no corresponde indemnización por años de servicio ni por término de obra. Requiere carta de aviso con los hechos y copia a la Inspección del Trabajo.';
  if (k === '159_5' && c.tipo !== 'obra_faena') return 'El art. 159 N.º 5 solo aplica a contratos por obra o faena.';
  if (k === '159_4' && c.tipo !== 'plazo_fijo') return 'El art. 159 N.º 4 solo aplica a contratos a plazo fijo.';
  return '';
});

function registrar() {
  guardado(`Simulación de finiquito de ${props.contrato.trabajador}: ${clp(calc.value.total)}.`);
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[90svh] flex-col sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Simular finiquito</DialogTitle>
        <DialogDescription>{{ contrato?.trabajador }} · ingreso {{ fecha(contrato?.inicio) }}</DialogDescription>
      </DialogHeader>

      <div v-if="contrato" class="flex min-h-0 flex-col gap-5 overflow-y-auto">
        <div class="grid gap-3 sm:grid-cols-2">
          <FormField label="Fecha de término" for="fin-termino">
            <Input id="fin-termino" v-model="form.termino" type="date" />
          </FormField>
          <FormField label="Causal" for="fin-causal">
            <NativeSelect id="fin-causal" v-model="form.causal" :options="CAUSALES" class="w-full" />
          </FormField>
          <FormField label="Sueldo base" for="fin-sueldo" hint="Sin gratificación ni asignaciones.">
            <Input id="fin-sueldo" v-model.number="form.sueldo" type="number" min="0" step="1000" />
          </FormField>
          <FormField label="Días de vacaciones tomados" for="fin-tomados">
            <Input id="fin-tomados" v-model.number="form.tomados" type="number" min="0" step="0.5" />
          </FormField>
        </div>
        <div v-if="contrato.tipo === 'indefinido' && form.causal === '161'" class="flex items-center gap-2">
          <Checkbox id="fin-aviso" v-model="form.sinAviso" />
          <Label for="fin-aviso">Se despide sin aviso de 30 días</Label>
        </div>
        <p v-if="causalAviso" class="notice notice-warn" role="status">{{ causalAviso }}</p>

        <section v-if="calc" aria-labelledby="fin-desglose" class="flex flex-col gap-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h3 id="fin-desglose" class="text-sm font-semibold text-fg">Desglose <span class="font-normal text-muted-fg tabular-nums">· {{ num(calc.meses, 1) }} meses trabajados</span></h3>
            <StatusPill tone="warn" label="Regla a validar con RR.HH." />
          </div>
          <div class="relative overflow-x-auto rounded-md border border-border">
            <table class="w-full text-sm">
              <caption class="sr-only">Desglose de la simulación de finiquito</caption>
              <thead class="bg-surface-2 text-xs text-muted-fg">
                <tr>
                  <th scope="col" class="h-9 px-3 text-left font-medium">Concepto</th>
                  <th scope="col" class="h-9 px-3 text-left font-medium">Cálculo</th>
                  <th scope="col" class="h-9 px-3 text-right font-medium">Monto</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="l in calc.lineas" :key="l.concepto" class="border-t border-border">
                  <td class="px-3 py-2 text-fg">
                    {{ l.concepto }}
                    <span v-if="l.validar" class="block text-xs text-warn">Regla a validar con RR.HH.</span>
                  </td>
                  <td class="px-3 py-2 font-mono text-xs text-fg-2">{{ l.base }}</td>
                  <td class="px-3 py-2 text-right font-mono tabular-nums text-fg">{{ clp(Math.round(l.monto)) }}</td>
                </tr>
              </tbody>
              <tfoot class="bg-surface-2">
                <tr class="border-t border-border">
                  <th scope="row" colspan="2" class="h-9 px-3 text-left font-medium text-fg">Total simulado</th>
                  <td class="h-9 px-3 text-right font-mono font-semibold tabular-nums text-fg" data-total>{{ clp(Math.round(calc.total)) }}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p class="text-xs text-muted-fg">
            Simulación referencial: no incluye gratificación, horas extra, descuentos legales ni el tope de 90 UF de la indemnización por años de servicio.
            Los días hábiles se pasan a corridos con la proporción 7/5.
          </p>
        </section>
      </div>

      <DialogFooter>
        <Button variant="ghost" @click="open = false">Cerrar</Button>
        <Button :disabled="!calc" @click="registrar">Guardar simulación</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
