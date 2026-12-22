import { useRef } from 'react';
import type { Sticker, Tramo } from './api';
import { acomodar, imagen, nombreDe } from './stickers';
import { aFinal } from './tiempos';

/** Cuánto tarda en acomodarse al aparecer, en segundos. Igual que en Filtro.java. */
const SALTO = 0.22;

const FLECHAS: Record<string, [number, number]> = {
  ArrowLeft: [-0.02, 0],
  ArrowRight: [0.02, 0],
  ArrowUp: [0, -0.02],
  ArrowDown: [0, 0.02],
};

interface Props {
  stickers: Sticker[];
  tramos: Tramo[];
  /** Momento del video ya cortado. */
  t: number;
  andando: boolean;
  elegido: number;
  alElegir: (n: number) => void;
  alCambiar: (n: number, s: Sticker) => void;
}

/** Los stickers sobre la vista previa, donde van a quedar. Se arrastran, o se mueven con las flechas. */
export function StickersEncima({ stickers, tramos, t, andando, elegido, alElegir, alCambiar }: Props) {
  const capa = useRef<HTMLDivElement>(null);
  const agarre = useRef<{ x: number; y: number } | null>(null);

  return (
    <div ref={capa} className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
      {stickers.map((s, n) => {
        const paso = t - aFinal(s.ini, tramos);
        if (paso < 0 || paso >= s.dura) return null;
        // Quieto se muestra ya en su lugar, para poder acomodarlo.
        const salto = andando ? 90 * Math.max(0, 1 - paso / SALTO) ** 2 : 0;
        const dondeToca = (e: React.PointerEvent) => {
          const r = capa.current!.getBoundingClientRect();
          return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
        };
        return (
          <button
            key={n}
            type="button"
            aria-label={`Mover ${nombreDe(s)}`}
            aria-pressed={n === elegido}
            onPointerDown={(e) => {
              alElegir(n);
              const p = dondeToca(e);
              agarre.current = { x: p.x - s.x, y: p.y - s.y };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!agarre.current) return;
              const p = dondeToca(e);
              alCambiar(n, acomodar({ ...s, x: p.x - agarre.current.x, y: p.y - agarre.current.y }));
            }}
            onPointerUp={() => (agarre.current = null)}
            onPointerCancel={() => (agarre.current = null)}
            onFocus={() => alElegir(n)}
            onKeyDown={(e) => {
              const flecha = FLECHAS[e.key];
              if (!flecha) return;
              e.preventDefault();
              alCambiar(n, acomodar({ ...s, x: s.x + flecha[0], y: s.y + flecha[1] }));
            }}
            className={`pointer-events-auto absolute -translate-1/2 cursor-grab touch-none active:cursor-grabbing ${
              n === elegido && !andando ? 'rounded-lg outline-2 outline-offset-2 outline-white outline-dashed' : ''
            }`}
            style={{ left: `${s.x * 100}%`, top: `${(s.y + salto / 1920) * 100}%`, width: `${s.tamano * 100}%` }}
          >
            <img src={imagen(s.nombre)} alt="" draggable={false} className="block w-full select-none" />
          </button>
        );
      })}
    </div>
  );
}
