import { Download, Share2 } from 'lucide-react';
import { useState } from 'react';
import type { Video } from './api';
import { BOTON_BORDE, BOTON_LLENO } from '../comun/botones';

const nombre = (titulo: string) => `${titulo.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'video'}.mp4`;

/** Si el dispositivo tiene menú de compartir para videos. Solo existe con HTTPS. */
const sePuedeCompartir = () =>
  typeof navigator.canShare === 'function' &&
  navigator.canShare({ files: [new File([], 'video.mp4', { type: 'video/mp4' })] });

/**
 * En el celular abre el menú de compartir, para guardarlo en Fotos o mandarlo a Instagram.
 * Una descarga común en iPhone va a Archivos, donde es difícil de encontrar.
 */
export function Compartir({ video }: { video: Video }) {
  const url = `/api/videos/${video.id}/archivo`;
  const [archivo, setArchivo] = useState<File | null>(null);
  const [fase, setFase] = useState<'quieta' | 'bajando' | 'error'>('quieta');
  const menu = sePuedeCompartir();

  const compartir = async () => {
    let f = archivo;
    try {
      if (!f) {
        setFase('bajando');
        const r = await fetch(url);
        if (!r.ok) throw new Error(String(r.status));
        f = new File([await r.blob()], nombre(video.titulo), { type: 'video/mp4' });
        setArchivo(f);
      }
      setFase('quieta');
    } catch {
      setFase('error');
      return;
    }
    try {
      await navigator.share({ files: [f] });
    } catch (e) {
      // AbortError: cerró el menú. NotAllowedError: tardó en bajar y hay que tocar de nuevo.
      if (!(e instanceof DOMException && ['AbortError', 'NotAllowedError'].includes(e.name))) setFase('error');
    }
  };

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {menu && (
          <button type="button" onClick={() => void compartir()} disabled={fase === 'bajando'} className={`${BOTON_LLENO} disabled:opacity-60`}>
            <Share2 aria-hidden size={22} />
            {fase === 'bajando' ? 'Preparando…' : archivo ? 'Abrir el menú' : 'Guardar o compartir'}
          </button>
        )}
        <a href={url} download={nombre(video.titulo)} className={menu ? BOTON_BORDE : BOTON_LLENO}>
          <Download aria-hidden size={22} />
          Descargar
        </a>
      </div>
      <p role="status" className="mt-3 max-w-[45ch] leading-relaxed text-tinta-suave">
        {fase === 'error'
          ? 'No se pudo preparar. Revisá la conexión o usá Descargar.'
          : menu && (archivo ? 'Ya está listo para compartir.' : 'En el menú, elegí "Guardar video" para que quede en Fotos.')}
      </p>
    </div>
  );
}
