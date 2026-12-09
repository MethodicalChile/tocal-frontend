// Logica pura para prioridad y colapso responsivo de columnas en DataTable sin oscilacion.

const STATUS_IDS = new Set([
  'estado',
  'estadoLabel',
  'cumplimiento',
  'semaforo',
  'activo',
  'tipo',
]);

export function isActionColumnId(id, header, canHide = true) {
  return id === 'acciones' || id === 'actions' || (header === '' && canHide === false);
}

export function buildCollapsibleOrder(columns, userVisibility = {}, mobilePriority = null) {
  const visible = (columns || []).filter(c => userVisibility[c.id] !== false);
  if (!visible.length) return [];

  const isArrayMp = Array.isArray(mobilePriority);
  const mpTitle = mobilePriority ? (isArrayMp ? mobilePriority[0] : mobilePriority.title) : null;
  const mpStatus = mobilePriority && !isArrayMp ? mobilePriority.status : null;
  const mpFields = mobilePriority
    ? (isArrayMp ? mobilePriority.slice(1) : (mobilePriority.fields || []))
    : [];

  const nonActionVisible = visible.filter(c => !isActionColumnId(c.id, c.header, c.canHide));
  const primaryId = (mpTitle && nonActionVisible.some(c => c.id === mpTitle))
    ? mpTitle
    : (nonActionVisible[0]?.id || null);

  const mpFieldOrder = new Map(mpFields.map((id, idx) => [id, idx]));

  const low = [];
  const normal = [];
  const fields = [];
  const high = [];
  const status = [];

  for (const col of visible) {
    if (col.id === primaryId) continue;
    if (col.canHide === false) continue;
    if (isActionColumnId(col.id, col.header, col.canHide)) continue;

    const isStatus = col.id === mpStatus || STATUS_IDS.has(col.id);
    if (isStatus) {
      status.push(col);
    } else if (col.priority === 'low') {
      low.push(col);
    } else if (col.priority === 'high') {
      high.push(col);
    } else if (mpFieldOrder.has(col.id)) {
      fields.push(col);
    } else {
      normal.push(col);
    }
  }

  low.reverse();
  normal.reverse();
  fields.sort((a, b) => mpFieldOrder.get(b.id) - mpFieldOrder.get(a.id));
  high.reverse();
  status.reverse();

  return [...low, ...normal, ...fields, ...high, ...status].map(c => c.id);
}

export function nextCollapseStep({
  scrollWidth,
  clientWidth,
  autoCollapsed,
  stack,
  lastRestoreWidths,
  collapsibleOrder,
  visibleDataCount,
}) {
  if (clientWidth <= 0) return { action: 'none' };

  if (scrollWidth > clientWidth + 1 && visibleDataCount > 2) {
    const nextId = collapsibleOrder.find(id => !autoCollapsed.has(id));
    if (nextId) {
      const prev = lastRestoreWidths?.get?.(nextId) || 0;
      const restoreWidth = Math.max(prev + 16, scrollWidth + 12);
      return { action: 'collapse', id: nextId, restoreWidth };
    }
  }

  if (scrollWidth <= clientWidth + 1 && stack.length > 0) {
    const top = stack[stack.length - 1];
    if (clientWidth >= top.restoreWidth) {
      return { action: 'restore', id: top.id };
    }
  }

  return { action: 'none' };
}
