import { createApp, h } from 'vue';
import { createRouter, createWebHistory, RouterView } from 'vue-router';
import { state, refreshSession, ensurePermissions, can, canAccessSales } from './lib/state';
import AppShell from './components/AppShell.vue';
import './lib/pdfViewer.js';
import './style.css';

const routes = [
  { path: '/login', name: 'login', component: () => import('./views/LoginView.vue'), meta: { title: 'Acceso' } },
  { path: '/', name: 'dashboard', component: () => import('./views/DashboardView.vue'), meta: { title: 'Panel general' } },
  { path: '/ia', name: 'ia', component: () => import('./views/AiChatView.vue'), meta: { title: 'Copiloto IA' } },
  { path: '/obras/:obraId', name: 'obra', component: () => import('./views/ObraView.vue'), meta: { title: 'Resumen' } },
  { path: '/obras/:obraId/pdr', name: 'pdr', component: () => import('./views/PdrView.vue'), meta: { title: 'Prevencion' } },
  { path: '/obras/:obraId/avance', name: 'avance', component: () => import('./views/AvanceView.vue'), meta: { title: 'Avance' } },
  { path: '/obras/:obraId/fotos', name: 'fotos', component: () => import('./views/PhotosView.vue'), meta: { title: 'Fotografias' } },
  { path: '/obras/:obraId/informes', name: 'informes', component: () => import('./views/ReportsView.vue'), meta: { title: 'Informes' } },
  { path: '/obras/:obraId/informes/:pk', name: 'informe', component: () => import('./views/ReportEditView.vue'), meta: { title: 'Informe' } },
  { path: '/obras/:obraId/:module/nuevo', name: 'record-new', component: () => import('./views/RecordsView.vue'), meta: { title: 'Registrar' } },
  { path: '/obras/:obraId/:module/:pk', name: 'record-edit', component: () => import('./views/RecordsView.vue'), meta: { title: 'Editar' } },
  { path: '/obras/:obraId/:module', name: 'records', component: () => import('./views/RecordsView.vue'), meta: { title: 'Registros' } },
  { path: '/ventas', name: 'ventas', component: () => import('./views/SalesView.vue'), meta: { title: 'Ventas' } },
  { path: '/ventas/documentos', name: 'ventas-libro', component: () => import('./views/SalesBookView.vue'), meta: { title: 'Libro de ventas' } },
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
    meta: { title: 'Roles y permisos', permission: 'roles.ver' },
  },
  {
    path: '/administracion/trabajadores',
    name: 'administracion-trabajadores',
    component: () => import('./modules/administration/views/WorkforceView.vue'),
    meta: { title: 'Trabajadores y cargos', permission: 'empleados.ver' },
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
    meta: { title: 'Administrar obras', permission: 'obras.ver' },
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
    meta: { title: 'Dossier FUF / DS 44', permission: 'documentos.ver', viewMode: 'dossier' },
  },
  {
    path: '/administracion/ajustes',
    name: 'administracion-ajustes',
    component: () => import('./modules/administration/views/MaintainersView.vue'),
    meta: { title: 'Ajustes y mantenedores', permission: 'documentos.ver' },
  },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({ history: createWebHistory(), routes });

router.beforeEach(async to => {
  if (!state.loaded) await refreshSession();
  if (to.name !== 'login' && !state.user) return { name: 'login', query: { redirect: to.fullPath } };
  if (to.name === 'login' && state.user) return { name: 'dashboard' };
  if (to.path.startsWith('/ventas')) {
    if (state.rbac) await ensurePermissions();
    if (!canAccessSales()) return { name: 'dashboard' };
  }
  if (to.meta.permission) {
    await ensurePermissions();
    if (!can(to.meta.permission)) return { name: 'dashboard' };
  }
  // Las rutas de obra solo pueden mostrarse si pertenecen al contexto activo.
  if (to.params.obraId && !state.obras.some(o => String(o.id) === String(to.params.obraId))) return { name: 'dashboard' };
  return true;
});

const Root = {
  setup() {
    return () => {
      const isLogin = router.currentRoute.value.name === 'login';

      if (isLogin) {
        return h(RouterView);
      }

      return h(AppShell, null, {
        default: () => h(RouterView),
      });
    };
  },
};

createApp(Root).use(router).mount('#app');
