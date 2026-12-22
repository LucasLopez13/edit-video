import { ArrowUp, Check, Copy, Trash2 } from 'lucide-react';
import { type FormEvent, type KeyboardEvent, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { AvisoDatos } from '../comun/AvisoDatos';
import { avisar, avisarError, confirmar } from '../comun/avisos';
import { BOTON_BORDE, BOTON_TEXTO } from '../comun/botones';
import { Esqueleto, Hueso, Renglones, veces } from '../comun/Esqueleto';
import { Pantalla, Vacio } from '../comun/Pantalla';
import { leer, type Materia } from '../cursada/api';
import { Estado, Volver } from '../cursada/Estado';
import { useDatos } from '../cursada/useDatos';
import {
  borrarConversacion,
  type Conversacion,
  type DetalleConversacion,
  type Fuente,
  type Mensaje,
  NoEnviado,
  preguntar,
} from './api';
import { EnVivo, type Respondiendo } from './EnVivo';
import { Texto } from './Texto';

// Three.js pesa: se descarga aparte, después de mostrar la pantalla.
const EscenaPiaget = lazy(() => import('../freud/EscenaPiaget'));

const ESPERA = 2000;

/** Una sola pantalla para la lista y la conversación: así, al empezar una, la respuesta no se corta. */
export function PantallaChat() {
  const { id } = useParams();
  const conversacion = id ? Number(id) : null;
  const ir = useNavigate();
  // Otras pantallas mandan un pedido ya escrito, para que ella lo revise y lo envíe.
  const pedido = (useLocation().state as { pedido?: string } | null)?.pedido ?? '';

  const [mensajes, setMensajes] = useState<Mensaje[] | null>(null);
  const [texto, setTexto] = useState(pedido);
  const [enVivo, setEnVivo] = useState<Respondiendo | null>(null);
  const [fallo, setFallo] = useState(false);
  const [aviso, setAviso] = useState('');
  const control = useRef<AbortController | null>(null);
  /** La conversación que ya está en pantalla. */
  const actual = useRef<number | null>(null);
  const final = useRef<HTMLDivElement>(null);

  const cargar = useCallback(async (c: number, signal?: AbortSignal) => {
    try {
      const d = await leer<DetalleConversacion>(`/api/conversaciones/${c}`, signal);
      setMensajes(d.mensajes);
      setFallo(false);
    } catch {
      if (!signal?.aborted) setFallo(true);
    }
  }, []);

  useEffect(() => {
    if (actual.current === conversacion && conversacion !== null) return;
    actual.current = conversacion;
    // Si estaba respondiendo otra, el backend la termina y la guarda igual.
    control.current?.abort();
    setEnVivo(null);
    setMensajes(null);
    setFallo(false);
    setAviso('');
    if (conversacion !== null) void cargar(conversacion);
  }, [conversacion, cargar]);

  useEffect(
    () => () => {
      control.current?.abort();
      actual.current = null;
    },
    [],
  );

  // Se cortó la conexión o volvió a entrar a mitad de una respuesta: espera a que quede guardada.
  const escribiendo = !enVivo && mensajes?.at(-1)?.estado === 'ESCRIBIENDO';
  useEffect(() => {
    if (!escribiendo || conversacion === null) return;
    const aborto = new AbortController();
    const reloj = setTimeout(() => void cargar(conversacion, aborto.signal).then(() => setMensajes((m) => m && [...m])), ESPERA);
    return () => {
      clearTimeout(reloj);
      aborto.abort();
    };
  }, [escribiendo, mensajes, conversacion, cargar]);

  const cantidad = mensajes?.length ?? 0;
  useEffect(() => {
    if (cantidad) final.current?.scrollIntoView?.({ block: 'end' });
  }, [cantidad]);

  const mandar = async (pregunta: string | null) => {
    const anteriores = mensajes ?? [];
    const propio = new AbortController();
    control.current = propio;
    let c = conversacion;
    setAviso('');
    setEnVivo({ paso: 'Pensando', texto: '', fin: null });
    setMensajes(
      pregunta === null
        ? anteriores.slice(0, -1)
        : [...anteriores, { id: -1, rol: 'ELLA', contenido: pregunta, fuentes: [], estado: 'LISTO', error: null }],
    );
    try {
      await preguntar(
        conversacion,
        pregunta,
        {
          inicio: (nueva) => {
            c = nueva;
            if (conversacion === null && !propio.signal.aborted) {
              actual.current = nueva;
              void ir(`/chat/${nueva}`, { replace: true });
            }
          },
          paso: (paso) => setEnVivo((v) => v && { ...v, paso }),
          texto: (pedazo) => setEnVivo((v) => v && { ...v, texto: v.texto + pedazo }),
          corregir: (texto) => setEnVivo((v) => v && { ...v, texto, paso: 'Se cortó, empiezo de nuevo' }),
          fin: (fin) => setEnVivo((v) => v && { ...v, fin }),
        },
        propio.signal,
      );
    } catch (e) {
      if (propio.signal.aborted) return;
      setEnVivo(null);
      if (e instanceof NoEnviado) {
        setMensajes(anteriores.length ? anteriores : null);
        if (pregunta !== null) setTexto(pregunta);
        setAviso('No se pudo enviar. Revisá la conexión y probá de nuevo.');
      } else if (c !== null) {
        await cargar(c);
      }
    }
  };

  const enviar = (pregunta: string) => {
    if (!pregunta.trim() || enVivo || escribiendo) return;
    setTexto('');
    void mandar(pregunta.trim());
  };

  const redactor = (
    <Redactor
      texto={texto}
      alCambiar={setTexto}
      alEnviar={() => enviar(texto)}
      ocupado={!!enVivo || escribiendo}
      hablando={!!enVivo?.texto}
      aviso={aviso}
    />
  );
  const terminar = (m: Mensaje) => {
    setEnVivo(null);
    setMensajes((l) => [...(l ?? []), m]);
  };

  // El redactor ocupa siempre el mismo lugar del árbol: así Piaget no se vuelve a cargar al empezar una charla.
  if (conversacion === null && !enVivo && !mensajes) {
    return (
      <>
        <Pantalla titulo="Chat">
          <Inicio alElegir={enviar} />
        </Pantalla>
        {redactor}
      </>
    );
  }

  return (
    <>
      <>
      <Volver a="/chat">Volver a mis charlas</Volver>
      <h1 className="sr-only">Conversación</h1>
      <div className="flex-1 lg:max-w-3xl">
        {!mensajes ? (
          <Estado fallo={fallo} reintentar={() => conversacion !== null && void cargar(conversacion)} esqueleto={<CharlaHueso />} />
        ) : (
          <ol className="flex flex-col gap-7">
            {mensajes.map((m, i) =>
              m.rol === 'ELLA' ? (
                <li key={i} className="ml-10 self-end rounded-3xl rounded-br-md bg-marca px-5 py-3 text-lg leading-relaxed wrap-anywhere whitespace-pre-wrap text-trazo">
                  {m.contenido}
                </li>
              ) : m.estado === 'LISTO' ? (
                <Respuesta key={i} mensaje={m} />
              ) : m.estado === 'ERROR' ? (
                <li key={i}>
                  <p className="text-lg text-corrector">{m.error}</p>
                  {i === mensajes.length - 1 && !enVivo && (
                    <button type="button" onClick={() => void mandar(null)} className={`${BOTON_BORDE} mt-3`}>Reintentar</button>
                  )}
                </li>
              ) : (
                <li key={i} role="status" className="text-lg text-tinta-suave">Escribiendo…</li>
              ),
            )}
            {enVivo && <EnVivo {...enVivo} alTerminar={terminar} />}
          </ol>
        )}
        <div ref={final} className="scroll-mb-60" />
      </div>
      </>
      {mensajes && redactor}
    </>
  );
}

const CharlaHueso = () => (
  <Esqueleto que="Abriendo la charla…">
    {veces(2, (i) => (
      <div key={i} className="mb-8">
        <Hueso className="mb-7 ml-auto h-14 w-3/5 rounded-3xl!" />
        <Hueso className="h-4 w-full" />
        <Hueso className="mt-3 h-4 w-11/12" />
        <Hueso className="mt-3 h-4 w-2/3" />
      </div>
    ))}
  </Esqueleto>
);

function Respuesta({ mensaje: m }: { mensaje: Mensaje }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    await navigator.clipboard.writeText(m.contenido.replace(/\s?\[s\d+\]/g, '').replace(/\*\*|^#+ /gm, ''));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  };
  return (
    <li>
      <Texto texto={m.contenido} fuentes={m.fuentes} />
      {m.fuentes.length > 0 && <Fuentes fuentes={m.fuentes} />}
      {navigator.clipboard && (
        <button type="button" onClick={() => void copiar()} className={`${BOTON_TEXTO} mt-1 gap-2`}>
          {copiado ? <Check aria-hidden size={18} /> : <Copy aria-hidden size={18} />}
          {copiado ? 'Copiado' : 'Copiar'}
        </button>
      )}
    </li>
  );
}

function Fuentes({ fuentes }: { fuentes: Fuente[] }) {
  return (
    <div className="mt-4 border-l-4 border-marca pl-4">
      <p className="font-titulo font-semibold">De tus apuntes</p>
      <ol className="list-inside list-decimal text-tinta-suave">
        {fuentes.map((f) => (
          <li key={f.seccionId}>
            <Link to={`/cursada/material/${f.materialId}`} className="text-acento underline underline-offset-4">
              {f.material}
            </Link>
            , {f.seccion}
            {f.pagina && `, página ${f.pagina}`} ({f.materia})
          </li>
        ))}
      </ol>
    </div>
  );
}

function Redactor({
  texto,
  alCambiar,
  alEnviar,
  ocupado,
  hablando,
  aviso,
}: {
  texto: string;
  alCambiar: (t: string) => void;
  alEnviar: () => void;
  ocupado: boolean;
  /** Ya empezó a llegar la respuesta. */
  hablando: boolean;
  aviso: string;
}) {
  const enviar = (e: FormEvent) => {
    e.preventDefault();
    alEnviar();
  };
  // Con teclado de verdad, Enter envía. En el celular agrega un renglón.
  const tecla = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    alEnviar();
  };
  return (
    <form
      onSubmit={enviar}
      className="sticky bottom-[calc(4rem+2px+env(safe-area-inset-bottom))] -mx-5 mt-8 -mb-8 bg-papel px-5 py-3 md:mx-0 md:px-0 lg:bottom-0 lg:max-w-3xl lg:pb-8"
    >
      <p role="status" className="text-corrector">{aviso}</p>
      <div className="flex items-end gap-2.5">
        {/* La cabeza asoma por arriba del círculo. */}
        <div aria-hidden className="pointer-events-none relative -mt-4 h-23 w-18 shrink-0 overflow-hidden rounded-b-full lg:h-26 lg:w-20">
          <div className="absolute inset-x-0 bottom-0 aspect-square rounded-full bg-escenario" />
          <Suspense fallback={null}>
            <EscenaPiaget hablando={hablando} pensando={ocupado && !hablando} />
          </Suspense>
        </div>
        <div className="flex min-w-0 flex-1 items-end gap-2 rounded-3xl border-2 border-borde bg-hoja p-1.5 has-focus-visible:border-acento">
        <textarea
          value={texto}
          onChange={(e) => alCambiar(e.target.value)}
          onKeyDown={tecla}
          rows={1}
          maxLength={8000}
          aria-label="Tu mensaje"
          placeholder="Pedí una idea"
          className="field-sizing-content max-h-40 min-h-11 min-w-0 flex-1 resize-none bg-transparent px-3.5 py-2 text-lg outline-none placeholder:text-tinta-suave"
        />
        <button
          type="submit"
          aria-label="Enviar"
          title="Enviar"
          disabled={ocupado || !texto.trim()}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-acento text-sobre-acento disabled:cursor-default disabled:opacity-40"
        >
          <ArrowUp aria-hidden size={22} strokeWidth={2.6} />
        </button>
        </div>
      </div>
    </form>
  );
}

const GENERALES = [
  'Dame 3 ideas para empezar a publicar',
  '¿Qué mito de psicología puedo desmentir en 45 segundos?',
  'Armame un guion corto sobre el apego',
];

function Inicio({ alElegir }: { alElegir: (pregunta: string) => void }) {
  const { datos, setDatos, fallo, recargar } = useDatos<Conversacion[]>('/api/conversaciones');
  const materias = useDatos<Materia[]>('/api/materias').datos;
  const materia = materias?.find((m) => m.materiales > 0);
  const sugerencias = materia
    ? [
        `¿Qué temas de ${materia.nombre} funcionan mejor para un reel, y en qué orden?`,
        `Explicame fácil un concepto de ${materia.nombre}`,
        'Armame un guion de 45 segundos con una de mis ideas',
      ]
    : GENERALES;

  const borrar = async (c: Conversacion) => {
    if (!(await confirmar({ titulo: `¿Borrar "${c.titulo}"?`, detalle: 'Se borra toda la charla. No se puede deshacer.', accion: 'Borrar charla' }))) return;
    try {
      await borrarConversacion(c.id);
      setDatos((l) => l && l.filter((x) => x.id !== c.id));
      avisar('Charla borrada');
    } catch {
      avisarError('No se pudo borrar', 'Revisá la conexión y probá de nuevo.');
    }
  };

  if (!datos) {
    return (
      <div className="flex-1 lg:max-w-3xl">
        <Estado
          fallo={fallo}
          reintentar={recargar}
          esqueleto={
            <Esqueleto que="Cargando tus charlas…">
              <div className="mb-10 flex flex-col items-start gap-2">
                <Hueso className="h-12 w-4/5 rounded-3xl!" />
                <Hueso className="h-12 w-3/5 rounded-3xl!" />
                <Hueso className="h-12 w-2/3 rounded-3xl!" />
              </div>
              <Renglones />
            </Esqueleto>
          }
        />
      </div>
    );
  }
  return (
    <div className="flex-1 lg:max-w-3xl">
      {datos.length === 0 && (
        <Vacio titulo="¿Qué querés contar hoy?">
          Pedí ideas, guiones o explicaciones.{' '}
          {materia ? 'Uso tus apuntes y te digo de dónde sale cada cosa.' : 'Si cargás una materia en Cursada, uso tus apuntes.'}
        </Vacio>
      )}
      <ul aria-label="Para empezar" className={`flex flex-col items-start gap-2 ${datos.length === 0 ? 'mt-6' : ''}`}>
        {sugerencias.map((s) => (
          <li key={s}>
            <button
              type="button"
              onClick={() => alElegir(s)}
              className="min-h-12 cursor-pointer rounded-3xl border-2 border-borde bg-hoja px-5 py-2 text-left text-lg hover:border-acento"
            >
              {s}
            </button>
          </li>
        ))}
      </ul>
      {datos.length > 0 && (
        <>
          <h2 className="mt-10 mb-3 font-titulo text-2xl font-semibold">Tus charlas</h2>
          <ul className="divide-y divide-borde border-y border-borde">
            {datos.map((c) => (
              <li key={c.id} className="flex items-center gap-3 py-2">
                <Link to={`/chat/${c.id}`} className="flex min-h-12 min-w-0 flex-1 items-center text-lg wrap-anywhere text-acento underline underline-offset-4">
                  {c.titulo}
                </Link>
                <button
                  type="button"
                  aria-label={`Borrar ${c.titulo}`}
                  title="Borrar"
                  onClick={() => void borrar(c)}
                  className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-tinta-suave hover:bg-hoja hover:text-corrector"
                >
                  <Trash2 aria-hidden size={22} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="mt-8">
        <AvisoDatos que="Lo que escribís acá" />
      </div>
    </div>
  );
}
