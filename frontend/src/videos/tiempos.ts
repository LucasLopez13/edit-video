import type { Palabra, Tramo } from './api';

/** Un silencio así de largo empieza un párrafo, en segundos. */
const PAUSA = 0.7;

export const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Del tiempo del original al del video ya cortado. Lo que cae en un corte va al borde. */
export function aFinal(t: number, tramos: Tramo[]): number {
  let acumulado = 0;
  for (const [ini, fin] of tramos) {
    if (t < ini) break;
    if (t <= fin) return acumulado + t - ini;
    acumulado += fin - ini;
  }
  return acumulado;
}

/** Al revés: qué momento del original se ve en ese punto del video cortado. */
export function aOriginal(t: number, tramos: Tramo[]): number {
  let falta = t;
  for (const [ini, fin] of tramos) {
    if (falta < fin - ini) return ini + falta;
    falta -= fin - ini;
  }
  return tramos.at(-1)?.[1] ?? 0;
}

/** Si ese momento está cortado, dónde sigue el video. null: ya terminó. */
export function saltar(t: number, tramos: Tramo[]): number | null {
  for (const [ini, fin] of tramos) {
    if (t < ini) return ini;
    if (t < fin) return t;
  }
  return null;
}

export function enParrafos(palabras: Palabra[]): Palabra[][] {
  const parrafos: Palabra[][] = [];
  let anterior: Palabra | undefined;
  for (const p of palabras) {
    const actual = parrafos.at(-1);
    if (!actual || !anterior || p.inicio - anterior.fin >= PAUSA) parrafos.push([p]);
    else actual.push(p);
    anterior = p;
  }
  return parrafos;
}
