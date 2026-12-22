import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Dialogo } from '../comun/Dialogo';
import { Esqueleto, Hueso, veces } from '../comun/Esqueleto';
import { Pantalla, Vacio } from '../comun/Pantalla';
import type { Metricas } from '../videos/api';
import { crearMateria, type DatosMateria, type Materia } from './api';
import { Cuaderno, CuadernoHueso, CuadernoNuevo, Estante } from './Cuaderno';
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
        <Estado
          fallo={fallo}
          reintentar={recargar}
          esqueleto={
            <Esqueleto que="Cargando tus materias…">
              <Hueso className="mb-9 h-22 rounded-3xl!" />
              <Estante>{veces(3, (i) => <CuadernoHueso key={i} />)}</Estante>
            </Esqueleto>
          }
        />
      ) : materias.length === 0 ? (
        <>
          <div className="mb-8">
            <Vacio titulo="Todavía no hay materias">
              Empezá por una y cargale el programa: de ahí salen los temas para tus videos. Los apuntes los podés ir sumando
              de a poco.
            </Vacio>
          </div>
          <FormularioMateria accion="Crear materia" alGuardar={crear} />
          <div className="mt-10">
            <MisIdeas />
          </div>
        </>
      ) : (
        <>
          <div className="mb-9">
            <MisIdeas />
          </div>
          <Estante>
            {materias.map((m) => (
              <Cuaderno key={m.id} materia={m} />
            ))}
            <CuadernoNuevo alTocar={() => setCreando(true)} />
          </Estante>
        </>
      )}
      {creando && (
        <Dialogo titulo="Nueva materia" alCerrar={() => setCreando(false)}>
          <FormularioMateria accion="Crear materia" alGuardar={crear} alCancelar={() => setCreando(false)} />
        </Dialogo>
      )}
      {gasto && gasto.mes > 0 && (
        <p className="mt-10 text-tinta-suave">
          IA este mes: USD {dolares.format(gasto.mes)} de {dolares.format(gasto.tope)}.
        </p>
      )}
    </Pantalla>
  );
}

/** El acceso al banco de ideas, con cuántas esperan. */
function MisIdeas() {
  const n = useDatos<Metricas>('/api/metricas').datos?.porGrabar;
  return (
    <Link to="/cursada/ideas" className="flex items-center gap-4 rounded-3xl border-2 border-transparent bg-hoja py-4 pr-4 pl-5 hover:border-acento">
      <img src="/api/stickers/idea.png" alt="" className="size-14 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-titulo text-xl font-bold">Mis ideas</span>
        <span className="block leading-snug text-tinta-suave">
          {n ? (n === 1 ? 'Tenés 1 para grabar' : `Tenés ${n} para grabar`) : 'Las que guardes de tus materias y las que anotes vos'}
        </span>
      </span>
      <ChevronRight aria-hidden size={26} className="shrink-0 text-acento" />
    </Link>
  );
}
