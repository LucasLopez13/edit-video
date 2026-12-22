export const ESTADOS = {
  SUBIENDO: 'Subiendo',
  SUBIDO: 'En espera',
  PREPARANDO: 'Preparando',
  TRANSCRIBIENDO: 'Escuchando lo que decís',
  LISTO_PARA_REVISAR: 'Listo para revisar',
  RENDERIZANDO: 'Armando el video final',
  TERMINADO: 'Terminado',
  ERROR: 'No se pudo procesar',
} as const;

export interface Video {
  id: string;
  titulo: string;
  estado: keyof typeof ESTADOS;
  creadoEn: string;
  /** Porcentaje de la subida o del paso en curso. */
  progreso?: number | null;
  /** Qué pasó, si está en ERROR. */
  error?: string | null;
}

/** Tiempos en segundos respecto del video original. */
export interface Palabra {
  id: number;
  texto: string;
  inicio: number;
  fin: number;
  confianza: number;
}

/** La computadora está trabajando en él, o lo tiene en la fila. */
export const enProceso = (v: Video) =>
  ['SUBIDO', 'PREPARANDO', 'TRANSCRIBIENDO', 'RENDERIZANDO'].includes(v.estado);

export async function listarVideos(signal?: AbortSignal): Promise<Video[]> {
  return leer('/api/videos', signal);
}

export async function verVideo(id: string, signal?: AbortSignal): Promise<Video> {
  return leer(`/api/videos/${id}`, signal);
}

export async function verTranscripcion(id: string, signal?: AbortSignal): Promise<Palabra[]> {
  return leer(`/api/videos/${id}/transcripcion`, signal);
}

export async function reintentarVideo(id: string): Promise<void> {
  const r = await fetch(`/api/videos/${id}/reintentar`, { method: 'POST' });
  // 409: ya estaba en la fila.
  if (!r.ok && r.status !== 409) throw new Error(`POST reintentar respondió ${r.status}`);
}

async function leer<T>(url: string, signal?: AbortSignal): Promise<T> {
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`GET ${url} respondió ${r.status}`);
  return r.json();
}

export async function borrarVideo(id: string): Promise<void> {
  const r = await fetch(`/api/videos/${id}`, { method: 'DELETE' });
  // 404: ya no estaba, que es lo que se quería.
  if (!r.ok && r.status !== 404) throw new Error(`DELETE /api/videos respondió ${r.status}`);
}
