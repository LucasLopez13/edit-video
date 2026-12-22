import { TriangleAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { type Aviso, cerrarAviso, limpiarAvisos, useAvisos } from './avisos';
import { BOTON_BORDE, BOTON_LLENO } from './botones';
import { Dialogo } from './Dialogo';

const dibujo = (nombre: string) => `/api/stickers/${nombre}.png`;

/** Los avisos y las preguntas de toda la app. Va una sola vez, en App. */
export function PanelAvisos() {
  const { avisos, pregunta } = useAvisos();
  useEffect(() => limpiarAvisos, []);
  return (
    <>
      {/* En el celular van arriba: abajo están el menú y los botones de cada pantalla. */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-30 flex flex-col items-center gap-3 md:left-auto md:right-6 md:items-end lg:top-auto lg:bottom-6"
      >
        {avisos.map((a) => (
          <Tarjeta key={a.id} aviso={a} />
        ))}
      </div>
      {pregunta && (
        <Dialogo key={pregunta.titulo} titulo={pregunta.titulo} conCruz={false} alCerrar={() => pregunta.responder(false)}>
          <div className="mb-6 flex items-center gap-5">
            <img src={dibujo(pregunta.dibujo ?? 'pensando')} alt="" className="size-18 shrink-0" />
            <p className="text-lg leading-relaxed">{pregunta.detalle}</p>
          </div>
          <div className="flex flex-wrap gap-3 md:justify-end">
            <button type="button" autoFocus onClick={() => pregunta.responder(false)} className={`${BOTON_BORDE} flex-auto whitespace-nowrap md:flex-none`}>
              Cancelar
            </button>
            <button type="button" onClick={() => pregunta.responder(true)} className={`${BOTON_LLENO} flex-auto whitespace-nowrap md:flex-none`}>
              {pregunta.accion}
            </button>
          </div>
        </Dialogo>
      )}
    </>
  );
}

const ACCION =
  'inline-flex min-h-11 cursor-pointer items-center font-titulo text-lg font-semibold text-acento underline underline-offset-4';

function Tarjeta({ aviso: a }: { aviso: Aviso }) {
  const [quieto, setQuieto] = useState(false);
  const espera = a.tono === 'error' || a.acciones.length ? 10_000 : 5000;

  // Mientras lo mira o lo está por tocar, no se va.
  useEffect(() => {
    if (quieto) return;
    const reloj = setTimeout(() => cerrarAviso(a.id), espera);
    return () => clearTimeout(reloj);
  }, [a.id, espera, quieto]);

  return (
    <div
      role={a.tono === 'error' ? 'alert' : undefined}
      onPointerEnter={() => setQuieto(true)}
      onPointerLeave={() => setQuieto(false)}
      onFocus={() => setQuieto(true)}
      onBlur={() => setQuieto(false)}
      className={`aviso pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-3xl border-2 bg-hoja py-3 pr-2 pl-4 shadow-lg shadow-trazo/20 md:w-104 ${
        a.tono === 'error' ? 'border-corrector' : 'border-acento'
      }`}
    >
      {a.tono === 'error' ? (
        <TriangleAlert aria-hidden size={28} className="mt-1.5 shrink-0 text-corrector" />
      ) : (
        <img src={dibujo(a.dibujo ?? 'si')} alt="" className="mt-0.5 size-11 shrink-0" />
      )}
      <div className="min-w-0 flex-1 py-1.5">
        <p className="font-titulo text-lg leading-snug font-semibold wrap-anywhere">{a.titulo}</p>
        {a.detalle && <p className="mt-0.5 leading-snug text-tinta-suave">{a.detalle}</p>}
        {a.acciones.length > 0 && (
          <div className="mt-1 -mb-1.5 flex flex-wrap gap-x-5">
            {a.acciones.map((x) =>
              'a' in x ? (
                <Link key={x.texto} to={x.a} onClick={() => cerrarAviso(a.id)} className={ACCION}>{x.texto}</Link>
              ) : (
                <button
                  key={x.texto}
                  type="button"
                  className={ACCION}
                  onClick={() => {
                    cerrarAviso(a.id);
                    x.alTocar();
                  }}
                >
                  {x.texto}
                </button>
              ),
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        aria-label="Cerrar aviso"
        onClick={() => cerrarAviso(a.id)}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-tinta-suave hover:text-tinta"
      >
        <X aria-hidden size={20} />
      </button>
    </div>
  );
}
