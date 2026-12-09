import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

// Une clases condicionales y resuelve conflictos de utilidades Tailwind.
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

// Mantiene sincronizado un ref con el valor de un updater de TanStack Table.
export function valueUpdater(updaterOrValue, ref) {
  ref.value = typeof updaterOrValue === 'function' ? updaterOrValue(ref.value) : updaterOrValue;
}
