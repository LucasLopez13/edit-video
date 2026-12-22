import { Fragment, type ReactNode } from 'react';
import type { Fuente } from './api';

interface Lista {
  ordenada: boolean;
  inicio: number;
  items: string[];
}

/**
 * Muestra una respuesta de la IA: párrafos, listas, títulos y negrita. Arma elementos de React, sin
 * HTML crudo: nada de lo que venga escrito se puede ejecutar.
 */
export function Texto({ texto, fuentes }: { texto: string; fuentes: Fuente[] }) {
  const numero = new Map(fuentes.map((f, i) => [f.seccionId, i + 1]));
  const bloques: ReactNode[] = [];
  let parrafo: string[] = [];
  let lista = null as Lista | null;

  const cerrar = () => {
    if (parrafo.length) {
      const renglones = parrafo;
      bloques.push(
        <p key={bloques.length}>
          {renglones.map((r, i) => (
            <Fragment key={i}>
              {i > 0 && <br />}
              {enLinea(r, numero)}
            </Fragment>
          ))}
        </p>,
      );
      parrafo = [];
    }
    if (lista) {
      const items = lista.items.map((x, i) => <li key={i}>{enLinea(x, numero)}</li>);
      bloques.push(
        lista.ordenada ? (
          <ol key={bloques.length} start={lista.inicio} className="list-decimal space-y-1 pl-6">{items}</ol>
        ) : (
          <ul key={bloques.length} className="list-disc space-y-1 pl-6">{items}</ul>
        ),
      );
      lista = null;
    }
  };

  for (const renglon of texto.split('\n')) {
    const titulo = /^#{1,6}\s+(.+)/.exec(renglon);
    const item = /^\s*(?:[-*•]|(\d+)[.)])\s+(.+)/.exec(renglon);
    if (titulo) {
      cerrar();
      bloques.push(
        <h2 key={bloques.length} className="pt-1 font-titulo text-xl leading-snug font-semibold">
          {enLinea(titulo[1]!, numero)}
        </h2>,
      );
    } else if (item) {
      const ordenada = item[1] !== undefined;
      if (parrafo.length || (lista && lista.ordenada !== ordenada)) cerrar();
      lista ??= { ordenada, inicio: Number(item[1] ?? 1), items: [] };
      lista.items.push(item[2]!);
    } else if (!renglon.trim() || /^\s*(-{3,}|\*{3,})\s*$/.test(renglon)) {
      // Un renglón vacío entre dos puntos no corta la lista.
      if (!lista) cerrar();
    } else {
      if (lista) cerrar();
      parrafo.push(renglon);
    }
  }
  cerrar();
  return <div className="space-y-3 text-lg leading-relaxed wrap-anywhere">{bloques}</div>;
}

/** Negrita, cursiva y citas. Las citas sin fuente, como las de una respuesta a medio escribir, no se muestran. */
function enLinea(texto: string, numero: Map<number, number>): ReactNode[] {
  return texto.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\s?\[s[\d,;s ]*(?:\]|$))/).map((parte, i) => {
    if (i % 2 === 0) return parte;
    if (parte.startsWith('**')) return <strong key={i} className="font-bold">{parte.slice(2, -2)}</strong>;
    if (parte.startsWith('*')) return <em key={i}>{parte.slice(1, -1)}</em>;
    const n = numero.get(Number(/\d+/.exec(parte)?.[0]));
    return n ? <sup key={i} className="ml-0.5 text-sm font-bold text-acento">{n}</sup> : null;
  });
}
