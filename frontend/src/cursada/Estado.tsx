import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { BOTON_LLENO } from '../comun/botones';

/** Lo que se ve mientras no hay datos: la forma de la pantalla o, si falló, qué hacer. */
export function Estado({ fallo, reintentar, esqueleto }: { fallo: boolean; reintentar: () => void; esqueleto: ReactNode }) {
  if (!fallo) return esqueleto;
  return (
    <div role="alert" className="max-w-[34ch]">
      <p className="mb-5 text-lg leading-relaxed">No se pudo abrir. Fijate que la computadora esté prendida y conectada.</p>
      <button type="button" onClick={reintentar} className={BOTON_LLENO}>
        Reintentar
      </button>
    </div>
  );
}

export function Volver({ a, children }: { a: string; children: string }) {
  return (
    <Link to={a} className="mb-3 inline-flex min-h-12 items-center gap-2 self-start text-lg text-tinta-suave hover:text-acento">
      <ArrowLeft aria-hidden size={20} />
      {children}
    </Link>
  );
}
