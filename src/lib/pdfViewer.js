/**
 * Visor interactivo y profesional de documentos PDF / A4 para Constructora Tocal.
 * Permite previsualizar el documento con zoom, impresion directa y descarga a PDF.
 * Regla estricta: Prohibido el uso de emojis.
 */

export function openPdfViewer({
  title = 'Documento Oficial TOCAL',
  subtitle = 'Sistema de Gestion de Obras y Control Documental',
  orientation = 'portrait',
  htmlContent = '',
  customStyles = '',
}) {
  const win = window.open('', '_blank', 'width=1120,height=860');
  if (!win) {
    alert('Por favor permite las ventanas emergentes para ver el documento PDF.');
    return;
  }

  const isLandscape = orientation === 'landscape';
  const sheetWidth = isLandscape ? '297mm' : '210mm';
  const sheetMinHeight = isLandscape ? '210mm' : '297mm';
  const sheetPadding = isLandscape ? '14mm 18mm' : '18mm 14mm';

  const fullHtml = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} - TOCAL</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      background: #525659;
      color: #0f172a;
      -webkit-font-smoothing: antialiased;
    }

    /* Barra Superior del Visor */
    .viewer-toolbar {
      position: sticky;
      top: 0;
      left: 0;
      right: 0;
      z-index: 9999;
      height: 52px;
      background: #0f172a;
      color: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 20px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4);
      user-select: none;
    }

    .viewer-brand {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .viewer-badge {
      background: #e77825;
      color: #ffffff;
      font-weight: 800;
      font-size: 11px;
      letter-spacing: 0.08em;
      padding: 3px 7px;
      border-radius: 4px;
      text-transform: uppercase;
      flex-shrink: 0;
    }

    .viewer-titles {
      min-width: 0;
    }

    .viewer-title {
      font-size: 13px;
      font-weight: 700;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 320px;
    }

    .viewer-subtitle {
      font-size: 11px;
      color: #94a3b8;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 320px;
    }

    .viewer-controls {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .viewer-btn {
      background: #1e293b;
      color: #f1f5f9;
      border: 1px solid #334155;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background 0.15s, border-color 0.15s;
    }

    .viewer-btn:hover {
      background: #334155;
      border-color: #475569;
    }

    .viewer-btn-primary {
      background: #e77825;
      border-color: #d66c1e;
      color: #ffffff;
    }

    .viewer-btn-primary:hover {
      background: #d66c1e;
      border-color: #b95814;
    }

    .viewer-btn-icon {
      padding: 6px 10px;
      font-family: monospace;
      font-size: 14px;
      font-weight: bold;
    }

    .viewer-zoom-label {
      font-size: 12px;
      font-weight: 700;
      min-width: 46px;
      text-align: center;
      color: #cbd5e1;
    }

    /* Lienzo y Hoja A4 */
    .viewer-canvas {
      padding: 30px 20px 60px;
      display: flex;
      justify-content: center;
      overflow-x: auto;
    }

    .sheet {
      background: #ffffff;
      width: ${sheetWidth};
      min-height: ${sheetMinHeight};
      padding: ${sheetPadding};
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.45);
      border-radius: 2px;
      transform-origin: top center;
      transition: transform 0.12s ease-out;
      font-size: 11px;
      line-height: 1.45;
      color: #0f172a;
    }

    /* Encabezado Corporativo TOCAL dentro del Documento */
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #e77825;
      padding-bottom: 10px;
      margin-bottom: 16px;
    }

    .doc-header h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.01em;
      text-transform: uppercase;
    }

    .doc-header .doc-meta {
      font-size: 10.5px;
      color: #475569;
      margin-top: 2px;
    }

    .doc-header .doc-brand {
      text-align: right;
    }

    .doc-header .doc-brand strong {
      font-size: 13px;
      color: #0f172a;
      display: block;
    }

    .doc-header .doc-brand span {
      font-size: 10px;
      color: #e77825;
      font-weight: 700;
      text-transform: uppercase;
    }

    /* Tablas Estandarizadas de Ingenieria */
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0;
      font-size: 10.5px;
    }

    th, td {
      border: 1px solid #cbd5e1;
      padding: 6px 8px;
      text-align: left;
      vertical-align: top;
    }

    th {
      background: #f1f5f9;
      font-weight: 700;
      color: #1e293b;
      text-transform: uppercase;
      font-size: 9.5px;
      letter-spacing: 0.02em;
    }

    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 12px 0; }
    .grid-3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 14px; margin: 12px 0; }
    .grid-4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin: 12px 0; }

    .kpi-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 10px 12px;
    }

    .kpi-card small {
      font-size: 9px;
      text-transform: uppercase;
      font-weight: 700;
      color: #64748b;
      display: block;
    }

    .kpi-card div {
      font-size: 16px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 2px;
    }

    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 4px;
      font-size: 9.5px;
      font-weight: 700;
      background: #e2e8f0;
      color: #334155;
    }

    .badge-success { background: #dcfce7; color: #166534; }
    .badge-warning { background: #fef9c3; color: #854d0e; }
    .badge-danger { background: #fee2e2; color: #991b1b; }

    /* Bloque de Firmas */
    .signatures {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
      margin-top: 36px;
      padding-top: 10px;
      border-top: 1px solid #e2e8f0;
      page-break-inside: avoid;
      break-inside: avoid;
      text-align: center;
    }

    .signatures div {
      border-top: 1px solid #0f172a;
      padding-top: 6px;
      font-size: 10px;
      color: #334155;
    }

    .signatures strong {
      display: block;
      color: #0f172a;
      font-size: 10.5px;
      margin-bottom: 2px;
    }

    /* Toast de Instrucciones de Descarga */
    .download-toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: #0f172a;
      color: #ffffff;
      padding: 12px 18px;
      border-radius: 8px;
      font-size: 12.5px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.4);
      display: none;
      z-index: 10000;
      border-left: 4px solid #e77825;
      max-width: 360px;
      line-height: 1.4;
    }

    /* Estilos Personalizados */
    ${customStyles}

    /* Reglas Estrictas de Impresion / Exportacion */
    @media print {
      body {
        background: #ffffff !important;
        margin: 0 !important;
      }
      .viewer-toolbar,
      .download-toast {
        display: none !important;
      }
      .viewer-canvas {
        padding: 0 !important;
        display: block !important;
      }
      .sheet {
        width: 100% !important;
        min-height: auto !important;
        box-shadow: none !important;
        padding: 0 !important;
        margin: 0 !important;
        transform: none !important;
      }
      @page {
        size: ${orientation};
        margin: 12mm;
      }
    }
  </style>
</head>
<body>
  <header class="viewer-toolbar">
    <div class="viewer-brand">
      <span class="viewer-badge">TOCAL</span>
      <div class="viewer-titles">
        <div class="viewer-title">${escapeHtml(title)}</div>
        <div class="viewer-subtitle">${escapeHtml(subtitle)}</div>
      </div>
    </div>

    <div class="viewer-controls">
      <button class="viewer-btn viewer-btn-icon" onclick="zoomOut()" title="Reducir zoom">-</button>
      <span class="viewer-zoom-label" id="zoomLabel">100%</span>
      <button class="viewer-btn viewer-btn-icon" onclick="zoomIn()" title="Aumentar zoom">+</button>
      <button class="viewer-btn" onclick="resetZoom()" title="Restablecer zoom al 100%">100%</button>
      <button class="viewer-btn" onclick="fitWidth()" title="Ajustar al ancho de pantalla">Ajustar</button>
      <button class="viewer-btn viewer-btn-primary" onclick="doPrint()" title="Imprimir documento">Imprimir</button>
      <button class="viewer-btn" onclick="doDownloadPdf()" title="Descargar como PDF">Descargar PDF</button>
      <button class="viewer-btn" onclick="window.close()" title="Cerrar visor">Cerrar</button>
    </div>
  </header>

  <main class="viewer-canvas">
    <article class="sheet" id="printSheet">
      <div class="doc-header">
        <div>
          <h1>${escapeHtml(title)}</h1>
          <div class="doc-meta">${escapeHtml(subtitle)}</div>
        </div>
        <div class="doc-brand">
          <strong>CONSTRUCTORA TOCAL LTDA.</strong>
          <span>Control Oficial de Obras</span>
        </div>
      </div>

      ${htmlContent}
    </article>
  </main>

  <div class="download-toast" id="downloadToast">
    <strong>Para Descargar en PDF:</strong><br>
    En la ventana de impresion que se abrira, selecciona <strong>"Guardar como PDF"</strong> en el destino.
  </div>

  <script>
    var currentZoom = 1.0;
    var sheet = document.getElementById('printSheet');
    var zoomLabel = document.getElementById('zoomLabel');
    var toast = document.getElementById('downloadToast');

    function updateZoom() {
      sheet.style.transform = 'scale(' + currentZoom + ')';
      zoomLabel.textContent = Math.round(currentZoom * 100) + '%';
    }

    function zoomIn() {
      currentZoom = Math.min(2.0, Math.round((currentZoom + 0.15) * 100) / 100);
      updateZoom();
    }

    function zoomOut() {
      currentZoom = Math.max(0.4, Math.round((currentZoom - 0.15) * 100) / 100);
      updateZoom();
    }

    function resetZoom() {
      currentZoom = 1.0;
      updateZoom();
    }

    function fitWidth() {
      var availableWidth = window.innerWidth - 60;
      var sheetBaseWidth = ${isLandscape ? '1122' : '794'};
      currentZoom = Math.max(0.4, Math.min(1.8, Math.round((availableWidth / sheetBaseWidth) * 100) / 100));
      updateZoom();
    }

    function doPrint() {
      window.print();
    }

    function doDownloadPdf() {
      toast.style.display = 'block';
      setTimeout(function() {
        window.print();
        setTimeout(function() {
          toast.style.display = 'none';
        }, 3000);
      }, 400);
    }

    window.addEventListener('keydown', function(e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        zoomIn();
      } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
        e.preventDefault();
        zoomOut();
      } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        resetZoom();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        doPrint();
      } else if (e.key === 'Escape') {
        window.close();
      }
    });
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(fullHtml);
  win.document.close();
}

