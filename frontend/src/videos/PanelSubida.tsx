import { Upload } from 'lucide-react';
import { cancelar, cerrarError, MINUTOS_MAXIMOS, pausar, peso, seguir, subir, useSubida } from './subida';

const BOTON =
  'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-6 font-titulo text-lg font-semibold';
export const BOTON_LLENO = `${BOTON} bg-acento text-sobre-acento active:bg-tinta`;
export const BOTON_BORDE = `${BOTON} border-2 border-acento text-acento active:bg-hoja`;

/** Elegir un video, o ver cómo va el que se está subiendo. */
export function PanelSubida() {
  const s = useSubida();

  if (s.fase === 'ninguna' || s.fase === 'error') {
    return (
      <div className="max-w-md">
        {s.fase === 'error' && (
          <p role="alert" className="mb-4 text-lg leading-relaxed text-corrector">
            {s.mensaje}
          </p>
        )}
        <label className={`${BOTON_LLENO} has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-acento`}>
          <Upload aria-hidden size={22} strokeWidth={2.4} />
          {s.fase === 'error' ? 'Elegir otro video' : 'Subir un video'}
          <input
            type="file"
            accept="video/*"
            className="sr-only"
            onClick={cerrarError}
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              e.target.value = ''; // Para poder elegir el mismo otra vez.
              if (archivo) void subir(archivo);
            }}
          />
        </label>
        <p className="mt-3 text-tinta-suave">Hasta {MINUTOS_MAXIMOS} minutos y 2 GB.</p>
      </div>
    );
  }

  if (s.fase === 'revisando') {
    return (
      <p role="status" className="text-lg text-tinta-suave">
        Revisando {s.nombre}…
      </p>
    );
  }

  const porcentaje = Math.floor((s.enviado / s.total) * 100);
  return (
    <section aria-label="Subida en curso" className="w-full max-w-md">
      <div className="flex items-end justify-between gap-4">
        <h2 className="min-w-0 font-titulo text-2xl leading-tight font-semibold wrap-anywhere">{s.nombre}</h2>
        <p className="font-titulo text-5xl leading-none font-extrabold text-acento tabular-nums">{porcentaje}%</p>
      </div>
      <div
        role="progressbar"
        aria-label={`Subiendo ${s.nombre}`}
        aria-valuenow={porcentaje}
        aria-valuemin={0}
        aria-valuemax={100}
        className="my-4 h-4 overflow-hidden rounded-full bg-borde/40"
      >
        <div className="h-full rounded-full bg-acento" style={{ width: `${porcentaje}%` }} />
      </div>
      <p role="status" className="mb-5 leading-relaxed text-tinta-suave">
        {s.fase === 'subiendo' && 'Dejá la app abierta y el celular desbloqueado hasta que termine.'}
        {s.fase === 'pausada' && 'En pausa. Lo que ya subió queda guardado.'}
        {s.fase === 'sin-conexion' && 'Se cortó la conexión. Sigue sola desde donde quedó cuando vuelva.'}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {s.fase === 'pausada' ? (
          <>
            <button type="button" onClick={seguir} className={BOTON_LLENO}>
              Seguir
            </button>
            <button type="button" onClick={() => void cancelar()} className={BOTON_BORDE}>
              Cancelar
            </button>
          </>
        ) : (
          <button type="button" onClick={pausar} className={BOTON_BORDE}>
            Pausar
          </button>
        )}
        <span className="text-tinta-suave tabular-nums">
          {peso(s.enviado)} de {peso(s.total)}
        </span>
      </div>
    </section>
  );
}
