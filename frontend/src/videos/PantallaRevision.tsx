import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ESTADOS, verVideo, type Video } from './api';
import { Compartir } from './Compartir';
import { Editor } from './Editor';
import { NombreVideo } from './NombreVideo';
import { BOTON_BORDE, BOTON_TEXTO } from '../comun/botones';
import { DeVideo, Hueso } from '../comun/Esqueleto';
import { Volver } from '../cursada/Estado';
import { observar } from './vigia';

const ESPERA = 2500;

const fecha = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long' });

export function PantallaRevision() {
  const { id = '' } = useParams();
  const [video, setVideo] = useState<Video | null>(null);
  const [fallo, setFallo] = useState(false);
  const [editando, setEditando] = useState(false);

  const cargar = useCallback(
    (signal?: AbortSignal) =>
      verVideo(id, signal)
        .then((v) => {
          observar([v], true);
          setVideo(v);
          setFallo(false);
        })
        .catch(() => {
          if (signal?.aborted) return;
          setFallo(true);
          setVideo((v) => v && { ...v }); // Con uno nuevo se vuelve a intentar solo.
        }),
    [id],
  );

  useEffect(() => {
    const control = new AbortController();
    void cargar(control.signal);
    return () => control.abort();
  }, [cargar]);

  useEffect(() => {
    if (video?.estado !== 'RENDERIZANDO') return;
    const control = new AbortController();
    const espera = setTimeout(() => void cargar(control.signal), ESPERA);
    return () => {
      clearTimeout(espera);
      control.abort();
    };
  }, [video, cargar]);

  const volver = <Volver a="/videos">Volver a mis videos</Volver>;

  if (!video) {
    return (
      <>
        {volver}
        {fallo ? (
          <p role="alert" className="text-lg text-corrector">
            No se pudo abrir este video. Revisá la conexión y volvé a entrar.
          </p>
        ) : (
          <>
            <Hueso className="esqueleto mb-6 h-12 w-72 max-w-full lg:mb-8" />
            <DeVideo />
          </>
        )}
      </>
    );
  }

  const terminado = video.estado === 'TERMINADO';
  return (
    <>
      {volver}
      <NombreVideo video={video} alCambiar={(titulo) => setVideo((v) => v && { ...v, titulo })} />
        {video.estado === 'RENDERIZANDO' ? (
          <Armando video={video} />
        ) : terminado && !editando ? (
          <div className="flex flex-col gap-7 md:flex-row md:items-start md:gap-10">
            <video
              src={`/api/videos/${id}/archivo#t=0.01`}
              controls
              playsInline
              preload="metadata"
              className="mx-auto aspect-9/16 max-h-[55dvh] rounded-2xl bg-escenario md:mx-0 md:max-h-[70dvh]"
            />
            <div>
              <h2 className="mb-4 font-titulo text-2xl font-semibold lg:text-4xl">Tu video está listo</h2>
              <Compartir video={video} />
              {video.editableHasta ? (
                <>
                  <button type="button" onClick={() => setEditando(true)} className={`${BOTON_BORDE} mt-5`}>
                    Cambiar algo
                  </button>
                  <p className="mt-3 max-w-[36ch] text-tinta-suave">
                    Podés cambiarlo hasta el {fecha.format(new Date(video.editableHasta))}. Después se borra la grabación
                    original y queda este video.
                  </p>
                </>
              ) : (
                <p className="mt-5 max-w-[36ch] text-tinta-suave">
                  La grabación original ya se borró para liberar espacio, así que este video no se puede cambiar.
                </p>
              )}
              <p className="mt-3 text-lg">
                <Link
                  to="/chat"
                  state={{ pedido: `Proponeme títulos, descripción, hashtags y una segunda parte para mi video "${video.titulo}"` }}
                  className={BOTON_TEXTO}
                >
                  Pedir título, descripción y hashtags
                </Link>
              </p>
            </div>
          </div>
        ) : terminado || video.estado === 'LISTO_PARA_REVISAR' ? (
          <Editor
            video={video}
            alArmar={() => {
              setEditando(false);
              const armando: Video = { ...video, estado: 'RENDERIZANDO', progreso: null, error: null };
              observar([armando], true);
              setVideo(armando);
            }}
          />
        ) : (
          <p className="text-lg text-tinta-suave">{ESTADOS[video.estado]}. Cuando termine, vas a poder revisarlo acá.</p>
        )}
    </>
  );
}

function Armando({ video }: { video: Video }) {
  const porcentaje = video.progreso ?? 0;
  return (
    <section aria-label="Armando el video" className="max-w-md">
      <div className="flex items-end justify-between gap-4">
        <h2 className="font-titulo text-2xl leading-tight font-semibold">Armando el video final</h2>
        <p className="font-titulo text-5xl leading-none font-extrabold text-acento tabular-nums">{porcentaje}%</p>
      </div>
      <div
        role="progressbar"
        aria-label="Armando el video"
        aria-valuenow={porcentaje}
        aria-valuemin={0}
        aria-valuemax={100}
        className="my-4 h-4 overflow-hidden rounded-full bg-borde/40"
      >
        <div className="h-full rounded-full bg-acento" style={{ width: `${porcentaje}%` }} />
      </div>
      <p className="leading-relaxed text-tinta-suave">Podés cerrar la app: se arma en la computadora y te espera acá.</p>
    </section>
  );
}
