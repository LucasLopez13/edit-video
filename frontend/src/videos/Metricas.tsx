import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Esqueleto, Hueso, veces } from '../comun/Esqueleto';
import { type Metricas as Datos, verMetricas } from './api';

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** 45 s, 3 min 20 s, 1 h 5 min. */
export function tiempo(segundos: number) {
  const s = Math.round(segundos);
  if (s < 60) return `${s} s`;
  if (s < 3600) return `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}`;
  return `${Math.floor(s / 3600)} h${Math.floor((s % 3600) / 60) ? ` ${Math.floor((s % 3600) / 60)} min` : ''}`;
}

const PANEL = 'order-1 mt-8 rounded-[2rem] bg-hoja px-6 py-6 md:order-none md:mt-0 md:mb-7 lg:mb-10 lg:px-8';

export const MetricasHueso = () => (
  <div className={PANEL}>
    <Esqueleto que="Cargando cómo venís…" className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
      {veces(4, (i) => (
        <div key={i}>
          <Hueso className="h-10 w-20 lg:h-12" />
          <Hueso className="mt-3 h-5 w-32 max-w-full" />
          <Hueso className="mt-2 h-4 w-24" />
        </div>
      ))}
    </Esqueleto>
  </div>
);

/** Cómo viene: lo que ya hizo y lo que tiene para seguir. */
export function Metricas() {
  const [m, setM] = useState<Datos | null>(null);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    const control = new AbortController();
    verMetricas(control.signal)
      .then(setM)
      .catch(() => {
        // Acompaña a la lista: si no se puede consultar, la pantalla sigue sin esto.
        if (!control.signal.aborted) setFallo(true);
      });
    return () => control.abort();
  }, []);

  if (!m) return fallo ? null : <MetricasHueso />;
  return (
    <section aria-label="Cómo venís" className={PANEL}>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-6 lg:grid-cols-4">
        <Numero valor={m.terminados} nombre={m.terminados === 1 ? 'video terminado' : 'videos terminados'}>
          {m.terminados > 0 && `${tiempo(m.duracion)} para publicar`}
        </Numero>
        <Numero valor={tiempo(m.silencio)} nombre="de silencios afuera">
          que no tuviste que cortar
        </Numero>
        <Numero valor={m.porGrabar} nombre={m.porGrabar === 1 ? 'idea por grabar' : 'ideas por grabar'}>
          <Link to="/cursada/ideas" className="text-acento underline underline-offset-4">Ver mis ideas</Link>
        </Numero>
        <Numero valor={m.apuntes} nombre={m.apuntes === 1 ? 'material leído' : 'materiales leídos'}>
          {m.materias > 0 ? (
            `de ${cuantos(m.materias, 'materia', 'materias')}`
          ) : (
            <Link to="/cursada" className="text-acento underline underline-offset-4">Sumar una materia</Link>
          )}
        </Numero>
      </dl>
      {m.proxima && (
        <p className="mt-6 border-t border-borde pt-4 text-lg leading-relaxed">
          Para grabar: <strong className="font-bold">{m.proxima.titulo}</strong>
          {m.proxima.materia && <span className="text-tinta-suave"> ({m.proxima.materia})</span>}
        </p>
      )}
    </section>
  );
}

function Numero({ valor, nombre, children }: { valor: number | string; nombre: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col-reverse justify-end">
      <dt>
        <span className="block text-lg leading-snug">{nombre}</span>
        <span className="text-tinta-suave">{children}</span>
      </dt>
      <dd className="mb-1 font-titulo text-4xl leading-none font-extrabold text-acento lg:text-5xl">{valor}</dd>
    </div>
  );
}
