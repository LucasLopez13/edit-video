import { useParams } from 'react-router';
import { Pantalla } from '../comun/Pantalla';
import type { DetalleMaterial } from './api';
import { Estado, Volver } from './Estado';
import { useDatos } from './useDatos';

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
        <Estado fallo={fallo} reintentar={recargar} />
      </>
    );
  }
  const { material, lectura, secciones } = datos;
  return (
    <>
      <Volver a={`/cursada/${material.materiaId}`}>Volver a la materia</Volver>
      <Pantalla titulo={material.titulo}>
        <div className="max-w-[65ch] text-lg leading-relaxed">
          {!lectura && (
            <p role="status" className={material.error ? 'text-corrector' : 'text-tinta-suave'}>
              {material.error ?? 'La IA lo está leyendo…'}
            </p>
          )}
          {lectura && (
            <>
              <p>{lectura.resumen}</p>
              {lectura.unidades.map((u, i) => (
                <section key={i} className="mt-8">
                  <h2 className="font-titulo text-2xl leading-snug font-semibold">{u.titulo}</h2>
                  <p className="mt-1">{u.resumen}</p>
                  {u.temas.length > 0 && (
                    <ul className="mt-2 list-disc pl-6 text-tinta-suave">
                      {u.temas.map((t, j) => (
                        <li key={j}>{t}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </>
          )}
          <details className="mt-10">
            <summary className="min-h-12 cursor-pointer text-acento">Cómo quedó dividido el texto ({secciones.length})</summary>
            <ul className="text-tinta-suave">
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
