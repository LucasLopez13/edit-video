import { useCallback, useEffect, useState } from 'react';
import { Pantalla, Vacio } from '../comun/Pantalla';
import { ESTADOS, listarVideos, type Video } from './api';
import { MuestraSubtitulos } from './MuestraSubtitulos';

type Carga = { fase: 'cargando' } | { fase: 'error' } | { fase: 'lista'; videos: Video[] };

const fecha = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long' });

export function PantallaVideos() {
  const [carga, setCarga] = useState<Carga>({ fase: 'cargando' });

  const cargar = useCallback((signal?: AbortSignal) => {
    setCarga({ fase: 'cargando' });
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
  }, [cargar]);

  return (
    <Pantalla titulo="Mis videos">
      {carga.fase === 'cargando' && <p role="status" className="text-lg text-tinta-suave">Cargando tus videos…</p>}

      {carga.fase === 'error' && (
        <div role="alert" className="max-w-[34ch]">
          <h2 className="mb-2 font-titulo text-2xl font-semibold text-corrector">No se pudo conectar</h2>
          <p className="mb-5 text-lg leading-relaxed">
            Fijate que la computadora esté prendida y que Tailscale esté activo en el celular.
          </p>
          <button
            type="button"
            onClick={() => cargar()}
            className="min-h-12 rounded-full bg-acento px-6 font-titulo text-lg font-semibold text-sobre-acento active:bg-tinta"
          >
            Reintentar
          </button>
        </div>
      )}

      {carga.fase === 'lista' && carga.videos.length === 0 && (
        <div className="flex flex-col gap-7 md:flex-row md:items-end md:gap-10 lg:gap-16">
          <MuestraSubtitulos />
          <Vacio titulo="Todavía no hay videos">
            Cuando subas uno, acá vas a ver cómo avanza hasta quedar listo para publicar.
          </Vacio>
        </div>
      )}

      {carga.fase === 'lista' && carga.videos.length > 0 && (
        <ul className="divide-y divide-borde lg:max-w-3xl">
          {carga.videos.map((v) => (
            <li key={v.id} className="py-4">
              <p className="font-titulo text-xl font-semibold">{v.titulo}</p>
              <p className={v.estado === 'ERROR' ? 'text-corrector' : 'text-tinta-suave'}>
                {ESTADOS[v.estado]}, {fecha.format(new Date(v.creadoEn))}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Pantalla>
  );
}
