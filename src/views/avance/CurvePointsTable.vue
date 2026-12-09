<script setup>
// Puntos semanales de una curva S, editables. POST /avance/curvas/:key/puntos.
import { computed, nextTick, ref } from 'vue';
import { Check, Pencil, Plus, X } from '@lucide/vue';
import { fecha, formatPp, normalizeUnits, percent } from '@/lib/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const props = defineProps({
  curve: { type: Object, required: true },
  editable: { type: Boolean, default: false },
  saving: { type: Boolean, default: false },
});
const emit = defineEmits(['save']);

const editing = ref(null); // semana en edición o 'nueva'
const draft = ref({});
const error = ref('');
const tableEl = ref(null);

const allPoints = computed(() => [...(props.curve.points || [])].reverse());
// Sin scroll interno: las últimas 8 semanas y un botón para ver todas.
const RECENT = 8;
const showAll = ref(false);
const points = computed(() => (showAll.value ? allPoints.value : allPoints.value.slice(0, RECENT)));
const hiddenCount = computed(() => Math.max(0, allPoints.value.length - RECENT));
// Variación siempre con 1 decimal, calculada desde los mismos valores de la fila.
function variation(p) {
  if (p.real == null || p.real === '' || p.programado == null || p.programado === '') return normalizeUnits(p.variation) || '—';
  const d = Math.round((Number(p.real) - Number(p.programado)) * 1000) / 10;
  return formatPp(d, 1);
}
// Un solo formato de porcentaje (espacio fino antes de %), igual que Partidas.
const pctText = v => (v === '' || v == null ? '—' : percent(Number(v) * 100, 1));

const today = () => new Date().toISOString().slice(0, 10);

async function edit(p) {
  editing.value = p.semana;
  draft.value = { semana: p.semana, ...p.inputs };
  error.value = '';
  await nextTick();
  tableEl.value?.querySelector('[data-edit-first]')?.focus();
}

async function add() {
  editing.value = 'nueva';
  draft.value = { semana: props.curve.new_week, fecha: today(), programado: '', real: '', reprogramado: '' };
  error.value = '';
  await nextTick();
  tableEl.value?.querySelector('[data-edit-first]')?.focus();
}

function cancel() {
  editing.value = null;
  error.value = '';
}

function validate() {
  if (!draft.value.fecha) return 'Indica la fecha de corte.';
  for (const key of ['programado', 'real', 'reprogramado']) {
    const v = draft.value[key];
    if (v === '' || v == null) continue;
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > 100) return 'Los porcentajes van de 0 a 100.';
  }
  return '';
}

function save() {
  error.value = validate();
  if (error.value) return;
  emit('save', { ...draft.value, curva: props.curve.key });
  editing.value = null;
}

function onKey(e) {
  if (e.key === 'Escape') cancel();
  if (e.key === 'Enter') { e.preventDefault(); save(); }
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-center justify-between gap-3">
      <h3 class="text-sm font-semibold text-fg">Puntos de la curva</h3>
      <Button v-if="editable && editing === null" variant="outline" size="sm" @click="add">
        <Plus aria-hidden="true" />
        Agregar semana
      </Button>
    </div>
    <p v-if="error" role="alert" class="text-sm text-bad">{{ error }}</p>
    <div ref="tableEl" class="overflow-x-auto rounded-lg border border-border bg-card">
      <Table>
        <caption class="sr-only">Puntos semanales de {{ curve.name }}</caption>
        <TableHeader class="bg-surface-2">
          <TableRow class="hover:bg-transparent">
            <TableHead class="w-20 px-3">Semana</TableHead>
            <TableHead class="px-3">Fecha</TableHead>
            <TableHead class="text-right">Programado</TableHead>
            <TableHead class="text-right">Real</TableHead>
            <TableHead class="text-right">Reprogramado</TableHead>
            <TableHead class="text-right">Variación</TableHead>
            <TableHead v-if="editable" class="w-24"><span class="sr-only">Acciones</span></TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <template v-for="p in editing === 'nueva' ? [{ semana: draft.semana, isNew: true }, ...points] : points" :key="p.isNew ? 'nueva' : p.semana">
            <TableRow v-if="editing === (p.isNew ? 'nueva' : p.semana)" class="bg-surface-2 hover:bg-surface-2" @keydown="onKey">
              <TableCell class="h-9 px-3 py-0 font-mono tabular-nums">{{ draft.semana }}</TableCell>
              <TableCell class="h-9 px-3 py-0">
                <Input v-model="draft.fecha" data-edit-first type="date" class="h-7 w-36" aria-label="Fecha de corte" />
              </TableCell>
              <TableCell v-for="key in ['programado', 'real', 'reprogramado']" :key="key" class="h-9 px-3 py-0 text-right">
                <Input
                  v-model="draft[key]"
                  type="number"
                  step="0.1"
                  min="0"
                  max="100"
                  class="ml-auto h-7 w-24 text-right font-mono tabular-nums"
                  :aria-label="`${key === 'real' ? 'Real' : key === 'programado' ? 'Programado' : 'Reprogramado'} (%)`"
                />
              </TableCell>
              <TableCell class="h-9 px-3 py-0" />
              <TableCell class="h-9 px-3 py-0 text-right">
                <div class="flex justify-end gap-1">
                  <Button size="icon-xs" :disabled="saving" aria-label="Guardar punto" @click="save"><Check aria-hidden="true" /></Button>
                  <Button size="icon-xs" variant="ghost" aria-label="Cancelar" @click="cancel"><X aria-hidden="true" /></Button>
                </div>
              </TableCell>
            </TableRow>
            <TableRow v-else-if="!p.isNew">
              <TableCell class="h-9 px-3 py-0 font-mono tabular-nums">{{ p.semana }}</TableCell>
              <TableCell class="h-9 px-3 py-0 font-mono tabular-nums">{{ fecha(p.fecha) }}</TableCell>
              <TableCell class="h-9 px-3 py-0 text-right font-mono tabular-nums">{{ pctText(p.programado) }}</TableCell>
              <TableCell class="h-9 px-3 py-0 text-right font-mono tabular-nums">{{ pctText(p.real) }}</TableCell>
              <TableCell class="h-9 px-3 py-0 text-right font-mono tabular-nums">{{ percent(p.inputs?.reprogramado, 1) }}</TableCell>
              <TableCell class="h-9 px-3 py-0 text-right font-mono tabular-nums text-muted-fg">{{ variation(p) }}</TableCell>
              <TableCell v-if="editable" class="h-9 px-3 py-0 text-right">
                <Button size="icon-xs" variant="ghost" :aria-label="`Editar semana ${p.semana}`" :disabled="editing !== null" @click="edit(p)">
                  <Pencil aria-hidden="true" />
                </Button>
              </TableCell>
            </TableRow>
          </template>
          <TableRow v-if="!allPoints.length && editing !== 'nueva'" class="hover:bg-transparent">
            <TableCell :colspan="editable ? 7 : 6" class="h-16 text-center text-sm text-muted-fg">Sin puntos registrados.</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
    <div v-if="hiddenCount" class="flex">
      <Button variant="ghost" size="sm" :aria-expanded="showAll" @click="showAll = !showAll">
        {{ showAll ? `Ver solo las últimas ${RECENT} semanas` : `Ver todas las semanas (${allPoints.length})` }}
      </Button>
    </div>
  </div>
</template>
