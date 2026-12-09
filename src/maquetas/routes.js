// Rutas de las maquetas. Se registran solo con la flag MAQUETAS (ver flag.js).
export const maquetaRoutes = [
  { path: '/gerencia/minutas', name: 'minutas', component: () => import('./views/MinutasView.vue'), meta: { title: 'Minutas', maqueta: true } },
  { path: '/gerencia/minutas/:id', name: 'minuta', component: () => import('./views/MinutaDetailView.vue'), meta: { title: 'Minuta', maqueta: true } },
  { path: '/gerencia/minutas/:id/reunion', name: 'minuta-reunion', component: () => import('./views/MinutaReunionView.vue'), meta: { title: 'Modo reunión', maqueta: true } },
  { path: '/gerencia/compromisos', name: 'compromisos', component: () => import('./views/CompromisosView.vue'), meta: { title: 'Compromisos', maqueta: true } },
  { path: '/obras/:obraId/visitas', name: 'obra-visitas', component: () => import('./views/VisitasObraView.vue'), meta: { title: 'Visitas', maqueta: true } },
  { path: '/obras/:obraId/ds44', name: 'obra-ds44', component: () => import('./views/Ds44ObraView.vue'), meta: { title: 'DS 44 de la obra', maqueta: true } },
  { path: '/prevencion/accidentes', name: 'accidentes', component: () => import('./views/AccidentesView.vue'), meta: { title: 'Accidentes', maqueta: true } },
  { path: '/prevencion/accidentes/:id', name: 'accidente', component: () => import('./views/AccidenteDetailView.vue'), meta: { title: 'Evento', maqueta: true } },
  { path: '/prevencion/fiscalizaciones', name: 'fiscalizaciones', component: () => import('./views/FiscalizacionesView.vue'), meta: { title: 'Fiscalizaciones', maqueta: true } },
  { path: '/prevencion/tablero', name: 'tablero-prevencion', component: () => import('./views/TableroPrevencionView.vue'), meta: { title: 'Tablero de prevención', maqueta: true } },
  { path: '/personas/contratos', name: 'contratos', component: () => import('./views/ContratosView.vue'), meta: { title: 'Contratos', maqueta: true } },
];
