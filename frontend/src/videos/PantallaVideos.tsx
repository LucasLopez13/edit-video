import { Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Pantalla, Vacio } from '../comun/Pantalla';
import { borrarVideo, ESTADOS, listarVideos, type Video } from './api';
import { MuestraSubtitulos } from './MuestraSubtitulos';
import { BOTON_LLENO, PanelSubida } from './PanelSubida';
import { useSubida, useTerminadas } from './subida';

type Carga = { fase: 'cargando' } | { fase: 'error' } | { fase: 'lista'; videos: Video[] };

const fecha = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long' });

export function PantallaVideos() {
  const [carga, setCarga] = useState<Carga>({ fase: 'cargando' });
  const subida = useSubida();
  const terminadas = useTerminadas();

  const cargar = useCallback((signal?: AbortSignal) => {
    // Con la lista ya en pantalla se actualiza sin parpadear.
    setCarga((c) => (c.fase === 'lista' ? c : { fase: 'cargando' }));
    listarVideos(signal)
      .then((videos) => setCarga({ fase: 'lista', videos }))
      .catch(() => {
        if (!signal?.aborted) setCarga({ fase: 'error' });
      });
  }, []);

  useEffect(() => {
    const control = new AbortController();
    cargar(control.signal);
    return () => control.abort();
  }, [cargar, terminadas]);

  // La que se está subiendo ya se ve en el panel.
  const enCurso = 'videoId' in subida ? subida.videoId : undefined;
  const videos = carga.fase === 'lista' ? carga.videos.filter((v) => v.id !== enCurso) : [];

  return (
    <Pantalla titulo="Mis videos">
      {carga.fase === 'cargando' && <p role="status" className="text-lg text-tinta-suave">Cargando tus videos…</p>}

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

      {carga.fase === 'lista' && videos.length === 0 && (
        <div className="flex flex-col gap-7 md:flex-row md:items-end md:gap-10 lg:gap-16">
          <MuestraSubtitulos />
          <div className="flex min-w-0 flex-1 flex-col gap-6">
            {(subida.fase === 'ninguna' || subida.fase === 'error') && (
              <Vacio titulo="Todavía no hay videos">Subí el primero y acá vas a ver cómo avanza.</Vacio>
            )}
            <PanelSubida />
          </div>
        </div>
      )}

      {carga.fase === 'lista' && videos.length > 0 && (
        <>
          <PanelSubida />
          <ul className="mt-8 divide-y divide-borde border-t border-borde lg:max-w-3xl">
            {videos.map((v) => (
              <Fila key={v.id} video={v} alBorrar={() => cargar()} />
            ))}
          </ul>
        </>
      )}
    </Pantalla>
  );
}

function Fila({ video: v, alBorrar }: { video: Video; alBorrar: () => void }) {
  const [fallo, setFallo] = useState(false);

  const borrar = async () => {
    if (!confirm(`¿Borrar "${v.titulo}"? No se puede deshacer.`)) return;
    try {
      await borrarVideo(v.id);
      alBorrar();
    } catch {
      setFallo(true);
    }
  };

  return (
    <li className="flex items-center gap-3 py-4">
      <div className="min-w-0 flex-1">
        <p className="font-titulo text-xl font-semibold wrap-anywhere">{v.titulo}</p>
        <p className={v.estado === 'ERROR' ? 'text-corrector' : 'text-tinta-suave'}>
          {v.estado === 'SUBIENDO'
            ? `Quedó en ${v.subido ?? 0}%. Para seguir, elegí el mismo video.`
            : `${ESTADOS[v.estado]}, ${fecha.format(new Date(v.creadoEn))}`}
        </p>
        {fallo && (
          <p role="alert" className="text-corrector">
            No se pudo borrar. Probá de nuevo.
          </p>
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
