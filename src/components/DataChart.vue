<script setup>
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';

const p = defineProps({
  data: Object,
  type: { type: String, default: 'curve' },
  height: { type: Number, default: 300 },
  currency: { type: String, default: 'uf' },
});

const el = ref(null);
let instance;

const RUBRO_COLORS = {
  energia: '#ea580c',
  industrial: '#334155',
  comercial: '#f59e0b',
  educacional: '#64748b',
  urbanizacion: '#0284c7',
  otros: '#94a3b8',
};

const DONUT_COLORS = {
  facturado: '#16a34a',
  por_facturar: '#eab308',
  anticipo: '#3b82f6',
  retencion: '#ea580c',
  pendiente: '#94a3b8',
};

function config() {
  const d = p.data || {};
  const currKey = p.currency === 'clp' ? 'clp' : 'uf';

  if (p.type === 'curve') {
    const pts = d.points || [];
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0 },
      grid: { left: 45, right: 20, top: 20, bottom: 55 },
      xAxis: { type: 'category', data: pts.map(x => `S${x.semana}`) },
      yAxis: { type: 'value', min: 0, max: 100, axisLabel: { formatter: '{value}%' } },
      color: ['#64748b', '#ea580c', '#f59e0b'],
      series: [
        ['Programado', 'programado'],
        ['Real', 'real'],
        ['Reprogramado', 'reprogramado'],
      ].map(([name, key]) => ({
        name,
        type: 'line',
        smooth: true,
        connectNulls: false,
        symbolSize: 5,
        data: pts.map(x => x[key]),
      })),
    };
  }

  if (p.type === 'staff') {
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0 },
      grid: { left: 45, right: 20, top: 15, bottom: 55 },
      xAxis: { type: 'category', data: (d.weeks || []).map(x => `S${x.numero}`) },
      yAxis: { type: 'value' },
      color: ['#ea580c', '#3b82f6'],
      series: [
        ['Personal Tocal', 'tocal'],
        ['Subcontratos', 'subcontrato'],
      ].map(([name, key]) => ({
        name,
        type: 'bar',
        barMaxWidth: 24,
        data: (d.weeks || []).map(x => x[key]),
      })),
    };
  }

  if (p.type === 'monthly') {
    const seriesList = d.series || [];
    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0 },
      grid: { left: 60, right: 20, top: 18, bottom: 55 },
      xAxis: { type: 'category', data: d.months || [] },
      yAxis: { type: 'value' },
      color: ['#cbd5e1', '#94a3b8', '#ea580c'],
      series: seriesList.map((x, idx) => ({
        name: String(x.year),
        type: 'bar',
        barMaxWidth: 18,
        itemStyle: {
          borderRadius: [4, 4, 0, 0],
          color: x.year === d.current ? '#ea580c' : idx === 0 ? '#cbd5e1' : '#64748b',
        },
        data: x[currKey] || x.uf || [],
      })),
    };
  }

  if (p.type === 'annual') {
    const years = d.years || [];
    const values = d[currKey] || d.uf || [];
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 60, right: 20, top: 18, bottom: 40 },
      xAxis: { type: 'category', data: years.map(String) },
      yAxis: { type: 'value' },
      series: [
        {
          name: currKey.toUpperCase(),
          type: 'bar',
          barMaxWidth: 32,
          data: values.map((val, idx) => ({
            value: val,
            itemStyle: {
              borderRadius: [6, 6, 0, 0],
              color: years[idx] === d.current ? '#ea580c' : '#475569',
            },
          })),
        },
      ],
    };
  }

  if (p.type === 'sector') {
    const years = d.years || [];
    const series = d.series || [];
    return {
      tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { bottom: 0 },
      grid: { left: 60, right: 20, top: 18, bottom: 60 },
      xAxis: { type: 'category', data: years.map(String) },
      yAxis: { type: 'value' },
      series: series.map(s => ({
        name: s.name,
        type: 'bar',
        stack: 'rubros',
        barMaxWidth: 32,
        itemStyle: { color: RUBRO_COLORS[s.key] || '#64748b' },
        data: s[currKey] || s.uf || [],
      })),
    };
  }

  if (p.type === 'share') {
    const items = d.items || [];
    return {
      tooltip: { trigger: 'item' },
      series: [
        {
          name: 'Rubro',
          type: 'pie',
          radius: ['55%', '82%'],
          avoidLabelOverlap: true,
          label: { show: false },
          data: items.map(it => ({
            name: it.name,
            value: it[currKey] ?? it.uf ?? 0,
            itemStyle: { color: RUBRO_COLORS[it.key] || '#ea580c' },
          })),
        },
      ],
    };
  }

  if (p.type === 'spark') {
    const labels = d.labels || [];
    const values = d.values || [];
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 6, right: 6, top: 6, bottom: 20 },
      xAxis: {
        type: 'category',
        data: labels.map(m => String(m).slice(0, 3)),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { fontSize: 10, color: '#64748b' },
      },
      yAxis: { type: 'value', show: false },
      series: [
        {
          name: 'UF',
          type: 'bar',
          barMaxWidth: 14,
          itemStyle: { color: '#ea580c', borderRadius: [4, 4, 0, 0] },
          data: values,
        },
      ],
    };
  }

  if (p.type === 'accidents') {
    return {
      tooltip: { trigger: 'axis' },
      grid: { left: 40, right: 15, top: 20, bottom: 30 },
      xAxis: { type: 'category', data: (d.months || []).map(x => x.label) },
      yAxis: { type: 'value' },
      series: [
        {
          type: 'bar',
          name: 'Accidentes',
          itemStyle: { color: '#dc2626', borderRadius: [4, 4, 0, 0] },
          data: (d.months || []).map(x => x.accidentes),
        },
      ],
    };
  }

  if (p.type === 'donut') {
    const rawItems = d.items || d.series || [];
    const items = rawItems
      .map(it => ({
        name: it.name,
        value: Number(it.value ?? it.uf ?? 0),
        key: it.key,
        color: it.color,
      }))
      .filter(it => it.value > 0);

    if (!items.length) {
      return {
        title: {
          text: 'Sin registros de facturacion',
          left: 'center',
          top: 'center',
          textStyle: { fontSize: 13, color: '#94a3b8', fontWeight: 'normal' },
        },
      };
    }

    return {
      tooltip: {
        trigger: 'item',
        formatter: params => {
          const val = Number(params.value || 0).toLocaleString('es-CL', {
            minimumFractionDigits: 1,
            maximumFractionDigits: 2,
          });
          return `${params.marker} <b>${params.name}</b><br/>${val} UF (${params.percent}%)`;
        },
      },
      legend: {
        orient: 'horizontal',
        bottom: 0,
        icon: 'circle',
        textStyle: { fontSize: 10, color: '#475569' },
        itemWidth: 8,
        itemHeight: 8,
      },
      series: [
        {
          name: 'Distribucion',
          type: 'pie',
          radius: ['45%', '72%'],
          center: ['50%', '42%'],
          avoidLabelOverlap: true,
          itemStyle: {
            borderRadius: 4,
            borderColor: '#ffffff',
            borderWidth: 2,
          },
          label: {
            show: false,
          },
          emphasis: {
            label: {
              show: true,
              fontSize: 11,
              fontWeight: 'bold',
            },
          },
          data: items.map(it => ({
            name: it.name,
            value: it.value,
            itemStyle: { color: DONUT_COLORS[it.key] || it.color || '#64748b' },
          })),
        },
      ],
    };
  }

  return { title: { text: 'Sin datos' } };
}

async function draw() {
  await nextTick();
  if (!el.value) return;
  if (!window.echarts) {
    let retries = 0;
    while (!window.echarts && retries < 25) {
      await new Promise(r => setTimeout(r, 100));
      retries++;
    }
  }
  if (!el.value || !window.echarts) return;
  instance ||= window.echarts.init(el.value);
  instance.setOption(config(), true);
  instance.resize();
}

function resize() {
  instance?.resize();
}

onMounted(() => {
  draw();
  window.addEventListener('resize', resize);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize);
  instance?.dispose();
});

watch(() => [p.data, p.type, p.currency], draw, { deep: true });
</script>

<template>
  <div
    ref="el"
    :style="{ height: height + 'px', width: '100%' }"
    role="img"
    :aria-label="data?.summary || 'Gráfico Tocal'"
  ></div>
</template>
