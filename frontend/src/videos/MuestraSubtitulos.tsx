import { lazy, Suspense, useEffect, useState } from 'react';

// Three.js pesa: se descarga aparte, después de mostrar la pantalla.
const EscenaFreud = lazy(() => import('../freud/EscenaFreud'));

// Cada frase se divide en los grupos que se ven juntos, como en un video real.
const FRASES = [
  [['Freud', 'no', 'hablaba'], ['de', 'memes,'], ['pero', 'casi.']],
  [['¿Y', 'eso'], ['cómo', 'te', 'hace'], ['sentir?']],
];
const INVITACION = [['Tu', 'primer', 'video'], ['te', 'está'], ['esperando.']];
const CON_VIDEOS = [['¿Qué'], ['me', 'querés'], ['contar', 'hoy?']];

/**
 * Freud dice una frase con los subtítulos que van a tener los videos. Al tocarlo, dice otra.
 * Compacta: más chico, para acompañar la lista.
 */
export function MuestraSubtitulos({ compacta }: { compacta: boolean }) {
  const [{ frase, paso }, setPunto] = useState({ frase: 0, paso: 0 });
  const [hablando, setHablando] = useState(true);
  const grupos = [...FRASES, compacta ? CON_VIDEOS : INVITACION];
  const pasos = grupos[frase]!.flatMap((grupo, g) => grupo.map((_, p) => ({ g, p })));
  const cantidad = pasos.length;

  useEffect(() => {
    if (!hablando) return;
    const t = setTimeout(() => {
      if (paso < cantidad - 1) setPunto({ frase, paso: paso + 1 });
      else setHablando(false);
    }, 420);
    return () => clearTimeout(t);
  }, [frase, paso, cantidad, hablando]);

  // Si la frase cambió por otra más corta, queda en la última palabra.
  const { g, p } = pasos[Math.min(paso, cantidad - 1)]!;
  return (
    <button
      type="button"
      aria-label="Que Freud diga otra frase"
      onClick={() => {
        setPunto({ frase: (frase + 1) % grupos.length, paso: 0 });
        setHablando(true);
      }}
      className={`relative block w-full shrink-0 cursor-pointer overflow-hidden rounded-[2rem] bg-escenario ${
        compacta
          ? 'aspect-[16/10] md:aspect-[9/11] md:w-60 lg:w-80'
          : 'aspect-[9/11] max-w-80 lg:aspect-[5/6] lg:w-[min(30rem,44vw,62dvh)] lg:max-w-none'
      }`}
    >
      <Suspense fallback={null}>
        <EscenaFreud hablando={hablando} />
      </Suspense>
      <span
        aria-hidden
        className={`subtitulo absolute inset-x-4 text-center font-titulo leading-[1.1] font-extrabold text-white ${
          compacta ? 'bottom-[7%] text-3xl md:bottom-[11%]' : 'bottom-[11%] text-[2.3rem] lg:text-5xl'
        }`}
      >
        {grupos[frase]![g]!.map((palabra, n) => (
          <span key={`${frase}-${g}-${n}`}>
            <span className={n === p ? 'resaltado palabra-activa' : ''}>{palabra}</span>{' '}
          </span>
        ))}
      </span>
    </button>
  );
}
