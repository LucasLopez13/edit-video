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
  /** Porcentaje recibido; solo mientras está SUBIENDO. */
  subido?: number | null;
}

export async function listarVideos(signal?: AbortSignal): Promise<Video[]> {
  const r = await fetch('/api/videos', { signal });
  if (!r.ok) throw new Error(`GET /api/videos respondió ${r.status}`);
  return r.json();
}

export async function borrarVideo(id: string): Promise<void> {
  const r = await fetch(`/api/videos/${id}`, { method: 'DELETE' });
  // 404: ya no estaba, que es lo que se quería.
  if (!r.ok && r.status !== 404) throw new Error(`DELETE /api/videos respondió ${r.status}`);
}
