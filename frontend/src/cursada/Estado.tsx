import { Link } from 'react-router';
import { BOTON_LLENO, BOTON_TEXTO } from '../comun/botones';

/** Lo que se ve mientras no hay datos. */
export function Estado({ fallo, reintentar }: { fallo: boolean; reintentar: () => void }) {
  if (!fallo) return <p role="status" className="text-lg text-tinta-suave">Cargando…</p>;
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
    <Link to={a} className={`${BOTON_TEXTO} mb-4 text-lg`}>
      {children}
    </Link>
  );
}
