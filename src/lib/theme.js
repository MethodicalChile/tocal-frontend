import { useDark, useToggle } from '@vueuse/core';

// Tema claro u oscuro con .dark en <html>; por defecto "auto" y se guarda en localStorage.
export const THEME_STORAGE_KEY = 'tocal.theme';

let isDark;
let toggle;

export function useTheme() {
  if (!isDark) {
    isDark = useDark({
      selector: 'html',
      attribute: 'class',
      valueDark: 'dark',
      valueLight: '',
      storageKey: THEME_STORAGE_KEY,
      initialValue: 'auto',
      disableTransition: true,
    });
    toggle = useToggle(isDark);
  }
  return { isDark, toggleDark: toggle };
}
