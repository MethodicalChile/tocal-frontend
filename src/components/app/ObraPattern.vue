<script setup>
// Portada de obra sin foto: plano esquemático en SVG según el id y el color de la obra. Decorativo.
import { computed } from 'vue';
import { hashString, obraColor } from '@/lib/palette';

const props = defineProps({
  id: { type: [String, Number], required: true },
  height: { type: Number, default: 72 },
});

const W = 320;
const color = computed(() => obraColor(props.id));

// Generador pseudoaleatorio con semilla del id: el mismo plano en cada visita.
function rng(seed) {
  let s = seed || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0;
    return s / 4294967296;
  };
}

const plan = computed(() => {
  const H = props.height;
  const rand = rng(hashString(props.id));
  const step = 16;
  const grid = [];
  for (let x = step; x < W; x += step) grid.push({ x1: x, y1: 0, x2: x, y2: H, axis: x % (step * 4) === 0 });
  for (let y = step; y < H; y += step) grid.push({ x1: 0, y1: y, x2: W, y2: y, axis: y % (step * 4) === 0 });

  // Volúmenes: 2 a 4 rectángulos alineados a la retícula.
  const rooms = [];
  const count = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i += 1) {
    const w = step * (3 + Math.floor(rand() * 6));
    const h = step * (1 + Math.floor(rand() * Math.max(1, H / step - 2)));
    const x = step * Math.floor(rand() * ((W - w) / step));
    const y = step * Math.floor(rand() * Math.max(1, (H - h) / step));
    rooms.push({ x, y, w, h, fill: i === 0 });
  }
  // Ejes con círculo de referencia (como en un plano de arquitectura).
  const marks = [0.25, 0.6, 0.85].map(f => ({ cx: Math.round((W * f) / step) * step, cy: 6 }));
  return { grid, rooms, marks };
});
</script>

<template>
  <svg
    :viewBox="`0 0 ${W} ${height}`"
    preserveAspectRatio="xMidYMid slice"
    class="block w-full"
    :style="{ height: `${height}px`, color }"
    aria-hidden="true"
    focusable="false"
  >
    <rect :width="W" :height="height" fill="currentColor" fill-opacity="0.08" />
    <line
      v-for="(g, i) in plan.grid"
      :key="`g${i}`"
      :x1="g.x1"
      :y1="g.y1"
      :x2="g.x2"
      :y2="g.y2"
      stroke="currentColor"
      :stroke-opacity="g.axis ? 0.32 : 0.14"
      stroke-width="1"
      :stroke-dasharray="g.axis ? '4 3' : undefined"
    />
    <rect
      v-for="(r, i) in plan.rooms"
      :key="`r${i}`"
      :x="r.x + 0.5"
      :y="r.y + 0.5"
      :width="r.w"
      :height="r.h"
      fill="currentColor"
      :fill-opacity="r.fill ? 0.22 : 0"
      stroke="currentColor"
      stroke-opacity="0.75"
      stroke-width="1.5"
    />
    <circle
      v-for="(m, i) in plan.marks"
      :key="`m${i}`"
      :cx="m.cx"
      :cy="m.cy"
      r="4"
      fill="var(--surface)"
      stroke="currentColor"
      stroke-opacity="0.6"
    />
  </svg>
</template>
