import { atom } from 'nanostores';

export const SLIDER_API_URL = 'https://api.guiadeparche.com/slider/slider.php';
export const SLIDER_UPLOAD_URL = 'https://api.guiadeparche.com/slider/subir_imagen.php';
export const SLIDER_GALLERY_URL = 'https://api.guiadeparche.com/slider/galeria.php';

export const DEFAULT_SLIDER_CONFIG = {
  activo: 1,
  diseno: 'classic', // 'classic' | 'hero_glass' | 'split_neon' | 'editorial_cards'
  intervalo_ms: 5000,
  pausa_hover: 1,
  mostrar_flechas: 1,
  mostrar_indicadores: 1,
};

export const SLIDER_DESIGNS = [
  {
    id: 'classic',
    nombre: '1. Clásico (Imagen + Botones)',
    descripcion: 'Imagen limpia protagonista con degradado inferior sutil y los 2 botones destacados abajo.',
  },
  {
    id: 'hero_glass',
    nombre: '2. Hero Glassmorphism',
    descripcion: 'Zoom cinematográfico suave, tarjeta translúcida a la izquierda con textos + botones y barra de progreso.',
  },
  {
    id: 'split_neon',
    nombre: '3. Split Gamer Neón',
    descripcion: 'Dos columnas en PC (panel oscuro neón + imagen con corte diagonal) y apilado limpio en móvil.',
  },
  {
    id: 'editorial_cards',
    nombre: '4. Cinemático con Miniaturas',
    descripcion: 'Banner principal de alto impacto con tira de miniaturas clicables y progreso en el slide activo.',
  },
];

export const $homeSliderConfig = atom(DEFAULT_SLIDER_CONFIG);
export const $homeSliderSlides = atom([]);
