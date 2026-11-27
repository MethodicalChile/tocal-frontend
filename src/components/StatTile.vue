<script setup>
import { computed } from 'vue';
const p = defineProps({
  label: String,
  value: [String, Number],
  hint: String,
  tone: String,
  focal: Boolean,
  progress: { type: Number, default: null },
});
const classes = computed(() => [
  'stat-tile',
  p.focal ? 'is-focal' : '',
  p.tone ? 'tone-' + p.tone : '',
]);
const clampedProgress = computed(() => {
  if (p.progress === null || p.progress === undefined || Number.isNaN(Number(p.progress))) return null;
  return Math.min(100, Math.max(0, Number(p.progress)));
});
</script>
<template>
  <article :class="classes">
    <div class="stat-tile__main">
      <div v-if="$slots.icon" class="stat-tile__icon-box">
        <slot name="icon" />
      </div>
      <div class="stat-tile__body">
        <div class="stat-tile__head">
          <span class="stat-tile__label">{{ label }}</span>
        </div>
        <div class="stat-tile__value display">{{ value ?? '—' }}</div>
        <p v-if="hint" class="stat-tile__hint">
          <slot name="hint">{{ hint }}</slot>
        </p>
      </div>
    </div>
    <div v-if="clampedProgress !== null" class="stat-tile__meter">
      <div class="stat-tile__meter-fill" :style="{ width: `${clampedProgress}%` }"></div>
    </div>
  </article>
</template>
