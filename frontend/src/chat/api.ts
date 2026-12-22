export interface Conversacion {
  id: number;
  titulo: string;
  ultimoMensaje: string;
}

export interface Fuente {
  seccionId: number;
  materialId: number;
  materia: string;
  material: string;
  seccion: string;
  pagina: number | null;
}

export interface Mensaje {
  id: number;
  rol: 'ELLA' | 'IA';
  contenido: string;
  fuentes: Fuente[];
  estado: 'ESCRIBIENDO' | 'LISTO' | 'ERROR';
  error: string | null;
}

export interface DetalleConversacion {
  id: number;
  titulo: string;
  mensajes: Mensaje[];
}

export interface Oyente {
  inicio: (conversacion: number) => void;
  paso: (texto: string) => void;
  texto: (pedazo: string) => void;
  /** Se cortó y empieza de nuevo: vale solo este texto. */
  corregir: (texto: string) => void;
  fin: (mensaje: Mensaje) => void;
}

/** El backend no aceptó el pedido: no quedó nada guardado. */
export class NoEnviado extends Error {}

/** Empieza o sigue una conversación. Sin texto, vuelve a pedir la última respuesta. */
export async function preguntar(conversacion: number | null, texto: string | null, oyente: Oyente, signal: AbortSignal) {
  const ruta =
    conversacion === null
      ? '/api/conversaciones'
      : `/api/conversaciones/${conversacion}/${texto === null ? 'reintentar' : 'mensajes'}`;
  let r: Response;
  try {
    r = await fetch(ruta, {
      method: 'POST',
      signal,
      ...(texto !== null && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ texto }) }),
    });
  } catch (e) {
    if (signal.aborted) throw e;
    throw new NoEnviado('sin conexión');
  }
  if (!r.ok || !r.body) throw new NoEnviado(String(r.status));
  let termino = false;
  for await (const { evento, datos } of eventos(r.body)) {
    if (evento === 'inicio') oyente.inicio(datos.conversacionId);
    else if (evento === 'paso') oyente.paso(datos.texto);
    else if (evento === 'texto') oyente.texto(datos.texto);
    else if (evento === 'corregir') oyente.corregir(datos.texto);
    else if (evento === 'fin') {
      termino = true;
      oyente.fin(datos);
    }
  }
  if (!termino) throw new Error('la respuesta quedó a medias');
}

/** Parte la respuesta en eventos, que pueden llegar cortados por cualquier lado. */
async function* eventos(cuerpo: ReadableStream<Uint8Array>) {
  const lector = cuerpo.getReader();
  const letras = new TextDecoder();
  let resto = '';
  for (;;) {
    const { done, value } = await lector.read();
    if (done) return;
    resto += letras.decode(value, { stream: true });
    const partes = resto.split('\n\n');
    resto = partes.pop()!;
    for (const parte of partes) {
      let evento = '';
      let datos = '';
      for (const linea of parte.split('\n')) {
        if (linea.startsWith('event:')) evento = linea.slice(6).trim();
        else if (linea.startsWith('data:')) datos += linea.slice(5);
      }
      if (datos) yield { evento, datos: JSON.parse(datos) };
    }
  }
}

export const borrarConversacion = async (id: number) => {
  const r = await fetch(`/api/conversaciones/${id}`, { method: 'DELETE' });
  if (!r.ok) throw new Error(String(r.status));
};
