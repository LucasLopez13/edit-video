import type { Grupo, Sticker } from './api';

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

/** Lo que ocupa cada letra de un subtítulo, en fracción del ancho. Aproximado: entran unas 20 por línea. */
const LETRA = 0.044;

/** Dónde queda, a lo ancho, la palabra que se dice en ese momento del original. */
function dondeEsta(ini: number, grupos: Grupo[]): number {
  const grupo = grupos.find((g) => ini >= g.ini - 0.01 && ini < g.fin);
  if (!grupo) return 0.5;
  const activa = Math.max(0, grupo.partes.findLastIndex((p) => ini >= p.ini - 0.01));
  const largo = (partes: Grupo['partes']) => partes.map((p) => p.texto).join(' ').length;
  const antes = activa ? largo(grupo.partes.slice(0, activa)) + 1 : 0;
  const centro = antes + grupo.partes[activa]!.texto.length / 2 - largo(grupo.partes) / 2;
  return 0.5 + centro * LETRA * grupo.escala;
}

/**
 * Uno nuevo en ese momento del original: apoyado sobre el subtítulo, encima de la palabra que se está
 * diciendo. Si a esa hora ya hay otro ahí, va al lado.
 */
export function nuevo(nombre: string, ini: number, otros: Sticker[], grupos: Grupo[] = []): Sticker {
  const cartel = CARTELES.find((c) => c.nombre === nombre);
  // Los carteles, parejos de alto.
  const tamano = cartel ? Math.min(0.5, 0.2 / cartel.proporcion) : 0.22;
  const s = acomodar({ nombre, ini, dura: 2, x: dondeEsta(ini, grupos), y: 1, tamano });
  const choca = otros.find((o) => Math.abs(o.ini - ini) < 2 && Math.abs(o.y - s.y) < 0.12 && Math.abs(o.x - s.x) < (o.tamano + tamano) / 2);
  if (!choca) return s;
  const paso = (choca.tamano + tamano) / 2 + 0.02;
  return acomodar({ ...s, x: choca.x + (choca.x > 0.47 ? -paso : paso) });
}
