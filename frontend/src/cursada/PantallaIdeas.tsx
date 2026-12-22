import { type FormEvent, useState } from 'react';
import { Link } from 'react-router';
import { Texto } from '../chat/Texto';
import { BOTON_BORDE, BOTON_LLENO, BOTON_TEXTO, CAMPO } from '../comun/botones';
import { Pantalla } from '../comun/Pantalla';
import { borrarIdea, cambiarIdea, crearIdea, type Idea } from './api';
import { Estado, Volver } from './Estado';
import { useDatos } from './useDatos';

/** El banco de ideas para videos. */
export function PantallaIdeas() {
  const { datos: ideas, setDatos, fallo, recargar } = useDatos<Idea[]>('/api/ideas');
  const [agregando, setAgregando] = useState(false);
  const [editando, setEditando] = useState<number | null>(null);
  const [aviso, setAviso] = useState('');

  const cambiar = (nueva: Idea) => setDatos((l) => l && l.map((x) => (x.id === nueva.id ? nueva : x)));
  const intentar = async (accion: () => Promise<void>) => {
    setAviso('');
    try {
      await accion();
    } catch {
      setAviso('No se guardó el último cambio. Revisá la conexión y probá de nuevo.');
    }
  };

  return (
    <>
      <Volver a="/cursada">Volver a mi cursada</Volver>
      <Pantalla titulo="Mis ideas">
        {!ideas ? (
          <Estado fallo={fallo} reintentar={recargar} />
        ) : (
          <div className="lg:max-w-3xl">
            {ideas.length === 0 && (
              <p className="mb-6 max-w-[45ch] text-lg leading-relaxed text-tinta-suave">
                Acá quedan las ideas que guardes de tus materias. También podés anotar las tuyas.
              </p>
            )}
            {agregando ? (
              <Formulario
                accion="Guardar idea"
                alCancelar={() => setAgregando(false)}
                alGuardar={async (titulo, descripcion) => {
                  const nueva = await crearIdea(titulo, descripcion);
                  setDatos((l) => [nueva, ...(l ?? [])]);
                  setAgregando(false);
                }}
              />
            ) : (
              <button type="button" onClick={() => setAgregando(true)} className={BOTON_LLENO}>Anotar una idea</button>
            )}
            <p role="status" className="mt-4 text-lg text-corrector">{aviso}</p>
            <ul className="divide-y divide-borde">
              {ideas.map((i) => (
                <li key={i.id} className="py-5">
                  {editando === i.id ? (
                    <Formulario
                      inicial={i}
                      accion="Guardar cambios"
                      alCancelar={() => setEditando(null)}
                      alGuardar={async (titulo, descripcion, guion) => {
                        cambiar(await cambiarIdea(i.id, { titulo, descripcion, ...(i.guion !== null && { guion }) }));
                        setEditando(null);
                      }}
                    />
                  ) : (
                    <>
                      <h2 className="font-titulo text-xl leading-snug font-semibold wrap-anywhere">{i.titulo}</h2>
                      <p className="mt-1 max-w-[60ch] text-lg leading-relaxed whitespace-pre-line">{i.descripcion}</p>
                      <p className="mt-1 text-tinta-suave">
                        {[i.materia, i.unidad, i.estado === 'GRABADA' && 'ya grabada'].filter(Boolean).join(', ')}
                      </p>
                      {i.guion && (
                        <details className="mt-1">
                          <summary className="flex min-h-12 cursor-pointer items-center text-lg text-acento">Ver el guion</summary>
                          <div className="border-l-4 border-marca pl-4">
                            <Texto texto={i.guion} fuentes={[]} />
                          </div>
                        </details>
                      )}
                      <div className="flex flex-wrap gap-x-6">
                        <Link to="/chat" state={{ pedido: `${i.guion ? 'Mejorá' : 'Armame'} el guion de mi idea "${i.titulo}" y guardalo` }} className={BOTON_TEXTO}>
                          {i.guion ? 'Mejorar el guion' : 'Armar el guion'}
                        </Link>
                        <button
                          type="button"
                          className={BOTON_TEXTO}
                          onClick={() =>
                            void intentar(async () =>
                              cambiar(await cambiarIdea(i.id, { estado: i.estado === 'GRABADA' ? 'GUARDADA' : 'GRABADA' })),
                            )
                          }
                        >
                          {i.estado === 'GRABADA' ? 'Marcar como pendiente' : 'Marcar como grabada'}
                        </button>
                        <button type="button" className={BOTON_TEXTO} onClick={() => setEditando(i.id)}>Editar</button>
                        <button
                          type="button"
                          className={BOTON_TEXTO}
                          onClick={() => {
                            if (!confirm(`¿Borrar "${i.titulo}"? No se puede deshacer.`)) return;
                            void intentar(async () => {
                              await borrarIdea(i.id);
                              setDatos((l) => l && l.filter((x) => x.id !== i.id));
                            });
                          }}
                        >
                          Borrar
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Pantalla>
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
    <form onSubmit={enviar} className="flex max-w-xl flex-col gap-4">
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
          <textarea value={guion} onChange={(e) => setGuion(e.target.value)} maxLength={10000} rows={12} className={CAMPO} />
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
