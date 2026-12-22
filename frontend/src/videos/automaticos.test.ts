import { expect, test } from 'vitest';
import type { Palabra, Sticker } from './api';
import { automaticos } from './automaticos';
import { CARTELES, DIBUJOS } from './stickers';

/** Una palabra cada medio segundo. */
const decir = (texto: string): Palabra[] =>
  texto.split(' ').map((t, id) => ({ id, texto: t, inicio: id / 2, fin: id / 2 + 0.4, confianza: 1 }));
/** Subtítulos de a tres palabras. */
const deATres = (p: Palabra[]) =>
  Array.from({ length: Math.ceil(p.length / 3) }, (_, i) => {
    const partes = p.slice(i * 3, i * 3 + 3);
    return { ini: partes[0]!.inicio, fin: (i * 3 + partes.length) / 2, escala: 1, partes: partes.map((x) => ({ ini: x.inicio, texto: x.texto })) };
  });
const poner = (texto: string, puestos: Sticker[] = []) => {
  const palabras = decir(texto);
  const fin = palabras.length / 2;
  return automaticos({ palabras, tramos: [[0, fin]], grupos: deATres(palabras), duracionFinal: fin }, puestos);
};
const relleno = 'y esto otro que viene ahora va así nomás';

test('pone lo que corresponde a lo que dice, aunque tenga tildes y signos', () => {
  const s = poner(`¿Sabías que ${relleno} la Ansiedad, ${relleno} el psicoanálisis ${relleno}`);
  expect(s.map((x) => [x.nombre, x.ini])).toEqual([['sabias-que', 0], ['ansiedad', 6], ['divan', 11.5]]);
});

test('va apoyado sobre la palabra del subtítulo y se va con la frase', () => {
  // Los subtítulos cambian cada tres palabras.
  const [cerebro, libros] = poner('y otro cerebro que viene ahora va así nomás libros y esto va bien acá');
  expect(cerebro!.y).toBeGreaterThan(0.55);
  expect(cerebro!.x, 'la última palabra está a la derecha').toBeGreaterThan(0.6);
  expect(cerebro!.dura, 'medio segundo no alcanza: sigue en el próximo').toBe(2);
  expect(libros).toMatchObject({ ini: 4.5, dura: 1.5 });
  expect(libros!.x, 'la primera está a la izquierda').toBeLessThan(0.4);
  expect(poner('mi nombre es Malena y esto va')[0], 'una frase va centrada').toMatchObject({ nombre: 'dialogo', x: 0.5 });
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
  expect(automaticos({ palabras, tramos: [[0, 5]], grupos: deATres(palabras), duracionFinal: 5 }, []).map((s) => s.nombre)).toEqual(['cerebro']);
});

test('todos los stickers de las reglas existen', () => {
  const nombres = new Set([...CARTELES, ...DIBUJOS].map((s) => s.nombre));
  const texto = `parcial ${relleno} comentarios ${relleno} dormir ${relleno} separación ${relleno} madre ${relleno} llorar ${relleno} enojo ${relleno} increíble ${relleno} memes ${relleno} estudios ${relleno} tips ${relleno} idea ${relleno} hablar ${relleno} pensar ${relleno} nunca ${relleno} exacto ${relleno} fijate ${relleno} felicitaciones ${relleno} crecer ${relleno}`;
  const s = poner(texto);
  expect(s).toHaveLength(19);
  for (const x of s) expect(nombres.has(x.nombre), x.nombre).toBe(true);
});
