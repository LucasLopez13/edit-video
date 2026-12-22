export interface Materia {
  id: number;
  nombre: string;
  periodo: string | null;
  enfoque: string | null;
  materiales: number;
  /** Ideas que propuso la IA y ella todavía no miró. */
  porRevisar: number;
}

export type DatosMateria = Pick<Materia, 'nombre' | 'periodo' | 'enfoque'>;

export const TIPOS = { PROGRAMA: 'Programa', APUNTE: 'Apunte', BIBLIOGRAFIA: 'Bibliografía' } as const;
export type Tipo = keyof typeof TIPOS;

export interface Material {
  id: number;
  materiaId: number;
  titulo: string;
  tipo: Tipo;
  paginas: number | null;
  estado: 'PENDIENTE' | 'LEYENDO' | 'LISTO' | 'ERROR';
  error: string | null;
  /** Cuántos encontró la IA; están cuando termina de leerlo. */
  unidades: number | null;
  ideas: number | null;
  terminos: number | null;
}

export const ANGULOS = {
  MITO: 'Mito y realidad',
  EXAMEN: 'Concepto de examen',
  ERROR_COMUN: 'Error común',
  ESTUDIO: 'Consejo de estudio',
  EJEMPLO: 'Ejemplo cotidiano',
  OTRO: 'Idea',
} as const;

export interface Idea {
  id: number;
  materiaId: number | null;
  materia: string | null;
  titulo: string;
  angulo: keyof typeof ANGULOS;
  descripcion: string;
  unidad: string | null;
  estado: 'SUGERIDA' | 'GUARDADA' | 'GRABADA' | 'DESCARTADA';
  guion: string | null;
}

export interface Termino {
  id: number;
  termino: string;
  categoria: string | null;
}

export interface DetalleMateria {
  materia: Materia;
  materiales: Material[];
  /** Las que propuso la IA y ella todavía no revisó. */
  ideas: Idea[];
  terminos: Termino[];
}

export interface DetalleMaterial {
  material: Material;
  lectura: { resumen: string; unidades: { titulo: string; resumen: string; temas: string[] }[] } | null;
  secciones: { titulo: string; pagina: number | null }[];
}

/** El backend explicó el problema en palabras para ella. */
export class Explicado extends Error {}

async function pedir(url: string, opciones?: RequestInit): Promise<Response> {
  const r = await fetch(url, opciones);
  if (r.status === 422) throw new Explicado((await r.json()).mensaje);
  if (r.status === 413) throw new Explicado('El archivo pesa más de 50 MB. Subilo en partes.');
  if (!r.ok) throw new Error(`${opciones?.method ?? 'GET'} ${url} respondió ${r.status}`);
  return r;
}

const json = (method: string, cuerpo: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(cuerpo),
});

export const leer = async <T>(url: string, signal?: AbortSignal): Promise<T> => (await pedir(url, { signal })).json();

export const crearMateria = async (d: DatosMateria): Promise<Materia> =>
  (await pedir('/api/materias', json('POST', d))).json();
export const cambiarMateria = async (id: number, d: DatosMateria): Promise<Materia> =>
  (await pedir(`/api/materias/${id}`, json('PUT', d))).json();
export const borrarMateria = (id: number) => pedir(`/api/materias/${id}`, { method: 'DELETE' });

export const pegarTexto = (materia: number, titulo: string, tipo: Tipo, texto: string) =>
  pedir(`/api/materias/${materia}/materiales`, json('POST', { titulo, tipo, texto }));
export function subirPdf(materia: number, tipo: Tipo, archivo: File) {
  const body = new FormData();
  body.set('tipo', tipo);
  body.set('archivo', archivo);
  return pedir(`/api/materias/${materia}/materiales`, { method: 'POST', body });
}
export const reintentarMaterial = (id: number) => pedir(`/api/materiales/${id}/reintentar`, { method: 'POST' });
export const borrarMaterial = (id: number) => pedir(`/api/materiales/${id}`, { method: 'DELETE' });

export const crearIdea = async (titulo: string, descripcion: string): Promise<Idea> =>
  (await pedir('/api/ideas', json('POST', { titulo, descripcion }))).json();
export const cambiarIdea = async (
  id: number,
  cambio: Partial<Pick<Idea, 'titulo' | 'descripcion' | 'estado' | 'guion'>>,
): Promise<Idea> => (await pedir(`/api/ideas/${id}`, json('PATCH', cambio))).json();
export const borrarIdea = (id: number) => pedir(`/api/ideas/${id}`, { method: 'DELETE' });

export const resolverTermino = (id: number, aprobar: boolean) =>
  pedir(`/api/glosario/${id}/${aprobar ? 'aprobar' : 'rechazar'}`, { method: 'POST' });

export const enPalabras = (e: unknown, siNo: string) => (e instanceof Explicado ? e.message : siNo);
