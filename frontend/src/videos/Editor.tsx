import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  agregarAlGlosario,
  armarVideo,
  corregirPalabra,
  type Edicion,
  guardarEdicion,
  type Palabra,
  type Revision,
  type Sticker,
  type Video,
  verRevision,
} from './api';
import { avisar } from '../comun/avisos';
import { BOTON_BORDE, BOTON_LLENO } from '../comun/botones';
import { DeVideo } from '../comun/Esqueleto';
import { automaticos } from './automaticos';
import { AjustesSticker, PanelStickers } from './PanelStickers';
import { nuevo } from './stickers';
import { aOriginal, enParrafos, aFinal, reloj } from './tiempos';
import { VistaPrevia } from './VistaPrevia';

/** Por debajo de esto conviene mirar si entendió bien. */
const CONFIANZA_BAJA = 0.7;

const RITMOS = { SUAVE: 'Suave', NORMAL: 'Normal', AGIL: 'Ágil' } as const;
const ESTILOS = { COLOR: 'Color', MARCADOR: 'Marcador', CAJA: 'Con fondo' } as const;
const COLORES = {
  '#ffe500': 'Amarillo',
  '#92d8fb': 'Celeste',
  '#cdb2ff': 'Lila',
  '#a6f26b': 'Verde',
  '#ff9ec7': 'Rosa',
  '#ffb066': 'Naranja',
} as const;

/** Mientras arrastra un sticker no se guarda cada paso, en milisegundos. */
const ESPERA_STICKERS = 400;

const sinSignos = (t: string) => t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

