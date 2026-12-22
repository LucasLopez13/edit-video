import { useSyncExternalStore } from 'react';
import { DetailedError, Upload } from 'tus-js-client';
import { borrarVideo } from './api';

/**
 * La subida en curso vive fuera de React: sigue aunque se cambie de pantalla.
 * Es una sola a la vez.
 */
export type Subida =
  | { fase: 'ninguna' }
  | { fase: 'revisando'; nombre: string }
  /** Falta que le ponga un nombre, o que siga sin ponerle. */
  | { fase: 'nombrar'; nombre: string }
  | { fase: 'subiendo' | 'pausada' | 'sin-conexion'; nombre: string; enviado: number; total: number; videoId?: string }
  | { fase: 'error'; nombre: string; mensaje: string };

export const PESO_MAXIMO = 2 * 1024 ** 3;
export const MINUTOS_MAXIMOS = 10;
const PARTE = 8 * 1024 ** 2;
/** Sin conexión se prueba cada tanto, además de cuando el navegador avisa que volvió. */
const ESPERA_SIN_CONEXION = 5000;

let subida: Subida = { fase: 'ninguna' };
let tus: Upload | null = null;
/** Lo que se le manda al servidor de la subida en curso. */
let datos: Record<string, string> = {};
let terminadas = 0;
let reintento: ReturnType<typeof setTimeout> | undefined;
const oyentes = new Set<() => void>();

function cambiar(nueva: Subida) {
  subida = nueva;
  mantenerPantalla();
  oyentes.forEach((avisar) => avisar());
}

const suscribir = (avisar: () => void) => {
  oyentes.add(avisar);
  return () => void oyentes.delete(avisar);
};
export const useSubida = () => useSyncExternalStore(suscribir, () => subida);
/** Cambia cada vez que un video termina de subir: sirve para volver a pedir la lista. */
export const useTerminadas = () => useSyncExternalStore(suscribir, () => terminadas);

/** Devuelve el motivo del rechazo, o null si se puede subir. */
export async function revisar(archivo: File): Promise<string | null> {
  if (!archivo.type.startsWith('video/') && !/\.(mov|mp4|m4v|webm|3gp|mkv)$/i.test(archivo.name)) {
    return 'Ese archivo no es un video.';
  }
  if (archivo.size === 0) return 'Ese archivo está vacío.';
  if (archivo.size > PESO_MAXIMO) {
    return `Ese video pesa ${peso(archivo.size)} y el máximo es 2 GB. Probá grabar en 1080p en lugar de 4K.`;
  }
  const segundos = await duracion(archivo);
  if (segundos !== null && segundos > MINUTOS_MAXIMOS * 60 + 1) {
    return `Ese video dura ${Math.ceil(segundos / 60)} minutos y el máximo es ${MINUTOS_MAXIMOS}.`;
  }
  return null;
}

