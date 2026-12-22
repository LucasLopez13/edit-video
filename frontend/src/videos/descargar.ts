import { avisar } from '../comun/avisos';
import type { Video } from './api';

export const urlDe = (v: Video) => `/api/videos/${v.id}/archivo`;
export const archivoDe = (v: Video) => `${v.titulo.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'video'}.mp4`;

const esIphone = () => /iPhone|iPad/.test(navigator.userAgent);

/** La descarga la hace el navegador: se sabe que empezó, no cuándo termina. */
export function avisarDescarga(v: Video) {
  avisar(`Descargando "${v.titulo}"`, {
    dibujo: 'abajo',
    detalle: esIphone()
      ? 'Va a quedar en la app Archivos. Para tenerlo en Fotos, usá "Guardar o compartir".'
      : 'Va a quedar en la carpeta Descargas.',
  });
}

export function bajar(v: Video) {
  const enlace = document.createElement('a');
  enlace.href = urlDe(v);
  enlace.download = archivoDe(v);
  enlace.click();
  avisarDescarga(v);
}
