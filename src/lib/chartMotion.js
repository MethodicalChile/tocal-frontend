// Movimiento de los gráficos: tiempos, coreografía por tipo y regla de entrada. El marco aparece de inmediato y solo entra el dato, una vez por sesión.
import { getCurrentInstance, onBeforeUnmount, ref, watch } from 'vue';

// --- Tokens ----------------------------------------------------------------------------------
export const DATA = 700; // entrada del dato
export const DATA_LARGO = 900; // solo la curva S real
export const UPDATE = 600; // filtro, obra o período
export const STAGGER_PUNTO = 24; // entre categorías de un mismo gráfico
export const STAGGER_TOPE = 280; // tope del desfase total entre puntos
export const STAGGER_TARJETA = 70; // entre gráficos del mismo bento
export const EASE = 'cubicOut';
export const EASE_CSS = 'cubic-bezier(0.16, 1, 0.3, 1)';
export const REFERENCIA = 300; // líneas de acumulado y meta
// Atraso de la curva programada o reprogramada respecto de la real (dato antes que referencia).
export const RETRASO_REF = 180;
export const CAPA = 160; // capas finales: Hoy, desviación, umbral, punto final
export const FADE_AREA = 200; // relleno del área real, después de la línea
export const ENTRE_SERIES = 60; // entre obras de un gráfico multi-obra y entre etapas
export const ENTRE_COLUMNAS = 12; // heatmap, semana a semana
export const ENTRE_HITOS = 40; // hitos de una línea de tiempo
export const SPARK = 600; // sparkline
export const PANTALLA_QUIETA = 1200; // toda la pantalla quieta antes de esto
export const UMBRAL_VISTA = 0.35;
export const UMBRAL_PUNTOS = 2000; // por encima, sin animación (animationThreshold)
export const INMEDIATO = 0; // referencias que quedan fijas desde el primer cuadro
export const INICIO = 150; // lo que tarda un canvas de ECharts en dibujarse desde su turno
// Con cubicOut, a 250 ms del final la marca ya cubre más del 95 %: ahí entran las referencias.
export const LECTURA = 250;

/** Tiempos para CSS y SVG (custom properties). */
export function cssTiempos(retraso = 0) {
  return {
    '--cm-data': `${DATA}ms`,
    '--cm-spark': `${SPARK}ms`,
    '--cm-capa': `${CAPA}ms`,
    '--cm-ease': EASE_CSS,
    '--cm-retraso': `${retraso}ms`,
  };
}

export function reducedMotion() {
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/** Desfase de la categoría idx, con tope. */
export function stagger(idx, paso = STAGGER_PUNTO, tope = STAGGER_TOPE) {
  return Math.min(Math.max(0, idx) * paso, tope);
}


// --- Memoria de la sesión (en memoria: al recargar, la entrada se repite) ---
const animados = new Set();

/** Solo para pruebas: olvida qué gráficos ya entraron. */
export function olvidarEntradas() {
  animados.clear();
}

// Los gráficos que entran en el mismo cuadro se ordenan como el bento, con STAGGER_TARJETA entre ellos.
let cola = [];
let turnoPendiente = false;

function repartir() {
  turnoPendiente = false;
  const lote = cola.splice(0);
  const pos = r => {
    const rect = r.el?.getBoundingClientRect?.();
    return rect ? [Math.round(rect.top / 8), rect.left] : [0, 0];
  };
  lote.sort((a, b) => {
    const [ta, la] = pos(a);
    const [tb, lb] = pos(b);
    return ta - tb || la - lb;
  });
  // Se reserva lo que tarda un gráfico en iniciarse (canvas de ECharts) desde su turno.
  let paso = STAGGER_TARJETA;
  lote.forEach((r, i) => {
    if (i > 0) paso = Math.min(paso, Math.max(0, (PANTALLA_QUIETA - INICIO - r.total) / i));
  });
  lote.forEach((r, i) => r.empezar(Math.round(i * paso)));
}

function pedirTurno(req) {
  cola.push(req);
  if (turnoPendiente) return;
  turnoPendiente = true;
  // Dos cuadros, para que lo recién insertado se pinte en su estado inicial y su transición CSS corra.
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => requestAnimationFrame(repartir));
  else repartir();
}

function claveRuta() {
  const route = getCurrentInstance()?.appContext.config.globalProperties.$route;
  const patron = route?.matched?.length ? route.matched.map(m => m.path).join('>') : '';
  return patron || route?.path || (typeof location !== 'undefined' ? location.pathname : '');
}

/** Id estable de un gráfico a partir de su etiqueta (sin cifras, que cambian con los datos). */
export function idDeGrafico(...partes) {
  return partes.filter(Boolean).map(p => String(p).replace(/[\d.,%]+/g, '#').trim()).join('|');
}

