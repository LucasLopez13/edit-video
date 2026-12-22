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
}

export async function listarVideos(signal?: AbortSignal): Promise<Video[]> {
  const r = await fetch('/api/videos', { signal });
  if (!r.ok) throw new Error(`GET /api/videos respondió ${r.status}`);
  return r.json();
}
