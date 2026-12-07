// Contratos, anexos y finiquitos (datos de ejemplo). tipo: plazo_fijo | obra_faena | indefinido.

export const TIPOS_CONTRATO = {
  plazo_fijo: 'Plazo fijo',
  obra_faena: 'Obra o faena',
  indefinido: 'Indefinido',
};

// Fecha de término que cuenta como vencimiento (indefinido no vence). La usan Contratos y Trabajadores.
export const vencimientoContrato = c => (c.tipo === 'plazo_fijo' ? c.termino : c.tipo === 'obra_faena' ? (c.termino || c.terminoEstimado) : '');

export const CONTRATOS = [
  { id: 'ct-101', trabajador: 'Luis Contreras Vega', rut: '16.482.113-7', cargo: 'Jornal', obraId: 'aramco-angol', tipo: 'obra_faena', inicio: '2026-06-08', termino: '', hito: 'Término de obra gruesa', terminoEstimado: '2027-01-29', sueldoBase: 560000, anexos: [], finiquitado: false },
  { id: 'ct-102', trabajador: 'Cristián Araya Fuentes', rut: '15.877.410-0', cargo: 'Carpintero', obraId: 'aramco-angol', tipo: 'obra_faena', inicio: '2026-06-03', termino: '', hito: 'Término de moldajes', terminoEstimado: '2026-12-18', sueldoBase: 720000, anexos: [], finiquitado: false },
  { id: 'ct-103', trabajador: 'Matías Paredes Leiva', rut: '19.033.762-6', cargo: 'Ayudante', obraId: 'aramco-angol', tipo: 'plazo_fijo', inicio: '2026-10-01', termino: '2026-12-31', hito: '', terminoEstimado: '', sueldoBase: 540000, anexos: [], finiquitado: false },
  { id: 'ct-104', trabajador: 'Héctor Sandoval Ríos', rut: '12.554.871-7', cargo: 'Maestro segunda', obraId: 'copec-linares', tipo: 'obra_faena', inicio: '2026-08-17', termino: '', hito: 'Término de islas y pavimentos', terminoEstimado: '2027-01-15', sueldoBase: 650000, anexos: [], finiquitado: false },
  { id: 'ct-105', trabajador: 'Felipe Navarro Soto', rut: '17.920.554-8', cargo: 'Soldador calificado', obraId: 'copec-linares', tipo: 'plazo_fijo', inicio: '2026-09-01', termino: '2026-12-20', hito: '', terminoEstimado: '', sueldoBase: 950000, anexos: [{ id: 'ax-1', fecha: '2026-11-25', tipo: 'Prórroga', nuevoTermino: '2026-12-20', nota: 'Primera prórroga por montaje de piping.' }], finiquitado: false },
  { id: 'ct-106', trabajador: 'Daniela Fuentes Orellana', rut: '18.245.906-2', cargo: 'Administrativa de obra', obraId: 'copec-linares', tipo: 'plazo_fijo', inicio: '2026-08-10', termino: '2026-12-09', hito: '', terminoEstimado: '', sueldoBase: 690000, anexos: [], finiquitado: false },
  { id: 'ct-107', trabajador: 'Jorge Valdés Muñoz', rut: '13.698.224-9', cargo: 'Pavimentador', obraId: 'mps-linares-ruta5', tipo: 'obra_faena', inicio: '2026-02-09', termino: '2026-09-30', hito: 'Recepción provisoria', terminoEstimado: '2026-09-30', sueldoBase: 640000, anexos: [], finiquitado: true },
  { id: 'ct-108', trabajador: 'Sebastián Rojas Pinto', rut: '20.114.583-K', cargo: 'Bodeguero', obraId: '', tipo: 'indefinido', inicio: '2023-03-06', termino: '', hito: '', terminoEstimado: '', sueldoBase: 780000, anexos: [{ id: 'ax-2', fecha: '2024-03-01', tipo: 'Cambio de remuneración', nuevoTermino: '', nota: 'Reajuste anual.' }], finiquitado: false },
  { id: 'ct-109', trabajador: 'Andrea Gallardo Silva', rut: '14.320.975-K', cargo: 'Prevencionista de obra', obraId: 'aramco-angol', tipo: 'plazo_fijo', inicio: '2026-06-01', termino: '2026-12-31', hito: '', terminoEstimado: '', sueldoBase: 1150000, anexos: [], finiquitado: false },
  { id: 'ct-110', trabajador: 'Patricio Morales Díaz', rut: '17.488.331-9', cargo: 'Operador de retroexcavadora', obraId: 'copec-linares', tipo: 'obra_faena', inicio: '2026-08-12', termino: '', hito: 'Término de excavaciones', terminoEstimado: '2026-12-11', sueldoBase: 880000, anexos: [], finiquitado: false },
];
