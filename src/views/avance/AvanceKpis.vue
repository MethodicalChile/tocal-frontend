<script setup>
// Indicadores de la curva activa: real, desviación, SPI, plazo e hito crítico. Todo sale de GET /avance.
import { computed } from 'vue';
import { fecha, num, percent, plural } from '@/lib/format';
import ProgressRing from '@/components/app/ProgressRing.vue';
import Sparkline from '@/components/app/Sparkline.vue';
import StatusPill from '@/components/app/StatusPill.vue';

const props = defineProps({
  curve: { type: Object, required: true },
  hitoCritico: { type: Object, default: null },
  color: { type: String, default: 'var(--d-avance)' },
});

const pct = v => (v == null || v === '' ? null : Number(v) * 100);
const real = computed(() => pct(props.curve.state?.real));
const prog = computed(() => pct(props.curve.state?.programado));
const gap = computed(() => (real.value != null && prog.value != null ? real.value - prog.value : null));
const gapText = computed(() => (gap.value == null ? '—' : `${gap.value > 0 ? '+' : gap.value < 0 ? '−' : '±'}${num(Math.abs(gap.value), 1)}`));

const puntos = computed(() => props.curve.chart?.points || []);
// Desviación semana a semana (real − programado) en las semanas con avance real.
const desvios = computed(() => puntos.value.filter(p => p.real != null && p.programado != null).map(p => Number(p.real) - Number(p.programado)).slice(-16));

const spi = computed(() => (props.curve.spi ? Number(String(props.curve.spi).replace(',', '.')) : null));
// Escala del SPI de 0,8 a 1,2 con la marca en 1,0.
const spiPos = computed(() => (spi.value == null ? 0 : Math.min(100, Math.max(0, ((spi.value - 0.8) / 0.4) * 100))));
const diasAtraso = computed(() => {
  const m = /(\d+)\s*d[ií]as?/.exec(String(props.curve.tile_hint || ''));
  return m ? Number(m[1]) : null;
});

// Plazo: semana de corte contra la última semana programada, frente al avance real.
const semana = computed(() => props.curve.state?.semana ?? null);
const totalSemanas = computed(() => puntos.value.at(-1)?.semana ?? null);
const tiempoPct = computed(() => (semana.value && totalSemanas.value ? (semana.value / totalSemanas.value) * 100 : null));

const HITO = { ok: ['Cumplido', 'ok'], atraso: ['Atrasado', 'bad'], pendiente: ['Pendiente', 'neutral'] };
const h = computed(() => props.hitoCritico);
</script>

