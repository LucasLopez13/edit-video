import { Pause, Play } from 'lucide-react';
import { type RefObject, useCallback, useEffect, useState } from 'react';
import type { Revision, Sticker } from './api';
import { StickersEncima } from './StickersEncima';
import { Subtitulo } from './Subtitulo';
import { aFinal, aOriginal, reloj, saltar } from './tiempos';

interface Props {
  id: string;
  revision: Revision;
  reproductor: RefObject<HTMLVideoElement | null>;
  /** Avisa qué palabra se está diciendo; -1 si ninguna. */
  alDecir: (palabra: number) => void;
  stickers: Sticker[];
  /** Cuál se está acomodando; -1 si ninguno. */
  elegido: number;
  alElegir: (n: number) => void;
  alCambiar: (n: number, s: Sticker) => void;
}

/** Cómo va a quedar: saltea los cortes y dibuja los subtítulos encima, sin armar nada. */
export function VistaPrevia({ id, revision, reproductor, alDecir, stickers, elegido, alElegir, alCambiar }: Props) {
  const [t, setT] = useState(0);
  const [andando, setAndando] = useState(false);
  const { tramos, grupos, palabras, edicion, duracionFinal } = revision;

  const mirar = useCallback(() => {
    const v = reproductor.current;
    if (!v) return;
    // El reproductor redondea: al saltar a una palabra puede quedar apenas antes.
    const ahora = v.currentTime + 0.01;
    setT(ahora);
    alDecir(palabras.findLast((p) => ahora >= p.inicio && ahora < p.fin)?.id ?? -1);
    if (v.paused || v.seeking) return;
    const sigue = saltar(ahora, tramos);
    if (sigue === null) {
      v.pause();
      v.currentTime = tramos[0]?.[0] ?? 0;
    } else if (sigue !== ahora) {
      v.currentTime = sigue;
    }
  }, [alDecir, palabras, reproductor, tramos]);

  // Cuadro a cuadro: "timeupdate" llega tarde para palabras sueltas.
  useEffect(() => {
    if (!andando) return;
    let pedido = requestAnimationFrame(function seguir() {
      mirar();
      pedido = requestAnimationFrame(seguir);
    });
    return () => cancelAnimationFrame(pedido);
  }, [andando, mirar]);

  const alternar = () => {
    const v = reproductor.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  };

  const grupo = grupos.find((g) => t >= g.ini && t < g.fin);
  const enFinal = aFinal(t, tramos);
  return (
    <div className="mx-auto w-[min(16rem,28dvh)] shrink-0 md:w-[min(20rem,31dvh)]">
      <div className="relative">
        <button
          type="button"
          onClick={alternar}
          aria-label={andando ? 'Pausar' : 'Reproducir'}
          className="@container relative isolate block aspect-9/16 w-full cursor-pointer overflow-hidden rounded-2xl bg-escenario"
        >
          <video
            ref={reproductor}
            // Sin el tiempo, el iPhone no muestra ningún cuadro hasta que se le da play.
            src={`/api/videos/${id}/proxy#t=${(tramos[0]?.[0] ?? 0) + 0.01}`}
            playsInline
            preload="auto"
            onPlay={() => setAndando(true)}
            onPause={() => setAndando(false)}
            onSeeked={mirar}
            onTimeUpdate={mirar}
            className="absolute inset-0 -z-10 size-full object-cover"
          />
          {grupo && <Subtitulo grupo={grupo} t={t} edicion={edicion} />}
          {!andando && (
            <span className="absolute top-1/2 left-1/2 grid size-14 -translate-1/2 place-items-center rounded-full bg-trazo/75 text-white">
              <Play aria-hidden size={26} fill="currentColor" className="ml-1" />
            </span>
          )}
        </button>
        <StickersEncima
          stickers={stickers}
          tramos={tramos}
          t={enFinal}
          andando={andando}
          elegido={elegido}
          alElegir={(n) => {
            reproductor.current?.pause();
            alElegir(n);
          }}
          alCambiar={alCambiar}
        />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <button
          type="button"
          onClick={alternar}
          aria-hidden
          tabIndex={-1}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-full text-acento"
        >
          {andando ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
        </button>
        <input
          type="range"
          aria-label="Momento del video"
          aria-valuetext={reloj(enFinal)}
          min={0}
          max={duracionFinal}
          step={0.05}
          value={enFinal}
          onChange={(e) => {
            if (reproductor.current) reproductor.current.currentTime = aOriginal(Number(e.target.value), tramos);
          }}
          className="h-10 min-w-0 flex-1 cursor-pointer accent-acento"
        />
        <span className="text-tinta-suave tabular-nums">{reloj(enFinal)}</span>
      </div>
    </div>
  );
}
