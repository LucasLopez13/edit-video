import { useParams } from 'react-router';
import { Esqueleto, Hueso, veces } from '../comun/Esqueleto';
import { Pantalla } from '../comun/Pantalla';
import { type DetalleMaterial, TIPOS } from './api';
import { Estado, Volver } from './Estado';
import { useDatos } from './useDatos';

const Lectura = ({ que }: { que: string }) => (
  <Esqueleto que={que} className="max-w-3xl">
    {veces(4, (i) => (
      <Hueso key={i} className={`mb-3 h-4 ${i === 3 ? 'w-1/2' : 'w-full'}`} />
    ))}
    {veces(2, (i) => (
      <Hueso key={i} className="mt-5 h-44 w-full rounded-3xl!" />
    ))}
  </Esqueleto>
);

/** Lo que la IA entendió de un material. */
export function PantallaMaterial() {
  const { id } = useParams();
  const { datos, fallo, recargar } = useDatos<DetalleMaterial>(
    `/api/materiales/${id}`,
    (d) => d.material.estado === 'PENDIENTE' || d.material.estado === 'LEYENDO',
  );
  if (!datos) {
    return (
      <>
        <Volver a="/cursada">Volver a mi cursada</Volver>
        <Estado
          fallo={fallo}
          reintentar={recargar}
          esqueleto={
            <>
              <Hueso className="esqueleto mb-9 h-12 w-72" />
              <Lectura que="Abriendo el material…" />
            </>
          }
        />
      </>
    );
  }
  const { material, lectura, secciones } = datos;
  return (
    <>
      <Volver a={`/cursada/${material.materiaId}`}>Volver a la materia</Volver>
      <Pantalla titulo={material.titulo}>
        <div className="max-w-3xl">
          {material.error && !lectura && <p role="status" className="text-lg text-corrector">{material.error}</p>}
          {!material.error && !lectura && (
            <>
              <p className="mb-6 text-lg text-tinta-suave">La IA lo está leyendo. Podés salir: sigue sola.</p>
              <Lectura que="La IA lo está leyendo…" />
            </>
          )}
          {lectura && (
            <>
              <p className="max-w-[65ch] text-lg leading-relaxed">{lectura.resumen}</p>
              <div className="mt-8 grid gap-4">
                {lectura.unidades.map((u, i) => (
                  <section key={i} className="rounded-3xl bg-hoja p-6 md:p-7">
                    <h2 className="font-titulo text-2xl leading-snug font-bold wrap-anywhere">{u.titulo}</h2>
                    <p className="mt-2 max-w-[65ch] text-lg leading-relaxed">{u.resumen}</p>
                    {u.temas.length > 0 && (
                      <ul className="mt-4 flex flex-wrap gap-2">
                        {u.temas.map((t, j) => (
                          <li key={j} className="rounded-2xl bg-papel px-3.5 py-1.5 leading-snug">{t}</li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
            </>
          )}
          <details className="mt-8">
            <summary className="min-h-12 cursor-pointer text-lg text-acento">
              Cómo quedó dividido el texto ({secciones.length})
            </summary>
            <p className="text-tinta-suave">{TIPOS[material.tipo]}. El chat cita estas partes cuando usa el material.</p>
            <ul className="mt-2 list-disc pl-6 text-tinta-suave">
              {secciones.map((s, i) => (
                <li key={i}>
                  {s.titulo}
                  {s.pagina && `, página ${s.pagina}`}
                </li>
              ))}
            </ul>
          </details>
        </div>
      </Pantalla>
    </>
  );
}
