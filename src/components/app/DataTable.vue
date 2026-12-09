<script setup>
// Tabla densa sobre TanStack Table.
// columns: ColumnDef; meta opcional { label, align, mono, code, csv, class, mobile }.
// filters: [{ id, label, options: [{ label, value }] }]. footer: { [columnId]: valor } para totales.
// selectable: columna de checkboxes con v-model:selection. hiddenColumns: ids ocultos al inicio.
// mobilePriority: bajo 640 px cada fila es una tarjeta { title, status, fields }. mobileTable la mantiene como tabla.
// Cuando el contenedor es angosto (p. ej. al hacer zoom), las columnas secundarias pasan a un desplegable "+" por fila.
import { computed, getCurrentInstance, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';
import { useMediaQuery } from '@vueuse/core';
import autoAnimate from '@formkit/auto-animate';
import {
  FlexRender,
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/vue-table';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Columns3, Download, Ellipsis, ListFilter, Minus, Plus, Search, X } from '@lucide/vue';
import { cn, valueUpdater } from '@/lib/utils';
import { buildCollapsibleOrder, isActionColumnId, nextCollapseStep } from './tableResponsive';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import TocalLoader from '@/components/brand/TocalLoader.vue';
import EmptyState from './EmptyState.vue';
import NumText from './NumText.vue';

const props = defineProps({
  columns: { type: Array, required: true },
  data: { type: Array, default: () => [] },
  density: { type: String, default: 'default' },
  searchable: { type: Boolean, default: true },
  searchPlaceholder: { type: String, default: 'Buscar' },
  filters: { type: Array, default: () => [] },
  // Filtros de columna al abrir la tabla: [{ id, value: [...] }] (p. ej. ?obra= desde un enlace).
  initialFilters: { type: Array, default: () => [] },
  columnToggle: { type: Boolean, default: true },
  exportable: { type: Boolean, default: true },
  exportFilename: { type: String, default: 'tabla' },
  pageSize: { type: Number, default: 25 },
  loading: { type: Boolean, default: false },
  // Texto de contexto del loader: "Cargando trabajadores", "Cargando EDP".
  loadingText: { type: String, default: 'Cargando registros' },
  emptyTitle: { type: String, default: 'Sin registros' },
  emptyDescription: { type: String, default: '' },
  filteredEmptyTitle: { type: String, default: 'Ningún registro coincide con la búsqueda' },
  rowKey: { type: [String, Function], default: 'id' },
  caption: { type: String, default: '' },
  footer: { type: Object, default: null },
  footerLabel: { type: String, default: 'Total' },
  selectable: { type: Boolean, default: false },
  selection: { type: Array, default: () => [] },
  // Columnas ocultas al inicio; se pueden mostrar desde "Columnas" y siguen sirviendo para filtrar.
  hiddenColumns: { type: Array, default: () => [] },
  // Filas que entran y salen con auto-animate (160 ms).
  animateRows: { type: Boolean, default: false },
  mobilePriority: { type: [Object, Array], default: null },
  mobileTable: { type: Boolean, default: false },
  tableClass: { type: [String, Array, Object], default: '' },
  // Tono por fila ('bad' | 'warn' | null): banda izquierda de 3px (filas atrasadas, vencidas).
  rowTone: { type: Function, default: null },
  class: { type: [String, Array, Object], default: '' },
});

// Fila fuera de plazo: un punto de 6 px del color de la alerta al inicio de la fila.
const ROW_TONE = { bad: 'dt-tone dt-tone--bad', warn: 'dt-tone dt-tone--warn' };
const toneClass = row => (props.rowTone ? ROW_TONE[props.rowTone(row.original)] || '' : '');

const emit = defineEmits(['row-click', 'update:selection']);

// Filas navegables con teclado solo si la vista escucha row-click.
const interactive = Boolean(getCurrentInstance()?.vnode.props?.onRowClick);

// Carga sin datos: TocalLoader en el alto de 5 filas. El umbral de 250 ms vive en el loader.

// Filas de 40 px.
const ROW_H = { default: 'h-10', compact: 'h-8', media: 'h-11' };

const sorting = ref([]);
const globalFilter = ref('');
const columnFilters = ref(props.initialFilters.filter(f => f?.id && f.value?.length).map(f => ({ id: f.id, value: [...f.value] })));
const userVisibility = ref(Object.fromEntries(props.hiddenColumns.map(id => [id, false])));
const autoCollapsed = ref(new Set());
let collapseStack = [];
let lastRestoreWidths = new Map();
const effectiveVisibility = computed(() => {
  const next = { ...userVisibility.value };
  for (const id of autoCollapsed.value) {
    if (next[id] !== false) next[id] = false;
  }
  return next;
});
const pagination = ref({ pageIndex: 0, pageSize: props.pageSize });

watch(() => props.pageSize, size => { pagination.value = { pageIndex: 0, pageSize: size }; });

// Los filtros de la toolbar comparan contra un conjunto de valores.
const filterFn_inSet = (row, id, values) => !values?.length || values.includes(String(row.getValue(id) ?? ''));

// TanStack Table v9: cada capacidad se registra explícitamente.
const features = tableFeatures({
  columnFilteringFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  columnVisibilityFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString, inSet: filterFn_inSet },
  sortFns: { alphanumeric: sortFn_alphanumeric, basic: sortFn_basic, text: sortFn_text, datetime: sortFn_datetime },
});

const columnsWithFilter = computed(() =>
  props.columns.map(col => {
    const id = col.id || col.accessorKey;
    return props.filters.some(f => f.id === id) ? { ...col, filterFn: 'inSet' } : col;
  }),
);

const tableState = computed(() => ({
  sorting: sorting.value,
  globalFilter: globalFilter.value,
  columnFilters: columnFilters.value,
  columnVisibility: effectiveVisibility.value,
  pagination: pagination.value,
}));

const table = useTable({
  features,
  data: computed(() => props.data || []),
  columns: columnsWithFilter,
  state: tableState,
  getRowId: (row, index) =>
    typeof props.rowKey === 'function' ? String(props.rowKey(row)) : String(row?.[props.rowKey] ?? index),
  onSortingChange: u => valueUpdater(u, sorting),
  onGlobalFilterChange: u => valueUpdater(u, globalFilter),
  onColumnFiltersChange: u => valueUpdater(u, columnFilters),
  onColumnVisibilityChange: u => { valueUpdater(u, userVisibility); resetAutoCollapse(); },
  onPaginationChange: u => valueUpdater(u, pagination),
  globalFilterFn: 'includesString',
});

watch([globalFilter, columnFilters], () => { pagination.value = { ...pagination.value, pageIndex: 0 }; });

const rows = computed(() => table.getRowModel().rows);
const filteredCount = computed(() => table.getPrePaginatedRowModel().rows.length);
const pageCount = computed(() => table.getPageCount());
const isFiltered = computed(() => Boolean(globalFilter.value) || columnFilters.value.length > 0);
const visibleColumnCount = computed(() => table.getVisibleLeafColumns().length || 1);
const hideableColumns = computed(() => table.getAllLeafColumns().filter(c => c.getCanHide()));

const colLabel = column => {
  const def = column.columnDef;
  return def.meta?.label || (typeof def.header === 'string' ? def.header : column.id);
};
const alignClass = column => (column.columnDef.meta?.align === 'right' ? 'text-right' : '');

// meta.mono pone la celda entera en mono. A la derecha sin mono: tabular-nums y solo los números en mono.
const isMonoColumn = column => column.columnDef.meta?.mono === true;
// meta.code: códigos y folios en Geist Mono, sin tabular-nums (con font-mono pasaría a Geist Sans).
const isCodeColumn = column => column.columnDef.meta?.code === true;
const isNumericColumn = column => !isMonoColumn(column) && column.columnDef.meta?.mono !== false && column.columnDef.meta?.align === 'right';
function plainText(cell) {
  if (!cell || !isNumericColumn(cell.column)) return null;
  const def = cell.column.columnDef;
  const out = typeof def.cell === 'function' ? def.cell(cell.getContext()) : cell.getValue();
  return typeof out === 'string' || typeof out === 'number' ? String(out) : null;
}

function filterValues(id) {
  return columnFilters.value.find(f => f.id === id)?.value || [];
}
// reka puede emitir dos veces el mismo toggle en un clic: se ignora la repetición dentro de 150 ms.
let lastToggle = { key: '', at: 0 };
function isRepeat(key) {
  const now = Date.now();
  const repeat = lastToggle.key === key && now - lastToggle.at < 150;
  lastToggle = { key, at: now };
  return repeat;
}
function toggleColumn(column, visible) {
  if (isRepeat(`col:${column.id}`)) return;
  userVisibility.value = { ...userVisibility.value, [column.id]: visible };
  resetAutoCollapse();
}
function toggleFilter(id, value, checked) {
  if (isRepeat(`filter:${id}:${value}`)) return;
  const current = new Set(filterValues(id));
  if (checked) current.add(String(value));
  else current.delete(String(value));
  // Se escribe el estado directo: column.setFilterValue no propaga el cambio al ref.
  const others = columnFilters.value.filter(f => f.id !== id);
  columnFilters.value = current.size ? [...others, { id, value: [...current] }] : others;
}
function clearFilters() {
  globalFilter.value = '';
  columnFilters.value = [];
}

const rangeLabel = computed(() => {
  const { pageIndex, pageSize } = pagination.value;
  const from = filteredCount.value ? pageIndex * pageSize + 1 : 0;
  const to = Math.min(filteredCount.value, (pageIndex + 1) * pageSize);
  return `${from}–${to} de ${filteredCount.value}`;
});

// CSV con separador ";" (Excel en es-CL) y BOM para conservar tildes.
function csvCell(value) {
  const s = value === null || value === undefined ? '' : String(value);
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function exportCsv() {
  const cols = table.getAllLeafColumns().filter(c =>
    userVisibility.value[c.id] !== false
    && c.columnDef.meta?.export !== false
    && (c.accessorFn || c.columnDef.meta?.csv),
  );
  const lines = [cols.map(c => csvCell(colLabel(c))).join(';')];
  for (const row of table.getPrePaginatedRowModel().rows) {
    lines.push(cols.map(c => csvCell(c.columnDef.meta?.csv ? c.columnDef.meta.csv(row.original) : row.getValue(c.id))).join(';'));
  }
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${props.exportFilename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Selección múltiple sobre las filas filtradas (todas las páginas).
const rowId = row => (typeof props.rowKey === 'function' ? String(props.rowKey(row)) : String(row?.[props.rowKey]));
const selectedSet = computed(() => new Set(props.selection.map(String)));
const filteredIds = computed(() => table.getPrePaginatedRowModel().rows.map(r => r.id));
const allSelected = computed(() => filteredIds.value.length > 0 && filteredIds.value.every(id => selectedSet.value.has(id)));
const someSelected = computed(() => !allSelected.value && filteredIds.value.some(id => selectedSet.value.has(id)));
function toggleRow(id, checked) {
  const next = new Set(selectedSet.value);
  if (checked) next.add(id);
  else next.delete(id);
  emit('update:selection', [...next]);
}
function toggleAll(checked) {
  const next = new Set(selectedSet.value);
  for (const id of filteredIds.value) checked ? next.add(id) : next.delete(id);
  emit('update:selection', [...next]);
}

// Teclado: ↑↓ mueven el foco entre filas, Inicio/Fin van a los extremos y Enter o Espacio abren la fila.
const bodyRef = ref(null);
const activeRow = ref(0);
watch(rows, list => { if (activeRow.value >= list.length) activeRow.value = Math.max(0, list.length - 1); });
function focusRow(index) {
  const count = rows.value.length;
  if (!count) return;
  activeRow.value = Math.min(Math.max(index, 0), count - 1);
  nextTick(() => {
    const el = bodyRef.value?.$el ?? bodyRef.value;
    el?.querySelectorAll?.('tr[data-nav-row]')[activeRow.value]?.focus();
  });
}
function onRowKeydown(event, index, row) {
  if (!interactive || event.target !== event.currentTarget) return;
  const keys = {
    ArrowDown: () => focusRow(index + 1),
    ArrowUp: () => focusRow(index - 1),
    Home: () => focusRow(0),
    End: () => focusRow(rows.value.length - 1),
    Enter: () => emit('row-click', row.original),
    ' ': () => emit('row-click', row.original),
  };
  if (!keys[event.key]) return;
  event.preventDefault();
  keys[event.key]();
}

// Registros nuevos (hasta 3 ids tras la primera carga) entran con fondo ámbar que se desvanece.
const freshIds = ref(new Set());
let knownIds = null;
let freshTimer = null;
watch(() => props.data, list => {
  const ids = new Set((list || []).map(row => rowId(row)));
  if (knownIds && knownIds.size) {
    const added = [...ids].filter(id => !knownIds.has(id));
    const kept = [...knownIds].filter(id => ids.has(id)).length;
    if (added.length && added.length <= 3 && kept >= knownIds.size - 1) {
      freshIds.value = new Set(added);
      window.clearTimeout(freshTimer);
      freshTimer = window.setTimeout(() => { freshIds.value = new Set(); }, 1300);
    }
  }
  if (ids.size || !props.loading) knownIds = ids;
}, { immediate: true });
onBeforeUnmount(() => window.clearTimeout(freshTimer));
const freshClass = row => (freshIds.value.has(row.id) ? 'row-fresh' : '');

onMounted(() => {
  bindScroller();
  if (!props.animateRows) return;
  const el = bodyRef.value?.$el ?? bodyRef.value;
  if (el instanceof HTMLElement) autoAnimate(el, { duration: 160, easing: 'cubic-bezier(0.2, 0, 0, 1)' });
});

// La primera columna queda fija cuando la tabla se desplaza en horizontal.
const STICKY = 'sticky left-0 z-[1]';
const stickyClass = idx => (!props.selectable && idx === 0 ? STICKY : '');

// Móvil (< 640px): una tarjeta por fila y toolbar compacta.
const isMobile = useMediaQuery('(max-width: 639px)');
const cardLayout = computed(() => isMobile.value && !props.mobileTable);

// Desplazamiento horizontal: marca los bordes con contenido oculto y pliega columnas secundarias al "+".
const frameRef = ref(null);
const overflowLeft = ref(false);
const overflowRight = ref(false);
let scroller = null;
let resizeObserver = null;
let measuring = false;
let pendingMeasure = false;
let rafId = 0;

const isActionColumn = id => isActionColumnId(id);

const collapsibleOrder = computed(() =>
  buildCollapsibleOrder(
    table.getAllLeafColumns().map(c => ({
      id: c.id,
      canHide: c.getCanHide(),
      header: typeof c.columnDef.header === 'string' ? c.columnDef.header : '',
      priority: c.columnDef.meta?.priority,
    })),
    userVisibility.value,
    props.mobilePriority,
  ),
);

const detailColumns = computed(() =>
  table.getAllLeafColumns().filter(
    c => !c.getIsVisible() && c.getCanHide() && !isActionColumn(c.id) && c.columnDef.meta?.detail !== false,
  ),
);
const hasDetailCol = computed(() => detailColumns.value.length > 0);
const visibleDataColumnCount = computed(() => table.getVisibleLeafColumns().filter(c => !isActionColumn(c.id)).length);
const totalColSpan = computed(() => visibleColumnCount.value + (props.selectable ? 1 : 0) + (hasDetailCol.value ? 1 : 0));

const tableInstanceId = useId();
const expandedIds = ref(new Set());
const isExpanded = id => expandedIds.value.has(id);
function toggleExpand(id) {
  const next = new Set(expandedIds.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expandedIds.value = next;
}
const allPageExpanded = computed(() => rows.value.length > 0 && rows.value.every(r => expandedIds.value.has(r.id)));
function toggleExpandAll() {
  const next = new Set(expandedIds.value);
  if (allPageExpanded.value) {
    for (const r of rows.value) next.delete(r.id);
  } else {
    for (const r of rows.value) next.add(r.id);
  }
  expandedIds.value = next;
}
const detailRowId = id => `${tableInstanceId}-det-${String(id).replace(/[^a-zA-Z0-9_-]/g, '_')}`;

function measureOverflow() {
  if (!scroller) return;
  const { scrollLeft, scrollWidth, clientWidth } = scroller;
  overflowLeft.value = scrollLeft > 1;
  overflowRight.value = scrollLeft + clientWidth < scrollWidth - 1;
}

function scheduleSync() {
  if (typeof window === 'undefined' || !window.requestAnimationFrame) {
    syncResponsiveColumns();
    return;
  }
  if (rafId) window.cancelAnimationFrame(rafId);
  rafId = window.requestAnimationFrame(() => {
    rafId = 0;
    syncResponsiveColumns();
  });
}

function resetAutoCollapse() {
  collapseStack = [];
  lastRestoreWidths = new Map();
  if (autoCollapsed.value.size) autoCollapsed.value = new Set();
  nextTick(scheduleSync);
}

async function syncResponsiveColumns() {
  if (measuring) {
    pendingMeasure = true;
    return;
  }
  if (cardLayout.value || !scroller || !rows.value.length) {
    if (!rows.value.length && autoCollapsed.value.size) {
      collapseStack = [];
      lastRestoreWidths = new Map();
      autoCollapsed.value = new Set();
    }
    measureOverflow();
    return;
  }

  measuring = true;
  try {
    const maxSteps = table.getAllLeafColumns().length + 2;
    for (let i = 0; i < maxSteps; i++) {
      const { scrollWidth, clientWidth } = scroller;
      const step = nextCollapseStep({
        scrollWidth,
        clientWidth,
        autoCollapsed: autoCollapsed.value,
        stack: collapseStack,
        lastRestoreWidths,
        collapsibleOrder: collapsibleOrder.value,
        visibleDataCount: visibleDataColumnCount.value,
      });
      if (step.action === 'none') break;

      if (step.action === 'collapse') {
        collapseStack.push({ id: step.id, restoreWidth: step.restoreWidth });
        lastRestoreWidths.set(step.id, step.restoreWidth);
        const next = new Set(autoCollapsed.value);
        next.add(step.id);
        autoCollapsed.value = next;
        await nextTick();
      } else if (step.action === 'restore') {
        const top = collapseStack.pop();
        const next = new Set(autoCollapsed.value);
        next.delete(step.id);
        autoCollapsed.value = next;
        await nextTick();
        if (!scroller) break;
        const { scrollWidth: swAfter, clientWidth: cwAfter } = scroller;
        if (swAfter > cwAfter + 1) {
          const rw = Math.max((top?.restoreWidth || cwAfter) + 16, swAfter + 12);
          collapseStack.push({ id: step.id, restoreWidth: rw });
          lastRestoreWidths.set(step.id, rw);
          const rollback = new Set(autoCollapsed.value);
          rollback.add(step.id);
          autoCollapsed.value = rollback;
          await nextTick();
          break;
        }
      }
    }
  } finally {
    measuring = false;
    measureOverflow();
    if (pendingMeasure) {
      pendingMeasure = false;
      scheduleSync();
    }
  }
}

function bindScroller() {
  const next = frameRef.value?.querySelector('[data-slot="table-container"]') || null;
  if (next === scroller) { scheduleSync(); return; }
  scroller?.removeEventListener('scroll', measureOverflow);
  resizeObserver?.disconnect();
  scroller = next;
  if (!scroller) { overflowLeft.value = overflowRight.value = false; return; }
  scroller.addEventListener('scroll', measureOverflow, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(scheduleSync);
    resizeObserver.observe(scroller);
    const tableEl = scroller.querySelector('table');
    if (tableEl) resizeObserver.observe(tableEl);
  }
  scheduleSync();
}
onBeforeUnmount(() => {
  if (rafId) window.cancelAnimationFrame(rafId);
  scroller?.removeEventListener('scroll', measureOverflow);
  resizeObserver?.disconnect();
});
const filtersOpen = ref(false);
const activeFilterCount = computed(() => columnFilters.value.reduce((n, f) => n + (f.value?.length || 0), 0));

const mobileLayout = computed(() => {
  const all = table.getAllLeafColumns();
  const byId = id => all.find(c => c.id === id) || null;
  const usable = c => c && c.columnDef.meta?.mobile !== false && !isActionColumn(c.id);
  const mp = props.mobilePriority;
  let title;
  let status;
  let fields;
  if (mp) {
    const conf = Array.isArray(mp) ? { title: mp[0], fields: mp.slice(1) } : mp;
    title = byId(conf.title);
    status = conf.status ? byId(conf.status) : byId('estado');
    fields = (conf.fields || []).map(byId).filter(Boolean);
  } else {
    const visible = table.getVisibleLeafColumns().filter(usable);
    title = visible[0] || null;
    status = byId('estado');
    fields = visible.filter(c => c !== title && c !== status).slice(0, 3);
  }
  const usedIds = new Set([title?.id, status?.id, ...fields.map(f => f.id)].filter(Boolean));
  const extraFields = all.filter(c => usable(c) && c.getCanHide() && !usedIds.has(c.id) && c.columnDef.meta?.detail !== false);
  return {
    title,
    status: status && status !== title ? status : null,
    fields,
    extraFields,
    actions: all.find(c => isActionColumn(c.id)) || null,
  };
});
const cellOf = (row, column) => (column ? row.getAllCells().find(c => c.column.id === column.id) || null : null);
// Campo de tarjeta sin valor: se omite en vez de mostrar "—".
function isEmptyField(row, column) {
  if (!column.accessorFn) return false;
  const v = row.getValue(column.id);
  return v == null || v === '' || v === '—';
}
const colClass = column => column.columnDef.meta?.class || '';

watch([cardLayout, () => props.data], () => nextTick(bindScroller), { flush: 'post' });
watch(userVisibility, resetAutoCollapse);

defineExpose({ table, clearFilters, rowId, exportCsv });
</script>

<template>
  <div :class="cn('flex min-w-0 flex-col gap-3', props.class)">
    <div
      v-if="searchable || filters.length || columnToggle || exportable || $slots.toolbar || $slots.title"
      class="flex flex-wrap items-center gap-2"
    >
      <!-- Título de la sección en la misma línea que las acciones de la tabla. -->
      <div v-if="$slots.title" class="mr-auto flex min-w-0 flex-col gap-1">
        <slot name="title" />
      </div>
      <div v-if="searchable" class="relative min-w-0 flex-1 basis-40 sm:w-64 sm:flex-none sm:basis-auto">
        <Search class="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          v-model="globalFilter"
          type="search"
          :placeholder="searchPlaceholder"
          :aria-label="searchPlaceholder"
          class="h-8 bg-card pl-8"
        />
      </div>

      <Button v-if="isMobile && filters.length" variant="outline" size="sm" @click="filtersOpen = true">
        <ListFilter aria-hidden="true" />
        Filtros
        <span v-if="activeFilterCount" class="rounded-full bg-tag px-1.5 text-xs tabular-nums">{{ activeFilterCount }}</span>
      </Button>

      <DropdownMenu v-for="f in (isMobile ? [] : filters)" :key="f.id">
        <DropdownMenuTrigger as-child>
          <Button variant="outline" size="sm" :class="filterValues(f.id).length && 'border-fg text-foreground'">
            <ListFilter aria-hidden="true" />
            {{ f.label }}
            <span v-if="filterValues(f.id).length" class="rounded-full bg-tag px-1.5 text-xs tabular-nums">
              {{ filterValues(f.id).length }}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" class="w-52">
          <DropdownMenuLabel class="text-xs text-muted-foreground">{{ f.label }}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuCheckboxItem
            v-for="opt in f.options"
            :key="opt.value"
            :model-value="filterValues(f.id).includes(String(opt.value))"
            @select.prevent
            @update:model-value="v => toggleFilter(f.id, opt.value, v)"
          >
            {{ opt.label }}
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button v-if="isFiltered" variant="ghost" size="sm" @click="clearFilters">
        <X aria-hidden="true" />
        Limpiar
      </Button>

      <div class="ml-auto flex flex-wrap items-center justify-end gap-2">
        <slot name="toolbar" />

        <DropdownMenu v-if="isMobile && exportable">
          <DropdownMenuTrigger as-child>
            <Button variant="outline" size="icon-sm" aria-label="Más acciones de la tabla">
              <Ellipsis aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-48">
            <DropdownMenuItem :disabled="!filteredCount" @select="exportCsv">
              <Download aria-hidden="true" />
              Exportar CSV
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <DropdownMenu v-if="!isMobile && columnToggle && hideableColumns.length">
          <DropdownMenuTrigger as-child>
            <Button variant="outline" size="sm">
              <Columns3 aria-hidden="true" />
              Columnas
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" class="w-56">
            <DropdownMenuCheckboxItem
              v-for="column in hideableColumns"
              :key="column.id"
              :model-value="userVisibility[column.id] !== false"
              @select.prevent
              @update:model-value="v => toggleColumn(column, !!v)"
            >
              {{ colLabel(column) }}
              <span v-if="autoCollapsed.has(column.id) && userVisibility[column.id] !== false" class="ml-auto pl-2 text-xs text-muted-foreground">(en +)</span>
            </DropdownMenuCheckboxItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button v-if="!isMobile && exportable" variant="outline" size="sm" :disabled="!filteredCount" @click="exportCsv">
          <Download aria-hidden="true" />
          Exportar CSV
        </Button>
      </div>
    </div>

    <!-- Móvil: una tarjeta por fila con título, estado y hasta 3 pares clave-valor. -->
    <div v-if="cardLayout" class="flex flex-col gap-2" :aria-busy="loading || undefined">
      <ul
        v-if="rows.length"
        class="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
        :aria-label="caption || undefined"
      >
        <li
          v-for="(row, rowIndex) in rows"
          :key="row.id"
          data-slot="table-card"
          :class="cn('flex flex-col gap-2 px-3 py-3 transition-colors duration-100', freshClass(row), interactive && 'cursor-pointer outline-none focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring')"
          :data-nav-row="interactive ? '' : undefined"
          :tabindex="interactive ? (rowIndex === activeRow ? 0 : -1) : undefined"
          @click="emit('row-click', row.original)"
          @focus="activeRow = rowIndex"
          @keydown="onRowKeydown($event, rowIndex, row)"
        >
          <div class="flex items-start gap-3">
            <Checkbox
              v-if="selectable"
              class="mt-0.5"
              :model-value="selectedSet.has(row.id)"
              :aria-label="`Seleccionar fila ${row.index + 1}`"
              @click.stop
              @update:model-value="v => toggleRow(row.id, v === true)"
            />
            <div class="min-w-0 flex-1 text-sm font-medium text-fg [overflow-wrap:anywhere]">
              <FlexRender v-if="cellOf(row, mobileLayout.title)" :cell="cellOf(row, mobileLayout.title)" />
            </div>
            <div v-if="mobileLayout.status" class="shrink-0">
              <FlexRender :cell="cellOf(row, mobileLayout.status)" />
            </div>
            <button
              v-if="mobileLayout.extraFields.length"
              type="button"
              :aria-expanded="isExpanded(row.id)"
              :aria-controls="detailRowId(row.id)"
              :aria-label="isExpanded(row.id) ? 'Ocultar detalle' : 'Ver más datos'"
              class="inline-flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-surface-2 text-fg-2 transition-colors hover:border-border-strong hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              @click.stop="toggleExpand(row.id)"
              @keydown.stop
            >
              <Minus v-if="isExpanded(row.id)" class="size-3.5" aria-hidden="true" />
              <Plus v-else class="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <dl v-if="mobileLayout.fields.length" class="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-1 text-sm">
            <template v-for="column in mobileLayout.fields.filter(c => !isEmptyField(row, c))" :key="column.id">
              <dt class="text-xs leading-5 text-muted-foreground">{{ colLabel(column) }}</dt>
              <dd
                :class="cn(
                  'dt-card-value min-w-0 text-left tabular-nums text-fg [overflow-wrap:anywhere]',
                  isMonoColumn(column) && 'font-mono',
                )"
              >
                <NumText v-if="plainText(cellOf(row, column)) !== null" :text="plainText(cellOf(row, column))" />
                <FlexRender v-else :cell="cellOf(row, column)" />
              </dd>
            </template>
          </dl>
          <dl
            v-if="mobileLayout.extraFields.length && isExpanded(row.id)"
            :id="detailRowId(row.id)"
            class="grid grid-cols-[minmax(6rem,auto)_1fr] gap-x-3 gap-y-1.5 border-t border-border pt-2 text-sm"
            @click.stop
          >
            <template v-for="column in mobileLayout.extraFields" :key="column.id">
              <dt class="text-xs leading-5 text-muted-foreground">{{ colLabel(column) }}</dt>
              <dd
                :class="cn(
                  'dt-card-value dt-detail-value min-w-0 text-left tabular-nums text-fg [overflow-wrap:anywhere]',
                  isMonoColumn(column) && 'font-mono',
                )"
              >
                <NumText v-if="plainText(cellOf(row, column)) !== null" :text="plainText(cellOf(row, column))" />
                <FlexRender v-else :cell="cellOf(row, column)" />
              </dd>
            </template>
          </dl>
          <div v-if="mobileLayout.actions" class="flex justify-end" @click.stop>
            <FlexRender :cell="cellOf(row, mobileLayout.actions)" />
          </div>
        </li>
      </ul>
      <div v-else-if="loading" class="rounded-lg border border-border bg-card">
        <TocalLoader variante="bloque" :texto="loadingText" alto="200px" />
      </div>
      <div v-else-if="!loading" class="rounded-lg border border-border bg-card">
        <EmptyState
          :title="isFiltered ? filteredEmptyTitle : emptyTitle"
          :description="isFiltered ? 'Prueba con otra búsqueda o quita los filtros.' : emptyDescription"
        >
          <Button v-if="isFiltered" variant="outline" size="sm" @click="clearFilters">Quitar filtros</Button>
          <slot v-else name="empty-actions" />
        </EmptyState>
      </div>
      <div v-if="footer && rows.length" class="flex flex-col gap-1 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
        <p class="text-xs font-medium text-muted-foreground">{{ footerLabel }}</p>
        <dl class="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
        <template v-for="column in table.getAllLeafColumns().filter(c => footer[c.id] != null)" :key="column.id">
          <dt class="text-muted-foreground">{{ colLabel(column) }}</dt>
          <dd class="text-right font-medium text-fg"><NumText :text="footer[column.id]" /></dd>
        </template>
        </dl>
      </div>
    </div>

    <div
      v-else
      ref="frameRef"
      :class="cn(
        'relative overflow-hidden rounded-lg border border-border bg-card',
        overflowLeft && 'dt-overflow-left',
        overflowRight && 'dt-overflow-right',
      )"
      :aria-busy="loading || undefined"
    >
      <Table :class="tableClass">
        <caption v-if="caption" class="sr-only">{{ caption }}</caption>
        <TableHeader class="bg-surface-2">
          <TableRow v-for="group in table.getHeaderGroups()" :key="group.id" class="hover:bg-transparent">
            <TableHead v-if="selectable" class="w-9 px-3">
              <Checkbox
                :model-value="allSelected ? true : someSelected ? 'indeterminate' : false"
                aria-label="Seleccionar todas las filas"
                @update:model-value="v => toggleAll(v === true)"
              />
            </TableHead>
            <TableHead
              v-for="(header, headerIndex) in group.headers"
              :key="header.id"
              :class="cn(alignClass(header.column), colClass(header.column), stickyClass(headerIndex) && `${stickyClass(headerIndex)} bg-surface-2`)"
              :aria-sort="header.column.getIsSorted() === 'asc' ? 'ascending' : header.column.getIsSorted() === 'desc' ? 'descending' : undefined"
              :title="header.column.columnDef.meta?.tooltip || undefined"
            >
              <template v-if="!header.isPlaceholder">
                <button
                  v-if="header.column.getCanSort()"
                  type="button"
                  :class="cn('inline-flex items-center gap-1 hover:text-foreground', alignClass(header.column) && 'flex-row-reverse')"
                  @click="header.column.toggleSorting(header.column.getIsSorted() === 'asc')"
                >
                  <FlexRender :header="header" />
                  <ArrowUp v-if="header.column.getIsSorted() === 'asc'" class="size-3" aria-hidden="true" />
                  <ArrowDown v-else-if="header.column.getIsSorted() === 'desc'" class="size-3" aria-hidden="true" />
                </button>
                <FlexRender v-else :header="header" />
              </template>
            </TableHead>
            <TableHead v-if="hasDetailCol" class="w-10 px-2 text-right">
              <button
                type="button"
                :aria-label="allPageExpanded ? 'Ocultar detalle de todas las filas' : 'Ver más datos de todas las filas'"
                :title="allPageExpanded ? 'Ocultar detalle de todas las filas' : 'Ver más datos de todas las filas'"
                class="inline-flex size-7 items-center justify-center rounded-md border border-border bg-card text-fg-2 transition-colors hover:border-border-strong hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                @click="toggleExpandAll"
              >
                <Minus v-if="allPageExpanded" class="size-3.5" aria-hidden="true" />
                <Plus v-else class="size-3.5" aria-hidden="true" />
              </button>
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody ref="bodyRef">
          <TableRow v-if="loading && !data.length" class="hover:bg-transparent">
            <TableCell :colspan="totalColSpan" class="p-0">
              <TocalLoader variante="bloque" :texto="loadingText" alto="200px" />
            </TableCell>
          </TableRow>

          <template v-else-if="rows.length">
            <template v-for="(row, rowIndex) in rows" :key="row.id">
              <TableRow
                :class="cn('group/row transition-colors duration-150 hover:bg-row-hover', freshClass(row), interactive && 'cursor-pointer outline-none focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring')"
                :data-state="selectable && selectedSet.has(row.id) ? 'selected' : undefined"
                :data-nav-row="interactive ? '' : undefined"
                :tabindex="interactive ? (rowIndex === activeRow ? 0 : -1) : undefined"
                @click="emit('row-click', row.original)"
                @focus="activeRow = rowIndex"
                @keydown="onRowKeydown($event, rowIndex, row)"
              >
                <TableCell v-if="selectable" :class="cn('w-9 px-3 py-0', ROW_H[density])" @click.stop>
                  <Checkbox
                    :model-value="selectedSet.has(row.id)"
                    :aria-label="`Seleccionar fila ${row.index + 1}`"
                    @update:model-value="v => toggleRow(row.id, v === true)"
                  />
                </TableCell>
                <TableCell
                  v-for="(cell, cellIndex) in row.getVisibleCells()"
                  :key="cell.id"
                  :class="cn(
                    'px-3 py-0',
                    cellIndex === 0 && toneClass(row),
                    cellIndex === 0 && autoCollapsed.size && visibleDataColumnCount <= 2 && 'py-2 whitespace-normal [overflow-wrap:anywhere]',
                    stickyClass(cellIndex) && `${stickyClass(cellIndex)} bg-card transition-colors duration-150 group-hover/row:bg-row-hover`,
                    ROW_H[density],
                    alignClass(cell.column),
                    colClass(cell.column),
                    ((isMonoColumn(cell.column) && !isCodeColumn(cell.column)) || cell.column.columnDef.meta?.align === 'right') && 'tabular-nums',
                    isMonoColumn(cell.column) && 'font-mono',
                  )"
                >
                  <NumText v-if="plainText(cell) !== null" :text="plainText(cell)" />
                  <FlexRender v-else :cell="cell" />
                </TableCell>
                <TableCell v-if="hasDetailCol" class="w-10 px-2 py-1 text-right align-middle" @click.stop>
                  <button
                    type="button"
                    :aria-expanded="isExpanded(row.id)"
                    :aria-controls="detailRowId(row.id)"
                    :aria-label="isExpanded(row.id) ? 'Ocultar detalle de fila' : 'Ver más datos de fila'"
                    :title="isExpanded(row.id) ? 'Ocultar detalle' : 'Ver más datos'"
                    class="inline-flex size-7 items-center justify-center rounded-md border border-border bg-surface-2 text-fg-2 transition-colors hover:border-border-strong hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    @click.stop="toggleExpand(row.id)"
                    @keydown.stop
                  >
                    <Minus v-if="isExpanded(row.id)" class="size-3.5" aria-hidden="true" />
                    <Plus v-else class="size-3.5" aria-hidden="true" />
                  </button>
                </TableCell>
              </TableRow>
              <TableRow
                v-if="hasDetailCol && isExpanded(row.id)"
                :id="detailRowId(row.id)"
                class="bg-surface-2/60 hover:bg-surface-2/60"
              >
                <TableCell :colspan="totalColSpan" class="px-4 py-3 whitespace-normal">
                  <dl class="grid grid-cols-1 gap-x-6 gap-y-2.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
                    <div v-for="column in detailColumns" :key="column.id" class="flex min-w-0 flex-col gap-0.5">
                      <dt class="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{{ colLabel(column) }}</dt>
                      <dd
                        :class="cn(
                          'dt-detail-value min-w-0 text-sm text-fg [overflow-wrap:anywhere]',
                          isMonoColumn(column) && !isCodeColumn(column) && 'tabular-nums',
                          isMonoColumn(column) && 'font-mono',
                        )"
                      >
                        <NumText v-if="plainText(cellOf(row, column)) !== null" :text="plainText(cellOf(row, column))" />
                        <FlexRender v-else-if="cellOf(row, column)" :cell="cellOf(row, column)" />
                      </dd>
                    </div>
                  </dl>
                </TableCell>
              </TableRow>
            </template>
          </template>

          <TableRow v-else class="hover:bg-transparent">
            <TableCell :colspan="totalColSpan" class="p-0">
              <EmptyState
                :title="isFiltered ? filteredEmptyTitle : emptyTitle"
                :description="isFiltered ? 'Prueba con otra búsqueda o quita los filtros.' : emptyDescription"
              >
                <Button v-if="isFiltered" variant="outline" size="sm" @click="clearFilters">Quitar filtros</Button>
                <slot v-else name="empty-actions" />
              </EmptyState>
            </TableCell>
          </TableRow>
        </TableBody>

        <TableFooter v-if="footer && rows.length" class="bg-surface-2">
          <TableRow class="hover:bg-transparent">
            <TableCell v-if="selectable" class="h-9 px-3" />
            <TableCell
              v-for="(column, idx) in table.getVisibleLeafColumns()"
              :key="column.id"
              :class="cn(
                'h-9 px-3 py-0 font-medium',
                alignClass(column),
                footer[column.id] != null && 'tabular-nums',
              )"
            >
              <NumText v-if="footer[column.id] != null" :text="footer[column.id]" />
              <!-- La etiqueta ocupa las celdas vacías de al lado sin ensanchar la primera columna. -->
              <span v-else-if="idx === 0" class="block w-0 overflow-visible whitespace-nowrap">{{ footerLabel }}</span>
            </TableCell>
            <TableCell v-if="hasDetailCol" class="h-9 px-2" />
          </TableRow>
        </TableFooter>
      </Table>
    </div>

    <Sheet v-if="isMobile && filters.length" v-model:open="filtersOpen">
      <SheetContent side="bottom" class="max-h-[80vh] gap-0">
        <SheetHeader class="border-b border-border">
          <SheetTitle>Filtros</SheetTitle>
          <SheetDescription>{{ caption || 'Filtra las filas de la tabla' }}</SheetDescription>
        </SheetHeader>
        <div class="flex flex-col gap-4 overflow-y-auto p-4">
          <fieldset v-for="f in filters" :key="f.id" class="flex flex-col gap-1">
            <legend class="mb-1 text-xs font-medium text-muted-foreground">{{ f.label }}</legend>
            <label v-for="opt in f.options" :key="opt.value" class="flex min-h-8 items-center gap-2 text-sm text-fg">
              <Checkbox
                :model-value="filterValues(f.id).includes(String(opt.value))"
                @update:model-value="v => toggleFilter(f.id, opt.value, v === true)"
              />
              {{ opt.label }}
            </label>
          </fieldset>
        </div>
        <SheetFooter class="flex-row justify-between border-t border-border">
          <Button variant="ghost" :disabled="!isFiltered" @click="clearFilters">Limpiar</Button>
          <Button @click="filtersOpen = false">Ver {{ filteredCount }} {{ filteredCount === 1 ? 'resultado' : 'resultados' }}</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>

    <div v-if="pageCount > 1" class="flex items-center justify-between gap-3 text-sm text-muted-foreground">
      <span class="tabular-nums">{{ rangeLabel }}</span>
      <div class="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Página anterior"
          :disabled="!table.getCanPreviousPage()"
          @click="table.previousPage()"
        >
          <ChevronLeft aria-hidden="true" />
        </Button>
        <span class="px-2 tabular-nums">{{ pagination.pageIndex + 1 }} / {{ pageCount }}</span>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Página siguiente"
          :disabled="!table.getCanNextPage()"
          @click="table.nextPage()"
        >
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Borde fuerte en el lado con columnas ocultas: indica que la tabla sigue al desplazarla. */
.dt-overflow-right::after,
.dt-overflow-left::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 2;
  width: 2px;
  background: var(--border-strong);
  pointer-events: none;
}
.dt-overflow-right::after { right: 0; }
.dt-overflow-left::before { left: 0; }
/* Punto de alerta de la fila (fuera de plazo), dentro del padding de la primera celda. */
:deep(td.dt-tone) {
  position: relative;
}
:deep(td.dt-tone.sticky) {
  position: sticky;
}
:deep(td.dt-tone)::before {
  content: "";
  position: absolute;
  left: 3px;
  top: 50%;
  width: 6px;
  height: 6px;
  margin-top: -3px;
  border-radius: 999px;
  background: var(--dt-tone);
}
:deep(td.dt-tone--bad) { --dt-tone: var(--bad); }
:deep(td.dt-tone--warn) { --dt-tone: var(--warn); }
/* La primera columna fija se separa con un hairline mientras hay scroll. */
.dt-overflow-left :deep(th.sticky),
.dt-overflow-left :deep(td.sticky) {
  box-shadow: inset -1px 0 0 var(--border);
}
/* En la tarjeta móvil los valores van a la izquierda aunque la columna sea numérica. */
.dt-card-value :deep(*) {
  text-align: left;
  justify-content: flex-start;
  margin-left: 0;
}
/* Pilas de cifra + detalle alineadas a la derecha en la tabla parten en la misma x en la tarjeta. */
.dt-card-value :deep(.items-end) {
  align-items: flex-start;
}
/* En el desplegable "+" se muestran textos completos sin truncar ni alinear a la derecha. */
.dt-detail-value :deep(*) {
  text-align: left;
  justify-content: flex-start;
  margin-left: 0;
  white-space: normal;
  max-width: none;
}
.dt-detail-value :deep(.truncate) {
  overflow: visible;
  text-overflow: clip;
  white-space: normal;
}
.dt-detail-value :deep(.line-clamp-2) {
  display: block;
  -webkit-line-clamp: unset;
  overflow: visible;
}
</style>
