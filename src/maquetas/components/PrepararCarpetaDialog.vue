<script setup>
// "Preparar carpeta": puntos FUF → faltantes del expediente DS 44 → exportar (simulado).
import { computed, ref, watch } from 'vue';
import { fecha } from '@/lib/format';
import NativeSelect from '@/components/app/NativeSelect.vue';
import StatusPill from '@/components/app/StatusPill.vue';
import FormField from '@/modules/administration/components/FormField.vue';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { CATALOGO, ESTADOS_DS44 } from '../data/ds44';
import { db, expediente, obrasMaqueta, obraNombre, diasHasta, guardado } from '../store';

const open = defineModel('open', { type: Boolean, default: false });
const props = defineProps({
  obraId: { type: String, default: '' },
  puntos: { type: Array, default: () => [] },
});

const ESTADO = Object.fromEntries(ESTADOS_DS44.map(e => [e.value, e]));
const paso = ref(1);
const obra = ref('');
const seleccion = ref([]);
const touched = ref(false);

watch(open, v => {
  if (!v) return;
  paso.value = 1;
  obra.value = props.obraId || obrasMaqueta()[0]?.id || '';
  seleccion.value = [...props.puntos];
  touched.value = false;
});
watch(obra, id => { if (id) expediente(id); }, { immediate: true });

// Puntos FUF agrupados por bloque.
const bloques = computed(() => {
  const map = new Map();
  for (const p of CATALOGO.fuf) {
    if (!map.has(p.bloque_fuf)) map.set(p.bloque_fuf, []);
    map.get(p.bloque_fuf).push(p);
  }
  return [...map.entries()].map(([nombre, puntos]) => ({ nombre, puntos }));
});

function toggle(item, checked) {
  const set = new Set(seleccion.value);
  if (checked) set.add(item);
  else set.delete(item);
  seleccion.value = [...set].sort((a, b) => Number(a) - Number(b));
}

// Preflight: documentos de los puntos seleccionados según el expediente de la obra.
const preflight = computed(() => {
  const items = db.expedientes[obra.value] || [];
  const byCode = new Map(items.map(i => [i.codigo, i]));
  const codigos = [...new Set(CATALOGO.fuf.filter(p => seleccion.value.includes(p.item_fuf)).flatMap(p => p.codigos))];
  const docs = codigos.map(c => byCode.get(c)).filter(Boolean);
  const vencido = i => i.vigenteHasta && diasHasta(i.vigenteHasta) < 0;
  return {
    total: docs.length,
    faltantes: docs.filter(i => i.estado === 'pendiente'),
    observados: docs.filter(i => i.estado === 'observado'),
    vencidos: docs.filter(i => (i.estado === 'validado' || i.estado === 'recibido') && vencido(i)),
    listos: docs.filter(i => (i.estado === 'validado' || i.estado === 'recibido') && !vencido(i)),
    noAplica: docs.filter(i => i.estado === 'no_aplica'),
  };
});

const problemas = computed(() => [
  ...preflight.value.faltantes.map(i => ({ ...i, motivo: i.aplica === null ? 'Por evaluar' : 'Falta' })),
  ...preflight.value.observados.map(i => ({ ...i, motivo: 'Observado' })),
  ...preflight.value.vencidos.map(i => ({ ...i, motivo: `Vencido el ${fecha(i.vigenteHasta)}` })),
]);

function siguiente() {
  touched.value = true;
  if (!seleccion.value.length) return;
  paso.value = 2;
}

