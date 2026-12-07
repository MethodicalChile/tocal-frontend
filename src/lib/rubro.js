// Rubro de una obra: obra.rubro si viene; si no, se deduce del nombre y el servicio.
export const RUBROS = {
  energia: 'Energía',
  industrial: 'Industrial',
  comercial: 'Comercial',
  educacional: 'Educacional',
  urbanizacion: 'Urbanización',
  otros: 'Otros',
};

const RULES = [
  ['energia', /\bEDS\b|estaci[oó]n de servicio|copec|aramco|shell|petrobras|combustible/i],
  ['educacional', /colegio|escuela|liceo|jard[ií]n infantil/i],
  ['industrial', /planta|bodega|industrial|galp[oó]n/i],
  ['comercial', /tienda|comercial|local|mall/i],
  ['urbanizacion', /pavimento|urbaniz|vial|loteo/i],
];

export function rubroKey(obra) {
  const raw = String(obra?.rubro || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (RUBROS[raw]) return raw;
  const text = `${obra?.nombre || ''} ${obra?.servicio || ''}`;
  for (const [key, rx] of RULES) if (rx.test(text)) return key;
  return 'otros';
}

export const rubroLabel = key => RUBROS[key] || RUBROS.otros;