export function Editor({ video, alArmar }: { video: Video; alArmar: () => void }) {
  const { id } = video;
  const [revision, setRevision] = useState<Revision | null>(null);
  const [fallo, setFallo] = useState('');
  const [activa, setActiva] = useState(-1);
  const [editando, setEditando] = useState(-1);
  const [sugerida, setSugerida] = useState('');
  const [armando, setArmando] = useState(false);
  const reproductor = useRef<HTMLVideoElement>(null);
  /** Los cambios se guardan de a uno y en orden. */
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const [stickers, setStickers] = useState<Sticker[]>([]);
  const [elegido, setElegido] = useState(-1);
  /** Lo último que eligió, aunque todavía no se haya guardado. */
  const edicion = useRef<Edicion | null>(null);
  const pendiente = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Siempre la última versión: el aviso puede tocarse después de otros cambios. */
  const volver = useRef<(lista: Sticker[]) => void>(() => {});

  useEffect(() => {
    const control = new AbortController();
    verRevision(id, control.signal)
      .then((r) => {
        edicion.current = r.edicion;
        setStickers(r.edicion.stickers);
        setRevision(r);
      })
      .catch(() => {
        if (!control.signal.aborted) setFallo('No se pudo abrir este video. Revisá la conexión y volvé a entrar.');
      });
    return () => control.abort();
  }, [id]);

  const guardar = useCallback((cambio: () => Promise<Revision>) => {
    setFallo('');
    fila.current = fila.current.then(async () => {
      try {
        setRevision(await cambio());
      } catch {
        setFallo('No se guardó el último cambio. Revisá la conexión y probá de nuevo.');
      }
    });
    return fila.current;
  }, []);

  const guardarTodo = useCallback(() => {
    clearTimeout(pendiente.current);
    pendiente.current = undefined;
    const e = edicion.current;
    if (e) void guardar(() => guardarEdicion(id, e));
  }, [guardar, id]);

  // Si sale antes de que se guarde el último movimiento, se guarda al salir.
  useEffect(() => () => void (pendiente.current && guardarTodo()), [guardarTodo]);

  const parrafos = useMemo(() => enParrafos(revision?.palabras ?? []), [revision?.palabras]);

  if (!revision) {
    return fallo ? (
      <p role="alert" className="text-lg text-corrector">{fallo}</p>
    ) : (
      <DeVideo />
    );
  }

  const elegir = (cambio: Partial<Edicion>) => {
    edicion.current = { ...revision.edicion, stickers, ...cambio };
    setRevision({ ...revision, edicion: edicion.current }); // Se ve al instante; los cortes llegan con la respuesta.
    guardarTodo();
  };

  const cambiarStickers = (lista: Sticker[]) => {
    setStickers(lista);
    edicion.current = { ...revision.edicion, stickers: lista };
    clearTimeout(pendiente.current);
    pendiente.current = setTimeout(guardarTodo, ESPERA_STICKERS);
  };
  const cambiarSticker = (n: number, s: Sticker) => cambiarStickers(stickers.map((x, i) => (i === n ? s : x)));

  const ponerSticker = (nombre: string) => {
    const v = reproductor.current;
    v?.pause();
    // Cerca del final casi no se llegaría a ver.
    const t = Math.min(aFinal(v?.currentTime ?? 0, revision.tramos), Math.max(0, revision.duracionFinal - 1));
    const ini = aOriginal(t, revision.tramos);
    if (v) v.currentTime = ini + 0.01;
    cambiarStickers([...stickers, nuevo(nombre, ini, stickers)]);
    setElegido(stickers.length);
    // En el celular la vista previa queda arriba, fuera de la pantalla.
    v?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  };

  /** Para deshacer: vuelve a los que había, aunque ya se hayan guardado los nuevos. */
  const reemplazar = (lista: Sticker[], aviso: string, dibujo: string, detalle?: string) => {
    const antes = stickers;
    cambiarStickers(lista);
    setElegido(-1);
    avisar(aviso, { dibujo, detalle, acciones: [{ texto: 'Deshacer', alTocar: () => volver.current(antes) }] });
  };
  volver.current = (lista) => {
    cambiarStickers(lista);
    setElegido(-1);
  };

  const ponerAutomaticos = () => {
    const nuevos = automaticos(revision.palabras, revision.tramos, revision.duracionFinal, stickers);
    if (nuevos.length === 0) {
      avisar(stickers.length ? 'No encontré lugar para más' : 'No encontré palabras para ilustrar', {
        dibujo: 'lupa',
        detalle: 'Podés poner los que quieras a mano.',
      });
      return;
    }
    reemplazar(
      [...stickers, ...nuevos],
      nuevos.length === 1 ? 'Puse 1 sticker' : `Puse ${nuevos.length} stickers`,
      'brillos',
      'Van con lo que decís. Mirá la vista previa: los podés mover, cambiar o sacar.',
    );
  };

  const abrirSticker = (n: number) => {
    const v = reproductor.current;
    v?.pause();
    if (v) v.currentTime = stickers[n]!.ini + 0.01;
    setElegido(n);
    v?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  };

  const abrir = (p: Palabra) => {
    reproductor.current?.pause();
    if (reproductor.current) reproductor.current.currentTime = p.inicio;
    setEditando(p.id);
  };

  const corregir = (p: Palabra, escrito: string) => {
    setEditando(-1);
    const texto = escrito.trim();
    if (texto === p.texto) return;
    void guardar(() => corregirPalabra(id, p.id, texto));
    const limpia = sinSignos(texto);
    // Lo que se ofrece son nombres y términos, no números ni palabras cortas.
    setSugerida(/^[^\d]{4,}$/.test(limpia) && limpia.toLowerCase() !== sinSignos(p.texto).toLowerCase() ? limpia : '');
  };

  const armar = async () => {
    setArmando(true);
    setFallo('');
    if (pendiente.current) guardarTodo();
    await fila.current;
    try {
      await armarVideo(id);
      alArmar();
    } catch {
      setFallo('No se pudo empezar. Revisá la conexión y probá de nuevo.');
      setArmando(false);
    }
  };

  const original = video.duracion ?? 0;
  const actual = revision.edicion;
  const ajustado = stickers[elegido];
  return (
    <div className="flex flex-col gap-8 md:flex-row md:items-start md:gap-10">
      <div className="md:sticky md:top-12">
        <VistaPrevia
          id={id}
          revision={revision}
          reproductor={reproductor}
          alDecir={setActiva}
          stickers={stickers}
          elegido={elegido}
          alElegir={setElegido}
          alCambiar={cambiarSticker}
        />
        {ajustado && (
          <AjustesSticker
            sticker={ajustado}
            alCambiar={(s) => cambiarSticker(elegido, s)}
            alQuitar={() => {
              cambiarStickers(stickers.filter((_, i) => i !== elegido));
              setElegido(-1);
            }}
          />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-7">
        <Opciones titulo="Ritmo" nombre="ritmo" opciones={RITMOS} valor={actual.ritmo} alElegir={(ritmo) => elegir({ ritmo })}>
          {original - revision.duracionFinal >= 1
            ? `Sin los silencios, pasa de ${reloj(original)} a ${reloj(revision.duracionFinal)}.`
            : 'Casi no hay silencios para sacar.'}
        </Opciones>
        <Opciones titulo="Subtítulos" nombre="estilo" opciones={ESTILOS} valor={actual.estilo} alElegir={(estilo) => elegir({ estilo })}>
          <span className="flex flex-wrap gap-1">
            {Object.entries(COLORES).map(([color, nombre]) => (
              <label
                key={color}
                title={nombre}
                className="grid size-11 cursor-pointer place-items-center rounded-full border-2 border-transparent has-checked:border-acento has-focus-visible:outline-3 has-focus-visible:outline-acento"
              >
                <input
                  type="radio"
                  name="color"
                  aria-label={nombre}
                  checked={actual.color === color}
                  onChange={() => elegir({ color })}
                  className="sr-only"
                />
                <span aria-hidden className="size-7 rounded-full border border-trazo/40" style={{ background: color }} />
              </label>
            ))}
          </span>
        </Opciones>

        <PanelStickers
          stickers={stickers}
          tramos={revision.tramos}
          elegido={elegido}
          alPoner={ponerSticker}
          alAbrir={abrirSticker}
          alAutomatico={ponerAutomaticos}
          alSacarTodos={() => reemplazar([], 'Saqué todos los stickers', 'si')}
        />

        <section aria-label="Lo que se dijo">
          <h2 className="mb-1 font-titulo text-2xl font-semibold">Texto</h2>
          <p className="mb-4 max-w-[50ch] leading-relaxed text-tinta-suave">
            Tocá una palabra para corregirla. Si la dejás vacía, no aparece en el video.
            {revision.palabras.some((p) => p.confianza < CONFIANZA_BAJA) &&
              ' Las subrayadas son las que quizás no se entendieron bien.'}
          </p>
          {sugerida && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl bg-hoja p-4">
              <p className="min-w-0 flex-1 basis-52">¿Sumar "{sugerida}" al glosario, para que la próxima salga bien?</p>
              <button
                type="button"
                className={BOTON_BORDE}
                onClick={() => {
                  agregarAlGlosario(sugerida)
                    .then(() => avisar(`Sumaste "${sugerida}" al glosario`, { dibujo: 'libros' }))
                    .catch(() => setFallo('No se pudo sumar al glosario.'));
                  setSugerida('');
                }}
              >
                Sumar
              </button>
              <button type="button" className="min-h-12 cursor-pointer px-2 text-tinta-suave underline" onClick={() => setSugerida('')}>
                No
              </button>
            </div>
          )}
          {parrafos.map((parrafo) => (
            <div key={parrafo[0]?.id} className="mb-4 flex gap-4">
              <span className="w-10 shrink-0 pt-1 text-tinta-suave tabular-nums">{reloj(parrafo[0]?.inicio ?? 0)}</span>
              <p className="min-w-0 max-w-[60ch] text-lg leading-loose">
                {parrafo.map((p) => (
                  <span key={p.id}>
                    {p.id === editando ? (
                      <Correccion palabra={p} alTerminar={(texto) => corregir(p, texto)} alCancelar={() => setEditando(-1)} />
                    ) : (
                      <button
                        type="button"
                        aria-label={p.texto || 'Palabra quitada'}
                        onClick={() => abrir(p)}
                        className={`cursor-pointer rounded-sm ${p.id === activa ? 'resaltado' : ''} ${
                          p.confianza < CONFIANZA_BAJA ? 'underline decoration-corrector decoration-2 underline-offset-4' : ''
                        }`}
                      >
                        {p.texto || <span className="px-1 text-tinta-suave">[…]</span>}
                      </button>
                    )}{' '}
                  </span>
                ))}
              </p>
            </div>
          ))}
        </section>

        <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom)+2px)] -mx-5 border-t border-borde bg-papel px-5 py-3 md:-mx-0 md:px-0 lg:bottom-0">
          {(fallo || video.error) && (
            <p role="alert" className="mb-2 text-corrector">
              {fallo || `No se pudo armar: ${video.error}`}
            </p>
          )}
          <button type="button" onClick={() => void armar()} disabled={armando} className={`${BOTON_LLENO} w-full disabled:opacity-60 md:w-auto`}>
            Armar el video
          </button>
        </div>
      </div>
    </div>
  );
}

