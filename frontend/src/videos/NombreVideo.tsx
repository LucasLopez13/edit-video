import { Pencil } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { BOTON_BORDE, BOTON_LLENO, CAMPO } from '../comun/botones';
import { avisar } from '../comun/avisos';
import { renombrarVideo, type Video } from './api';

export const NOMBRE_MAXIMO = 120;

/** El título de la pantalla de un video, que se puede cambiar. */
export function NombreVideo({ video, alCambiar }: { video: Video; alCambiar: (titulo: string) => void }) {
  const [texto, setTexto] = useState<string | null>(null);
  const [fallo, setFallo] = useState(false);

  if (texto === null) {
    return (
      <div className="mb-6 flex items-start gap-2 pr-10 lg:mb-8">
        <h1 className="min-w-0 font-titulo text-4xl font-bold tracking-tight wrap-anywhere lg:text-5xl">{video.titulo}</h1>
        <button
          type="button"
          aria-label="Cambiar el nombre"
          title="Cambiar el nombre"
          onClick={() => {
            setFallo(false);
            setTexto(video.titulo);
          }}
          className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-acento hover:bg-hoja active:bg-hoja"
        >
          <Pencil aria-hidden size={22} />
        </button>
      </div>
    );
  }

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    const titulo = texto.trim();
    if (!titulo) return;
    try {
      alCambiar((await renombrarVideo(video.id, titulo)).titulo);
      setTexto(null);
      avisar('Nombre guardado');
    } catch {
      setFallo(true);
    }
  };

  return (
    <form onSubmit={(e) => void guardar(e)} className="mb-6 max-w-xl lg:mb-8">
      <label className="block">
        <span className="mb-2 block font-titulo text-xl font-semibold">Nombre del video</span>
        <input
          autoFocus
          value={texto}
          maxLength={NOMBRE_MAXIMO}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setTexto(null)}
          className={CAMPO}
        />
      </label>
      {fallo && (
        <p role="alert" className="mt-2 text-corrector">
          No se guardó el nombre. Revisá la conexión y probá de nuevo.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="submit" disabled={!texto.trim()} className={`${BOTON_LLENO} disabled:opacity-60`}>
          Guardar nombre
        </button>
        <button type="button" onClick={() => setTexto(null)} className={BOTON_BORDE}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
