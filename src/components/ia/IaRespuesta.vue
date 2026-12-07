<script>
// Markdown básico de la respuesta armado como VNodes, nunca v-html: no hay HTML crudo que inyectar.
import { h } from 'vue';

const VINETA = /^\s*[-*•]\s+(.*)$/;
const NUMERO = /^\s*(\d+)[.)]\s+(.*)$/;
const TITULO = /^\s*#{1,6}\s+(.*)$/;

/** Bloques: { tipo: 'p'|'ul'|'ol'|'h', lineas|items, inicio }. */
export function bloques(texto) {
  const out = [];
  let actual = null;
  const cerrar = () => { if (actual) out.push(actual); actual = null; };
  for (const linea of String(texto || '').replace(/\r\n?/g, '\n').split('\n')) {
    if (!linea.trim()) { cerrar(); continue; }
    let m;
    if ((m = TITULO.exec(linea))) {
      cerrar();
      out.push({ tipo: 'h', lineas: [m[1]] });
    } else if ((m = VINETA.exec(linea))) {
      if (actual?.tipo !== 'ul') { cerrar(); actual = { tipo: 'ul', items: [] }; }
      actual.items.push(m[1]);
    } else if ((m = NUMERO.exec(linea))) {
      if (actual?.tipo !== 'ol') { cerrar(); actual = { tipo: 'ol', items: [], inicio: Number(m[1]) || 1 }; }
      actual.items.push(m[2]);
    } else if (actual && actual.tipo !== 'p' && /^\s{2,}\S/.test(linea)) {
      // Continuación de un ítem (línea con sangría).
      actual.items[actual.items.length - 1] += ` ${linea.trim()}`;
    } else {
      if (actual?.tipo !== 'p') { cerrar(); actual = { tipo: 'p', lineas: [] }; }
      actual.lineas.push(linea.trim());
    }
  }
  cerrar();
  return out;
}

// Énfasis en línea: **negrita**, *cursiva* o _cursiva_ y `código`. Lo demás queda como texto.
const EN_LINEA = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*|_[^_\s][^_]*_)/g;
function enLinea(texto) {
  return String(texto).split(EN_LINEA).filter(Boolean).map(parte => {
    if (/^\*\*[^*]+\*\*$/.test(parte)) return h('strong', { class: 'font-semibold text-fg' }, parte.slice(2, -2));
    if (/^`[^`]+`$/.test(parte)) return h('code', { class: 'rounded-sm bg-muted px-1 font-mono text-[13px]' }, parte.slice(1, -1));
    if (/^(\*[^*]+\*|_[^_]+_)$/.test(parte)) return h('em', parte.slice(1, -1));
    return parte;
  });
}

export default {
  name: 'IaRespuesta',
  props: { texto: { type: String, default: '' } },
  setup(props) {
    return () => h('div', { class: 'ia-respuesta flex flex-col gap-2 text-sm leading-relaxed' }, bloques(props.texto).map(b => {
      if (b.tipo === 'h') return h('p', { class: 'font-semibold text-fg' }, enLinea(b.lineas[0]));
      if (b.tipo === 'ul') return h('ul', { class: 'flex list-disc flex-col gap-1 pl-5 marker:text-muted-fg' }, b.items.map(it => h('li', enLinea(it))));
      if (b.tipo === 'ol') return h('ol', { class: 'flex list-decimal flex-col gap-1 pl-5 tabular-nums marker:text-muted-fg', start: b.inicio }, b.items.map(it => h('li', enLinea(it))));
      return h('p', b.lineas.flatMap((l, i) => (i ? [h('br'), ...enLinea(l)] : enLinea(l))));
    }));
  },
};
</script>
