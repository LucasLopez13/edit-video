import { FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { avisar, avisarError, confirmar } from '../comun/avisos';
import { BOTON_BORDE, BOTON_LLENO, BOTON_REDONDO } from '../comun/botones';
import { Dialogo } from '../comun/Dialogo';
import { Esqueleto, Hueso, Tarjetas } from '../comun/Esqueleto';
import { Sugeridos } from '../glosario/Sugeridos';
import { AgregarMaterial } from './AgregarMaterial';
import {
  borrarMateria,
  borrarMaterial,
  cambiarIdea,
  cambiarMateria,
  type DetalleMateria,
  type Idea,
  type Material,
  reintentarMaterial,
  resolverTermino,
  type Termino,
  TIPOS,
} from './api';
import { cuantos, tapa } from './Cuaderno';
import { Estado, Volver } from './Estado';
import { FormularioMateria } from './FormularioMateria';
import { TarjetaIdea } from './TarjetaIdea';
import { useDatos } from './useDatos';

const leyendo = (m: Material) => m.estado === 'PENDIENTE' || m.estado === 'LEYENDO';

export function PantallaMateria() {
  const { id } = useParams();
  const { datos, setDatos, fallo, recargar } = useDatos<DetalleMateria>(`/api/materias/${id}`, (d) => d.materiales.some(leyendo));
  return (
    <>
      <Volver a="/cursada">Volver a mi cursada</Volver>
      {datos ? (
        <Detalle key={datos.materia.id} datos={datos} setDatos={setDatos} recargar={recargar} />
      ) : (
        <Estado
          fallo={fallo}
          reintentar={recargar}
          esqueleto={
            <Esqueleto que="Abriendo la materia…">
              <Hueso className="mb-9 h-12 w-64" />
              <div className="mb-7 flex gap-3">
                <Hueso className="h-12 w-28 rounded-full" />
                <Hueso className="h-12 w-36 rounded-full" />
              </div>
              <Tarjetas />
            </Esqueleto>
          }
        />
      )}
    </>
  );
}

type Parte = 'ideas' | 'materiales' | 'palabras';

function Detalle({
  datos,
  setDatos,
  recargar,
}: {
  datos: DetalleMateria;
  setDatos: React.Dispatch<React.SetStateAction<DetalleMateria | null>>;
  recargar: () => void;
}) {
  const { materia, materiales, ideas, terminos } = datos;
  // Se decide al entrar: si cambiara sola al terminar de leer, le movería la pantalla.
  const [parte, setParte] = useState<Parte>(ideas.length ? 'ideas' : 'materiales');
  const [abierto, setAbierto] = useState<'editar' | 'agregar' | null>(null);
  const ir = useNavigate();
  const enLectura = materiales.some(leyendo);

  const intentar = async (accion: () => Promise<unknown>) => {
    try {
      await accion();
      return true;
    } catch {
      avisarError('No se guardó el último cambio', 'Revisá la conexión y probá de nuevo.');
      return false;
    }
  };

  const resolverIdea = async (i: Idea, estado: 'GUARDADA' | 'DESCARTADA') => {
    if (!(await intentar(() => cambiarIdea(i.id, { estado })))) return;
    setDatos((d) => d && { ...d, ideas: d.ideas.filter((x) => x.id !== i.id) });
    if (estado === 'GUARDADA')
      avisar('Idea guardada', { dibujo: 'idea', acciones: [{ texto: 'Ver mis ideas', a: '/cursada/ideas' }] });
  };

  const resolver = async (lista: Termino[], aprobar: boolean) => {
    for (const t of lista) {
      if (!(await intentar(() => resolverTermino(t.id, aprobar)))) return;
      setDatos((d) => d && { ...d, terminos: d.terminos.filter((x) => x.id !== t.id) });
    }
    if (aprobar)
      avisar(lista.length === 1 ? `Sumaste "${lista[0]!.termino}" al glosario` : `Sumaste ${lista.length} palabras al glosario`, { dibujo: 'libros' });
  };

  const borrar = async () => {
    const si = await confirmar({
      titulo: `¿Borrar "${materia.nombre}"?`,
      detalle: 'Se borran también sus materiales. Las ideas que guardaste quedan. No se puede deshacer.',
      accion: 'Borrar materia',
    });
    if (!si || !(await intentar(() => borrarMateria(materia.id)))) return;
    avisar(`Borraste "${materia.nombre}"`);
    void ir('/cursada');
  };

  const quitar = async (m: Material) => {
    const si = await confirmar({
      titulo: `¿Borrar "${m.titulo}"?`,
      detalle: 'Se van también las ideas y palabras que no revisaste. No se puede deshacer.',
      accion: 'Borrar material',
    });
    if (si && (await intentar(() => borrarMaterial(m.id)))) recargar();
  };

  return (
    <>
      <header className="mb-8 flex items-stretch gap-4">
        <span aria-hidden className={`w-3 shrink-0 rounded-full ${tapa(materia.id)}`} />
        <div className="min-w-0 flex-1 py-1">
          <h1 className="font-titulo text-4xl font-bold tracking-tight wrap-anywhere lg:text-5xl">{materia.nombre}</h1>
          {(materia.periodo || materia.enfoque) && (
            <p className="mt-1 text-lg text-tinta-suave">{[materia.periodo, materia.enfoque].filter(Boolean).join(', ')}</p>
          )}
        </div>
        <div className="flex shrink-0 items-start">
          <button type="button" aria-label="Editar datos" title="Editar datos" onClick={() => setAbierto('editar')} className={BOTON_REDONDO}>
            <Pencil aria-hidden size={22} />
          </button>
          <button type="button" aria-label="Borrar materia" title="Borrar materia" onClick={() => void borrar()} className={BOTON_REDONDO}>
            <Trash2 aria-hidden size={22} />
          </button>
        </div>
      </header>

      {materiales.length === 0 ? (
        <section className="max-w-xl rounded-[2rem] bg-hoja p-6 md:p-8">
          <h2 className="mb-1 font-titulo text-2xl font-bold">Cargale el primer material</h2>
          <p className="mb-6 text-lg leading-relaxed text-tinta-suave">
            Con el programa alcanza para empezar: de ahí salen ideas para tus videos.
          </p>
          <AgregarMaterial materia={materia.id} tipoInicial="PROGRAMA" alAgregar={recargar} />
        </section>
      ) : (
        <>
          <div role="group" aria-label="Qué ver" className="mb-7 flex flex-wrap gap-x-1 gap-y-2 md:gap-x-3">
            <Solapa activa={parte === 'ideas'} cantidad={ideas.length} alTocar={() => setParte('ideas')}>Ideas</Solapa>
            <Solapa activa={parte === 'materiales'} cantidad={materiales.length} alTocar={() => setParte('materiales')}>Materiales</Solapa>
            <Solapa activa={parte === 'palabras'} cantidad={terminos.length} alTocar={() => setParte('palabras')}>Palabras</Solapa>
          </div>

          {parte === 'ideas' && (
            <section aria-label="Ideas para revisar">
              {ideas.length > 0 && (
                <ul className="grid items-start gap-4 md:grid-cols-2">
                  {ideas.map((i) => (
                    <TarjetaIdea key={i.id} idea={{ ...i, materia: null }}>
                      <button type="button" onClick={() => void resolverIdea(i, 'GUARDADA')} className={BOTON_LLENO}>Guardar</button>
                      <button type="button" onClick={() => void resolverIdea(i, 'DESCARTADA')} className="min-h-12 cursor-pointer px-2 text-lg text-tinta-suave hover:text-tinta">
                        Descartar
                      </button>
                    </TarjetaIdea>
                  ))}
                </ul>
              )}
              {enLectura ? (
                <div className={ideas.length ? 'mt-4' : ''}>
                  <Esqueleto que="Buscando ideas en lo que cargaste…">
                    <Tarjetas cuantas={2} />
                  </Esqueleto>
                </div>
              ) : (
                ideas.length === 0 && (
                  <Nada dibujo="objetivo" titulo="Ya revisaste todas">
                    Las que guardaste están en <Link to="/cursada/ideas" className="text-acento underline underline-offset-4">Mis ideas</Link>.
                    Con otro material salen nuevas.
                  </Nada>
                )
              )}
            </section>
          )}

          {parte === 'materiales' && (
            <section aria-label="Materiales">
              <ul className="mb-5 grid gap-3">
                {materiales.map((m) => (
                  <li key={m.id} className="flex items-center gap-4 rounded-3xl bg-hoja py-4 pr-2 pl-5">
                    <FileText aria-hidden size={30} strokeWidth={1.7} className="hidden shrink-0 text-acento sm:block" />
                    <div className="min-w-0 flex-1">
                      <Link to={`/cursada/material/${m.id}`} className="font-titulo text-xl leading-snug font-semibold wrap-anywhere hover:text-acento hover:underline hover:underline-offset-4">
                        {m.titulo}
                      </Link>
                      <p className={m.estado === 'ERROR' ? 'text-corrector' : 'text-tinta-suave'}>{situacion(m)}</p>
                      {leyendo(m) && <Hueso className="mt-2.5 h-2 max-w-56" />}
                      {m.estado === 'ERROR' && (
                        <button type="button" onClick={() => void intentar(() => reintentarMaterial(m.id)).then(recargar)} className={`${BOTON_BORDE} mt-3`}>
                          Reintentar
                        </button>
                      )}
                    </div>
                    <button type="button" aria-label={`Borrar ${m.titulo}`} title="Borrar" onClick={() => void quitar(m)} className={BOTON_REDONDO}>
                      <Trash2 aria-hidden size={22} />
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => setAbierto('agregar')} className={BOTON_LLENO}>
                <Plus aria-hidden size={22} strokeWidth={2.6} />
                Agregar material
              </button>
            </section>
          )}

          {parte === 'palabras' && (
            <section aria-label="Palabras para el glosario">
              {terminos.length > 0 ? (
                <>
                  <p className="mb-5 max-w-[55ch] text-lg leading-relaxed text-tinta-suave">
                    Sumá las que digas en tus videos, así los subtítulos las escriben bien.
                  </p>
                  <Sugeridos terminos={terminos} alResolver={(lista, aprobar) => void resolver(lista, aprobar)} />
                </>
              ) : (
                <Nada dibujo="libros" titulo="No hay palabras nuevas">
                  Las que ya sumaste están en el <Link to="/videos/glosario" className="text-acento underline underline-offset-4">glosario</Link>.
                </Nada>
              )}
            </section>
          )}
        </>
      )}

      {abierto === 'editar' && (
        <Dialogo titulo="Editar materia" alCerrar={() => setAbierto(null)}>
          <FormularioMateria
            inicial={materia}
            accion="Guardar cambios"
            alCancelar={() => setAbierto(null)}
            alGuardar={async (d) => {
              const nueva = await cambiarMateria(materia.id, d);
              setDatos((x) => x && { ...x, materia: nueva });
              setAbierto(null);
            }}
          />
        </Dialogo>
      )}
      {abierto === 'agregar' && (
        <Dialogo titulo="Agregar material" alCerrar={() => setAbierto(null)}>
          <AgregarMaterial
            materia={materia.id}
            tipoInicial="APUNTE"
            alAgregar={() => {
              setAbierto(null);
              recargar();
              avisar('Ya lo tengo', { dibujo: 'libros', detalle: 'La IA lo está leyendo. En un rato vas a ver ideas nuevas.' });
            }}
          />
        </Dialogo>
      )}
    </>
  );
}

function Solapa({ activa, cantidad, alTocar, children }: { activa: boolean; cantidad: number; alTocar: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={activa}
      onClick={alTocar}
      className="inline-flex min-h-12 cursor-pointer items-center gap-1.5 rounded-full px-3 font-titulo text-lg font-semibold text-tinta-suave hover:bg-hoja aria-pressed:bg-marca aria-pressed:text-trazo md:px-5"
    >
      {children}
      {cantidad > 0 && <span className="font-extrabold tabular-nums">{cantidad}</span>}
    </button>
  );
}

function Nada({ dibujo, titulo, children }: { dibujo: string; titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex max-w-xl items-center gap-5 rounded-3xl bg-hoja p-6">
      <img src={`/api/stickers/${dibujo}.png`} alt="" className="size-16 shrink-0" />
      <div>
        <h2 className="font-titulo text-xl font-bold">{titulo}</h2>
        <p className="leading-relaxed text-tinta-suave">{children}</p>
      </div>
    </div>
  );
}

function situacion(m: Material): string {
  if (m.estado === 'ERROR') return m.error ?? 'No se pudo leer.';
  const datos = [TIPOS[m.tipo], m.paginas && cuantos(m.paginas, 'página', 'páginas')].filter(Boolean).join(', ');
  if (leyendo(m)) return `${datos}. La IA lo está leyendo…`;
  return `${datos}. Encontré ${cuantos(m.unidades ?? 0, 'unidad', 'unidades')}, ${cuantos(m.ideas ?? 0, 'idea', 'ideas')} y ${cuantos(m.terminos ?? 0, 'término', 'términos')}.`;
}
