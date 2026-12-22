import { useEffect, useState } from 'react';

const FRASES = [
  ['Freud', 'no', 'hablaba'],
  ['de', 'memes,'],
  ['pero', 'casi.'],
];
const PALABRAS = FRASES.flatMap((frase, f) => frase.map((_, p) => ({ f, p })));

/** Ejemplo de cómo van a quedar los subtítulos. Se reproduce una sola vez. */
export function MuestraSubtitulos() {
  const [i, setI] = useState(() =>
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? PALABRAS.length - 1 : 0,
  );

  useEffect(() => {
    if (i >= PALABRAS.length - 1) return;
    const t = setTimeout(() => setI(i + 1), 420);
    return () => clearTimeout(t);
  }, [i]);

  const { f, p } = PALABRAS[i]!;
  return (
    <div
      role="img"
      aria-label="Ejemplo de subtítulos con la palabra activa resaltada"
      className="flex aspect-[9/11] w-full max-w-72 items-end rounded-[2rem] bg-birome px-6 pb-16"
    >
      <p aria-hidden className="font-titulo text-[2.6rem] leading-[1.1] font-extrabold text-white">
        {FRASES[f]!.map((palabra, n) => (
          <span key={palabra}>
            <span className={n === p ? 'resaltado palabra-activa text-tinta' : ''}>{palabra}</span>{' '}
          </span>
        ))}
      </p>
    </div>
  );
}
