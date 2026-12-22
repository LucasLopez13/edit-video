import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BOTON_LLENO, BOTON_TEXTO } from '../comun/botones';
import { Pantalla, Vacio } from '../comun/Pantalla';
import { crearMateria, type DatosMateria, type Materia } from './api';
import { Estado } from './Estado';
import { FormularioMateria } from './FormularioMateria';
import { useDatos } from './useDatos';

const dolares = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function PantallaCursada() {
  const { datos: materias, fallo, recargar } = useDatos<Materia[]>('/api/materias');
  const gasto = useDatos<{ mes: number; tope: number }>('/api/gasto').datos;
  const [creando, setCreando] = useState(false);
  const ir = useNavigate();

  const crear = async (d: DatosMateria) => {
    const m = await crearMateria(d);
    void ir(`/cursada/${m.id}`);
  };

  return (
    <Pantalla titulo="Mi cursada">
      {!materias ? (
        <Estado fallo={fallo} reintentar={recargar} />
      ) : (
        <>
          {materias.length === 0 && (
            <div className="mb-8">
              <Vacio titulo="Todavía no hay materias">
                Empezá por una y cargale el programa: de ahí salen los temas para tus videos. Los apuntes los podés ir sumando
                de a poco.
              </Vacio>
            </div>
          )}
          {materias.length === 0 || creando ? (
            <FormularioMateria accion="Crear materia" alGuardar={crear} alCancelar={materias.length ? () => setCreando(false) : undefined} />
          ) : (
            <button type="button" onClick={() => setCreando(true)} className={BOTON_LLENO}>Agregar una materia</button>
          )}
          {materias.length > 0 && (
            <ul className="mt-8 divide-y divide-borde border-t border-borde lg:max-w-3xl">
              {materias.map((m) => (
                <li key={m.id} className="py-4">
                  <Link to={`/cursada/${m.id}`} className="font-titulo text-xl font-semibold wrap-anywhere text-acento underline underline-offset-4">
                    {m.nombre}
                  </Link>
                  <p className="text-tinta-suave">
                    {m.periodo && `${m.periodo}, `}
                    {m.materiales === 0 ? 'sin materiales' : m.materiales === 1 ? '1 material' : `${m.materiales} materiales`}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-8 text-lg">
            <Link to="/cursada/ideas" className={BOTON_TEXTO}>Mis ideas guardadas</Link>
          </p>
          {gasto && gasto.mes > 0 && (
            <p className="text-tinta-suave">
              IA este mes: USD {dolares.format(gasto.mes)} de {dolares.format(gasto.tope)}.
            </p>
          )}
        </>
      )}
    </Pantalla>
  );
}
