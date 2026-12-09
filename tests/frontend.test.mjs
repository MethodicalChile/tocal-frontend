import test from 'node:test';
import assert from 'node:assert/strict';

// Mock localStorage for Node environment before importing state.js
globalThis.localStorage = {
  _store: new Map(),
  getItem(k) { return this._store.has(k) ? this._store.get(k) : null; },
  setItem(k, v) { this._store.set(k, String(v)); },
  removeItem(k) { this._store.delete(k); },
};

const { state, can, canGlobal, canAccessSales, clearCompanyContext } = await import('../src/lib/state.js');
const { num, pct, date, obraPath } = await import('../src/lib/format.js');
const { documentsApi } = await import('../src/modules/administration/services/documentsApi.js');
const { renderInPdfViewer } = await import('../src/lib/pdfViewer.js');
const { buildCollapsibleOrder, nextCollapseStep } = await import('../src/components/app/tableResponsive.js');

test('T1.5 / T13.4 — RBAC state helpers validate active company and obra-scoped permissions', () => {
  clearCompanyContext();
  assert.equal(can('documentos.ver'), false, 'Sin empresa activa no debe otorgar permisos');

  const empA = 'd4825b17-6bf6-4838-a294-bb5c20d69d4d';
  const empB = '11111111-2222-3333-4444-555555555555';
  state.activeCompanyId = empA;
  state.permissionsCompanyId = empB;
  state.permissions = ['documentos.ver'];
  assert.equal(can('documentos.ver'), false, 'Desfase entre activeCompanyId y permissionsCompanyId debe denegar acceso');

  state.permissionsCompanyId = empA;
  state.permissions = ['documentos.ver', 'obras.ver'];
  state.globalPermissions = ['obras.ver'];
  state.obraPermissions = { 'obra-norte': ['documentos.ver', 'documentos.aprobar'] };

  assert.equal(can('obras.ver'), true);
  assert.equal(canGlobal('obras.ver'), true);
  assert.equal(canGlobal('documentos.aprobar'), false);
  assert.equal(can('documentos.aprobar', 'obra-norte'), true);
  assert.equal(can('documentos.aprobar', 'obra-sur'), false);

  clearCompanyContext();
  assert.equal(state.activeCompanyId, '');
  assert.deepEqual(state.permissions, []);
  assert.equal(can('obras.ver'), false);
});

test('T1.5 — canAccessSales restricts sales module when RBAC is active', () => {
  state.user = { role: 'gerencia' };
  state.rbac = true;
  assert.equal(canAccessSales(), false);

  state.rbac = false;
  assert.equal(canAccessSales(), true);
});

test('T13.4 — documentsApi validates UUID format to prevent path injection', () => {
  assert.throws(
    () => documentsApi.alerts('empresa-invalida-no-uuid'),
    /Identificador de empresa o documento inválido/
  );
});

test('T13.4 — format helpers generate expected Chilean locale and obra routes', () => {
  assert.equal(date('2026-11-10'), '10/11/2026');
  assert.equal(obraPath('obra-1'), '/obras/obra-1');
  assert.equal(obraPath('obra-1', 'resumen'), '/obras/obra-1');
  assert.equal(obraPath('obra-1', 'pdr'), '/obras/obra-1/pdr');
  assert.equal(pct(0.85), '85 %');
  assert.ok(num(1500).includes('1'));
});

test('pdfViewer — renderInPdfViewer wraps HTML and detects A4 landscape orientation', () => {
  const html = renderInPdfViewer(
    '<!doctype html><html><head><title>Libro de ventas</title><style>@page{size:A4 landscape;margin:12mm}</style></head><body><h1>Contenido</h1></body></html>'
  );
  assert.ok(html.includes('viewer-toolbar'));
  assert.ok(html.includes('width: 297mm'));
  assert.ok(html.includes('size: landscape'));
  assert.ok(html.includes('<h1>Contenido</h1>'));
});

test('tableResponsive — buildCollapsibleOrder keeps primary, high-priority, status and actions last', () => {
  const cols = [
    { id: 'trabajador', canHide: true, header: 'Trabajador' },
    { id: 'rut', canHide: true, header: 'RUT' },
    { id: 'cargo', canHide: true, header: 'Cargo' },
    { id: 'obra', canHide: true, header: 'Obra' },
    { id: 'tipoLabel', canHide: true, header: 'Tipo' },
    { id: 'inicio', canHide: true, header: 'Inicio' },
    { id: 'venc', canHide: true, header: 'Vencimiento', priority: 'high' },
    { id: 'dias', canHide: true, header: 'Días', priority: 'high' },
    { id: 'estadoLabel', canHide: true, header: 'Estado' },
    { id: 'acciones', canHide: false, header: '' },
  ];
  const order = buildCollapsibleOrder(
    cols,
    { inicio: false },
    { title: 'trabajador', status: 'estadoLabel', fields: ['obra', 'cargo'] },
  );
  assert.equal(order.includes('trabajador'), false);
  assert.equal(order.includes('acciones'), false);
  assert.equal(order.includes('inicio'), false);
  // Secondary columns collapse before mobilePriority.fields, which collapse before high-priority and status.
  assert.deepEqual(order.slice(0, 2), ['tipoLabel', 'rut']);
  assert.deepEqual(order.slice(2, 4), ['cargo', 'obra']);
  assert.deepEqual(order.slice(4, 6), ['dias', 'venc']);
  assert.equal(order[order.length - 1], 'estadoLabel');
});

test('tableResponsive — nextCollapseStep collapses on overflow and restores with hysteresis', () => {
  const autoCollapsed = new Set();
  const stack = [];
  const lastRestoreWidths = new Map();
  const collapsibleOrder = ['tipoLabel', 'rut', 'cargo', 'obra', 'dias', 'venc', 'estadoLabel'];

  const step1 = nextCollapseStep({
    scrollWidth: 940,
    clientWidth: 780,
    autoCollapsed,
    stack,
    lastRestoreWidths,
    collapsibleOrder,
    visibleDataCount: 8,
  });
  assert.equal(step1.action, 'collapse');
  assert.equal(step1.id, 'tipoLabel');
  assert.ok(step1.restoreWidth > 940);

  autoCollapsed.add(step1.id);
  stack.push({ id: step1.id, restoreWidth: step1.restoreWidth });
  lastRestoreWidths.set(step1.id, step1.restoreWidth);

  // Below restoreWidth: should not oscillate/restore prematurely.
  const hold = nextCollapseStep({
    scrollWidth: 780,
    clientWidth: 780,
    autoCollapsed,
    stack,
    lastRestoreWidths,
    collapsibleOrder,
    visibleDataCount: 7,
  });
  assert.equal(hold.action, 'none');

  // At or above restoreWidth: restores cleanly.
  const restore = nextCollapseStep({
    scrollWidth: step1.restoreWidth,
    clientWidth: step1.restoreWidth,
    autoCollapsed,
    stack,
    lastRestoreWidths,
    collapsibleOrder,
    visibleDataCount: 7,
  });
  assert.deepEqual(restore, { action: 'restore', id: 'tipoLabel' });

  // Respects minimum 2 visible data columns.
  const stopAtTwo = nextCollapseStep({
    scrollWidth: 500,
    clientWidth: 320,
    autoCollapsed,
    stack,
    lastRestoreWidths,
    collapsibleOrder,
    visibleDataCount: 2,
  });
  assert.equal(stopAtTwo.action, 'none');
});
