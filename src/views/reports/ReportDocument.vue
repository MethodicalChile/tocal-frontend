<script setup>
// Documento imprimible del informe semanal, el mismo que sale en el PDF.
import { computed, ref } from 'vue';
import { api } from '@/lib/api';
import { fecha, numeroAbbr, uf } from '@/lib/format';
import TocalLogo from '@/components/brand/TocalLogo.vue';

const props = defineProps({
  data: { type: Object, required: true },
  sections: { type: Array, required: true },
  steps: { type: Array, default: () => [] },
});

const root = ref(null);
defineExpose({ root });

const report = computed(() => props.data.report || {});
const obra = computed(() => props.data.obra || {});
const estado = computed(() => (report.value.estado === 'emitido' ? 'Emitido' : 'Borrador'));
const ESTADO_AD = { presentado: 'Presentado', aprobado: 'Aprobado', rechazado: 'Rechazado', cerrado: 'Cerrado' };
</script>

<template>
  <article
    ref="root"
    class="doc-paper mx-auto flex w-full max-w-[816px] flex-col gap-6 rounded-md border border-border bg-white p-10 text-[13px] leading-relaxed text-[#1a1a1a]"
    aria-label="Documento del informe semanal"
    data-testid="informe-documento"
  >
    <header class="flex items-start justify-between gap-6 border-b border-[#d9d5cc] pb-4">
      <TocalLogo variant="completo" :size="44" label="Constructora Tocal" />
      <div class="text-right text-xs text-[#5c5a55]">
        <p class="font-medium text-[#1a1a1a]">Constructora Tocal Ltda.</p>
        <p>Informe semanal de obra</p>
        <p class="tabular-nums">Corte al {{ fecha(report.fecha_corte) }} · {{ estado }}</p>
      </div>
    </header>

    <div class="flex flex-col gap-1">
      <h1 class="text-xl font-semibold tracking-[-0.01em] text-[#1a1a1a]">{{ numeroAbbr(report.titulo) }}</h1>
      <p class="text-sm text-[#5c5a55]">
        {{ obra.nombre }}<template v-if="obra.mandante"> · Mandante {{ obra.mandante }}</template><template v-if="obra.servicio"> · {{ obra.servicio }}</template>
      </p>
    </div>

    <section v-for="s in sections" :key="s.id" :id="`doc-${s.id}`" class="doc-avoid flex flex-col gap-2">
      <h2 class="flex items-baseline gap-2 border-b border-[#e2ded5] pb-1 text-[15px] font-semibold text-[#1a1a1a]">
        <span class="font-mono text-xs tabular-nums text-[#8a877f]">{{ s.n }}</span>
        {{ s.title }}
      </h2>
      <dl v-if="s.items.length" class="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-4">
        <div v-for="it in s.items" :key="it.label" class="flex flex-col">
          <dt class="text-[11px] text-[#5c5a55]">{{ it.label }}</dt>
          <dd class="font-mono text-sm tabular-nums text-[#1a1a1a]">{{ it.value ?? '—' }}</dd>
        </div>
      </dl>
      <p v-if="s.text" class="whitespace-pre-line text-[#2b2a27]">{{ s.text }}</p>
      <table v-if="s.id === 'adicionales' && s.rows?.length" class="w-full border-collapse text-xs">
        <thead>
          <tr class="bg-[#f4f2ed] text-left">
            <th scope="col" class="border border-[#d9d5cc] px-2 py-1 font-medium">N.º</th>
            <th scope="col" class="border border-[#d9d5cc] px-2 py-1 font-medium">Descripción</th>
            <th scope="col" class="border border-[#d9d5cc] px-2 py-1 font-medium">Estado</th>
            <th scope="col" class="border border-[#d9d5cc] px-2 py-1 text-right font-medium">UF</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in s.rows" :key="r.id">
            <td class="border border-[#d9d5cc] px-2 py-1 tabular-nums">{{ r.numero }}</td>
            <td class="border border-[#d9d5cc] px-2 py-1">{{ r.descripcion }}</td>
            <td class="border border-[#d9d5cc] px-2 py-1">{{ ESTADO_AD[r.estado] || r.estado }}</td>
            <td class="border border-[#d9d5cc] px-2 py-1 text-right font-mono tabular-nums">{{ uf(r.monto_aprobado_uf ?? r.monto_uf) }}</td>
          </tr>
        </tbody>
      </table>
      <ul v-if="s.photos?.length" class="grid grid-cols-3 gap-3">
        <li v-for="r in s.photos" :key="r.photo.id" class="doc-avoid flex flex-col gap-1">
          <img :src="api.file(r.photo.storage_path)" :alt="r.photo.caption || 'Fotografía de obra'" class="aspect-[4/3] w-full rounded-xs object-cover" />
          <span class="text-[11px] leading-snug text-[#5c5a55]">{{ r.photo.caption || r.photo.sector || 'Sin descripción' }}</span>
        </li>
      </ul>
      <p v-if="s.nota" class="border-l-2 border-[#c6c6c6] pl-3 text-[#2b2a27]">{{ s.nota }}</p>
      <p v-if="!s.ok" class="text-xs text-[#8a877f]">Sin datos en el período.</p>
    </section>

    <footer v-if="data.visacion" class="doc-avoid mt-4 grid grid-cols-3 gap-6 pt-10">
      <div v-for="[key, label] in steps" :key="key" class="flex flex-col items-center border-t border-[#3a3a3a] pt-2 text-center text-xs">
        <span class="font-medium text-[#1a1a1a]">{{ data.visacion[key]?.responsable || '—' }}</span>
        <span class="text-[#5c5a55]">{{ label }}</span>
        <span class="tabular-nums text-[#5c5a55]">{{ data.visacion[key]?.estado === 'aprobado' ? `Visado el ${fecha(data.visacion[key].fecha)}` : 'Pendiente' }}</span>
      </div>
    </footer>
  </article>
</template>