/** null si el navegador no puede leer el formato: en ese caso decide el servidor. */
function duracion(archivo: File): Promise<number | null> {
  return new Promise((resolver) => {
    const video = document.createElement('video');
    const url = URL.createObjectURL(archivo);
    const listo = (segundos: number | null) => {
      clearTimeout(limite);
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      resolver(segundos);
    };
    const limite = setTimeout(() => listo(null), 8000);
    video.preload = 'metadata';
    video.onloadedmetadata = () => listo(Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => listo(null);
    video.src = url;
  });
}

export async function subir(archivo: File) {
  if (subida.fase !== 'ninguna' && subida.fase !== 'error') return;
  const nombre = archivo.name.replace(/\.[^.]+$/, '') || 'Video';
  cambiar({ fase: 'revisando', nombre });
  const problema = await revisar(archivo);
  if (problema) return cambiar({ fase: 'error', nombre, mensaje: problema });

  const total = archivo.size;
  datos = { filename: archivo.name, filetype: archivo.type };
  const nueva = new Upload(archivo, {
    endpoint: '/api/uploads',
    chunkSize: PARTE,
    metadata: datos,
    // Sin la fecha: el iPhone la cambia cada vez que se elige el mismo video.
    fingerprint: async () => `malu-${archivo.name}-${total}`,
    removeFingerprintOnSuccess: true,
    retryDelays: [0, 1500, 4000],
    onShouldRetry: (e) => esDeConexion(e),
    onUploadUrlAvailable: () => {
      if (tus === nueva && 'enviado' in subida) cambiar({ ...subida, videoId: nueva.url?.split('/').pop() });
    },
    onProgress: (enviado) => {
      // Un progreso atrasado no tiene que sacarla de la pausa.
      if (tus !== nueva || !('enviado' in subida) || subida.fase === 'pausada') return;
      cambiar({ ...subida, fase: 'subiendo', enviado });
    },
    onSuccess: () => {
      if (tus !== nueva) return;
      tus = null;
      terminadas++;
      cambiar({ fase: 'ninguna' });
    },
    onError: (e) => {
      if (tus !== nueva || !('enviado' in subida)) return;
      if (esDeConexion(e)) {
        if (subida.fase === 'pausada') return;
        cambiar({ ...subida, fase: 'sin-conexion' });
        clearTimeout(reintento);
        reintento = setTimeout(retomar, ESPERA_SIN_CONEXION);
      } else {
        tus = null;
        const respuesta = e instanceof DetailedError ? e.originalResponse?.getBody() : '';
        cambiar({ fase: 'error', nombre, mensaje: respuesta || 'No se pudo subir el video. Probá de nuevo.' });
      }
    },
  });
  tus = nueva;

  // Si quedó a medias (se cerró la página o se apagó el celular), sigue desde ahí. El nombre ya lo tiene.
  const previas = await nueva.findPreviousUploads();
  if (tus !== nueva) return;
  if (!previas[0]) return cambiar({ fase: 'nombrar', nombre });
  nueva.resumeFromPreviousUpload(previas[0]);
  cambiar({ fase: 'subiendo', nombre, enviado: 0, total });
  nueva.start();
}

/** Vacío: queda con el nombre del archivo. */
export function nombrar(titulo: string) {
  if (subida.fase !== 'nombrar' || !tus) return;
  datos.titulo = titulo.trim();
  cambiar({ fase: 'subiendo', nombre: datos.titulo || subida.nombre, enviado: 0, total: (tus.file as File).size });
  tus.start();
}

export function descartar() {
  if (subida.fase !== 'nombrar') return;
  tus = null;
  cambiar({ fase: 'ninguna' });
}

// TypeScript no sabe que cambia durante un await.
const faseActual = (): Subida['fase'] => subida.fase;

function esDeConexion(e: Error) {
  const estado = e instanceof DetailedError ? (e.originalResponse?.getStatus() ?? 0) : 0;
  // 409 y 423: el servidor todavía estaba cerrando la conexión anterior. 507: no hay espacio.
  return estado === 0 || estado === 409 || estado === 423 || (estado >= 500 && estado !== 507);
}

function retomar() {
  clearTimeout(reintento);
  if (subida.fase !== 'sin-conexion' || !tus) return;
  cambiar({ ...subida, fase: 'subiendo' });
  tus.start();
}

export function pausar() {
  if (subida.fase !== 'subiendo' && subida.fase !== 'sin-conexion') return;
  clearTimeout(reintento);
  void tus?.abort();
  cambiar({ ...subida, fase: 'pausada' });
}

export function seguir() {
  if (subida.fase !== 'pausada') return;
  cambiar({ ...subida, fase: 'subiendo' });
  tus?.start();
}

/** Desde la pausa: descarta también lo que ya había llegado al servidor. */
export async function cancelar() {
  if (subida.fase !== 'pausada') return;
  const { videoId } = subida;
  tus = null;
  // Si no se puede borrar ahora, queda en la lista y a las 48 h se limpia sola.
  if (videoId) await borrarVideo(videoId).catch(() => {});
  terminadas++;
  cambiar({ fase: 'ninguna' });
}

export function cerrarError() {
  if (subida.fase === 'error') cambiar({ fase: 'ninguna' });
}

export const peso = (bytes: number) =>
  bytes >= 1024 ** 3
    ? `${(bytes / 1024 ** 3).toLocaleString('es-AR', { maximumFractionDigits: 1 })} GB`
    : `${Math.round(bytes / 1024 ** 2)} MB`;

// Pantalla encendida mientras sube. El navegador la suelta al salir de la app: se vuelve a pedir al volver.
let bloqueo: WakeLockSentinel | null = null;
let pidiendo = false;
async function mantenerPantalla() {
  const hace = subida.fase === 'subiendo' || subida.fase === 'sin-conexion';
  if (!hace) {
    void bloqueo?.release();
    bloqueo = null;
    return;
  }
  if (pidiendo || (bloqueo && !bloqueo.released) || document.visibilityState !== 'visible') return;
  pidiendo = true;
  try {
    bloqueo = (await navigator.wakeLock?.request('screen')) ?? null;
  } catch {
    bloqueo = null; // Batería baja o sin permiso: la subida sigue igual.
  } finally {
    pidiendo = false;
  }
  const fase = faseActual();
  if (fase !== 'subiendo' && fase !== 'sin-conexion') {
    void bloqueo?.release();
    bloqueo = null;
  }
}

window.addEventListener('online', retomar);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  retomar();
  void mantenerPantalla();
});
window.addEventListener('beforeunload', (e) => {
  if (subida.fase === 'subiendo' || subida.fase === 'sin-conexion') e.preventDefault();
});
