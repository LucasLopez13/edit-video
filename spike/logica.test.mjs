import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, FPS, agrupar, calcularTramos, generarAss, remapear } from './logica.mjs';

const p = (texto, inicio, fin) => ({ texto, inicio, fin });
const habla = [p('Hola', 1, 1.4), p('gente.', 1.5, 2), p('Hoy', 5, 5.3), p('Freud', 5.4, 6)];

test('corta la pausa larga y conserva la corta', () => {
  const t = calcularTramos(habla, 8, PRESETS.normal);
  assert.equal(t.length, 2);
  assert.ok(t[0].ini <= 0.9 * FPS && t[0].fin >= 2.18 * FPS - 1e-9);
});

test('nunca corta dentro de una palabra, con ningún preset', () => {
  for (const preset of Object.values(PRESETS)) {
    const t = calcularTramos(habla, 8, preset);
    for (const w of habla) assert.ok(t.some((s) => s.ini <= w.inicio * FPS && s.fin >= w.fin * FPS));
  }
});

test('no se sale del video', () => {
  const t = calcularTramos([p('a', 0, 0.2), p('b', 7.8, 8)], 8, PRESETS.suave);
  assert.equal(t[0].ini, 0);
  assert.equal(t.at(-1).fin, 8 * FPS);
});

test('el remapeo conserva la duración de las palabras y es creciente', () => {
  const t = calcularTramos(habla, 8, PRESETS.normal);
  let anterior = -1;
  for (const w of habla) {
    const a = remapear(w.inicio, t);
    assert.ok(Math.abs(remapear(w.fin, t) - a - (w.fin - w.inicio)) < 1e-9);
    assert.ok(a > anterior);
    anterior = a;
  }
});

test('los grupos respetan 4 palabras, puntuación y cortes', () => {
  const t = calcularTramos(habla, 8, PRESETS.normal);
  assert.deepEqual(agrupar(habla, t).map((g) => g.map((w) => w.texto).join(' ')), ['Hola gente.', 'Hoy Freud']);
});

test('sin palabras no hay tramos, y el .ass neutraliza llaves', () => {
  assert.deepEqual(calcularTramos([], 8, PRESETS.normal), []);
  const w = [p('{\\b1}x', 1, 2)];
  assert.ok(!generarAss(w, calcularTramos(w, 3, PRESETS.normal)).includes('\\b1'));
});
