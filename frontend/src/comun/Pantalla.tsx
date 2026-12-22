import type { ReactNode } from 'react';

export function Pantalla({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <>
      <h1 className="mb-6 font-titulo text-4xl font-bold tracking-tight lg:mb-10 lg:text-5xl">{titulo}</h1>
      {children}
    </>
  );
}

export function Vacio({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="max-w-[34ch]">
      <h2 className="mb-2 font-titulo text-2xl leading-tight font-semibold lg:mb-3 lg:text-4xl">{titulo}</h2>
      <p className="text-lg leading-relaxed text-tinta-suave lg:text-xl">{children}</p>
    </div>
  );
}
