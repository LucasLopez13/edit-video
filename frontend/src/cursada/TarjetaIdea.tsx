import type { ReactNode } from 'react';
import { ANGULOS, type Idea } from './api';

/** Una idea para un video. Abajo van las acciones, que cambian según la pantalla. */
export function TarjetaIdea({ idea: i, detalle, children }: { idea: Idea; detalle?: ReactNode; children: ReactNode }) {
  const origen = [i.materia, i.unidad].filter(Boolean).join(', ');
  const hecha = i.estado === 'GRABADA';
  return (
    <li className="flex flex-col rounded-3xl bg-hoja p-6">
      <p className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="resaltado mx-0 font-titulo font-semibold">{ANGULOS[i.angulo]}</span>
        {hecha && <span className="text-tinta-suave">ya grabada</span>}
      </p>
      <h2 className={`font-titulo text-xl leading-snug font-bold wrap-anywhere ${hecha ? 'text-tinta-suave' : ''}`}>{i.titulo}</h2>
      {i.descripcion && <p className="mt-2 text-lg leading-relaxed whitespace-pre-line">{i.descripcion}</p>}
      {origen && <p className="mt-2 leading-snug text-tinta-suave">{origen}</p>}
      {detalle}
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">{children}</div>
    </li>
  );
}
