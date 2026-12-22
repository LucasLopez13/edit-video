import { lazy, Suspense, useEffect, useState } from 'react';

// Three.js pesa: se descarga aparte, después de mostrar la pantalla.
const EscenaFreud = lazy(() => import('../freud/EscenaFreud'));

// Cada frase se divide en los grupos que se ven juntos, como en un video real.
const FRASES = [
  [['Freud', 'no', 'hablaba'], ['de', 'memes,'], ['pero', 'casi.']],
  [['¿Y', 'eso'], ['cómo', 'te', 'hace'], ['sentir?']],
  [['Tu', 'primer', 'video'], ['te', 'está'], ['esperando.']],
];
const PASOS = FRASES.map((frase) => frase.flatMap((grupo, g) => grupo.map((_, p) => ({ g, p }))));

/** Freud dice una frase con los subtítulos que van a tener los videos. Al tocarlo, dice otra. */
export function MuestraSubtitulos() {
  const [{ frase, paso }, setPunto] = useState({ frase: 0, paso: 0 });
  const [hablando, setHablando] = useState(true);
  const pasos = PASOS[frase]!;

  useEffect(() => {
    if (!hablando) return;
    const t = setTimeout(() => {
      if (paso < pasos.length - 1) setPunto({ frase, paso: paso + 1 });
      else setHablando(false);
    }, 420);
    return () => clearTimeout(t);
  }, [frase, paso, pasos, hablando]);

  const { g, p } = pasos[paso]!;
  return (
    <button
      type="button"
      aria-label="Que Freud diga otra frase"
      onClick={() => {
        setPunto({ frase: (frase + 1) % FRASES.length, paso: 0 });
        setHablando(true);
      }}
      className="relative block aspect-[9/11] w-full max-w-80 shrink-0 cursor-pointer overflow-hidden rounded-[2rem] bg-escenario lg:aspect-[5/6] lg:w-[min(30rem,44vw,62dvh)] lg:max-w-none"
    >
      <Suspense fallback={null}>
        <EscenaFreud hablando={hablando} />
      </Suspense>
      <span
        aria-hidden
        className="subtitulo absolute inset-x-4 bottom-[11%] text-center font-titulo text-[2.3rem] leading-[1.1] font-extrabold text-white lg:text-5xl"
      >
        {FRASES[frase]![g]!.map((palabra, n) => (
          <span key={`${frase}-${g}-${n}`}>
            <span className={n === p ? 'resaltado palabra-activa' : ''}>{palabra}</span>{' '}
          </span>
        ))}
      </span>
    </button>
  );
}
