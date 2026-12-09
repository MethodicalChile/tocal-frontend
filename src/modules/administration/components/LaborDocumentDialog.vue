<script setup>
// Vista previa de contrato, anexo, finiquito y ficha de ingreso para imprimir. Es un borrador para revisión legal.
// El RUT solo aparece con permiso de datos sensibles.
import { computed, ref } from 'vue';
import { Printer } from '@lucide/vue';
import { clp, fecha } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import TocalLogo from '@/components/brand/TocalLogo.vue';
import { printElement } from '@/lib/printDocument';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  kind: { type: String, default: 'contrato' }, // contrato | anexo | finiquito | ficha
  contrato: { type: Object, default: null },
  workerName: { type: String, default: '' },
  rut: { type: String, default: '' },
  finiquito: { type: Object, default: null },
  anexo: { type: Object, default: null }, // { fecha_anexo, glosa_anexo, nuevo_vencimiento, numero }
});

const TITLES = { contrato: 'Contrato de trabajo', anexo: 'Anexo de contrato', finiquito: 'Finiquito', ficha: 'Ficha de ingreso' };
const TIPO = { por_obra: 'Por obra o faena', plazo_fijo: 'Plazo fijo', indefinido: 'Indefinido' };
const docEl = ref(null);
const c = computed(() => props.contrato || {});
const emp = computed(() => ({
  razon: c.value.empleador_razon_social || 'Constructora Tocal Ltda.',
  rut: c.value.empleador_rut || '',
  rep: c.value.empleador_representante_legal || '',
  domicilio: c.value.empleador_domicilio_legal || '',
  correo: c.value.empleador_correo_legal || '',
}));
const largo = d => (d ? new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${String(d).slice(0, 10)}T12:00:00Z`)) : '—');
const nombre = computed(() => (props.workerName || '').toUpperCase());
const rutTxt = computed(() => props.rut || 'RUT reservado');
const duracion = computed(() => {
  if (c.value.tipo_contrato === 'indefinido') return 'El presente contrato es de duración indefinida.';
  if (c.value.codigo_hito_obra) return `El presente contrato es por obra o faena y tendrá vigencia hasta el hito "${c.value.codigo_hito_obra}" de la obra, conforme al artículo 159 N.º 5 del Código del Trabajo.`;
  return `El presente contrato es a plazo fijo, con vigencia hasta el ${largo(c.value.fecha_vencimiento_contrato)} (artículo 159 N.º 4).`;
});
const finLineas = computed(() => {
  const f = props.finiquito || {};
  return [
    ['Feriado proporcional', f.monto_feriado_proporcional_clp],
    ['Remuneración pendiente', f.remuneracion_pendiente_clp],
    ['Indemnización término de obra (Ley 21.122)', f.indemnizacion_termino_obra_clp],
    ['Indemnización por años de servicio', f.indemnizacion_anios_servicio_clp],
    ['Indemnización sustitutiva del aviso previo', f.indemnizacion_mes_aviso_clp],
  ].filter(([, v]) => Number(v) > 0);
});
const ficha = computed(() => [
  ['Empresa', `${emp.value.razon}${emp.value.rut ? ` · RUT ${emp.value.rut}` : ''}`],
  ['Obra', c.value.obra_nombre || 'Casa matriz'],
  ['Nombre completo', nombre.value],
  ['Cédula de identidad', rutTxt.value],
  ['Estado civil', c.value.estado_civil],
  ['Nacionalidad', c.value.nacionalidad],
  ['Fecha de nacimiento', c.value.fecha_nacimiento ? fecha(c.value.fecha_nacimiento) : ''],
  ['AFP', c.value.afp],
  ['Sistema de salud', c.value.salud],
  ['Cargo', c.value.cargo_nombre],
  ['Fecha de ingreso', c.value.fecha_ingreso ? fecha(c.value.fecha_ingreso) : ''],
  ['Duración del contrato', TIPO[c.value.tipo_contrato] || c.value.tipo_contrato],
  ['Jornada', c.value.jornada],
  ['Contacto de emergencia', [c.value.emergencia_nombre, c.value.emergencia_parentesco].filter(Boolean).join(' · ')],
]);

function imprimir() {
  printElement(docEl.value, `${TITLES[props.kind]} · ${props.workerName}`);
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[92vh] overflow-y-auto sm:max-w-3xl" data-testid="documento-laboral">
      <DialogHeader>
        <DialogTitle>{{ TITLES[kind] }}</DialogTitle>
        <DialogDescription>Vista previa con los datos del ciclo laboral. Revísala con asesoría legal antes de firmar.</DialogDescription>
      </DialogHeader>

      <div class="rounded-md bg-surface-2 p-3">
        <article ref="docEl" class="doc-paper mx-auto flex max-w-[720px] flex-col gap-3 bg-white p-8 text-[12.5px] leading-relaxed text-[#191919]">
          <header class="flex items-center justify-between gap-4 pb-2">
            <TocalLogo variant="completo" :size="38" label="Constructora Tocal" />
            <p class="text-right text-[11px] text-[#666]">
              {{ emp.razon }}<template v-if="emp.rut"><br>RUT {{ emp.rut }}</template><template v-if="emp.domicilio"><br>{{ emp.domicilio }}</template>
            </p>
          </header>
          <h1 class="my-2 text-center text-[15px] font-semibold tracking-[0.02em]">{{ TITLES[kind] }}</h1>

          <template v-if="kind === 'contrato'">
            <p class="text-justify">En Linares, a {{ largo(c.fecha_ingreso) }}, entre {{ emp.razon }}, RUT {{ emp.rut || '—' }}, en adelante "el empleador", representada legalmente por {{ emp.rep || '—' }}, con domicilio en {{ emp.domicilio || '—' }}, y don(ña) {{ nombre }}, RUT {{ rutTxt }}<template v-if="c.nacionalidad">, de nacionalidad {{ c.nacionalidad.toLowerCase() }}</template><template v-if="c.fecha_nacimiento">, nacido(a) el {{ largo(c.fecha_nacimiento) }}</template>, en adelante "el trabajador", se conviene el siguiente contrato de trabajo:</p>
            <p class="text-justify"><strong>Primero: funciones.</strong> El empleador contrata al trabajador para desempeñarse como "{{ c.cargo_nombre }}" en la obra "{{ c.obra_nombre || 'Casa matriz' }}".</p>
            <p class="text-justify"><strong>Segundo: jornada.</strong> {{ c.jornada || '—' }}<template v-if="c.horario_lunes_jueves">, de lunes a jueves de {{ c.horario_lunes_jueves }}</template><template v-if="c.horario_viernes"> y el viernes de {{ c.horario_viernes }}</template>.</p>
            <p class="text-justify"><strong>Tercero: remuneración.</strong> Sueldo base de {{ clp(c.sueldo_base_clp) }} mensuales, más gratificación legal de {{ clp(c.gratificacion_mensual_clp) }} (25 %, tope 4,75 ingresos mínimos, artículo 50 del Código del Trabajo), asignación de colación de {{ clp(c.colacion_clp) }} y de movilización de {{ clp(c.movilizacion_clp) }}.<template v-if="c.regla_cierre_dia_25"> {{ c.regla_cierre_dia_25 }}.</template></p>
            <p class="text-justify"><strong>Cuarto: duración.</strong> {{ duracion }}</p>
            <p class="text-justify"><strong>Quinto: seguridad.</strong> El trabajador se obliga a cumplir el Reglamento Interno de Orden, Higiene y Seguridad, usar los elementos de protección personal entregados y cumplir los procedimientos de trabajo seguro de la obra.</p>
            <p class="text-justify"><strong>Sexto: datos personales.</strong> Los datos del trabajador se tratan solo para ejecutar este contrato y cumplir obligaciones legales, previsionales y tributarias. Puede ejercer sus derechos de acceso, rectificación, supresión, oposición, portabilidad y bloqueo escribiendo a {{ emp.correo || 'la empresa' }}.</p>
            <p class="text-justify"><strong>Séptimo: ejemplares.</strong> El contrato se firma en dos ejemplares del mismo tenor, quedando uno en poder del trabajador.</p>
          </template>

          <template v-else-if="kind === 'anexo'">
            <p class="text-justify">En Linares, a {{ largo(anexo?.fecha_anexo) }}, entre {{ emp.razon }}, representada por {{ emp.rep || '—' }}, y don(ña) {{ nombre }}, RUT {{ rutTxt }}, se acuerda modificar el contrato de trabajo suscrito el {{ largo(c.fecha_ingreso) }} para desempeñarse como "{{ c.cargo_nombre }}" en la obra "{{ c.obra_nombre || 'Casa matriz' }}", en los siguientes términos:</p>
            <p v-if="anexo?.nuevo_vencimiento" class="text-justify"><strong>Primero: duración.</strong> Se prorroga la vigencia del contrato hasta el {{ largo(anexo.nuevo_vencimiento) }}.</p>
            <p class="text-justify"><strong>{{ anexo?.nuevo_vencimiento ? 'Segundo' : 'Primero' }}: materia.</strong> {{ anexo?.glosa_anexo || 'Por completar.' }}</p>
            <p class="text-justify">En todo lo no modificado por este anexo rige íntegramente el contrato original. Se firma en dos ejemplares del mismo tenor.</p>
          </template>

          <template v-else-if="kind === 'finiquito'">
            <p class="text-justify">En Linares, a {{ largo(finiquito?.fecha_termino) }}, entre {{ emp.razon }}, RUT {{ emp.rut || '—' }}, representada por {{ emp.rep || '—' }}, y don(ña) {{ nombre }}, RUT {{ rutTxt }}, se acuerda el siguiente finiquito:</p>
            <p class="text-justify"><strong>Primero:</strong> el trabajador declara haber prestado servicios como {{ (c.cargo_nombre || '').toUpperCase() }} en la obra {{ c.obra_nombre || 'Casa matriz' }}, desde el {{ fecha(finiquito?.fecha_inicio || c.fecha_ingreso) }} hasta el {{ fecha(finiquito?.fecha_termino) }}, fecha de término conforme al {{ finiquito?.causal_glosa || '—' }}.</p>
            <p class="text-justify"><strong>Segundo:</strong> el trabajador declara recibir la suma de {{ clp(finiquito?.total_liquido_pagar_clp) }}, según la siguiente liquidación:</p>
            <table class="w-full border-collapse">
              <tbody>
                <tr v-for="[label, v] in finLineas" :key="label">
                  <th scope="row" class="w-3/5 border border-[#cfcfcf] bg-[#f4f2ed] px-2 py-1 text-left font-normal">{{ label }}</th>
                  <td class="border border-[#cfcfcf] px-2 py-1 text-right font-mono tabular-nums">{{ clp(v) }}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr class="bg-[#fbf1e8] font-semibold">
                  <td class="border border-[#cfcfcf] px-2 py-1">Total a pagar</td>
                  <td class="border border-[#cfcfcf] px-2 py-1 text-right font-mono tabular-nums">{{ clp(finiquito?.total_liquido_pagar_clp) }}</td>
                </tr>
              </tfoot>
            </table>
            <p class="text-justify"><strong>Tercero:</strong> el trabajador declara que durante la relación laboral recibió oportunamente sus remuneraciones y prestaciones, y que nada se le adeuda por esos conceptos.</p>
            <p class="text-justify"><strong>Cuarto:</strong> conforme a la Ley 21.389, el empleador declara no haber sido notificado de retención por pensión de alimentos con cargo a la remuneración o indemnizaciones del trabajador.</p>
          </template>

          <template v-else>
            <table class="w-full border-collapse">
              <tbody>
                <tr v-for="[k, v] in ficha" :key="k">
                  <th scope="row" class="w-2/5 border border-[#cfcfcf] bg-[#f4f2ed] px-2 py-1 text-left font-normal">{{ k }}</th>
                  <td class="border border-[#cfcfcf] px-2 py-1">{{ v || '—' }}</td>
                </tr>
              </tbody>
            </table>
            <div class="doc-avoid border border-[#e6d9bf] bg-[#f8f4ec] p-3 text-[11px]">
              <p><strong>Aviso de privacidad.</strong> {{ emp.razon }} es responsable de los datos de esta ficha. Se usan para celebrar y ejecutar el contrato, pagar remuneraciones y cotizaciones y cumplir obligaciones legales. Solo accede el personal que lo necesita según su cargo y los accesos quedan registrados. Derechos de acceso, rectificación, supresión, oposición, portabilidad y bloqueo: {{ emp.correo || 'escribir a la empresa' }}.</p>
            </div>
          </template>

          <div class="doc-avoid mt-14 grid grid-cols-2 gap-10 text-center text-[11px]">
            <div class="border-t border-[#333] pt-1.5">{{ emp.razon }}<template v-if="emp.rut"><br>RUT {{ emp.rut }}</template><br>Empleador</div>
            <div class="border-t border-[#333] pt-1.5">{{ nombre }}<br>RUT {{ rutTxt }}<br>Trabajador</div>
          </div>
          <p class="mt-4 text-center text-[10px] text-[#a95315]">Documento generado por la intranet Tocal a partir de la plantilla de la empresa. Revisar con asesoría legal antes de su uso.</p>
        </article>
      </div>

      <DialogFooter>
        <Button variant="ghost" @click="open = false">Cerrar</Button>
        <Button @click="imprimir">
          <Printer aria-hidden="true" />
          Imprimir o guardar PDF
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
