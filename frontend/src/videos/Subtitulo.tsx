import type { CSSProperties } from 'react';
import type { Edicion, Grupo } from './api';

/** Pasa medidas del video final (1080 de ancho) al tamaño de la vista previa. */
const px = (n: number) => `${(n / 1080) * 100}cqw`;

/** Violeta casi negro: el mismo en la app y en el video. */
const TRAZO = 'var(--color-trazo)';

/**
 * Los subtítulos como van a quedar. Las medidas tienen que coincidir con las de Ass.java.
 * El contenedor tiene que ser @container y tener la proporción del video.
 */
export function Subtitulo({ grupo, t, edicion }: { grupo: Grupo; t: number; edicion: Edicion }) {
  const activa = grupo.partes.findLastIndex((p) => t >= p.ini);
  const { estilo, color } = edicion;
  const borde: CSSProperties = { WebkitTextStroke: `${px(14)} ${TRAZO}`, paintOrder: 'stroke fill' };
  const destacada: CSSProperties =
    estilo === 'MARCADOR'
      ? { background: color, color: TRAZO, boxShadow: `0 0 0 ${px(8)} ${color}` }
      : { color, ...(estilo === 'COLOR' ? borde : {}) };
  return (
    <p
      aria-hidden
      className="pointer-events-none absolute left-1/2 -translate-x-1/2 -translate-y-1/2 font-titulo font-extrabold whitespace-pre text-white"
      style={{
        top: `${(1300 / 1920) * 100}%`,
        fontSize: `calc(${px(88)} * ${grupo.escala})`,
        lineHeight: 1.293,
        ...(estilo === 'CAJA'
          ? { background: `color-mix(in srgb, ${TRAZO} 81%, transparent)`, boxShadow: `0 0 0 ${px(26)} color-mix(in srgb, ${TRAZO} 81%, transparent)` }
          : {}),
      }}
    >
      {grupo.partes.map((p, i) => (
        <span key={p.ini}>
          {i > 0 && ' '}
          <span className="relative" style={i === activa ? { ...destacada, zIndex: -1 } : estilo === 'CAJA' ? {} : borde}>
            {p.texto}
          </span>
        </span>
      ))}
    </p>
  );
}
