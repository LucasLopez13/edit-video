import type { Grupo, Revision, Sticker, Tramo } from './api';
import { MAXIMO_STICKERS, nuevo } from './stickers';
import { aFinal } from './tiempos';

/** Entre que aparece uno y aparece otro, en segundos del video final. */
const SEPARACION = 3.5;
/** Cerca de un tema doloroso no va ninguno, en segundos. */
const RESPETO = 6;
/** Cuánto se ve cada uno, en segundos. */
const MINIMO = 0.9;
const MAXIMO = 2.5;

/**
 * Qué sticker va con qué palabras, sin tildes ni mayúsculas. Los de adelante ganan si caen cerca.
 * Se resuelve acá y no con la IA: es inmediato y no gasta los pedidos gratis del día.
 */
const REGLAS: [sticker: string, palabras: string][] = [
  // Carteles: dicen lo mismo que ella, así que solo con la frase justa.
  ['sabias-que', 'sabias que|sabian que'],
  ['mito', 'mitos?|es mentira|no es cierto|se cree que|falsa creencia'],
  ['realidad', 'en realidad|la realidad|la verdad es'],
  ['dato-clave', 'datos? claves?|lo mas importante|es clave|es fundamental'],
  ['ojo-con-esto', 'ojo con|cuidado con|no confundir|no confundas|no es lo mismo'],
  ['para-el-parcial', 'parcial|parciales|examen|examenes|final de la materia|te lo toman'],
  ['guardalo', 'guarda este|guardate|guardalo|guardatelo'],
  ['parte-2', 'parte dos|parte 2|segunda parte|proximo video'],
  // Dibujos, de lo más preciso a lo más general.
  ['abajo', 'comentarios|comenta|comentame|contame|escribime|escribinos|link|seguime|te leo'],
  ['ansiedad', 'ansiedad|ansios[oa]s?|estres|nervios|nervios[oa]s?|panico'],
  ['divan', 'divan|psicoanalisis|psicoanalistas?|psicoanalitic[oa]s?|terapia|analista|consultorio|freud|lacan'],
  ['cerebro', 'cerebro|mente|mental|mentales|cognitiv[oa]s?|neuronas?|neurociencias?|inconsciente|conciencia|memoria|psiquis'],
  ['dormido', 'dormir|duermo|dormis|sueños?|sonar|insomnio|descansar'],
  ['corazon-roto', 'separacion|ruptura|desamor|abandono|rechazo'],
  ['corazon', 'amor|amar|apego|vinculos?|pareja|parejas|afecto|cariño|querer'],
  ['abrazo', 'madre|mama|bebe|bebes|contencion|sosten|holding|empatia|acompañar|abrazo|te esperamos|bienvenid[oa]s?'],
  ['llanto', 'llorar|llanto|tristeza|triste|angustia'],
  ['grito', 'miedos?|fobias?|terror|susto'],
  ['fuego', 'enojo|ira|bronca|impulsos?|pulsion|pulsiones|deseos?'],
  ['mente-volada', 'increible|sorprendente|impresionante|de locos|te vuela'],
  ['risa', 'chistes?|humor|risas?|memes?|gracios[oa]s?'],
  ['libros', 'libros?|autor|autora|autores|teorias?|textos?|materia|facultad|carrera|estudiar|apuntes?'],
  ['lupa', 'investigacion|investigaciones|estudios|experimentos?|ejemplos?|analizar|observar|significa|se llama'],
  ['objetivo', 'objetivos?|metas?|tips?|consejos?|claves?|pasos?'],
  ['idea', 'ideas?|conceptos?|aprender|entender|explico|explicar'],
  ['dialogo', 'hablar|hablamos|decir|palabras?|lenguaje|escuchar|conversar|mi nombre es|me llamo'],
  ['pensamiento', 'pensar|pensamos|pensamientos?|imagina|imaginate|creencias?|recuerdos?'],
  ['no', 'nunca|jamas|errores|error|falso|incorrect[oa]'],
  ['si', 'exacto|correct[oa]|funciona'],
  ['ojos', 'mira|miren|fijate|atencion|vas a ver'],
  ['fiesta', 'felicitaciones|festejar|logro|logros|lo lograste'],
  ['brillos', 'magia|cambiar|cambio|crecer|mejorar'],
];

