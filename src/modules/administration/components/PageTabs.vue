<script setup>
// Tabs con subrayado. Con `query` sincroniza la pestaña con ?tab=. tabs: [{ value, label, count? }].
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ChevronLeft, ChevronRight } from '@lucide/vue';
import { motion } from 'motion-v';
import { cn } from '@/lib/utils';
import { EASE } from '@/lib/motion';

// El subrayado de la pestaña activa se desliza entre pestañas (layoutId, 220 ms).
const slide = { type: 'tween', duration: 0.22, ease: EASE };

const model = defineModel({ type: String, default: '' });
const props = defineProps({
  tabs: { type: Array, required: true },
  query: { type: Boolean, default: false },
  label: { type: String, default: 'Secciones' },
  idPrefix: { type: String, default: 'tab' },
});

const route = useRoute();
const router = useRouter();
const list = ref(null);

const valid = v => props.tabs.some(t => t.value === v);

if (props.query && valid(String(route.query.tab || ''))) model.value = String(route.query.tab);
if (!valid(model.value) && props.tabs.length) model.value = props.tabs[0].value;

watch(() => route.query.tab, v => {
  if (props.query && valid(String(v || '')) && v !== model.value) model.value = String(v);
});
watch(model, v => {
  if (!props.query || route.query.tab === v) return;
  const query = { ...route.query };
  if (v === props.tabs[0]?.value) delete query.tab;
  else query.tab = v;
  router.replace({ query });
});
watch(() => props.tabs.map(t => t.value).join('|'), () => {
  if (!valid(model.value) && props.tabs.length) model.value = props.tabs[0].value;
});

// Pestañas que no caben (móvil): un botón con chevron en el borde indica que hay más.
const moreLeft = ref(false);
const moreRight = ref(false);
function measure() {
  const el = list.value;
  if (!el) return;
  moreLeft.value = el.scrollLeft > 1;
  moreRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
}
function scrollBy(dir) {
  const el = list.value;
  if (!el) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollBy({ left: dir * el.clientWidth * 0.6, behavior: reduce ? 'auto' : 'smooth' });
}
let observer = null;
onMounted(() => {
  measure();
  list.value?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  list.value?.addEventListener('scroll', measure, { passive: true });
  if (typeof ResizeObserver !== 'undefined' && list.value) {
    observer = new ResizeObserver(measure);
    observer.observe(list.value);
  }
});
onBeforeUnmount(() => {
  list.value?.removeEventListener('scroll', measure);
  observer?.disconnect();
});
watch(() => props.tabs.map(t => `${t.value}:${t.count ?? ''}`).join('|'), () => nextTick(measure));

function onKey(e, idx) {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  e.preventDefault();
  const next = (idx + (e.key === 'ArrowRight' ? 1 : -1) + props.tabs.length) % props.tabs.length;
  model.value = props.tabs[next].value;
  nextTick(() => list.value?.querySelectorAll('[role=tab]')[next]?.focus());
}
</script>

<template>
  <div class="relative">
  <div ref="list" role="tablist" :aria-label="label" class="-mb-px flex gap-0 overflow-x-auto border-b border-border [scrollbar-width:none]">
    <button
      v-for="(t, idx) in tabs"
      :id="`${idPrefix}-${t.value}`"
      :key="t.value"
      type="button"
      role="tab"
      :aria-selected="model === t.value"
      :aria-controls="`${idPrefix}-${t.value}-panel`"
      :tabindex="model === t.value ? 0 : -1"
      :class="cn(
        'relative flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-4 text-sm transition-colors duration-150 outline-none first:pl-0 focus-visible:ring-2 focus-visible:ring-ring',
        model === t.value ? 'font-semibold text-fg' : 'text-muted-foreground hover:text-fg',
      )"
      @click="model = t.value"
      @keydown="onKey($event, idx)"
    >
      {{ t.label }}
      <span v-if="t.count != null" class="rounded-full bg-tag px-1.5 text-xs tabular-nums text-fg">{{ t.count }}</span>
      <motion.span
        v-if="model === t.value"
        :layout-id="`${idPrefix}-underline`"
        :transition="slide"
        aria-hidden="true"
        class="absolute inset-x-0 -bottom-0.5 h-0.5 bg-primary"
      />
    </button>
  </div>
  <div v-if="moreLeft" class="pointer-events-none absolute inset-y-0 left-0 flex" aria-hidden="true">
    <button
      type="button"
      tabindex="-1"
      class="pointer-events-auto flex w-8 items-center justify-center bg-background text-fg"
      @click="scrollBy(-1)"
    >
      <ChevronLeft class="size-4" />
    </button>
    <span class="w-2 bg-background/85" />
    <span class="w-2 bg-background/60" />
    <span class="w-2 bg-background/30" />
  </div>
  <!-- Borde derecho: desvanecido y chevron cuando hay más pestañas. -->
  <div v-if="moreRight" class="pointer-events-none absolute inset-y-0 right-0 flex" aria-hidden="true">
    <span class="w-2 bg-background/30" />
    <span class="w-2 bg-background/60" />
    <span class="w-2 bg-background/85" />
    <button
      type="button"
      tabindex="-1"
      class="pointer-events-auto flex w-8 items-center justify-center bg-background text-fg"
      @click="scrollBy(1)"
    >
      <ChevronRight class="size-4" />
    </button>
  </div>
  </div>
</template>
