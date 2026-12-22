import { Upload } from 'lucide-react';
import { useState } from 'react';
import { BOTON_BORDE, BOTON_LLENO, CAMPO } from '../comun/botones';
import { NOMBRE_MAXIMO } from './NombreVideo';
import { cancelar, cerrarError, descartar, MINUTOS_MAXIMOS, nombrar, pausar, peso, seguir, subir, useSubida } from './subida';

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

  if (s.fase === 'nombrar') return <Nombrar archivo={s.nombre} />;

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

function Nombrar({ archivo }: { archivo: string }) {
  const [titulo, setTitulo] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        nombrar(titulo);
      }}
      className="max-w-md"
    >
      <label className="block">
        <span className="mb-2 block font-titulo text-2xl font-semibold">¿Qué nombre le ponés?</span>
        <input
          autoFocus
          value={titulo}
          maxLength={NOMBRE_MAXIMO}
          placeholder="Ej.: Qué es el apego"
          autoComplete="off"
          enterKeyHint="go"
          onChange={(e) => setTitulo(e.target.value)}
          className={CAMPO}
        />
      </label>
      <p className="mt-2 text-tinta-suave wrap-anywhere">Si lo dejás vacío, queda "{archivo}".</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="submit" className={BOTON_LLENO}>
          Subir
        </button>
        <button type="button" onClick={descartar} className={BOTON_BORDE}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
