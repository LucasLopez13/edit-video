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
  /** En segundos; está desde que se prepara. */
  duracion?: number | null;
  /** Por qué falló el último paso, si falló. */
  error?: string | null;
  /** De un video terminado, cuándo se borra el original. Sin original no se puede cambiar. */
  editableHasta?: string | null;
}

/** Tiempos en segundos respecto del video original. */
export interface Palabra {
  id: number;
  texto: string;
  inicio: number;
  fin: number;
  confianza: number;
}

/** Tiene que coincidir con Sticker.java. */
export interface Sticker {
  nombre: string;
  /** Cuándo aparece, en segundos del original: si cambia el ritmo, sigue en la misma palabra. */
  ini: number;
  /** Cuánto se ve, en segundos del video final. */
  dura: number;
  /** Centro y ancho, como fracción del video. */
  x: number;
  y: number;
  tamano: number;
}

/** Los tiempos van en segundos. */
export interface Metricas {
  terminados: number;
  duracion: number;
  silencio: number;
  porGrabar: number;
  proxima: { titulo: string; materia: string | null } | null;
  apuntes: number;
  materias: number;
}

export interface Edicion {
  ritmo: 'SUAVE' | 'NORMAL' | 'AGIL';
  estilo: 'COLOR' | 'MARCADOR' | 'CAJA';
  color: string;
  stickers: Sticker[];
}

/** Inicio y fin de una parte que queda en el video. */
export type Tramo = [number, number];

/** Las palabras que se ven juntas. */
export interface Grupo {
  ini: number;
  fin: number;
  escala: number;
  partes: { ini: number; texto: string }[];
}

/** Los cortes y los grupos los calcula el backend, para que la vista previa y el video final sean iguales. */
export interface Revision {
  palabras: Palabra[];
  edicion: Edicion;
  tramos: Tramo[];
  grupos: Grupo[];
  duracionFinal: number;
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

export async function renombrarVideo(id: string, titulo: string): Promise<Video> {
  return (await enviar('PATCH', `/api/videos/${id}`, { titulo })).json();
}

export async function verMetricas(signal?: AbortSignal): Promise<Metricas> {
  return leer('/api/metricas', signal);
}

export async function verRevision(id: string, signal?: AbortSignal): Promise<Revision> {
  return leer(`/api/videos/${id}/revision`, signal);
}

export async function guardarEdicion(id: string, edicion: Edicion): Promise<Revision> {
  return (await enviar('PUT', `/api/videos/${id}/edicion`, edicion)).json();
}

export async function corregirPalabra(id: string, palabra: number, texto: string): Promise<Revision> {
  return (await enviar('PUT', `/api/videos/${id}/transcripcion/${palabra}`, { texto })).json();
}

export async function armarVideo(id: string): Promise<void> {
  await enviar('POST', `/api/videos/${id}/render`);
}

export async function agregarAlGlosario(termino: string): Promise<void> {
  // 409: ya estaba.
  await enviar('POST', '/api/glosario', { termino }, 409);
}

export async function reintentarVideo(id: string): Promise<void> {
  const r = await fetch(`/api/videos/${id}/reintentar`, { method: 'POST' });
  // 409: ya estaba en la fila.
  if (!r.ok && r.status !== 409) throw new Error(`POST reintentar respondió ${r.status}`);
}

async function enviar(method: string, url: string, cuerpo?: unknown, tambienVale?: number): Promise<Response> {
  const r = await fetch(url, {
    method,
    headers: cuerpo ? { 'Content-Type': 'application/json' } : undefined,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  if (!r.ok && r.status !== tambienVale) throw new Error(`${method} ${url} respondió ${r.status}`);
  return r;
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