/**
 * Decide si un gráfico hace su entrada: visible (35 %), con datos, no animado antes en la sesión y sin movimiento reducido.
 * Devuelve refs { mostrar, animar, retraso, estado } y terminar().
 */
export function useChartEntrance(el, { id = '', ready = () => true, total = DATA, auto = false } = {}) {
  const clave = `${claveRuta()}|${typeof id === 'function' ? id() : id}`;
  const sinEntrada = reducedMotion() || animados.has(clave);
  const mostrar = ref(sinEntrada);
  const animar = ref(false);
  const retraso = ref(0);
  const estado = ref(sinEntrada ? 'quieto' : 'espera');
  const totalDe = () => (typeof total === 'function' ? total() : total);

  let visible = false;
  let enCola = false;
  let vivo = true;
  let io = null;
  let reloj = null;

  function terminar() {
    if (reloj) clearTimeout(reloj);
    reloj = null;
    animar.value = false;
    retraso.value = 0;
    estado.value = 'quieto';
  }

  function intentar() {
    if (mostrar.value || enCola || !visible || !ready()) return;
    enCola = true;
    pedirTurno({
      el: el.value,
      total: totalDe(),
      empezar(desfase) {
        if (!vivo) return;
        animados.add(clave);
        retraso.value = desfase;
        animar.value = true;
        mostrar.value = true;
        estado.value = 'entrando';
        if (auto) reloj = setTimeout(terminar, desfase + totalDe() + 32);
      },
    });
  }

  function observar(node) {
    io?.disconnect();
    io = null;
    if (!node || mostrar.value) return;
    if (typeof IntersectionObserver === 'undefined') {
      visible = true;
      intentar();
      return;
    }
    io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting && e.intersectionRatio >= UMBRAL_VISTA - 0.01)) {
        visible = true;
        io?.disconnect();
        io = null;
        intentar();
      }
    }, { threshold: [UMBRAL_VISTA] });
    io.observe(node);
  }

  if (!sinEntrada) {
    watch(el, observar, { immediate: true, flush: 'post' });
    watch(() => ready(), intentar);
  }

  onBeforeUnmount(() => {
    vivo = false;
    io?.disconnect();
    if (reloj) clearTimeout(reloj);
  });

  return { mostrar, animar, retraso, estado, terminar, clave };
}

// --- ECharts ---------------------------------------------------------------------------------

/** Opciones globales de la pasada de entrada. */
export function entradaECharts() {
  return {
    animation: true,
    animationThreshold: UMBRAL_PUNTOS,
    animationDuration: DATA,
    animationEasing: EASE,
    animationDelay: 0,
    animationDurationUpdate: UPDATE,
    animationEasingUpdate: EASE,
    animationDelayUpdate: 0,
  };
}

/** Opciones globales de un dibujo sin entrada: estado final en el primer cuadro. */
export function quietoECharts() {
  return { animation: false };
}

/** Opciones globales de las actualizaciones (filtro, obra, período); nada con movimiento reducido. */
export function actualizacionECharts() {
  if (reducedMotion()) return { animation: false };
  return {
    animation: true,
    animationThreshold: UMBRAL_PUNTOS,
    animationDurationUpdate: UPDATE,
    animationEasingUpdate: EASE,
    animationDelayUpdate: 0,
  };
}

const lista = v => (Array.isArray(v) ? v : v ? [v] : []);
const largo = s => (Array.isArray(s.data) ? s.data.length : 0);
const esReferencia = s => s.type === 'line' && (s.lineStyle?.type === 'dashed' || Array.isArray(s.lineStyle?.type));
const marcas = ['markLine', 'markArea', 'markPoint'];

function marcasAlFinal(s, desde) {
  for (const m of marcas) {
    if (!s[m]) continue;
    s[m] = { ...s[m], animation: true, animationDuration: CAPA, animationDelay: desde, animationEasing: EASE };
  }
}

/** En las actualizaciones, series y marcas entran sin los desfases de la entrada. */
export function limpiarEntrada(option) {
  for (const s of lista(option.series)) {
    s.animationDelay = INMEDIATO;
    s.animationDuration = UPDATE;
    for (const m of marcas) if (s[m]) s[m] = { ...s[m], animationDelay: INMEDIATO, animationDuration: UPDATE };
  }
  return option;
}