/** Se guarda al salir o con Enter; Escape cancela. */
function Correccion({ palabra, alTerminar, alCancelar }: { palabra: Palabra; alTerminar: (texto: string) => void; alCancelar: () => void }) {
  const [texto, setTexto] = useState(palabra.texto);
  const cerrada = useRef(false);
  const cerrar = (accion: () => void) => {
    if (cerrada.current) return; // Al sacar el campo, el navegador también avisa que salió.
    cerrada.current = true;
    accion();
  };
  return (
    <input
      autoFocus
      aria-label={`Corregir ${palabra.texto || 'palabra quitada'}`}
      value={texto}
      maxLength={60}
      autoComplete="off"
      autoCapitalize="none"
      enterKeyHint="done"
      onFocus={(e) => e.target.select()}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => cerrar(() => alTerminar(texto))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') cerrar(() => alTerminar(texto));
        if (e.key === 'Escape') cerrar(alCancelar);
      }}
      className="max-w-full rounded-md border-2 border-acento bg-hoja px-1.5 leading-normal"
      style={{ width: `${Math.max(texto.length, 4) + 3}ch` }}
    />
  );
}

function Opciones<T extends string>({
  titulo,
  nombre,
  opciones,
  valor,
  alElegir,
  children,
}: {
  titulo: string;
  nombre: string;
  opciones: Record<T, string>;
  valor: T;
  alElegir: (valor: T) => void;
  children: React.ReactNode;
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-titulo text-2xl font-semibold">{titulo}</legend>
      <div className="mb-2 flex flex-wrap gap-2">
        {(Object.entries(opciones) as [T, string][]).map(([clave, texto]) => (
          <label
            key={clave}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full border-2 border-borde px-4 text-lg has-checked:border-acento has-checked:bg-acento has-checked:text-sobre-acento has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-acento"
          >
            <input type="radio" name={nombre} checked={valor === clave} onChange={() => alElegir(clave)} className="sr-only" />
            {texto}
          </label>
        ))}
      </div>
      <div className="text-tinta-suave">{children}</div>
    </fieldset>
  );
}
