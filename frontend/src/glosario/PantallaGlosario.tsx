import { X } from 'lucide-react';
import { type FormEvent, useEffect, useState } from 'react';
import { avisar, avisarError } from '../comun/avisos';
import { Esqueleto, Hueso, veces } from '../comun/Esqueleto';
import { Volver } from '../cursada/Estado';
import { Pantalla } from '../comun/Pantalla';
import { BOTON_LLENO } from '../comun/botones';
import { resolverTermino, type Termino } from '../cursada/api';
import { useDatos } from '../cursada/useDatos';
import { Sugeridos } from './Sugeridos';

const alfabetico = (a: Termino, b: Termino) => a.termino.localeCompare(b.termino, 'es');

export function PantallaGlosario() {
  const [terminos, setTerminos] = useState<Termino[] | null>(null);
  const [nuevo, setNuevo] = useState('');
  const [fallo, setFallo] = useState(false);
  const { datos: sugeridos, setDatos: setSugeridos } = useDatos<Termino[]>('/api/glosario/sugeridos');

  useEffect(() => {
    const control = new AbortController();
    fetch('/api/glosario', { signal: control.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((lista: Termino[]) => setTerminos(lista.sort(alfabetico)))
      .catch(() => {
        if (!control.signal.aborted) setFallo(true);
      });
    return () => control.abort();
  }, []);

  const agregar = async (e: FormEvent) => {
    e.preventDefault();
    const termino = nuevo.trim();
    if (!termino) return;
    try {
      const r = await fetch('/api/glosario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ termino }),
      });
      if (r.status === 409) {
        avisar(`"${termino}" ya estaba en el glosario.`, { dibujo: 'libros' });
        return;
      }
      if (!r.ok) throw new Error(String(r.status));
      const creado: Termino = await r.json();
      setTerminos((t) => [...(t ?? []), creado].sort(alfabetico));
      setNuevo('');
    } catch {
      avisarError('No se pudo agregar', 'Revisá la conexión y probá de nuevo.');
    }
  };

  const quitar = async (t: Termino) => {
    try {
      const r = await fetch(`/api/glosario/${t.id}`, { method: 'DELETE' });
      if (!r.ok) throw new Error(String(r.status));
      setTerminos((lista) => lista?.filter((x) => x.id !== t.id) ?? null);
    } catch {
      avisarError('No se pudo quitar', 'Revisá la conexión y probá de nuevo.');
    }
  };

  const resolver = async (lista: Termino[], aprobar: boolean) => {
    try {
      for (const t of lista) {
        await resolverTermino(t.id, aprobar);
        setSugeridos((l) => l && l.filter((x) => x.id !== t.id));
        if (aprobar) setTerminos((l) => [...(l ?? []), t].sort(alfabetico));
      }
    } catch {
      avisarError('No se guardó el último cambio', 'Revisá la conexión y probá de nuevo.');
    }
  };

  return (
    <>
      <Volver a="/videos">Volver a mis videos</Volver>
      <Pantalla titulo="Glosario">
        <p className="mb-6 max-w-[50ch] text-lg leading-relaxed text-tinta-suave">
          Autores y términos que usás en tus videos. Ayudan a que los subtítulos los escriban bien. Los cambios valen para
          los próximos videos que subas.
        </p>
        <form onSubmit={agregar} className="mb-8 flex max-w-md flex-wrap gap-3">
          <input
            value={nuevo}
            onChange={(e) => setNuevo(e.target.value)}
            maxLength={60}
            aria-label="Palabra nueva"
            placeholder="Por ejemplo, holding"
            autoComplete="off"
            className="min-h-12 min-w-0 flex-1 rounded-full border-2 border-borde bg-hoja px-5 text-lg placeholder:text-tinta-suave"
          />
          <button type="submit" className={BOTON_LLENO}>
            Agregar
          </button>
        </form>
        {fallo && (
          <p role="alert" className="text-lg text-corrector">No se pudo cargar el glosario. Revisá la conexión y volvé a entrar.</p>
        )}
        {!terminos && !fallo && (
          <Esqueleto que="Cargando el glosario…" className="flex flex-wrap gap-2 lg:max-w-3xl">
            {veces(14, (i) => (
              <Hueso key={i} className={`h-12 rounded-full! ${['w-32', 'w-44', 'w-28', 'w-36'][i % 4]}`} />
            ))}
          </Esqueleto>
        )}
        {sugeridos && sugeridos.length > 0 && (
          <section className="mb-10 lg:max-w-3xl">
            <h2 className="mb-4 font-titulo text-2xl font-semibold">Propuestas del chat</h2>
            <Sugeridos terminos={sugeridos} alResolver={(lista, aprobar) => void resolver(lista, aprobar)} />
          </section>
        )}
        {terminos && (
          <ul className="flex flex-wrap gap-2 lg:max-w-3xl">
            {terminos.map((t) => (
              <li key={t.id} className="flex items-center rounded-full border-2 border-borde bg-hoja pl-4 text-lg">
                {t.termino}
                <button
                  type="button"
                  aria-label={`Quitar ${t.termino}`}
                  title="Quitar"
                  onClick={() => void quitar(t)}
                  className="grid size-11 cursor-pointer place-items-center rounded-full text-tinta-suave hover:text-corrector"
                >
                  <X aria-hidden size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Pantalla>
    </>
  );
}
