import { Trash2 } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { BOTON_BORDE, BOTON_TEXTO } from '../comun/botones';
import { Pantalla } from '../comun/Pantalla';
import { Sugeridos } from '../glosario/Sugeridos';
import { AgregarMaterial } from './AgregarMaterial';
import {
  ANGULOS,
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
import { Estado, Volver } from './Estado';
import { FormularioMateria } from './FormularioMateria';
import { useDatos } from './useDatos';

const leyendo = (m: Material) => m.estado === 'PENDIENTE' || m.estado === 'LEYENDO';
const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

export function PantallaMateria() {
  const { id } = useParams();
  const { datos, setDatos, fallo, recargar } = useDatos<DetalleMateria>(`/api/materias/${id}`, (d) => d.materiales.some(leyendo));
  const [editando, setEditando] = useState(false);
  const [aviso, setAviso] = useState('');
  const ir = useNavigate();

  if (!datos) {
    return (
      <>
        <Volver a="/cursada">Volver a mi cursada</Volver>
        <Estado fallo={fallo} reintentar={recargar} />
      </>
    );
  }
  const { materia, materiales, ideas, terminos } = datos;

  const intentar = async (accion: () => Promise<unknown>) => {
    setAviso('');
    try {
      await accion();
      return true;
    } catch {
      setAviso('No se guardó el último cambio. Revisá la conexión y probá de nuevo.');
      return false;
    }
  };

  const resolverIdea = async (i: Idea, estado: 'GUARDADA' | 'DESCARTADA') => {
    if (await intentar(() => cambiarIdea(i.id, { estado })))
      setDatos((d) => d && { ...d, ideas: d.ideas.filter((x) => x.id !== i.id) });
  };

  const resolver = async (lista: Termino[], aprobar: boolean) => {
    for (const t of lista) {
      if (!(await intentar(() => resolverTermino(t.id, aprobar)))) return;
      setDatos((d) => d && { ...d, terminos: d.terminos.filter((x) => x.id !== t.id) });
    }
  };

  const borrar = async () => {
    if (!confirm(`¿Borrar "${materia.nombre}" con todos sus materiales? Tus ideas guardadas quedan. No se puede deshacer.`)) return;
    if (await intentar(() => borrarMateria(materia.id))) void ir('/cursada');
  };

  const quitar = async (m: Material) => {
    if (!confirm(`¿Borrar "${m.titulo}"? No se puede deshacer.`)) return;
    if (await intentar(() => borrarMaterial(m.id))) recargar();
  };

  return (
    <>
      <Volver a="/cursada">Volver a mi cursada</Volver>
      <Pantalla titulo={materia.nombre}>
        {editando ? (
          <div className="mb-10">
            <FormularioMateria
              inicial={materia}
              accion="Guardar cambios"
              alCancelar={() => setEditando(false)}
              alGuardar={async (d) => {
                const nueva = await cambiarMateria(materia.id, d);
                setDatos((x) => x && { ...x, materia: nueva });
                setEditando(false);
              }}
            />
          </div>
        ) : (
          <div className="-mt-4 mb-8 lg:-mt-8">
            <p className="text-lg text-tinta-suave">{[materia.periodo, materia.enfoque].filter(Boolean).join(', ')}</p>
            <div className="flex gap-6">
              <button type="button" onClick={() => setEditando(true)} className={BOTON_TEXTO}>Editar datos</button>
              <button type="button" onClick={() => void borrar()} className={BOTON_TEXTO}>Borrar materia</button>
            </div>
          </div>
        )}

        <p role="status" className="text-lg text-corrector">{aviso}</p>

        <div className="flex flex-col gap-12">
          <Bloque titulo="Materiales">
            {materiales.length > 0 && (
              <ul className="mb-6 divide-y divide-borde border-y border-borde">
                {materiales.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-4">
                    <div className="min-w-0 flex-1">
                      <Link to={`/cursada/material/${m.id}`} className="font-titulo text-xl font-semibold wrap-anywhere text-acento underline underline-offset-4">
                        {m.titulo}
                      </Link>
                      <p className={m.estado === 'ERROR' ? 'text-corrector' : 'text-tinta-suave'}>{situacion(m)}</p>
                      {m.estado === 'ERROR' && (
                        <button
                          type="button"
                          onClick={() => void intentar(() => reintentarMaterial(m.id)).then(recargar)}
                          className={`${BOTON_BORDE} mt-3`}
                        >
                          Reintentar
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Borrar ${m.titulo}`}
                      title="Borrar"
                      onClick={() => void quitar(m)}
                      className="grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-tinta-suave hover:bg-hoja hover:text-corrector"
                    >
                      <Trash2 aria-hidden size={22} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <AgregarMaterial materia={materia.id} tipoInicial={materiales.length ? 'APUNTE' : 'PROGRAMA'} alAgregar={recargar} />
          </Bloque>

          {ideas.length > 0 && (
            <Bloque titulo="Ideas para revisar">
              <ul className="divide-y divide-borde border-y border-borde">
                {ideas.map((i) => (
                  <li key={i.id} className="py-5">
                    <h3 className="font-titulo text-xl leading-snug font-semibold wrap-anywhere">{i.titulo}</h3>
                    <p className="mt-1 max-w-[60ch] text-lg leading-relaxed">{i.descripcion}</p>
                    <p className="mt-1 text-tinta-suave">
                      {ANGULOS[i.angulo]}
                      {i.unidad && `. Sale de ${i.unidad}`}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-6">
                      <button type="button" onClick={() => void resolverIdea(i, 'GUARDADA')} className={BOTON_BORDE}>Guardar</button>
                      <button type="button" onClick={() => void resolverIdea(i, 'DESCARTADA')} className={BOTON_TEXTO}>Descartar</button>
                    </div>
                  </li>
                ))}
              </ul>
            </Bloque>
          )}
          <p className="-mt-6">
            <Link to="/cursada/ideas" className={`${BOTON_TEXTO} text-lg`}>Mis ideas guardadas</Link>
          </p>

          {terminos.length > 0 && (
            <Bloque titulo="Palabras para el glosario">
              <p className="mb-4 max-w-[55ch] text-lg leading-relaxed text-tinta-suave">
                Sumá las que digas en tus videos, así los subtítulos las escriben bien.
              </p>
              <Sugeridos terminos={terminos} alResolver={(lista, aprobar) => void resolver(lista, aprobar)} />
            </Bloque>
          )}
        </div>
      </Pantalla>
    </>
  );
}

function situacion(m: Material): string {
  if (m.estado === 'ERROR') return m.error ?? 'No se pudo leer.';
  const datos = [TIPOS[m.tipo], m.paginas && cuenta(m.paginas, 'página', 'páginas')].filter(Boolean).join(', ');
  if (leyendo(m)) return `${datos}. La IA lo está leyendo…`;
  return `${datos}. Encontré ${cuenta(m.unidades ?? 0, 'unidad', 'unidades')}, ${cuenta(m.ideas ?? 0, 'idea', 'ideas')} y ${cuenta(m.terminos ?? 0, 'término', 'términos')}.`;
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="lg:max-w-3xl">
      <h2 className="mb-4 font-titulo text-2xl font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}
