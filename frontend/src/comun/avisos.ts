import { useSyncExternalStore } from 'react';

export type Accion = { texto: string } & ({ a: string } | { alTocar: () => void });

export interface Aviso {
  id: number;
  tono: 'bien' | 'error';
  titulo: string;
  detalle?: string;
  /** Nombre de uno de los stickers, como dibujo. */
  dibujo?: string;
  acciones: Accion[];
}

export interface Pregunta {
  titulo: string;
  detalle: string;
  /** Lo que dice el botón que confirma. */
  accion: string;
  dibujo?: string;
}

type Abierta = Pregunta & { responder: (si: boolean) => void };

const A_LA_VEZ = 3;

let estado: { avisos: Aviso[]; pregunta: Abierta | null } = { avisos: [], pregunta: null };
let ultimo = 0;
const oyentes = new Set<() => void>();

function cambiar(nuevo: Partial<typeof estado>) {
  estado = { ...estado, ...nuevo };
  oyentes.forEach((avisar) => avisar());
}

const suscribir = (avisar: () => void) => {
  oyentes.add(avisar);
  return () => void oyentes.delete(avisar);
};
export const useAvisos = () => useSyncExternalStore(suscribir, () => estado);

/** Muestra un aviso que se va solo. Si el mismo ya está, lo reemplaza. */
export function avisar(titulo: string, extra: Partial<Omit<Aviso, 'id' | 'titulo'>> = {}) {
  const aviso: Aviso = { id: ++ultimo, tono: 'bien', acciones: [], ...extra, titulo };
  cambiar({ avisos: [...estado.avisos.filter((a) => a.titulo !== titulo), aviso].slice(-A_LA_VEZ) });
}

export const avisarError = (titulo: string, detalle?: string) => avisar(titulo, { tono: 'error', detalle });

export const cerrarAviso = (id: number) => cambiar({ avisos: estado.avisos.filter((a) => a.id !== id) });

/** Reemplaza al confirm() del navegador. */
export function confirmar(pregunta: Pregunta): Promise<boolean> {
  estado.pregunta?.responder(false);
  return new Promise((resolver) => {
    const responder = (si: boolean) => {
      cambiar({ pregunta: null });
      resolver(si);
    };
    cambiar({ pregunta: { ...pregunta, responder } });
  });
}

export function limpiarAvisos() {
  estado.pregunta?.responder(false);
  cambiar({ avisos: [] });
}
