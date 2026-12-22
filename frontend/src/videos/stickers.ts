import type { Sticker } from './api';

export const MAXIMO_STICKERS = 20;

/** Los archivos están en backend/src/main/resources/stickers. Proporción: alto dividido ancho. */
export const CARTELES = [
  { nombre: 'mito', dice: 'Mito', proporcion: 222 / 360 },
  { nombre: 'realidad', dice: 'Realidad', proporcion: 232 / 538 },
  { nombre: 'dato-clave', dice: 'Dato clave', proporcion: 172 / 436 },
  { nombre: 'sabias-que', dice: '¿Sabías que…?', proporcion: 180 / 540 },
  { nombre: 'ojo-con-esto', dice: 'Ojo con esto', proporcion: 172 / 520 },
  { nombre: 'para-el-parcial', dice: 'Para el parcial', proporcion: 172 / 558 },
  { nombre: 'guardalo', dice: 'Guardalo', proporcion: 236 / 596 },
  { nombre: 'parte-2', dice: 'Parte 2', proporcion: 232 / 470 },
];

export const DIBUJOS = [
  ['cerebro', 'Cerebro'],
  ['idea', 'Idea'],
  ['divan', 'Diván'],
  ['pensamiento', 'Pensamiento'],
  ['dialogo', 'Diálogo'],
  ['pensando', 'Pensando'],
  ['mente-volada', 'Mente volada'],
  ['ansiedad', 'Ansiedad'],
  ['grito', 'Grito'],
  ['llanto', 'Llanto'],
  ['risa', 'Risa'],
  ['abrazo', 'Abrazo'],
  ['dormido', 'Dormido'],
  ['corazon', 'Corazón'],
  ['corazon-roto', 'Corazón roto'],
  ['ojos', 'Ojos'],
  ['lupa', 'Lupa'],
  ['libros', 'Libros'],
  ['objetivo', 'Objetivo'],
  ['fuego', 'Fuego'],
  ['estrella', 'Estrella'],
  ['brillos', 'Brillos'],
  ['fiesta', 'Fiesta'],
  ['si', 'Sí'],
  ['no', 'No'],
  ['pregunta', 'Pregunta'],
  ['atencion', 'Atención'],
  ['abajo', 'Mirá abajo'],
].map(([nombre, dice]) => ({ nombre: nombre!, dice: dice!, proporcion: 1 }));

const TODOS = new Map([...CARTELES, ...DIBUJOS].map((s) => [s.nombre, s]));

export const imagen = (nombre: string) => `/api/stickers/${nombre}.png`;
export const nombreDe = (s: Sticker) => TODOS.get(s.nombre)?.dice ?? s.nombre;

/**
 * Lo que Instagram y TikTok dejan libre, sin tapar tampoco los subtítulos (van centrados en
 * 1300 de 1920). Fracciones del ancho y del alto del video.
 */
const ZONA = { izquierda: 0.05, derecha: 0.89, arriba: 0.11, abajo: 0.63 };

const entre = (v: number, min: number, max: number) => (min > max ? (min + max) / 2 : Math.min(max, Math.max(min, v)));

/** Lo corre lo necesario para que entre entero en la zona libre. */
export function acomodar(s: Sticker): Sticker {
  const ancho = s.tamano / 2;
  const alto = (s.tamano * (TODOS.get(s.nombre)?.proporcion ?? 1) * (9 / 16)) / 2;
  return {
    ...s,
    x: entre(s.x, ZONA.izquierda + ancho, ZONA.derecha - ancho),
    y: entre(s.y, ZONA.arriba + alto, ZONA.abajo - alto),
  };
}

/** Uno nuevo en ese momento del original. Si a esa hora ya hay otro de ese lado, va al otro. */
export function nuevo(nombre: string, ini: number, otros: Sticker[]): Sticker {
  const cartel = CARTELES.find((c) => c.nombre === nombre);
  const cerca = otros.filter((o) => Math.abs(o.ini - ini) < 2);
  // Los carteles, parejos de alto: si no, los cortos taparían la cara.
  const x = cartel ? 0.47 : cerca.some((o) => o.x > 0.6) ? 0 : 1;
  const y = cartel ? 0 : 0.27;
  return acomodar({ nombre, ini, dura: 2, x, y, tamano: cartel ? Math.min(0.55, 0.2 / cartel.proporcion) : 0.26 });
}