function exportar() {
  guardado(`Carpeta simulada de ${obraNombre(obra.value)}: ${preflight.value.listos.length} documentos, ${problemas.value.length} pendientes anotados.`);
  open.value = false;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[90svh] flex-col sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>Preparar carpeta</DialogTitle>
        <DialogDescription>
          Paso {{ paso }} de 2 · {{ paso === 1 ? 'elige la obra y los puntos FUF que pide el organismo' : 'revisa lo que falta antes de exportar' }}
        </DialogDescription>
      </DialogHeader>

      <div v-if="paso === 1" class="flex min-h-0 flex-col gap-4">
        <FormField label="Obra" for="carpeta-obra">
          <NativeSelect id="carpeta-obra" v-model="obra" :options="obrasMaqueta().map(o => [o.id, o.nombre])" class="w-full sm:w-72" />
        </FormField>
        <fieldset class="flex min-h-0 flex-col gap-2">
          <legend class="mb-2 text-sm font-medium text-fg">
            Puntos FUF <span class="font-normal text-muted-fg tabular-nums">· {{ seleccion.length }} seleccionados</span>
          </legend>
          <p v-if="touched && !seleccion.length" role="alert" class="text-xs text-bad">Elige al menos un punto FUF.</p>
          <div class="max-h-80 overflow-y-auto rounded-md border border-border">
            <div v-for="b in bloques" :key="b.nombre" class="border-b border-border last:border-b-0">
              <p class="sticky top-0 bg-surface-2 px-3 py-1.5 text-xs font-medium text-muted-fg">{{ b.nombre }}</p>
              <ul>
                <li v-for="p in b.puntos" :key="p.item_fuf" class="flex items-start gap-3 px-3 py-1.5">
                  <Checkbox
                    :id="`fuf-${p.item_fuf}`"
                    :model-value="seleccion.includes(p.item_fuf)"
                    class="mt-0.5"
                    @update:model-value="v => toggle(p.item_fuf, v === true)"
                  />
                  <label :for="`fuf-${p.item_fuf}`" class="flex min-w-0 flex-1 gap-2 text-sm text-fg">
                    <span class="w-6 shrink-0 font-mono text-xs tabular-nums text-muted-fg">{{ p.item_fuf }}</span>
                    <span>{{ p.criterio }}</span>
                  </label>
                </li>
              </ul>
            </div>
          </div>
        </fieldset>
      </div>

      <div v-else class="flex min-h-0 flex-col gap-4 overflow-y-auto" data-preflight>
        <p class="text-sm text-fg-2">
          {{ obraNombre(obra) }} · puntos <span class="font-mono text-xs">{{ seleccion.join(', ') }}</span> ·
          <span class="tabular-nums">{{ preflight.total }}</span> documentos del catálogo
        </p>
        <dl class="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div class="flex flex-col gap-0.5 border-l-2 border-border pl-3">
            <dt class="text-xs font-medium text-muted-fg">Listos</dt>
            <dd class="text-lg font-semibold tabular-nums text-fg">{{ preflight.listos.length }}</dd>
          </div>
          <div class="flex flex-col gap-0.5 border-l-2 border-border pl-3">
            <dt class="text-xs font-medium text-muted-fg">Faltantes</dt>
            <dd class="text-lg font-semibold tabular-nums" :class="preflight.faltantes.length ? 'text-bad' : 'text-fg'">{{ preflight.faltantes.length }}</dd>
          </div>
          <div class="flex flex-col gap-0.5 border-l-2 border-border pl-3">
            <dt class="text-xs font-medium text-muted-fg">Observados</dt>
            <dd class="text-lg font-semibold tabular-nums" :class="preflight.observados.length ? 'text-bad' : 'text-fg'">{{ preflight.observados.length }}</dd>
          </div>
          <div class="flex flex-col gap-0.5 border-l-2 border-border pl-3">
            <dt class="text-xs font-medium text-muted-fg">Vencidos</dt>
            <dd class="text-lg font-semibold tabular-nums" :class="preflight.vencidos.length ? 'text-bad' : 'text-fg'">{{ preflight.vencidos.length }}</dd>
          </div>
        </dl>

        <section v-if="problemas.length" aria-labelledby="preflight-title" class="flex flex-col gap-2">
          <h3 id="preflight-title" class="text-sm font-semibold text-fg">Faltantes y observados</h3>
          <ul class="flex flex-col divide-y divide-border rounded-md border border-border">
            <li v-for="i in problemas" :key="i.codigo" class="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-1.5" data-preflight-item>
              <span class="font-mono text-xs text-fg">{{ i.codigo }}</span>
              <span class="min-w-0 flex-1 text-sm text-fg-2">{{ i.nombre }}</span>
              <StatusPill :tone="i.estado === 'observado' || i.motivo.startsWith('Vencido') ? 'bad' : ESTADO[i.estado].tone" :label="i.motivo" />
            </li>
          </ul>
        </section>
        <p v-else class="text-sm text-fg-2">Todos los documentos de los puntos seleccionados están listos.</p>
      </div>

      <DialogFooter>
        <Button v-if="paso === 2" variant="ghost" class="sm:mr-auto" @click="paso = 1">Volver</Button>
        <Button variant="ghost" @click="open = false">Cancelar</Button>
        <Button v-if="paso === 1" @click="siguiente">Revisar faltantes</Button>
        <Button v-else @click="exportar">{{ problemas.length ? 'Exportar igual' : 'Exportar' }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