<template>
  <section aria-label="Indicadores de avance" class="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2 xl:grid-cols-5" data-testid="avance-kpis">
    <!-- Avance real con el programado -->
    <article class="flex items-center gap-4 bg-card p-5" data-ring="curva">
      <ProgressRing :value="real" :reference="prog" :decimals="0" :size="76" :stroke="10" :show-value="false" label="Real frente a programado" :color="color" />
      <div class="flex min-w-0 flex-col gap-1">
        <h3 class="text-xs text-muted-fg">Avance real</h3>
        <p class="text-3xl font-light leading-none tabular-nums text-fg">{{ real == null ? '—' : num(real, 1) }}<span class="text-base text-muted-fg"> %</span></p>
        <p class="text-xs tabular-nums text-muted-fg">programado {{ prog == null ? '—' : percent(prog, 1) }}</p>
      </div>
    </article>

    <!-- Desviación y su historia -->
    <article class="flex flex-col gap-2 bg-card p-5">
      <h3 class="text-xs text-muted-fg">Desviación</h3>
      <p class="flex items-baseline gap-1.5 leading-none">
        <span class="text-3xl font-light tabular-nums" :class="gap == null ? 'text-fg' : gap < -0.05 ? 'text-bad' : gap > 0.05 ? 'text-ok' : 'text-fg'">{{ gapText }}</span>
        <span class="text-sm text-muted-fg">pp</span>
      </p>
      <Sparkline
        v-if="desvios.length >= 2"
        type="bar"
        class="mt-auto h-9 w-full"
        :values="desvios"
        :width="200"
        :height="36"
        :color="gap != null && gap < 0 ? 'var(--bad)' : 'var(--ok)'"
        :label="`Desviación de las últimas ${desvios.length} semanas`"
      />
      <p class="text-xs text-muted-fg">últimas {{ desvios.length }} semanas</p>
    </article>

    <!-- SPI contra 1,0 -->
    <article class="flex flex-col gap-2 bg-card p-5">
      <h3 class="text-xs text-muted-fg">SPI</h3>
      <p class="flex items-baseline gap-2 leading-none">
        <span class="text-3xl font-light tabular-nums" :class="spi != null && spi < 1 ? 'text-bad' : 'text-fg'">{{ spi == null ? '—' : num(spi, 2) }}</span>
        <span v-if="diasAtraso" class="text-sm tabular-nums text-bad">{{ plural(diasAtraso, 'día', 'días') }} de atraso</span>
      </p>
      <div v-if="spi != null" class="mt-auto flex flex-col gap-1">
        <div class="relative h-2 rounded-full bg-gradient-to-r from-sev-bad/35 via-muted to-sev-ok/35">
          <span class="absolute -top-1 -bottom-1 left-1/2 w-0.5 -translate-x-1/2 bg-fg" aria-hidden="true" />
          <span class="kpi-spi absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card shadow-sm" :class="spi < 1 ? 'bg-bad' : 'bg-ok'" :style="{ left: `${spiPos}%` }" />
        </div>
        <span class="flex justify-between text-[11px] tabular-nums text-muted-fg"><span>0,8</span><span>1,0</span><span>1,2</span></span>
      </div>
    </article>

    <!-- Plazo: tiempo cursado frente a avance real -->
    <article class="flex flex-col gap-2 bg-card p-5">
      <h3 class="text-xs text-muted-fg">Plazo</h3>
      <p class="flex items-baseline gap-1.5 leading-none">
        <span class="text-3xl font-light tabular-nums text-fg">{{ semana ?? '—' }}</span>
        <span class="text-sm text-muted-fg">de {{ totalSemanas ?? '—' }} semanas</span>
      </p>
      <div v-if="tiempoPct != null" class="mt-auto flex flex-col gap-1.5">
        <div class="flex items-center gap-2 text-[11px] text-muted-fg">
          <span class="w-12 shrink-0">Tiempo</span>
          <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span class="kpi-barra block h-full rounded-full bg-fg-2" :style="{ width: `${tiempoPct}%` }" /></span>
          <span class="w-9 text-right tabular-nums text-fg">{{ percent(tiempoPct, 0) }}</span>
        </div>
        <div class="flex items-center gap-2 text-[11px] text-muted-fg">
          <span class="w-12 shrink-0">Avance</span>
          <span class="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><span class="kpi-barra block h-full rounded-full" :style="{ width: `${real ?? 0}%`, backgroundColor: color }" /></span>
          <span class="w-9 text-right tabular-nums text-fg">{{ real == null ? '—' : percent(real, 0) }}</span>
        </div>
      </div>
    </article>

    <!-- Hito crítico -->
    <article class="flex flex-col gap-2 bg-card p-5 sm:col-span-2 xl:col-span-1" data-ring="plazo">
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-xs text-muted-fg">Hito crítico</h3>
        <StatusPill v-if="h && HITO[h.status]" :label="HITO[h.status][0]" :tone="HITO[h.status][1]" />
      </div>
      <template v-if="h">
        <p class="line-clamp-2 text-sm font-medium text-fg">{{ h.descripcion }}</p>
        <div class="mt-auto flex flex-col gap-1">
          <div class="relative h-2 overflow-hidden rounded-full bg-muted" role="img" :aria-label="`Real ${percent(Number(h.real_pct) * 100)} de ${percent(Number(h.programado_pct) * 100)} programado`">
            <span class="kpi-barra absolute inset-y-0 left-0 rounded-full" :class="h.status === 'atraso' ? 'bg-bad' : 'bg-dom'" :style="{ width: `${Math.min(100, Number(h.real_pct) * 100)}%` }" />
          </div>
          <span class="flex justify-between text-[11px] tabular-nums text-muted-fg">
            <span>real {{ percent(Number(h.real_pct) * 100) }} de {{ percent(Number(h.programado_pct) * 100) }}</span>
            <span>fin {{ fecha(h.fin) }}</span>
          </span>
        </div>
      </template>
      <p v-else class="text-sm text-muted-fg">Sin hitos cargados.</p>
    </article>
  </section>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .kpi-barra {
    animation: kpi-crece 800ms var(--ease-emph) both;
    transform-origin: left;
  }
  .kpi-spi {
    transition: left 800ms var(--ease-emph);
  }
}
@keyframes kpi-crece {
  from { transform: scaleX(0); }
}
</style>
