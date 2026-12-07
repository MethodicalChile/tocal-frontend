// Maquetas: pantallas con datos de ejemplo locales. Activas en dev salvo VITE_MAQUETAS=0; en build, solo con VITE_MAQUETAS=1.
const flag = import.meta.env.VITE_MAQUETAS;

export const MAQUETAS = flag === '1' || (Boolean(import.meta.env.DEV) && flag !== '0');
