import { useEffect, useState } from 'react';
import type { Mensaje } from './api';
import { Texto } from './Texto';

export interface Respondiendo {
  paso: string;
  texto: string;
  /** Llegó entera, aunque todavía falte mostrar una parte. */
  fin: Mensaje | null;
}

const CADA = 40;

/** La respuesta mientras llega. Viene en pedazos grandes: se muestra de a poco, más rápido si se atrasa. */
export function EnVivo({ paso, texto, fin, alTerminar }: Respondiendo & { alTerminar: (m: Mensaje) => void }) {
  const [letras, setLetras] = useState(0);
  const largo = texto.length;
  // Si se cortó, el texto vuelve a empezar.
  if (letras > largo) setLetras(largo);
  const falta = letras < largo;

  useEffect(() => {
    if (!falta) return;
    const reloj = setInterval(() => {
      const deUna = document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
      setLetras((n) => (deUna ? largo : Math.min(largo, n + Math.max(4, Math.ceil((largo - n) / 40)))));
    }, CADA);
    return () => clearInterval(reloj);
  }, [falta, largo]);

  const listo = fin !== null && (!falta || fin.estado === 'ERROR');
  useEffect(() => {
    if (listo) alTerminar(fin);
    // Solo cuando se completa.
  }, [listo]);

  return (
    <li>
      {letras > 0 && <Texto texto={texto.slice(0, letras)} fuentes={[]} />}
      <p role="status" className={`text-lg text-tinta-suave ${letras > 0 ? 'sr-only' : ''}`}>
        {letras > 0 ? 'Escribiendo' : paso}…
      </p>
    </li>
  );
}