/** Coreografía de entrada según el tipo: fija animationDuration y animationDelay. Devuelve { option, total }. */
export function coreografia(option, tipo = '', desfase = 0) {
  const series = lista(option.series);
  const d = ms => Math.round(desfase + ms);
  let fin = DATA;

  if (tipo === 'curve') {
    // Orden marco → dato → referencias: la real en 900 ms y el programado detrás con RETRASO_REF, sin adelantarla.
    const real = series.find(s => s.name === 'Real');
    const n = largo(real || {});
    const ultimo = real ? real.data.reduce((k, v, i) => (v != null ? i : k), -1) : -1;
    const inicioReal = 100;
    const llega = inicioReal + DATA_LARGO * (n > 1 ? Math.max(0, ultimo) / (n - 1) : 1);
    for (const s of series) {
      if (s === real) {
        s.animationDuration = DATA_LARGO;
        s.animationDelay = d(inicioReal);
        marcasAlFinal(s, d(llega));
      } else if (s.name === 'marcas-real') {
        s.animationDuration = CAPA;
        s.animationDelay = d(llega);
      } else if (s.name === 'area-real') {
        s.animationDuration = FADE_AREA;
        s.animationDelay = d(llega);
      } else if (s.name === 'Desviación' || s.name === 'base-desvio') {
        s.animationDuration = CAPA;
        s.animationDelay = d(llega);
      } else {
        s.animationDuration = DATA_LARGO;
        s.animationDelay = d(inicioReal + RETRASO_REF);
      }
    }
    fin = Math.max(llega + Math.max(FADE_AREA, CAPA), inicioReal + DATA_LARGO + RETRASO_REF);
  } else if (tipo === 'multiCurve') {
    // Cada obra de izquierda a derecha, 60 ms entre obras y la seleccionada al final.
    const reales = series.filter(s => !esReferencia(s));
    const orden = [...reales].sort((a, b) => (a.z ?? 2) - (b.z ?? 2));
    const turno = new Map();
    orden.forEach((s, i) => {
      s.animationDuration = DATA;
      s.animationDelay = d(i * ENTRE_SERIES);
      turno.set(s.name, i);
    });
    for (const s of series.filter(esReferencia)) {
      s.animationDuration = DATA;
      s.animationDelay = d((turno.get(s.name) ?? 0) * ENTRE_SERIES + RETRASO_REF);
    }
    fin = DATA + Math.max(0, orden.length - 1) * ENTRE_SERIES + RETRASO_REF;
  } else if (tipo === 'partidas') {
    // El programado queda fijo como referencia; solo crece el real, de arriba abajo.
    for (const s of series) {
      if (s.name === 'Programado') {
        s.animationDuration = INMEDIATO;
        s.animationDelay = INMEDIATO;
      } else {
        s.animationDuration = DATA;
        s.animationDelay = idx => d(stagger(idx));
      }
    }
    fin = DATA + Math.min(stagger(largo(series[0] || {})), STAGGER_TOPE);
  } else if (tipo === 'donut' || tipo === 'share') {
    // Barrido horario desde las 12; los sectores no giran.
    for (const s of series) {
      s.animationType = 'expansion';
      s.animationTypeUpdate = 'transition';
      s.startAngle = 90;
      s.clockwise = true;
      s.animationDuration = DATA;
      s.animationDelay = d(0);
    }
  } else if (tipo === 'gauge') {
    for (const s of series) {
      s.animationDuration = DATA;
      s.animationDelay = d(0);
      s.animationEasing = EASE;
    }
  } else if (tipo === 'heatmap') {
    // Celdas solo con opacidad, columna por columna (12 ms entre semanas).
    for (const s of series) {
      const datos = s.data || [];
      const columnas = new Set(datos.map(v => v?.[0])).size || 1;
      const paso = Math.min(ENTRE_COLUMNAS, STAGGER_TOPE / columnas);
      s.animationDuration = REFERENCIA;
      s.animationDelay = idx => d((Number(datos[idx]?.[0]) || 0) * paso);
      fin = REFERENCIA + columnas * paso;
    }
  } else {
    fin = coreografiaGeneral(series, tipo, d);
  }

  // Orden marco → dato → relleno: el área bajo cada línea entra después de su trazo.
  if (tipo !== 'curve') fin = Math.max(fin, separarAreas(option) - desfase);

  option.animationThreshold = UMBRAL_PUNTOS;
  return { option, total: Math.round(desfase + fin) };
}

/**
 * ECharts recorta línea y área juntas: en la entrada el área va en una serie aparte que sigue a la línea.
 * Las actualizaciones usan la opción original. Devuelve cuándo termina la última área (ms).
 */
