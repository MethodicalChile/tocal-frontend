import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';
import { autoAnimatePlugin } from '@formkit/auto-animate/vue';
import { state, refreshSession, ensurePermissions, can, canAccessSales } from './lib/state';
import AppShell from './components/AppShell.vue';
import './lib/pdfViewer.js';
import RouteStage from './components/shell/RouteStage.vue';
import { Toaster } from './components/ui/sonner';
import ConfirmDialog from './components/app/ConfirmDialog.vue';
import 'vue-sonner/style.css';
import './assets/tokens.css';
import { useTheme } from './lib/theme';
import { MAQUETAS } from './maquetas/flag';
import { maquetaRoutes } from './maquetas/routes';
import { setTitle } from './lib/pageTitle';
import { iniciarRuta, terminarRuta, quitarArranque } from './lib/carga';

const routes = [
  { path: '/login', name: 'login', component: () => import('./views/LoginView.vue'), meta: { title: 'Acceso' } },
  { path: '/', name: 'dashboard', component: () => import('./views/DashboardView.vue'), meta: { title: 'Panel general' } },
  // Visión de Dirección: solo si la sesión trae direccion: true (el backend responde 403 al resto).
  { path: '/direccion', name: 'direccion', component: () => import('./views/DireccionView.vue'), meta: { title: 'Dirección', direccion: true } },
  { path: '/pendientes', name: 'pendientes', component: () => import('./views/PendientesView.vue'), meta: { title: 'Mis pendientes' } },
  { path: '/sin-permiso', name: 'sin-permiso', component: () => import('./views/ForbiddenView.vue'), meta: { title: 'Sin permiso' } },
  { path: '/ia', name: 'ia', component: () => import('./views/AiChatView.vue'), meta: { title: 'Asistente IA', fullBleed: true } },
  { path: '/obras/:obraId', name: 'obra', component: () => import('./views/ObraView.vue'), meta: { title: 'Resumen' } },
  { path: '/obras/:obraId/pdr', name: 'pdr', component: () => import('./views/PdrView.vue'), meta: { title: 'Prevención' } },
  { path: '/obras/:obraId/avance', name: 'avance', component: () => import('./views/AvanceView.vue'), meta: { title: 'Avance' } },
  { path: '/obras/:obraId/fotos', name: 'fotos', component: () => import('./views/PhotosView.vue'), meta: { title: 'Fotografías' } },
  { path: '/obras/:obraId/informes', name: 'informes', component: () => import('./views/ReportsView.vue'), meta: { title: 'Informes' } },
  { path: '/obras/:obraId/informes/:pk', name: 'informe', component: () => import('./views/ReportEditView.vue'), meta: { title: 'Informe' } },
  { path: '/obras/:obraId/:module/nuevo', name: 'record-new', component: () => import('./views/RecordsView.vue'), meta: { title: 'Registrar' } },
  { path: '/obras/:obraId/:module/:pk', name: 'record-edit', component: () => import('./views/RecordsView.vue'), meta: { title: 'Editar' } },
  { path: '/obras/:obraId/:module', name: 'records', component: () => import('./views/RecordsView.vue'), meta: { title: 'Registros' } },
  { path: '/ventas', name: 'ventas', component: () => import('./views/SalesView.vue'), meta: { title: 'Ventas' } },
  { path: '/ventas/documentos', alias: '/ventas/libro', name: 'ventas-libro', component: () => import('./views/SalesBookView.vue'), meta: { title: 'Libro de ventas' } },
  { path: '/ventas/documentos/nuevo', name: 'venta-nueva', component: () => import('./views/SalesEditView.vue'), meta: { title: 'Registrar documento' } },
  { path: '/ventas/documentos/:pk', name: 'venta-editar', component: () => import('./views/SalesEditView.vue'), meta: { title: 'Editar documento' } },
  { path: '/ventas/importar', name: 'ventas-importar', component: () => import('./views/SalesImportView.vue'), meta: { title: 'Importar planilla' } },
  {
    path: '/privacidad',
    name: 'privacidad',
    component: () => import('./views/PrivacyView.vue'),
    meta: { title: 'Privacidad' },
  },
  {
    path: '/administracion/accesos',
    name: 'administracion-accesos',
    component: () => import('./modules/administration/views/AuthorizationAdminView.vue'),
    meta: { title: 'Accesos', permission: 'roles.ver' },
  },
  {
    path: '/administracion/trabajadores',
    name: 'administracion-trabajadores',
    component: () => import('./modules/administration/views/WorkforceView.vue'),
    meta: { title: 'Trabajadores', permission: 'empleados.ver' },
  },
  {
    path: '/administracion/trabajadores/:trabajadorId',
    name: 'trabajador-detalle',
    component: () => import('./modules/administration/views/WorkerDetailView.vue'),
    meta: { title: 'Ficha del trabajador', permission: 'empleados.ver' },
  },
  {
    path: '/administracion/obras',
    name: 'administracion-obras',
    component: () => import('./modules/administration/views/WorksAdminView.vue'),
    meta: { title: 'Obras', permission: 'obras.ver' },
  },
  {
    path: '/administracion/empresa-equipos',
    name: 'administracion-empresa-equipos',
    component: () => import('./modules/administration/views/CompanyAndEquipmentView.vue'),
    meta: { title: 'Empresa y equipos', permission: 'documentos.ver', viewMode: 'empresa-equipos' },
  },
  {
    path: '/administracion/consulta-terreno',
    name: 'administracion-consulta-terreno',
    component: () => import('./modules/administration/views/CompanyAndEquipmentView.vue'),
    meta: { title: 'Consulta en terreno', permission: 'documentos.ver', viewMode: 'terreno' },
  },
  {
    path: '/administracion/dossier-fiscalizacion',
    name: 'administracion-dossier-fiscalizacion',
    component: () => import('./modules/administration/views/CompanyAndEquipmentView.vue'),
    meta: { title: 'Expediente DS 44', permission: 'documentos.ver', viewMode: 'dossier' },
  },
  {
    path: '/administracion/ajustes',
    name: 'administracion-ajustes',
    component: () => import('./modules/administration/views/MaintainersView.vue'),
    meta: { title: 'Ajustes', permission: 'documentos.ver' },
  },
  // Maquetas de las brechas del levantamiento (datos de ejemplo, sin backend).
  ...(MAQUETAS ? maquetaRoutes : []),
  { path: '/:pathMatch(.*)*', name: 'no-encontrado', component: () => import('./views/NotFoundView.vue'), meta: { title: 'Página no encontrada' } },
];

