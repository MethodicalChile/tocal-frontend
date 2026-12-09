// Descripción de un rol armada desde sus permisos, para que no prometa más que la matriz.
const GROUPS = [
  { key: 'ver', match: a => a.startsWith('ver') || a === 'descargar' },
  { key: 'aprobar', match: a => a === 'aprobar' },
  { key: 'editar', match: () => true },
];

export function roleSummary(codes, moduleLabel) {
  if (!codes?.length) return 'Sin permisos asignados.';
  const byGroup = { ver: new Set(), editar: new Set(), aprobar: new Set() };
  for (const code of codes) {
    const [mod, ...rest] = String(code).split('.');
    const group = GROUPS.find(g => g.match(rest.join('.'))).key;
    byGroup[group].add(moduleLabel(mod));
  }
  const list = set => [...set].sort((a, b) => a.localeCompare(b, 'es')).join(', ');
  return [
    byGroup.ver.size ? `Ver: ${list(byGroup.ver)}.` : '',
    byGroup.editar.size ? `Editar: ${list(byGroup.editar)}.` : 'Sin edición.',
    byGroup.aprobar.size ? `Aprobar: ${list(byGroup.aprobar)}.` : 'Sin aprobaciones.',
  ].filter(Boolean).join(' ');
}
