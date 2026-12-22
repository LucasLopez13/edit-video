import type { ReactNode } from 'react';

/** Un pedazo de lo que todavía no llegó. El tamaño se le da con clases. */
export const Hueso = ({ className = '' }: { className?: string }) => <div className={`hueso rounded-xl ${className}`} />;

/** La forma de la pantalla mientras carga. Lo que se lee en voz alta es `que`. */
export function Esqueleto({ que = 'Cargando…', className = '', children }: { que?: string; className?: string; children: ReactNode }) {
  return (
    <div role="status" className="esqueleto">
      <span className="sr-only">{que}</span>
      <div aria-hidden className={className}>{children}</div>
    </div>
  );
}

export const veces = (n: number, uno: (i: number) => ReactNode) => Array.from({ length: n }, (_, i) => uno(i));

/** Una lista con divisiones. */
export const Renglones = ({ cuantos = 3 }: { cuantos?: number }) => (
  <div className="divide-y divide-borde border-y border-borde">
    {veces(cuantos, (i) => (
      <div key={i} className="py-5">
        <Hueso className={`h-6 ${['w-3/5', 'w-2/5', 'w-1/2'][i % 3]}`} />
        <Hueso className="mt-2.5 h-4 w-1/3" />
      </div>
    ))}
  </div>
);

/** Las tarjetas de ideas. */
export const Tarjetas = ({ cuantas = 4 }: { cuantas?: number }) => (
  <div className="grid gap-4 md:grid-cols-2">
    {veces(cuantas, (i) => (
      <div key={i} className="rounded-3xl bg-hoja p-6">
        <Hueso className="h-5 w-28" />
        <Hueso className="mt-4 h-7 w-4/5" />
        <Hueso className="mt-4 h-4 w-full" />
        <Hueso className="mt-2 h-4 w-11/12" />
        <Hueso className="mt-2 h-4 w-2/3" />
      </div>
    ))}
  </div>
);

/** El reproductor a un lado y las opciones al otro. */
export const DeVideo = () => (
  <Esqueleto que="Abriendo el video…" className="flex flex-col gap-8 md:flex-row md:gap-10">
    <Hueso className="mx-auto aspect-9/16 w-[min(16rem,28dvh)] shrink-0 rounded-2xl md:mx-0 md:w-[min(20rem,31dvh)]" />
    <div className="flex-1">
      {veces(3, (i) => (
        <div key={i} className="mb-8">
          <Hueso className="h-7 w-36" />
          <div className="mt-4 flex gap-2">
            <Hueso className="h-11 w-24 rounded-full" />
            <Hueso className="h-11 w-28 rounded-full" />
            <Hueso className="h-11 w-20 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  </Esqueleto>
);