/**
 * Convierte cualquier HTML crudo de informe o documento en la interfaz
 * completa del visor interactivo PDF de TOCAL.
 */
export function renderInPdfViewer(rawHtml) {
  let title = 'Documento Oficial TOCAL';
  const titleMatch = rawHtml.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch && titleMatch[1]) {
    title = titleMatch[1].replace(/\s*-\s*TOCAL$/i, '').trim();
  }

  const isLandscape = /size:\s*(?:A4\s+|A3\s+|letter\s+)?landscape/i.test(rawHtml) ||
    /orientation:\s*landscape/i.test(rawHtml) ||
    /landscape/i.test(title);
  const orientation = isLandscape ? 'landscape' : 'portrait';
  const sheetWidth = isLandscape ? '297mm' : '210mm';
  const sheetMinHeight = isLandscape ? '210mm' : '297mm';
  const sheetPadding = isLandscape ? '14mm 18mm' : '18mm 14mm';

  let customStyles = '';
  const styleMatches = rawHtml.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || [];
  styleMatches.forEach((s) => {
    const inner = s.replace(/<\/?style[^>]*>/gi, '');
    customStyles += '\n' + inner;
  });

  let bodyContent = rawHtml;
  const bodyMatch = rawHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  if (bodyMatch && bodyMatch[1]) {
    bodyContent = bodyMatch[1];
  } else {
    bodyContent = rawHtml
      .replace(/<!doctype[^>]*>/gi, '')
      .replace(/<html[^>]*>/gi, '')
      .replace(/<\/html>/gi, '')
      .replace(/<head[\s\S]*?<\/head>/gi, '');
  }

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} - TOCAL</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      background: #525659;
      color: #0f172a;
      -webkit-font-smoothing: antialiased;
    }

    .viewer-toolbar {
      position: sticky;
      top: 0;
      left: 0;
      right: 0;
      z-index: 9999;
      height: 52px;
      background: #0f172a;
      color: #f8fafc;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 20px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.4);
      user-select: none;
    }

    .viewer-brand {
      display: flex;
      align-items: center;
      gap: 12px;
      min-width: 0;
    }

    .viewer-badge {
      background: #e77825;
      color: #ffffff;
      font-weight: 800;
      font-size: 11px;
      letter-spacing: 0.08em;
      padding: 3px 7px;
      border-radius: 4px;
      text-transform: uppercase;
      flex-shrink: 0;
    }

    .viewer-titles {
      min-width: 0;
    }

    .viewer-title {
      font-size: 13px;
      font-weight: 700;
      color: #ffffff;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 340px;
    }

    .viewer-subtitle {
      font-size: 11px;
      color: #94a3b8;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 340px;
    }

    .viewer-controls {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .viewer-btn {
      background: #1e293b;
      color: #f1f5f9;
      border: 1px solid #334155;
      padding: 6px 12px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background 0.15s, border-color 0.15s;
    }

    .viewer-btn:hover {
      background: #334155;
      border-color: #475569;
    }

    .viewer-btn-primary {
      background: #e77825;
      border-color: #d66c1e;
      color: #ffffff;
    }

    .viewer-btn-primary:hover {
      background: #d66c1e;
      border-color: #b95814;
    }

    .viewer-btn-icon {
      padding: 6px 10px;
      font-family: monospace;
      font-size: 14px;
      font-weight: bold;
    }

    .viewer-zoom-label {
      font-size: 12px;
      font-weight: 700;
      min-width: 46px;
      text-align: center;
      color: #cbd5e1;
    }

    .viewer-canvas {
      padding: 30px 20px 60px;
      display: flex;
      justify-content: center;
      overflow-x: auto;
    }

    .sheet {
      background: #ffffff;
      width: ${sheetWidth};
      min-height: ${sheetMinHeight};
      padding: ${sheetPadding};
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.45);
      border-radius: 2px;
      transform-origin: top center;
      transition: transform 0.12s ease-out;
      font-size: 11px;
      line-height: 1.45;
      color: #0f172a;
    }

    .download-toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: #0f172a;
      color: #ffffff;
      padding: 12px 18px;
      border-radius: 8px;
      font-size: 12.5px;
      box-shadow: 0 6px 20px rgba(0,0,0,0.4);
      display: none;
      z-index: 10000;
      border-left: 4px solid #e77825;
      max-width: 360px;
      line-height: 1.4;
    }

    ${customStyles}

    @media print {
      body {
        background: #ffffff !important;
        margin: 0 !important;
      }
      .viewer-toolbar,
      .download-toast {
        display: none !important;
      }
      .viewer-canvas {
        padding: 0 !important;
        display: block !important;
      }
      .sheet {
        width: 100% !important;
        min-height: auto !important;
        box-shadow: none !important;
        padding: 0 !important;
        margin: 0 !important;
        transform: none !important;
      }
      @page {
        size: ${orientation};
        margin: 10mm;
      }
    }
  </style>
