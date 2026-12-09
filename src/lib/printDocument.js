// Imprime un documento de la pantalla copiándolo con los estilos a un iframe oculto: sin navegación y en tema claro.
const PRINT_CSS = `
@page { size: Letter; margin: 16mm 16mm 18mm; }
html, body { background: #ffffff; color: #1a1a1a; margin: 0; }
body { padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.doc-paper { box-shadow: none; border: 0; max-width: none; margin: 0; padding: 0; }
.doc-break { break-before: page; }
.doc-avoid { break-inside: avoid; }
.no-print { display: none; }
`;

export function printElement(el, title = 'Documento') {
  if (!el) return false;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')].map(n => n.outerHTML).join('\n');
  doc.open();
  doc.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${title.replace(/</g, '&lt;')}</title>${styles}<style>${PRINT_CSS}</style></head><body>${el.outerHTML}</body></html>`);
  doc.close();
  const run = () => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } finally {
      setTimeout(() => frame.remove(), 1000);
    }
  };
  // Espera un momento a que carguen las hojas de estilo y las imágenes del documento.
  setTimeout(run, 300);
  return true;
}
