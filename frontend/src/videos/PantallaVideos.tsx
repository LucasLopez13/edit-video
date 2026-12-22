import { Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { avisar, avisarError, confirmar } from '../comun/avisos';
import { Esqueleto, Hueso, Renglones } from '../comun/Esqueleto';
import { Pantalla, Vacio } from '../comun/Pantalla';
import { borrarVideo, enProceso, ESTADOS, listarVideos, reintentarVideo, type Video } from './api';
import { Metricas, MetricasHueso } from './Metricas';
import { MuestraSubtitulos } from './MuestraSubtitulos';
import { BOTON_BORDE, BOTON_LLENO } from '../comun/botones';
import { AvisoSistema } from './AvisoSistema';
import { PanelSubida } from './PanelSubida';
import { useSubida, useTerminadas } from './subida';
import { observar, olvidar } from './vigia';

type Carga = { fase: 'cargando' } | { fase: 'error' } | { fase: 'lista'; videos: Video[] };

/** Cada cuánto se mira el avance, en milisegundos. */
const ESPERA = 2500;

const fecha = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long' });

export function PantallaVideos() {
  const [carga, setCarga] = useState<Carga>({ fase: 'cargando' });
  const subida = useSubida();
  const terminadas = useTerminadas();

  const cargar = useCallback((signal?: AbortSignal) => {
    // Con la lista ya en pantalla se actualiza sin parpadear.
    setCarga((c) => (c.fase === 'lista' ? c : { fase: 'cargando' }));
    listarVideos(signal)
      .then((videos) => {
        observar(videos);
        setCarga({ fase: 'lista', videos });
      })
      .catch(() => {
        // Si la lista ya se ve, un corte pasajero no la borra: con una copia nueva se vuelve a intentar.
        if (!signal?.aborted) setCarga((c) => (c.fase === 'lista' ? { ...c } : { fase: 'error' }));
      });
  }, []);

  useEffect(() => {
    const control = new AbortController();
    cargar(control.signal);
    return () => control.abort();
  }, [cargar, terminadas]);

  useEffect(() => {
    if (carga.fase !== 'lista' || !carga.videos.some(enProceso)) return;
    const control = new AbortController();
    const reloj = setTimeout(() => cargar(control.signal), ESPERA);
    return () => {
      clearTimeout(reloj);
      control.abort();
    };
  }, [carga, cargar]);

  // La que se está subiendo ya se ve en el panel.
  const enCurso = 'videoId' in subida ? subida.videoId : undefined;
  const videos = carga.fase === 'lista' ? carga.videos.filter((v) => v.id !== enCurso) : [];

  const vacia = videos.length === 0;

  return (
    <Pantalla titulo="Mis videos">
      {carga.fase === 'cargando' && (
        <div className="flex flex-col">
          <MetricasHueso />
          <Esqueleto que="Cargando tus videos…" className="flex flex-col gap-7 md:flex-row md:gap-10 lg:gap-14">
            <Hueso className="aspect-16/10 w-full shrink-0 rounded-[2rem]! md:aspect-9/11 md:w-60 lg:w-80" />
            <div className="flex-1">
              <Hueso className="mb-9 h-12 w-48 rounded-full!" />
              <Renglones />
            </div>
          </Esqueleto>
        </div>
      )}

      {carga.fase === 'error' && (
        <div role="alert" className="max-w-[34ch]">
          <h2 className="mb-2 font-titulo text-2xl font-semibold text-corrector">No se pudo conectar</h2>
          <p className="mb-5 text-lg leading-relaxed">
            Fijate que la computadora esté prendida y que Tailscale esté activo en el celular.
          </p>
          <button type="button" onClick={() => cargar()} className={BOTON_LLENO}>
            Reintentar
          </button>
        </div>
      )}

      {/* Al borrar uno se vuelve a mirar cuánto espacio hay. */}
      {carga.fase === 'lista' && <AvisoSistema key={carga.videos.length} />}

      <div className="flex flex-col">
        {/* Se vuelven a pedir al terminar o borrar uno. En el celular van después de la lista. */}
        {!vacia && <Metricas key={`${videos.length}-${videos.filter((v) => v.estado === 'TERMINADO').length}`} />}

        {carga.fase === 'lista' && (
          <div className={`flex flex-col gap-7 md:flex-row md:gap-10 ${vacia ? 'md:items-end lg:gap-16' : 'md:items-start lg:gap-14'}`}>
            <MuestraSubtitulos compacta={!vacia} />
            <div className="flex min-w-0 flex-1 flex-col gap-6">
              {vacia && (subida.fase === 'ninguna' || subida.fase === 'error') && (
                <Vacio titulo="Todavía no hay videos">Subí el primero y acá vas a ver cómo avanza.</Vacio>
              )}
              <PanelSubida />
              {!vacia && (
                <ul className="divide-y divide-borde border-t border-borde lg:max-w-3xl">
                  {videos.map((v) => (
                    <Fila key={v.id} video={v} alCambiar={() => cargar()} />
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {carga.fase === 'lista' && (
        <p className="mt-8 text-lg">
          <Link to="/videos/glosario" className="inline-flex min-h-12 items-center text-acento underline underline-offset-4">
            Glosario de palabras difíciles
          </Link>
        </p>
      )}
    </Pantalla>
  );
}

function Fila({ video: v, alCambiar }: { video: Video; alCambiar: () => void }) {
  const borrar = async () => {
    const si = await confirmar({
      titulo: `¿Borrar "${v.titulo}"?`,
      detalle: v.estado === 'TERMINADO' ? 'Fijate que ya lo hayas descargado. No se puede deshacer.' : 'No se puede deshacer.',
      accion: 'Borrar video',
    });
    if (!si) return;
    try {
      await borrarVideo(v.id);
      olvidar(v.id);
      avisar(`Borraste "${v.titulo}"`);
      alCambiar();
    } catch {
      avisarError('No se pudo borrar', 'Revisá la conexión y probá de nuevo.');
    }
  };

  const reintentar = async () => {
    try {
      await reintentarVideo(v.id);
      alCambiar();
    } catch {
      avisarError('No se pudo reintentar', 'Revisá la conexión y probá de nuevo.');
    }
  };

  return (
    <li className="flex items-center gap-3 py-4">
      <div className="min-w-0 flex-1">
        <p className="font-titulo text-xl font-semibold wrap-anywhere">
          {['LISTO_PARA_REVISAR', 'RENDERIZANDO', 'TERMINADO'].includes(v.estado) ? (
            <Link to={`/videos/${v.id}`} className="text-acento underline underline-offset-4">
              {v.titulo}
            </Link>
          ) : (
            v.titulo
          )}
        </p>
        <p className={v.estado === 'ERROR' ? 'text-corrector' : 'text-tinta-suave'}>
          {v.estado === 'SUBIENDO'
            ? `Quedó en ${v.progreso ?? 0}%. Para seguir, elegí el mismo video.`
            : v.estado === 'ERROR' && v.error
              ? v.error
              : `${ESTADOS[v.estado]}, ${fecha.format(new Date(v.creadoEn))}`}
        </p>
        {(v.estado === 'PREPARANDO' || v.estado === 'RENDERIZANDO') && v.progreso != null && (
          <div
            role="progressbar"
            aria-label={`${ESTADOS[v.estado]}: ${v.titulo}`}
            aria-valuenow={v.progreso}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-2 h-2 max-w-md overflow-hidden rounded-full bg-borde/40"
          >
            <div className="h-full rounded-full bg-acento" style={{ width: `${v.progreso}%` }} />
          </div>
        )}
        {v.estado === 'ERROR' && (
          <button type="button" onClick={() => void reintentar()} className={`${BOTON_BORDE} mt-3`}>
            Reintentar
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label={`Borrar ${v.titulo}`}
        title="Borrar"
        onClick={borrar}
        className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-tinta-suave hover:bg-hoja hover:text-corrector active:bg-hoja"
      >
        <Trash2 aria-hidden size={22} />
      </button>
    </li>
  );
}