</head>
<body>
  <header class="viewer-toolbar">
    <div class="viewer-brand">
      <span class="viewer-badge">TOCAL</span>
      <div class="viewer-titles">
        <div class="viewer-title">${escapeHtml(title)}</div>
        <div class="viewer-subtitle">Sistema de Gestion y Control Documental</div>
      </div>
    </div>

    <div class="viewer-controls">
      <button class="viewer-btn viewer-btn-icon" onclick="zoomOut()" title="Reducir zoom">-</button>
      <span class="viewer-zoom-label" id="zoomLabel">100%</span>
      <button class="viewer-btn viewer-btn-icon" onclick="zoomIn()" title="Aumentar zoom">+</button>
      <button class="viewer-btn" onclick="resetZoom()" title="Restablecer zoom al 100%">100%</button>
      <button class="viewer-btn" onclick="fitWidth()" title="Ajustar al ancho de pantalla">Ajustar</button>
      <button class="viewer-btn viewer-btn-primary" onclick="doPrint()" title="Imprimir documento">Imprimir</button>
      <button class="viewer-btn" onclick="doDownloadPdf()" title="Descargar como PDF">Descargar PDF</button>
      <button class="viewer-btn" onclick="window.close()" title="Cerrar visor">Cerrar</button>
    </div>
  </header>

  <main class="viewer-canvas">
    <article class="sheet" id="printSheet">
      ${bodyContent}
    </article>
  </main>

  <div class="download-toast" id="downloadToast">
    <strong>Para Descargar en PDF:</strong><br>
    En la ventana de impresion que se abrira, selecciona <strong>"Guardar como PDF"</strong> en el destino.
  </div>

  <script>
    var currentZoom = 1.0;
    var sheet = document.getElementById('printSheet');
    var zoomLabel = document.getElementById('zoomLabel');
    var toast = document.getElementById('downloadToast');

    function updateZoom() {
      sheet.style.transform = 'scale(' + currentZoom + ')';
      zoomLabel.textContent = Math.round(currentZoom * 100) + '%';
    }

    function zoomIn() {
      currentZoom = Math.min(2.0, Math.round((currentZoom + 0.15) * 100) / 100);
      updateZoom();
    }

    function zoomOut() {
      currentZoom = Math.max(0.4, Math.round((currentZoom - 0.15) * 100) / 100);
      updateZoom();
    }

    function resetZoom() {
      currentZoom = 1.0;
      updateZoom();
    }

    function fitWidth() {
      var availableWidth = window.innerWidth - 60;
      var sheetBaseWidth = ${isLandscape ? '1122' : '794'};
      currentZoom = Math.max(0.4, Math.min(1.8, Math.round((availableWidth / sheetBaseWidth) * 100) / 100));
      updateZoom();
    }

    function doPrint() {
      window.print();
    }

    function doDownloadPdf() {
      toast.style.display = 'block';
      setTimeout(function() {
        window.print();
        setTimeout(function() {
          toast.style.display = 'none';
        }, 3000);
      }, 400);
    }

    window.addEventListener('keydown', function(e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === '+' || e.key === '=')) {
        e.preventDefault();
        zoomIn();
      } else if ((e.ctrlKey || e.metaKey) && e.key === '-') {
        e.preventDefault();
        zoomOut();
      } else if ((e.ctrlKey || e.metaKey) && e.key === '0') {
        e.preventDefault();
        resetZoom();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        doPrint();
      } else if (e.key === 'Escape') {
        window.close();
      }
    });
  </script>
</body>
</html>`;
}

/**
 * Abre una ventana emergente con el HTML envuelto en el visor PDF interactivo.
 */
export function openHtmlDocument(rawHtml) {
  const win = window.open('', '_blank', 'width=1120,height=860');
  if (!win) {
    alert('Por favor permite las ventanas emergentes para ver el documento PDF.');
    return;
  }
  win.document.open();
  win.document.write(renderInPdfViewer(rawHtml));
  win.document.close();
  win.focus();
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

if (typeof window !== 'undefined') {
  window.openHtmlDocument = openHtmlDocument;
  window.renderInPdfViewer = renderInPdfViewer;
  window.openPdfViewer = openPdfViewer;
}

