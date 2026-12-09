// Obras y personas ficticias de las maquetas. Checklist y dotación calzan con la API para no contradecir el panel.

export const HOY = '2026-12-04';

export const PERSONAS = {
  gerente: { nombre: 'Gonzalo Castillo', cargo: 'Gerente general' },
  operaciones: { nombre: 'Verónica Lagos', cargo: 'Gerente de operaciones' },
  adminAngol: { nombre: 'Rodrigo Fuentes', cargo: 'Administrador de obra' },
  adminLinares: { nombre: 'Paula Henríquez', cargo: 'Administradora de obra' },
  jefePrevencion: { nombre: 'Alejandro Nilo', cargo: 'Jefe de prevención' },
  asesorPrevencion: { nombre: 'Mario Poblete', cargo: 'Asesor en prevención' },
  oficinaTecnica: { nombre: 'Carla Muñoz', cargo: 'Oficina técnica' },
  rrhh: { nombre: 'Tomás Riquelme', cargo: 'Recursos humanos' },
  bodega: { nombre: 'Ignacio Salgado', cargo: 'Jefe de bodega' },
};

export const OBRAS = [
  {
    id: 'aramco-angol',
    nombre: 'EDS Aramco Angol',
    mandante: 'Aramco Chile',
    administrador: 'Rodrigo Fuentes',
    prevencionista: 'Alejandro Nilo',
    activa: true,
    avance: { real: 62.4, programado: 66.0 },
    checklist: 93.3,
    confiabilidad: 92,
    dotacion: { '2026-10': { trabajadores: 28, hh: 4620 }, '2026-11': { trabajadores: 26, hh: 4680 }, '2026-12': { trabajadores: 26, hh: 1170 } },
  },
  {
    id: 'copec-linares',
    nombre: 'EDS Copec Linares',
    mandante: 'Copec S.A.',
    administrador: 'Paula Henríquez',
    prevencionista: 'Mario Poblete',
    activa: true,
    avance: { real: 71.2, programado: 69.5 },
    checklist: 97.1,
    confiabilidad: 78,
    dotacion: { '2026-10': { trabajadores: 12, hh: 2112 }, '2026-11': { trabajadores: 14, hh: 2464 }, '2026-12': { trabajadores: 14, hh: 616 } },
  },
  {
    id: 'mps-linares-ruta5',
    nombre: 'MPS Linares Ruta 5',
    mandante: 'Copec S.A.',
    administrador: 'Rodrigo Fuentes',
    prevencionista: 'Alejandro Nilo',
    activa: false,
    avance: { real: 100, programado: 100 },
    checklist: 98.2,
    confiabilidad: 95,
    dotacion: { '2026-10': { trabajadores: 6, hh: 1152 }, '2026-11': { trabajadores: 4, hh: 768 }, '2026-12': { trabajadores: 3, hh: 132 } },
  },
];

export const obraNombre = id => OBRAS.find(o => o.id === id)?.nombre || 'Obra';
