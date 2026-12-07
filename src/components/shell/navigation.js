// Modelo de navegación del shell, compartido por AppSidebar, AppTopbar y CommandMenu para que can() sea el mismo.
import { computed, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import {
  LayoutDashboard,
  Sparkles,
  FileText,
  ShieldCheck,
  TrendingUp,
  ClipboardList,
  Camera,
  FileBarChart,
  Users,
  FolderCheck,
  ScanSearch,
  BarChart3,
  BookOpen,
  KeyRound,
  Building2,
  Briefcase,
  Settings,
  NotebookPen,
  ListChecks,
  Siren,
  Scale,
  Grid3x3,
  MapPinned,
  FilePenLine,
  Inbox,
  Landmark,
} from '@lucide/vue';
import { state, can, canAccessSales } from '../../lib/state';
import { obraPath } from '../../lib/format';
import { MAQUETAS } from '../../maquetas/flag';

const OBRA_STORAGE_KEY = 'tocal.obraActiva';

// Módulos fijos de la obra; el resto de state.modules son tipos de registro (EDP, RDI…).
const OBRA_MODULES = [
  { slug: 'resumen', label: 'Resumen', icon: FileText, routes: ['obra'] },
  { slug: 'pdr', label: 'Prevención', icon: ShieldCheck, routes: ['pdr'] },
  { slug: 'avance', label: 'Avance', icon: TrendingUp, routes: ['avance'] },
  { slug: 'registros', label: 'Registros', icon: ClipboardList, routes: ['records', 'record-new', 'record-edit'] },
  { slug: 'fotos', label: 'Fotos', icon: Camera, routes: ['fotos'] },
  { slug: 'informes', label: 'Informes', icon: FileBarChart, routes: ['informes', 'informe'] },
  // Maquetas (VITE_MAQUETAS): no dependen de los módulos de la sesión.
  ...(MAQUETAS ? [
    { slug: 'visitas', label: 'Visitas', icon: MapPinned, routes: ['obra-visitas'], maqueta: true },
    { slug: 'ds44', label: 'DS 44', icon: FolderCheck, routes: ['obra-ds44'], maqueta: true },
  ] : []),
];
// Nombre en singular de cada registro, igual al título del formulario ("Editar estado de pago").
const RECORD_SINGULAR = { edp: 'estado de pago', adicionales: 'adicional', rdi: 'RDI' };
const FIXED_SLUGS = new Set(['resumen', 'pdr', 'avance', 'fotos', 'informes']);

const storedObraId = ref(readStoredObra());

/** Estado abierto del menú de comandos (⌘K), compartido por topbar, sidebar y atajos. */
export const commandOpen = ref(false);

function readStoredObra() {
  try { return localStorage.getItem(OBRA_STORAGE_KEY) || ''; } catch { return ''; }
}

function storeObra(id) {
  storedObraId.value = id ? String(id) : '';
  try {
    if (id) localStorage.setItem(OBRA_STORAGE_KEY, String(id));
    else localStorage.removeItem(OBRA_STORAGE_KEY);
  } catch { /* sin almacenamiento: solo queda en memoria */ }
}

/** Tipos de registro de la obra (Estados de pago, Adicionales, RDI…) según la sesión. */
export const recordModules = computed(() =>
  (state.modules || [])
    .filter(([slug]) => !FIXED_SLUGS.has(slug))
    .map(([slug, label]) => ({ slug, label })),
);

export function useShellNavigation() {
  const route = useRoute();

  const routeObraId = computed(() => (route.params.obraId ? String(route.params.obraId) : ''));

  // Obra activa: la de la ruta, si no la última elegida, si no la primera disponible.
  const activeObra = computed(() => {
    const find = id => state.obras.find(o => String(o.id) === String(id));
    return find(routeObraId.value) || find(storedObraId.value) || state.obras[0] || null;
  });

  watch(routeObraId, id => { if (id) storeObra(id); }, { immediate: true });

  // Las partidas se editan con la vista de registros ("actividad"), pero la navegación apunta a Avance.
  const isActividad = computed(() => String(route.params.module || '') === 'actividad');

  const activeModuleSlug = computed(() => {
    if (!routeObraId.value) return '';
    if (isActividad.value) return 'avance';
    return OBRA_MODULES.find(m => m.routes.includes(route.name))?.slug || 'resumen';
  });

  const activeRecordSlug = computed(() =>
    activeModuleSlug.value === 'registros' ? String(route.params.module || '') : '',
  );

  function modulePath(obraId, slug) {
    if (slug === 'registros') return obraPath(obraId, recordModules.value[0]?.slug || 'edp');
    return obraPath(obraId, slug);
  }

  const obraModules = computed(() => {
    const obra = activeObra.value;
    if (!obra) return [];
    const available = new Set((state.modules || []).map(([slug]) => slug));
    return OBRA_MODULES
      .filter(m => {
        if (m.maqueta || !available.size) return true;
        if (m.slug === 'registros') return recordModules.value.length > 0;
        return available.has(m.slug);
      })
      .map(m => ({
        key: `obra-${m.slug}`,
        label: m.label,
        icon: m.icon,
        to: modulePath(obra.id, m.slug),
        active: routeObraId.value === String(obra.id) && activeModuleSlug.value === m.slug,
        children: m.slug === 'registros'
          ? recordModules.value.map(r => ({
            key: `registro-${r.slug}`,
            label: r.label,
            to: obraPath(obra.id, r.slug),
            active: routeObraId.value === String(obra.id) && activeRecordSlug.value === r.slug,
          }))
          : null,
      }));
  });

  const path = computed(() => route.path);
  const exact = to => path.value === to;
  const under = to => path.value === to || path.value.startsWith(`${to}/`);

  // Grupos del sidebar. Cada ítem respeta las mismas reglas can() que el router.
  const groups = computed(() => {
    const list = [];
    const general = [
      { key: 'panel', label: 'Panel', icon: LayoutDashboard, to: '/', active: exact('/') },
      // Solo con session.direccion (presidente del directorio y gerencia general). También va en ⌘K.
      { key: 'direccion', label: 'Dirección', icon: Landmark, to: '/direccion', active: exact('/direccion'), visible: Boolean(state.user?.direccion) },
      { key: 'pendientes', label: 'Mis pendientes', kind: 'pendientes', to: '/pendientes', icon: Inbox, active: exact('/pendientes') },
      { key: 'ia', label: 'Asistente IA', icon: Sparkles, to: '/ia', active: exact('/ia') },
    ];
    list.push({ key: 'general', label: 'General', items: general });

    if (state.obras.length) {
      list.push({ key: 'obra', label: 'Obra activa', kind: 'obra', items: obraModules.value });
    }

    if (MAQUETAS) {
      list.push({
        key: 'gerencia',
        label: 'Gerencia',
        items: [
          { key: 'minutas', label: 'Minutas', icon: NotebookPen, to: '/gerencia/minutas', active: under('/gerencia/minutas') },
          { key: 'compromisos', label: 'Compromisos', icon: ListChecks, to: '/gerencia/compromisos', active: exact('/gerencia/compromisos') },
        ],
      });
    }

    list.push({
      key: 'personas',
      label: 'Personas',
      items: [
        { key: 'trabajadores', label: 'Trabajadores', icon: Users, to: '/administracion/trabajadores', active: under('/administracion/trabajadores'), visible: can('empleados.ver') },
        { key: 'contratos', label: 'Contratos', icon: FilePenLine, to: '/personas/contratos', active: exact('/personas/contratos'), visible: MAQUETAS },
      ],
    });

    list.push({
      key: 'prevencion',
      label: 'Prevención empresa',
      items: [
        { key: 'dossier', label: 'Expediente DS 44', icon: FolderCheck, to: '/administracion/dossier-fiscalizacion', active: exact('/administracion/dossier-fiscalizacion'), visible: can('documentos.ver') },
        { key: 'terreno', label: 'Consulta terreno', icon: ScanSearch, to: '/administracion/consulta-terreno', active: exact('/administracion/consulta-terreno'), visible: can('documentos.ver') },
        { key: 'accidentes', label: 'Accidentes', icon: Siren, to: '/prevencion/accidentes', active: under('/prevencion/accidentes'), visible: MAQUETAS },
        { key: 'fiscalizaciones', label: 'Fiscalizaciones', icon: Scale, to: '/prevencion/fiscalizaciones', active: exact('/prevencion/fiscalizaciones'), visible: MAQUETAS },
        { key: 'tablero', label: 'Tablero', icon: Grid3x3, to: '/prevencion/tablero', active: exact('/prevencion/tablero'), visible: MAQUETAS },
      ],
    });

    const sales = canAccessSales();
    list.push({
      key: 'ventas',
      label: 'Ventas',
      items: [
        { key: 'ventas-resumen', label: 'Ventas', icon: BarChart3, to: '/ventas', active: exact('/ventas') || exact('/ventas/importar'), visible: sales },
        { key: 'ventas-libro', label: 'Libro de ventas', icon: BookOpen, to: '/ventas/documentos', active: under('/ventas/documentos'), visible: sales },
      ],
    });

    list.push({
      key: 'admin',
      label: 'Administración',
      items: [
        { key: 'accesos', label: 'Accesos', icon: KeyRound, to: '/administracion/accesos', active: exact('/administracion/accesos'), visible: can('roles.ver') },
        { key: 'obras-admin', label: 'Obras', icon: Building2, to: '/administracion/obras', active: exact('/administracion/obras'), visible: can('obras.ver') },
        { key: 'empresa', label: 'Empresa y equipos', icon: Briefcase, to: '/administracion/empresa-equipos', active: exact('/administracion/empresa-equipos'), visible: can('documentos.ver') },
        { key: 'ajustes', label: 'Ajustes', icon: Settings, to: '/administracion/ajustes', active: exact('/administracion/ajustes'), visible: can('documentos.ver') },
      ],
    });

    return list
      .map(group => ({ ...group, items: group.items.filter(item => item.visible !== false) }))
      .filter(group => group.kind === 'obra' || group.items.length);
  });

  const activeCompany = computed(() =>
    state.companies.find(c => c.id === state.activeCompanyId) || null,
  );

  // Breadcrumbs: Tocal › Obra › Módulo › Registro (o Tocal › Sección › Página).
  const crumbs = computed(() => {
    // "Tocal" es siempre la raíz. La empresa activa solo se agrega si es otra razón social.
    const list = [{ label: 'Tocal', to: '/' }];
    const companyName = activeCompany.value?.nombre || '';
    if (companyName && !/tocal/i.test(companyName)) list.push({ label: companyName, to: '/' });

    const obra = routeObraId.value
      ? state.obras.find(o => String(o.id) === routeObraId.value)
      : null;

    if (obra) {
      list.push({ label: obra.nombre, to: obraPath(obra.id) });
      const mod = OBRA_MODULES.find(m => m.slug === activeModuleSlug.value);
      if (mod && mod.slug !== 'resumen') {
        if (mod.slug === 'registros') {
          const rec = recordModules.value.find(r => r.slug === activeRecordSlug.value);
          list.push({ label: rec?.label || 'Registros', to: obraPath(obra.id, activeRecordSlug.value) });
          if (route.name === 'record-new') list.push({ label: `Registrar ${RECORD_SINGULAR[activeRecordSlug.value] || 'registro'}` });
          if (route.name === 'record-edit') list.push({ label: `Editar ${RECORD_SINGULAR[activeRecordSlug.value] || 'registro'}` });
        } else {
          list.push({ label: mod.label, to: obraPath(obra.id, mod.slug) });
          if (route.name === 'informe') list.push({ label: 'Informe' });
          if (isActividad.value) list.push({ label: route.name === 'record-new' ? 'Nueva partida' : 'Editar partida' });
        }
      } else if (mod) {
        list.push({ label: 'Resumen' });
      }
    } else {
      const title = route.meta.title || 'Panel';
      if (path.value.startsWith('/administracion/trabajadores/')) {
        list.push({ label: 'Trabajadores', to: '/administracion/trabajadores' });
        list.push({ label: 'Ficha' });
      } else if (route.name === 'minuta' || route.name === 'minuta-reunion') {
        list.push({ label: 'Minutas', to: '/gerencia/minutas' });
        list.push({ label: route.name === 'minuta-reunion' ? 'Modo reunión' : 'Minuta' });
      } else if (route.name === 'accidente') {
        list.push({ label: 'Accidentes', to: '/prevencion/accidentes' });
        list.push({ label: 'Evento' });
      } else if (route.name === 'venta-nueva' || route.name === 'venta-editar') {
        list.push({ label: 'Ventas', to: '/ventas' });
        list.push({ label: 'Libro de ventas', to: '/ventas/documentos' });
        list.push({ label: title });
      } else if (route.name === 'ventas-libro' || route.name === 'ventas-importar') {
        list.push({ label: 'Ventas', to: '/ventas' });
        list.push({ label: title });
      } else if (route.name === 'no-encontrado' || route.name === 'sin-permiso') {
        list.push({ label: title });
      } else if (path.value !== '/') {
        list.push({ label: title });
      } else {
        list.push({ label: 'Panel' });
      }
    }

    // El último nivel nunca es enlace.
    if (list.length) list[list.length - 1] = { label: list[list.length - 1].label };
    return list;
  });

  function selectObra(obraId) {
    storeObra(obraId);
    const slug = activeModuleSlug.value && activeModuleSlug.value !== 'registros'
      ? activeModuleSlug.value
      : (activeModuleSlug.value === 'registros' ? 'registros' : 'resumen');
    return modulePath(obraId, slug);
  }

  return {
    groups,
    obraModules,
    activeObra,
    activeCompany,
    crumbs,
    modulePath,
    selectObra,
  };
}
