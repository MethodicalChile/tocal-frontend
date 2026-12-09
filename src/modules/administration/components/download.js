// Descargas y vistas imprimibles compartidas por las vistas de administración.
import { fechaHoy } from '@/lib/format';
import { printLogoSvg, PRINT_LOGO_CSS } from '@/components/brand/printLogo';
import { renderInPdfViewer } from '@/lib/pdfViewer';

export function downloadBlob(content, filename, type = 'text/csv;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const csvCell = value => {
  const s = value === null || value === undefined ? '' : String(value);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// CSV con ";" y BOM para Excel es-CL. rows: arreglo de arreglos.
export function downloadCsv(filename, header, rows) {
  const lines = [header, ...rows].map(r => r.map(csvCell).join(';'));
  downloadBlob('﻿' + lines.join('\r\n'), filename);
}

export const today = () => new Date().toISOString().slice(0, 10);

export const escapeHtml = s =>
  String(s ?? '—').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Abre una ventana imprimible con una tabla simple. columns: [label], rows: [[celda]].
export function printTable({ title, subtitle = '', columns, rows, landscape = false }) {
  const win = window.open('', '_blank', 'width=980,height=840');
  if (!win) return;
  const head = columns.map(c => `<th>${escapeHtml(c)}</th>`).join('');
  const body = rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`).join('');
  win.document.write(renderInPdfViewer(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>${landscape ? '@page{size:A4 landscape;margin:12mm}' : ''}body{font-family:Arial,sans-serif;color:#1a1a1a;margin:24px;font-size:11.5px}h1{font-size:15px;margin:0 0 4px}p{color:#3a3936;margin:0 0 12px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #8a877f;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f3f1ec}${PRINT_LOGO_CSS}\x3c/style>\x3c/head><body>
${printLogoSvg()}
<h1>Constructora Tocal Ltda. · ${escapeHtml(title)}</h1>
<p>${escapeHtml(subtitle || `Emitido el ${fechaHoy()}`)}</p>
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
</body></html>`));
  win.document.close();
  win.focus();
}
