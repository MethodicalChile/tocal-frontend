// Visitas a terreno y sus compromisos (datos de ejemplo): abierto → respondido → cerrado.

export const VISITAS = [
  { id: 'v-aa-1', obraId: 'aramco-angol', fecha: '2026-11-12', gerente: 'Gonzalo Castillo', resumen: 'Recorrido de obra gruesa y bodega. Se revisa el acopio de materiales y el avance de fundaciones de marquesina.' },
  { id: 'v-aa-2', obraId: 'aramco-angol', fecha: '2026-11-24', gerente: 'Gonzalo Castillo', resumen: 'Revisión de excavación de estanques, pruebas de piping y orden de bodega.' },
  { id: 'v-aa-3', obraId: 'aramco-angol', fecha: '2026-12-10', gerente: 'Gonzalo Castillo', resumen: '', programada: true },
  { id: 'v-cl-1', obraId: 'copec-linares', fecha: '2026-11-19', gerente: 'Verónica Lagos', resumen: 'Recorrido por islas y red de incendio. La ITO acompaña la visita.' },
  { id: 'v-cl-2', obraId: 'copec-linares', fecha: '2026-12-11', gerente: 'Verónica Lagos', resumen: '', programada: true },
  { id: 'v-mps-1', obraId: 'mps-linares-ruta5', fecha: '2026-09-24', gerente: 'Gonzalo Castillo', resumen: 'Visita de cierre previa a la recepción provisoria.' },
];

const ev = (tipo, texto, autor, fecha) => ({ tipo, texto, autor, fecha });

export const COMPROMISOS = [
  {
    id: 'c-1', visitaId: 'v-aa-1', obraId: 'aramco-angol', item: 'Ordenar acopio de cañerías bajo techo y rotulado', responsable: 'Rodrigo Fuentes', plazo: '2026-11-19', estado: 'cerrado', origen: 'Visita 12-11-2026',
    evidencia: [ev('foto', 'acopio-canerias-bodega.jpg', 'Rodrigo Fuentes', '2026-11-18'), ev('comentario', 'Se habilitó un rack bajo la cubierta de bodega.', 'Rodrigo Fuentes', '2026-11-18')],
    historial: [{ fecha: '2026-11-12', accion: 'Creado en la visita', autor: 'Gonzalo Castillo' }, { fecha: '2026-11-18', accion: 'Respondido', autor: 'Rodrigo Fuentes' }, { fecha: '2026-11-20', accion: 'Cerrado', autor: 'Gonzalo Castillo' }],
  },
  {
    id: 'c-2', visitaId: 'v-aa-1', obraId: 'aramco-angol', item: 'Reponer extintor del contenedor de faena', responsable: 'Alejandro Nilo', plazo: '2026-11-14', estado: 'respondido', origen: 'Visita 12-11-2026',
    evidencia: [ev('comentario', 'Extintor PQS de 10 kg repuesto y con carga vigente.', 'Alejandro Nilo', '2026-11-14')],
    historial: [{ fecha: '2026-11-12', accion: 'Creado en la visita', autor: 'Gonzalo Castillo' }, { fecha: '2026-11-14', accion: 'Respondido', autor: 'Alejandro Nilo' }],
  },
  // Visita del 24-11-2026: los mismos 3 compromisos que muestra el Resumen de la obra (API).
  {
    id: 'c-3', visitaId: 'v-aa-2', obraId: 'aramco-angol', item: 'Cerrar perímetro de excavación de estanques con malla y señalética', responsable: 'Luis Muñoz', plazo: '2026-11-27', estado: 'cerrado', origen: 'Visita 24-11-2026',
    evidencia: [ev('foto', 'perimetro-excavacion-estanques.jpg', 'Luis Muñoz', '2026-11-26')],
    historial: [{ fecha: '2026-11-24', accion: 'Creado en la visita', autor: 'Gonzalo Castillo' }, { fecha: '2026-11-26', accion: 'Respondido', autor: 'Luis Muñoz' }, { fecha: '2026-11-27', accion: 'Cerrado', autor: 'Gonzalo Castillo' }],
  },
  {
    id: 'c-4', visitaId: 'v-aa-2', obraId: 'aramco-angol', item: 'Enviar protocolo de hermeticidad de piping al ITO', responsable: 'Andrés Morales', plazo: '2026-12-05', estado: 'abierto', origen: 'Visita 24-11-2026',
    evidencia: [],
    historial: [{ fecha: '2026-11-24', accion: 'Creado en la visita', autor: 'Gonzalo Castillo' }],
  },
  {
    id: 'c-7', visitaId: 'v-aa-2', obraId: 'aramco-angol', item: 'Ordenar acopio de fierro en bodega norte', responsable: 'Juan Pérez', plazo: '2026-11-28', estado: 'cerrado', origen: 'Visita 24-11-2026',
    evidencia: [ev('comentario', 'Fierro ordenado por diámetro sobre polines.', 'Juan Pérez', '2026-11-27')],
    historial: [{ fecha: '2026-11-24', accion: 'Creado en la visita', autor: 'Gonzalo Castillo' }, { fecha: '2026-11-27', accion: 'Respondido', autor: 'Juan Pérez' }, { fecha: '2026-11-28', accion: 'Cerrado', autor: 'Gonzalo Castillo' }],
  },
  {
    id: 'c-5', visitaId: 'v-cl-1', obraId: 'copec-linares', item: 'Cerrar observaciones de la ITO a la red de incendio', responsable: 'Paula Henríquez', plazo: '2026-11-25', estado: 'cerrado', origen: 'Visita 19-11-2026',
    evidencia: [ev('foto', 'red-incendio-prueba-presion.jpg', 'Paula Henríquez', '2026-11-24')],
    historial: [{ fecha: '2026-11-19', accion: 'Creado en la visita', autor: 'Verónica Lagos' }, { fecha: '2026-11-24', accion: 'Respondido', autor: 'Paula Henríquez' }, { fecha: '2026-11-25', accion: 'Cerrado', autor: 'Verónica Lagos' }],
  },
  {
    id: 'c-6', visitaId: 'v-cl-1', obraId: 'copec-linares', item: 'Instalar baranda provisoria en losa de sala eléctrica', responsable: 'Mario Poblete', plazo: '2026-11-22', estado: 'abierto', origen: 'Visita 19-11-2026',
    evidencia: [],
    historial: [{ fecha: '2026-11-19', accion: 'Creado en la visita', autor: 'Verónica Lagos' }, { fecha: '2026-11-27', accion: 'Reabierto', autor: 'Verónica Lagos', nota: 'La baranda no cubre el vano poniente.' }],
  },
];