function separarAreas(option) {
  const series = lista(option.series);
  const areas = [];
  let fin = 0;
  for (const s of series) {
    if (s.type !== 'line' || !s.areaStyle || s.stack || esReferencia(s) || typeof s.animationDelay !== 'number') continue;
    const dur = Number(s.animationDuration) || DATA;
    // Parte al 40 % del trazo y lo sigue a 1/0,6 de su velocidad: termina con él sin pasarlo.
    const desde = s.animationDelay + Math.round(dur * 0.4);
    const largoArea = Math.round(dur * 0.6);
    areas.push({
      name: s.name,
      type: 'line',
      symbol: 'none',
      silent: true,
      tooltip: { show: false },
      emphasis: { disabled: true },
      color: s.color,
      smooth: s.smooth,
      step: s.step,
      connectNulls: s.connectNulls,
      xAxisIndex: s.xAxisIndex,
      yAxisIndex: s.yAxisIndex,
      z: (s.z ?? 2) - 1,
      lineStyle: { width: 0, opacity: 0 },
      areaStyle: s.areaStyle,
      data: s.data,
      animationDuration: largoArea,
      animationDelay: desde,
      animationEasing: EASE,
    });
    s.areaStyle = undefined;
    fin = Math.max(fin, desde + largoArea);
  }
  if (areas.length) option.series = [...series, ...areas];
  return fin;
}

// Barras desde la base con 24 ms por categoría; apiladas segmento a segmento; líneas y marcadores al final.
function coreografiaGeneral(series, tipo, d) {
  const barras = series.filter(s => s.type === 'bar');
  const lineas = series.filter(s => s.type === 'line' && !esReferencia(s));
  const refs = series.filter(esReferencia);
  const puntos = series.filter(s => s.type === 'scatter');
  const otras = series.filter(s => !['bar', 'line', 'scatter'].includes(s.type));
  const despues = tipo === 'edp' || tipo === 'stages';
  const pasoBarra = tipo === 'stages' ? ENTRE_SERIES : STAGGER_PUNTO;
  // Con una línea detrás de las barras, el desfase se acorta para quedar bajo 1,2 s.
  const tope = despues ? Math.min(STAGGER_TOPE, PANTALLA_QUIETA - INICIO - DATA - REFERENCIA + LECTURA) : STAGGER_TOPE;
  const n = Math.max(0, ...barras.map(largo));
  let finBarras = 0;

  const pilas = new Map();
  for (const s of barras) {
    const k = s.stack || `__${pilas.size}`;
    if (!pilas.has(k)) pilas.set(k, []);
    pilas.get(k).push(s);
  }
  for (const grupo of pilas.values()) {
    if (grupo.length > 1) {
      // Apiladas: la base primero; cada segmento arranca cuando termina el anterior.
      const desf = Math.min(stagger(n - 1, pasoBarra, tope), DATA / 3);
      const tramo = (DATA - desf) / grupo.length;
      grupo.forEach((s, j) => {
        s.animationDuration = Math.round(tramo);
        s.animationDelay = idx => d(j * tramo + Math.min(stagger(idx, pasoBarra, tope), desf));
      });
      finBarras = Math.max(finBarras, DATA);
    } else {
      const [s] = grupo;
      s.animationDuration = DATA;
      s.animationDelay = idx => d(stagger(idx, pasoBarra, tope));
      finBarras = Math.max(finBarras, DATA + stagger(n - 1, pasoBarra, tope));
    }
  }

  let finLineas = 0;
  const orden = [...lineas].sort((a, b) => (a.z ?? 2) - (b.z ?? 2));
  orden.forEach((s, i) => {
    if (despues && barras.length) {
      s.animationDuration = REFERENCIA;
      s.animationDelay = d(finBarras - LECTURA);
      finLineas = Math.max(finLineas, finBarras - LECTURA + REFERENCIA);
    } else {
      s.animationDuration = DATA;
      s.animationDelay = d(i * ENTRE_SERIES);
      finLineas = Math.max(finLineas, DATA + i * ENTRE_SERIES);
    }
  });
  const finDato = Math.max(finBarras, finLineas, otras.length ? DATA : 0);
  for (const s of otras) {
    s.animationDuration = DATA;
    s.animationDelay = d(0);
  }
  // Referencias (meta, umbral) y marcadores de eventos: cuando el dato ya se lee completo.
  const lectura = Math.max(0, finDato - LECTURA);
  const finRef = Math.min(despues ? finBarras - LECTURA : lectura, PANTALLA_QUIETA - INICIO - REFERENCIA);
  for (const s of refs) {
    s.animationDuration = REFERENCIA;
    s.animationDelay = d(finRef);
  }
  const inicioPuntos = Math.min(lectura, PANTALLA_QUIETA - INICIO - CAPA * 2);
  for (const s of puntos) {
    s.animationDuration = CAPA;
    s.animationDelay = idx => d(inicioPuntos + stagger(idx, ENTRE_HITOS, CAPA));
  }
  for (const s of series) marcasAlFinal(s, d(Math.min(lectura, PANTALLA_QUIETA - INICIO - CAPA)));

  return Math.min(PANTALLA_QUIETA - INICIO, Math.max(finDato, refs.length ? finRef + REFERENCIA : 0, puntos.length ? inicioPuntos + CAPA * 2 : 0));
}