const DELICADO = /^(suicid|abus|violencia|violacion|violaron|muert|muri|falleci|autolesi|autoles|duelo|trauma|asesin)/;

const simple = (t: string) =>
  t
    .toLowerCase()
    .replace(/ñ/g, '\0')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\0/g, 'ñ')
    .replace(/[^\p{L}\p{N}]/gu, '');

/** Los que van bien con lo que dice, sin tocar los que ya están. */
export function automaticos(
  { palabras, tramos, grupos, duracionFinal }: Pick<Revision, 'palabras' | 'tramos' | 'grupos' | 'duracionFinal'>,
  puestos: Sticker[],
): Sticker[] {
  const dichas = palabras
    .map((p) => ({ texto: simple(p.texto), pregunta: p.texto.includes('?'), ini: p.inicio, t: aFinal(p.inicio, tramos) }))
    .filter((p) => p.texto);
  const delicados = dichas.filter((p) => DELICADO.test(p.texto)).map((p) => p.t);

  // Todo seguido, recordando dónde empieza cada palabra, para encontrar también frases.
  const empieza = new Map<number, number>();
  let texto = ' ';
  dichas.forEach((p, i) => {
    empieza.set(texto.length, i);
    texto += `${p.texto} `;
  });

  const candidatos: { nombre: string; ini: number; t: number; frase: boolean }[] = [];
  const sumar = (nombre: string, i: number, frase = false) => candidatos.push({ nombre, ini: dichas[i]!.ini, t: dichas[i]!.t, frase });
  for (const [nombre, frases] of REGLAS) {
    for (const m of texto.matchAll(new RegExp(`(?<= )(?:${frases})(?= )`, 'g'))) sumar(nombre, empieza.get(m.index)!, m[0].includes(' '));
  }
  dichas.forEach((p, i) => p.pregunta && sumar('pregunta', i));

  const lugar = MAXIMO_STICKERS - puestos.length;
  const ocupados = puestos.map((s) => aFinal(s.ini, tramos));
  const usados = new Set(puestos.map((s) => s.nombre));
  const elegidos: typeof candidatos = [];
  for (const c of candidatos) {
    if (elegidos.length >= lugar) break;
    // Al final casi no se llegaría a ver. Y uno de cada uno: repetidos cansan.
    if (c.t > duracionFinal - 0.6 || usados.has(c.nombre)) continue;
    if (delicados.some((t) => Math.abs(t - c.t) < RESPETO)) continue;
    if (ocupados.some((t) => Math.abs(t - c.t) < SEPARACION)) continue;
    elegidos.push(c);
    ocupados.push(c.t);
    usados.add(c.nombre);
  }

  return elegidos
    .sort((a, b) => a.t - b.t)
    .map(({ nombre, ini, t, frase }) => ({
      // Con una frase entera, en el medio del subtítulo; con una palabra, encima de ella.
      ...nuevo(nombre, ini, puestos, frase ? [] : grupos),
      dura: loQueDura(t, tramos, grupos, duracionFinal),
    }));
}

/** Se va cuando cambia el subtítulo. Si es muy pronto para verlo, se queda también en el siguiente. */
function loQueDura(t: number, tramos: Tramo[], grupos: Grupo[], duracionFinal: number): number {
  const cambio = grupos.map((g) => aFinal(g.fin, tramos)).find((fin) => fin - t >= MINIMO) ?? t + MAXIMO;
  return Math.round(Math.min(MAXIMO, cambio - t, duracionFinal - t) * 10) / 10;
}
