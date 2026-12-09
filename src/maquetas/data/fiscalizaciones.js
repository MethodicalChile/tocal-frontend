// Fiscalizaciones (datos de ejemplo). resultado: pendiente | sin_observaciones | con_observaciones | multa.

export const ORGANISMOS = {
  DT: 'Dirección del Trabajo',
  Seremi: 'Seremi de Salud',
  Mutual: 'Mutual',
  Mandante: 'Mandante',
};

export const RESULTADOS = {
  pendiente: { label: 'Pendiente', tone: 'warn' },
  sin_observaciones: { label: 'Sin observaciones', tone: 'ok' },
  con_observaciones: { label: 'Con observaciones', tone: 'warn' },
  multa: { label: 'Multa', tone: 'bad' },
};

export const FISCALIZACIONES = [
  {
    id: 'f-2026-07',
    fecha: '2026-12-02',
    organismo: 'Mandante',
    obraId: 'aramco-angol',
    motivo: 'Auditoría mensual de seguridad de Aramco Chile',
    fiscalizador: 'Inspector HSE del mandante',
    puntos: ['1', '2', '5', '9'],
    entrega: null,
    plazoEntrega: '2026-12-09',
    resultado: 'pendiente',
    medidas: [],
  },
  {
    id: 'f-2026-06',
    fecha: '2026-11-18',
    organismo: 'Mutual',
    obraId: 'copec-linares',
    motivo: 'Asistencia técnica programada',
    fiscalizador: 'Experto ACHS',
    puntos: ['2', '3', '7'],
    entrega: { fecha: '2026-11-18', medio: 'En terreno' },
    plazoEntrega: '2026-11-18',
    resultado: 'con_observaciones',
    medidas: [
      { id: 'fm-1', medida: 'Actualizar la MIPER con el corte de pavimento', responsable: 'Mario Poblete', plazo: '2026-11-30', estado: 'pendiente' },
      { id: 'fm-2', medida: 'Registrar la difusión de la MIPER a subcontratistas', responsable: 'Paula Henríquez', plazo: '2026-12-15', estado: 'pendiente' },
    ],
  },
  {
    id: 'f-2026-05',
    fecha: '2026-10-29',
    organismo: 'DT',
    obraId: 'aramco-angol',
    motivo: 'Fiscalización por denuncia de jornada',
    fiscalizador: 'Inspección Provincial del Trabajo de Angol',
    puntos: ['1', '4', '6'],
    entrega: { fecha: '2026-11-04', medio: 'Oficina de la inspección' },
    plazoEntrega: '2026-11-05',
    resultado: 'sin_observaciones',
    medidas: [],
  },
  {
    id: 'f-2026-04',
    fecha: '2026-09-15',
    organismo: 'Seremi',
    obraId: 'mps-linares-ruta5',
    motivo: 'Programa de fiscalización de faenas de construcción',
    fiscalizador: 'Seremi de Salud del Maule',
    puntos: ['8', '10', '11'],
    entrega: { fecha: '2026-09-15', medio: 'En terreno' },
    plazoEntrega: '2026-09-15',
    resultado: 'multa',
    medidas: [
      { id: 'fm-3', medida: 'Habilitar servicio higiénico adicional en frente de pavimentación', responsable: 'Rodrigo Fuentes', plazo: '2026-09-22', estado: 'cumplida' },
      { id: 'fm-4', medida: 'Presentar el registro de agua potable diario', responsable: 'Alejandro Nilo', plazo: '2026-09-30', estado: 'cumplida' },
    ],
  },
];
