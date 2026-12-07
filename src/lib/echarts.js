// ECharts por módulos, con import dinámico: queda en vendor-charts y solo baja en las rutas con gráficos.
let cargando = null;

export function loadECharts() {
  if (!cargando) {
    cargando = import('./echartsModulos.js').then(({ default: core }) => {
      if (typeof window !== 'undefined') window.echarts = core;
      return core;
    }).catch(err => {
      cargando = null;
      throw err;
    });
  }
  return cargando;
}

// Instancia ya cargada (o null), para uso síncrono después del primer dibujo.
export function echartsCargado() {
  return typeof window !== 'undefined' && window.echarts ? window.echarts : null;
}
