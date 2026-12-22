import { useSyncExternalStore } from 'react';
import { avisar, avisarError } from '../comun/avisos';
import { enProceso, type Video } from './api';
import { bajar } from './descargar';

/** El último estado que se vio de cada video, para avisar cuando la computadora termina con uno. */
const vistos = new Map<string, Video['estado']>();
const oyentes = new Set<() => void>();
let trabajando = false;

/** @param callado cuando ella ya está mirando ese video y lo ve cambiar */
export function observar(videos: Video[], callado = false) {
  for (const v of videos) {
    const antes = vistos.get(v.id);
    vistos.set(v.id, v.estado);
    if (callado || !antes || antes === v.estado || !enProceso({ ...v, estado: antes })) continue;
    if (v.estado === 'LISTO_PARA_REVISAR') {
      avisar(`Ya podés editar "${v.titulo}"`, {
        dibujo: 'ojos',
        detalle: 'Elegí el ritmo, los subtítulos y los stickers.',
        acciones: [{ texto: 'Editar', a: `/videos/${v.id}` }],
      });
    } else if (v.estado === 'TERMINADO') {
      avisar(`"${v.titulo}" está listo`, {
        dibujo: 'fiesta',
        detalle: 'Ya lo podés descargar y publicar.',
        acciones: [{ texto: 'Ver', a: `/videos/${v.id}` }, { texto: 'Descargar', alTocar: () => bajar(v) }],
      });
    } else if (v.estado === 'ERROR') {
      avisarError(`No se pudo procesar "${v.titulo}"`, 'En Videos está el motivo.');
    }
  }
  const ahora = [...vistos.values()].some((estado) => enProceso({ estado } as Video));
  if (ahora === trabajando) return;
  trabajando = ahora;
  oyentes.forEach((avisarle) => avisarle());
}

/** Al borrar un video, para no esperarlo más. */
export const olvidar = (id: string) => void vistos.delete(id);

const suscribir = (o: () => void) => {
  oyentes.add(o);
  return () => void oyentes.delete(o);
};
export const useTrabajando = () => useSyncExternalStore(suscribir, () => trabajando);

export function reiniciar() {
  vistos.clear();
  trabajando = false;
}
