import { expect, test } from 'vitest';
import type { Palabra, Sticker } from './api';
import { automaticos } from './automaticos';
import { CARTELES, DIBUJOS } from './stickers';

/** Una palabra cada medio segundo. */
const decir = (texto: string): Palabra[] =>
  texto.split(' ').map((t, id) => ({ id, texto: t, inicio: id / 2, fin: id / 2 + 0.4, confianza: 1 }));
const poner = (texto: string, puestos: Sticker[] = []) => {
  const palabras = decir(texto);
  const fin = palabras.length / 2;
  return automaticos(palabras, [[0, fin]], fin, puestos);
};
const relleno = 'y esto otro que viene ahora va así nomás';

test('pone lo que corresponde a lo que dice, aunque tenga tildes y signos', () => {
  const s = poner(`¿Sabías que ${relleno} la Ansiedad, ${relleno} el psicoanálisis ${relleno}`);
  expect(s.map((x) => [x.nombre, x.ini])).toEqual([['sabias-que', 0], ['ansiedad', 6], ['divan', 11.5]]);
  expect(s[1]!.y, 'arriba de la cara').toBeLessThan(0.2);
  expect(s[1]!.x > 0.5, 'alternan de lado').not.toBe(s[2]!.x > 0.5);
});

test('no amontona, no repite y respeta los que ya están', () => {
  const texto = `cerebro miedo libros ${relleno} cerebro ${relleno}`;
  expect(poner(texto).map((x) => x.nombre)).toEqual(['cerebro']);
  const propio = { nombre: 'fuego', ini: 0, dura: 2, x: 0.5, y: 0.3, tamano: 0.3 };
  expect(poner(texto, [propio]).map((x) => [x.nombre, x.ini])).toEqual([['cerebro', 6]]);
  expect(poner(texto, Array.from({ length: 20 }, () => propio))).toEqual([]);
});

test('no decora los temas dolorosos ni palabras que solo se parecen', () => {
  expect(poner(`el suicidio y la mente ${relleno} ${relleno} el amor ${relleno}`).map((x) => x.nombre)).toEqual(['corazon']);
  expect(poner(`solamente amarillo ${relleno}`)).toEqual([]);
  expect(poner('')).toEqual([]);
});

test('en lo que se cortó y al final no pone nada', () => {
  const palabras = decir(`cerebro ${relleno} miedo`);
  expect(automaticos(palabras, [[0, 5]], 5, []).map((s) => s.nombre)).toEqual(['cerebro']);
});

test('todos los stickers de las reglas existen', () => {
  const nombres = new Set([...CARTELES, ...DIBUJOS].map((s) => s.nombre));
  const texto = `parcial ${relleno} comentarios ${relleno} dormir ${relleno} separación ${relleno} madre ${relleno} llorar ${relleno} enojo ${relleno} increíble ${relleno} memes ${relleno} estudios ${relleno} tips ${relleno} idea ${relleno} hablar ${relleno} pensar ${relleno} nunca ${relleno} exacto ${relleno} fijate ${relleno} felicitaciones ${relleno} crecer ${relleno}`;
  const s = poner(texto);
  expect(s).toHaveLength(19);
  for (const x of s) expect(nombres.has(x.nombre), x.nombre).toBe(true);
});
