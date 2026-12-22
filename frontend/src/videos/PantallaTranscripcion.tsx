import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Pantalla } from '../comun/Pantalla';
import { type Palabra, verTranscripcion, verVideo, type Video } from './api';

/** Por debajo de esto conviene mirar si entendió bien. */
const CONFIANZA_BAJA = 0.7;

/** Un silencio así de largo empieza un párrafo, en segundos. */
const PAUSA = 0.7;

export const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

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

export function PantallaTranscripcion() {
  const { id = '' } = useParams();
  const [datos, setDatos] = useState<{ video: Video; palabras: Palabra[] } | 'error' | null>(null);
  const [activa, setActiva] = useState(-1);
  const reproductor = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const control = new AbortController();
    setDatos(null);
    Promise.all([verVideo(id, control.signal), verTranscripcion(id, control.signal)])
      .then(([video, palabras]) => setDatos({ video, palabras }))
      .catch(() => {
        if (!control.signal.aborted) setDatos('error');
      });
    return () => control.abort();
  }, [id]);

  const palabras = datos && datos !== 'error' ? datos.palabras : null;
  const parrafos = useMemo(() => enParrafos(palabras ?? []), [palabras]);

  const marcar = useCallback(() => {
    // El reproductor redondea: al saltar a una palabra puede quedar apenas antes.
    const t = (reproductor.current?.currentTime ?? 0) + 0.01;
    setActiva(palabras?.find((p) => t >= p.inicio && t < p.fin)?.id ?? -1);
  }, [palabras]);

  // Sigue la voz cuadro a cuadro: "timeupdate" llega tarde para palabras sueltas.
  useEffect(() => {
    let pedido = requestAnimationFrame(function mirar() {
      if (!reproductor.current?.paused) marcar();
      pedido = requestAnimationFrame(mirar);
    });
    return () => cancelAnimationFrame(pedido);
  }, [marcar]);

  const irA = (segundos: number) => {
    if (reproductor.current) reproductor.current.currentTime = segundos;
  };

  const volver = (
    <Link to="/videos" className="mb-4 inline-flex min-h-12 items-center text-lg text-acento underline underline-offset-4">
      Volver a mis videos
    </Link>
  );

  if (!datos || datos === 'error') {
    return (
      <>
        {volver}
        {datos === 'error' ? (
          <p role="alert" className="text-lg text-corrector">
            No se pudo abrir este video. Puede que todavía no esté listo o que se haya cortado la conexión.
          </p>
        ) : (
          <p role="status" className="text-lg text-tinta-suave">Abriendo el video…</p>
        )}
      </>
    );
  }

  return (
    <>
      {volver}
      <Pantalla titulo={datos.video.titulo}>
        <div className="flex flex-col gap-8 md:flex-row md:items-start md:gap-10">
          <video
            ref={reproductor}
            // Sin el tiempo, el iPhone no muestra ningún cuadro hasta que se le da play.
            src={`/api/videos/${id}/proxy#t=0.01`}
            onSeeked={marcar}
            controls
            playsInline
            preload="metadata"
            className="sticky top-2 z-1 mx-auto aspect-9/16 max-h-[45dvh] rounded-2xl bg-escenario md:top-12 md:max-h-[75dvh]"
          />
          <section aria-label="Lo que se dijo" className="min-w-0 flex-1">
            <p className="mb-5 max-w-[50ch] leading-relaxed text-tinta-suave">
              Tocá una palabra para ir a ese momento.
              {datos.palabras.some((p) => p.confianza < CONFIANZA_BAJA) &&
                ' Las subrayadas son las que quizás no se entendieron bien.'}
            </p>
            {parrafos.map((parrafo) => (
              <div key={parrafo[0]?.id} className="mb-4 flex gap-4">
                <span className="w-10 shrink-0 pt-1 text-tinta-suave tabular-nums">{reloj(parrafo[0]?.inicio ?? 0)}</span>
                <p className="max-w-[60ch] text-lg leading-loose">
                  {parrafo.map((p) => (
                    <span key={p.id}>
                      <button
                        type="button"
                        title={`${p.inicio.toFixed(2)} a ${p.fin.toFixed(2)} s`}
                        onClick={() => irA(p.inicio)}
                        className={`cursor-pointer rounded-sm ${p.id === activa ? 'resaltado' : ''} ${
                          p.confianza < CONFIANZA_BAJA ? 'underline decoration-corrector decoration-2 underline-offset-4' : ''
                        }`}
                      >
                        {p.texto}
                      </button>{' '}
                    </span>
                  ))}
                </p>
              </div>
            ))}
          </section>
        </div>
      </Pantalla>
    </>
  );
}
