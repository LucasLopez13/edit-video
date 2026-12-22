import { Check, Pencil, Plus, Trash2, Undo2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { Texto } from '../chat/Texto';
import { avisar, avisarError, confirmar } from '../comun/avisos';
import { BOTON_BORDE, BOTON_LLENO, BOTON_REDONDO, CAMPO } from '../comun/botones';
import { Dialogo } from '../comun/Dialogo';
import { Esqueleto, Tarjetas } from '../comun/Esqueleto';
import { Pantalla } from '../comun/Pantalla';
import { borrarIdea, cambiarIdea, crearIdea, type Idea } from './api';
import { Estado, Volver } from './Estado';
import { TarjetaIdea } from './TarjetaIdea';
import { useDatos } from './useDatos';

/** El banco de ideas para videos. */
export function PantallaIdeas() {
  const { datos: ideas, setDatos, fallo, recargar } = useDatos<Idea[]>('/api/ideas');
  const [abierta, setAbierta] = useState<Idea | 'nueva' | null>(null);

  const cambiar = (nueva: Idea) => setDatos((l) => l && l.map((x) => (x.id === nueva.id ? nueva : x)));
  const intentar = async (accion: () => Promise<void>) => {
    try {
      await accion();
    } catch {
      avisarError('No se guardó el último cambio', 'Revisá la conexión y probá de nuevo.');
    }
  };

  const alternar = (i: Idea) =>
    intentar(async () => {
      const nueva = await cambiarIdea(i.id, { estado: i.estado === 'GRABADA' ? 'GUARDADA' : 'GRABADA' });
      cambiar(nueva);
      if (nueva.estado === 'GRABADA')
        avisar('¡Una menos!', { dibujo: 'fiesta', detalle: 'La marqué como grabada.', acciones: [{ texto: 'Subir el video', a: '/videos' }] });
    });

  const borrar = async (i: Idea) => {
    const si = await confirmar({ titulo: `¿Borrar "${i.titulo}"?`, detalle: `${i.guion ? 'Se borra también su guion. ' : ''}No se puede deshacer.`, accion: 'Borrar idea' });
    if (!si) return;
    await intentar(async () => {
      await borrarIdea(i.id);
      setDatos((l) => l && l.filter((x) => x.id !== i.id));
    });
  };

  return (
    <>
      <Volver a="/cursada">Volver a mi cursada</Volver>
      <Pantalla titulo="Mis ideas">
        {!ideas ? (
          <Estado fallo={fallo} reintentar={recargar} esqueleto={<Esqueleto que="Cargando tus ideas…"><Tarjetas /></Esqueleto>} />
        ) : (
          <>
            {ideas.length === 0 && (
              <p className="mb-6 max-w-[45ch] text-lg leading-relaxed text-tinta-suave">
                Acá quedan las ideas que guardes de tus materias. También podés anotar las tuyas.
              </p>
            )}
            <button type="button" onClick={() => setAbierta('nueva')} className={`${BOTON_LLENO} mb-7`}>
              <Plus aria-hidden size={22} strokeWidth={2.6} />
              Anotar una idea
            </button>
            <ul className="grid items-start gap-4 md:grid-cols-2">
              {ideas.map((i) => {
                const grabada = i.estado === 'GRABADA';
                return (
                  <TarjetaIdea
                    key={i.id}
                    idea={i}
                    detalle={
                      i.guion && (
                        <details className="mt-1">
                          <summary className="flex min-h-12 cursor-pointer items-center text-lg text-acento">Ver el guion</summary>
                          <div className="border-l-4 border-marca pl-4">
                            <Texto texto={i.guion} fuentes={[]} />
                          </div>
                        </details>
                      )
                    }
                  >
                    <Link
                      to="/chat"
                      state={{ pedido: `${i.guion ? 'Mejorá' : 'Armame'} el guion de mi idea "${i.titulo}" y guardalo` }}
                      className={BOTON_BORDE}
                    >
                      {i.guion ? 'Mejorar el guion' : 'Armar el guion'}
                    </Link>
                    <span className="ml-auto flex">
                      <button
                        type="button"
                        aria-label={grabada ? 'Marcar como pendiente' : 'Marcar como grabada'}
                        title={grabada ? 'Marcar como pendiente' : 'Marcar como grabada'}
                        onClick={() => void alternar(i)}
                        className={BOTON_REDONDO}
                      >
                        {grabada ? <Undo2 aria-hidden size={22} /> : <Check aria-hidden size={24} strokeWidth={2.4} />}
                      </button>
                      <button type="button" aria-label="Editar" title="Editar" onClick={() => setAbierta(i)} className={BOTON_REDONDO}>
                        <Pencil aria-hidden size={21} />
                      </button>
                      <button type="button" aria-label="Borrar" title="Borrar" onClick={() => void borrar(i)} className={BOTON_REDONDO}>
                        <Trash2 aria-hidden size={21} />
                      </button>
                    </span>
                  </TarjetaIdea>
                );
              })}
            </ul>
          </>
        )}
      </Pantalla>
      {abierta && (
        <Dialogo titulo={abierta === 'nueva' ? 'Anotar una idea' : 'Editar idea'} alCerrar={() => setAbierta(null)}>
          <Formulario
            inicial={abierta === 'nueva' ? undefined : abierta}
            accion={abierta === 'nueva' ? 'Guardar idea' : 'Guardar cambios'}
            alCancelar={() => setAbierta(null)}
            alGuardar={async (titulo, descripcion, guion) => {
              if (abierta === 'nueva') {
                const nueva = await crearIdea(titulo, descripcion);
                setDatos((l) => [nueva, ...(l ?? [])]);
              } else {
                cambiar(await cambiarIdea(abierta.id, { titulo, descripcion, ...(abierta.guion !== null && { guion }) }));
              }
              setAbierta(null);
            }}
          />
        </Dialogo>
      )}
    </>
  );
}

function Formulario({
  inicial,
  accion,
  alGuardar,
  alCancelar,
}: {
  inicial?: Idea;
  accion: string;
  alGuardar: (titulo: string, descripcion: string, guion: string) => Promise<void>;
  alCancelar: () => void;
}) {
  const [titulo, setTitulo] = useState(inicial?.titulo ?? '');
  const [descripcion, setDescripcion] = useState(inicial?.descripcion ?? '');
  const [guion, setGuion] = useState(inicial?.guion ?? '');
  const [fallo, setFallo] = useState(false);
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!titulo.trim()) return;
    setFallo(false);
    try {
      await alGuardar(titulo.trim(), descripcion.trim(), guion.trim());
    } catch {
      setFallo(true);
    }
  };
  return (
    <form onSubmit={enviar} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        Idea
        <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={200} required autoComplete="off" className={CAMPO} />
      </label>
      <label className="flex flex-col gap-1.5">
        Qué contarías (opcional)
        <textarea value={descripcion} onChange={(e) => setDescripcion(e.target.value)} maxLength={2000} rows={4} className={CAMPO} />
      </label>
      {inicial?.guion && (
        <label className="flex flex-col gap-1.5">
          Guion
          <textarea value={guion} onChange={(e) => setGuion(e.target.value)} maxLength={10000} rows={10} className={CAMPO} />
        </label>
      )}
      {fallo && <p role="alert" className="text-corrector">No se pudo guardar. Probá de nuevo.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={BOTON_LLENO}>{accion}</button>
        <button type="button" onClick={alCancelar} className={BOTON_BORDE}>Cancelar</button>
      </div>
    </form>
  );
}
