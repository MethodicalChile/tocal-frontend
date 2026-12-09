// Geometría del logo, en el sistema del isotipo PNG. Es la misma de src/assets/brand/*.svg: si cambia una, cambiar la otra.

// Torres: trasera naranja, gris claro, frontal naranja y gris oscuro.
export const TOWERS = {
  back: 'M78 25.2 116 4.5V74.4L89 59V31.2L78 37.4Z',
  concrete: 'M45 62.3 82 41.1V90.3L64 80V159.3H45Z',
  front: 'M64 80 102 101.7V159.3H64Z',
  steel: 'M89 65.3 126.5 85.6V159.3H107V98.3L89 88Z',
};

// Arco de la base. El del logo completo es más ancho, como en el PNG.
export const ARC_ISOTIPO = 'M27 161.5Q82.5 146.5 138 161.5 82.5 157.7 27 161.5Z';
export const ARC_COMPLETO = 'M19 164Q82.5 145 146 164 82.5 155 19 164Z';

// Logotipo "TOCAL" en trazos geométricos (stroke 3, mismas proporciones que el PNG).
export const WORDMARK = [
  'M24 171.5H46.5M35.25 171.5V200',
  'M59.75 171.5A10.25 13.5 0 1 1 59.74 171.5Z',
  'M92.47 174.81A10.25 13.5 0 1 0 92.47 195.19',
  'M98.4 200 109 170.9 119.6 200M101.5 190H116.5',
  'M125.25 170V198.5H142',
];

export const VIEWBOX = {
  isotipo: '26 4 113 158',
  completo: '17 2 131 200',
};
