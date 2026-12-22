import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { Hueso } from '../comun/Esqueleto';
import type { Materia } from './api';

const TAPAS = ['bg-escenario', 'bg-marca', 'bg-acento'];
/** La misma materia tiene siempre la misma tapa. */
export const tapa = (id: number) => TAPAS[id % TAPAS.length]!;

export const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

const FORMA = 'relative aspect-4/5 w-full rounded-l-lg rounded-r-3xl';

export function Estante({ children }: { children: ReactNode }) {
  return <ul className="grid grid-cols-2 gap-x-5 gap-y-8 md:grid-cols-3 md:gap-x-8 xl:grid-cols-4">{children}</ul>;
}

/** Cada materia es un cuaderno, con su etiqueta. */
export function Cuaderno({ materia: m }: { materia: Materia }) {
  return (
    <li>
      <Link to={`/cursada/${m.id}`} className="group block">
        <span className={`${FORMA} ${tapa(m.id)} block overflow-hidden transition-transform duration-150 group-hover:-translate-y-1 group-active:translate-y-0 motion-reduce:transition-none`}>
          {/* Lomo y elástico */}
          <span aria-hidden className="absolute inset-y-0 left-0 w-3.5 bg-trazo/25" />
          <span aria-hidden className="absolute inset-y-0 right-5 w-1.5 bg-trazo/25" />
          <span className="absolute inset-x-0 top-[14%] mr-8 ml-5.5 flex min-h-[38%] flex-col justify-center rounded-lg bg-hoja px-2.5 py-2.5 xl:px-4">
            <span className="line-clamp-4 font-titulo text-lg leading-tight font-bold hyphens-auto wrap-anywhere text-tinta xl:text-xl">{m.nombre}</span>
            {m.periodo && <span className="mt-1 line-clamp-2 text-sm leading-snug text-tinta-suave">{m.periodo}</span>}
          </span>
        </span>
        <span className="mt-3 block leading-snug text-tinta-suave">
          {m.materiales === 0 ? 'Sin materiales' : cuantos(m.materiales, 'material', 'materiales')}
        </span>
        {m.porRevisar > 0 && (
          <span className="block leading-snug font-bold text-acento">{cuantos(m.porRevisar, 'idea nueva', 'ideas nuevas')}</span>
        )}
      </Link>
    </li>
  );
}

export function CuadernoNuevo({ alTocar }: { alTocar: () => void }) {
  return (
    <li>
      <button
        type="button"
        onClick={alTocar}
        className={`${FORMA} flex cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed border-borde p-3 font-titulo text-lg leading-tight font-semibold text-acento hover:border-acento hover:bg-hoja`}
      >
        <Plus aria-hidden size={30} strokeWidth={2.4} />
        Agregar materia
      </button>
    </li>
  );
}

export const CuadernoHueso = () => (
  <li>
    <Hueso className="aspect-4/5 w-full rounded-l-lg! rounded-r-3xl!" />
    <Hueso className="mt-3 h-4 w-2/3" />
  </li>
);