const router = createRouter({ history: createWebHistory(), routes });

// Carga de ruta: barra de progreso y, sobre 400 ms, TocalLoader. afterEach corre también en navegaciones canceladas.
router.beforeEach(to => { iniciarRuta(to); });
router.afterEach(() => terminarRuta());
router.onError(() => terminarRuta());

router.beforeEach(async to => {
  if (!state.loaded) await refreshSession();
  if (to.name !== 'login' && !state.user) return { name: 'login', query: { redirect: to.fullPath } };
  if (to.name === 'login' && state.user) return { name: 'dashboard' };
  if (to.path.startsWith('/ventas')) {
    if (state.rbac) await ensurePermissions();
    if (!canAccessSales()) return { name: 'sin-permiso', query: { desde: to.fullPath, permiso: 'ventas.ver' } };
  }
  if (to.meta.direccion && !state.user?.direccion) {
    return { name: 'sin-permiso', query: { desde: to.fullPath, permiso: 'direccion' } };
  }
  if (to.meta.permission) {
    await ensurePermissions();
    if (!can(to.meta.permission)) return { name: 'sin-permiso', query: { desde: to.fullPath, permiso: to.meta.permission } };
  }
  // Las rutas de obra solo pueden mostrarse si pertenecen al contexto activo.
  // Una obra que no está en el contexto activo se trata como inexistente (404 propio).
  if (to.params.obraId && !state.obras.some(o => String(o.id) === String(to.params.obraId))) {
    return { name: 'no-encontrado', params: { pathMatch: to.path.split('/').filter(Boolean) } };
  }
  return true;
});

// Título de la pestaña (ver lib/pageTitle.js).
router.afterEach(to => {
  const obra = to.params.obraId ? state.obras.find(o => String(o.id) === String(to.params.obraId)) : null;
  setTitle([to.meta.title, obra?.nombre]);
});

const Root = {
  setup() {
    return () => {
      const isLogin = router.currentRoute.value.name === 'login';

      const toaster = h(Toaster, { position: 'bottom-right', closeButton: true });

      if (isLogin) {
        return [h(RouterView), toaster];
      }

      return [
        h(AppShell, null, {
          default: () => h(RouteStage),
        }),
        toaster,
        h(ConfirmDialog),
      ];
    };
  },
};

useTheme();
// v-auto-animate en listas que cambian (200 ms).
createApp(Root)
  .use(router)
  .use(autoAnimatePlugin, { duration: 200, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' })
  .mount('#app');

// Loader de index.html: sale cuando la primera ruta está lista, o a los 4 s.
router.isReady().catch(() => {}).finally(quitarArranque);
window.setTimeout(quitarArranque, 4000);
