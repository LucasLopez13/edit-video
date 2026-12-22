import type { Sticker, Tramo } from './api';
import { Sparkles } from 'lucide-react';
import { BOTON_BORDE, BOTON_TEXTO } from '../comun/botones';
import { acomodar, CARTELES, DIBUJOS, imagen, MAXIMO_STICKERS, nombreDe } from './stickers';
import { aFinal, reloj } from './tiempos';

/** Para elegir stickers y volver a los que ya puso. */
export function PanelStickers({
  stickers,
  tramos,
  elegido,
  alPoner,
  alAbrir,
  alAutomatico,
  alSacarTodos,
}: {
  stickers: Sticker[];
  tramos: Tramo[];
  elegido: number;
  alPoner: (nombre: string) => void;
  alAbrir: (n: number) => void;
  alAutomatico: () => void;
  alSacarTodos: () => void;
}) {
  const lleno = stickers.length >= MAXIMO_STICKERS;
  const opcion = 'grid cursor-pointer place-items-center rounded-xl p-1.5 hover:bg-hoja active:bg-hoja disabled:cursor-default disabled:opacity-40';
  return (
    <section aria-label="Stickers">
      <h2 className="mb-3 font-titulo text-2xl font-semibold">Stickers</h2>
      <button type="button" disabled={lleno} onClick={alAutomatico} className={`${BOTON_BORDE} mb-3 disabled:cursor-default disabled:opacity-40`}>
        <Sparkles aria-hidden size={22} />
        Poner automáticos
      </button>
      <p className="mb-3 max-w-[50ch] leading-relaxed text-tinta-suave">
        {lleno
          ? `Ya hay ${MAXIMO_STICKERS}, que es el máximo. Para poner otro, quitá alguno.`
          : 'O elegilos vos: pausá la vista previa donde lo quieras, tocá uno y arrastralo sobre el video.'}
      </p>
      <div className="flex flex-wrap gap-x-1">
        {CARTELES.map((s) => (
          <button key={s.nombre} type="button" aria-label={`Poner ${s.dice}`} disabled={lleno} onClick={() => alPoner(s.nombre)} className={`${opcion} h-14`}>
            <img src={imagen(s.nombre)} alt="" className="h-9" style={{ aspectRatio: 1 / s.proporcion }} />
          </button>
        ))}
      </div>
      <div className="flex flex-wrap">
        {DIBUJOS.map((s) => (
          <button
            key={s.nombre}
            type="button"
            aria-label={`Poner ${s.dice}`}
            title={s.dice}
            disabled={lleno}
            onClick={() => alPoner(s.nombre)}
            className={`${opcion} size-13`}
          >
            <img src={imagen(s.nombre)} alt="" className="size-9" />
          </button>
        ))}
      </div>
      {stickers.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 font-titulo text-lg font-semibold">En el video</h3>
          <ul className="flex flex-wrap gap-2">
            {stickers
              .map((s, n) => ({ s, n, t: aFinal(s.ini, tramos) }))
              .sort((a, b) => a.t - b.t)
              .map(({ s, n, t }) => (
                <li key={n}>
                  <button
                    type="button"
                    aria-label={`${nombreDe(s)}, en ${reloj(t)}`}
                    aria-pressed={n === elegido}
                    onClick={() => alAbrir(n)}
                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border-2 border-borde px-3 tabular-nums aria-pressed:border-acento aria-pressed:bg-hoja"
                  >
                    <img src={imagen(s.nombre)} alt="" className="h-6 w-auto" />
                    {reloj(t)}
                  </button>
                </li>
              ))}
          </ul>
          <button type="button" onClick={alSacarTodos} className={`${BOTON_TEXTO} mt-1`}>
            Sacar todos
          </button>
        </>
      )}
    </section>
  );
}

/** Tamaño y duración del que está elegido. Va pegado a la vista previa, para ver el cambio. */
export function AjustesSticker({
  sticker,
  alCambiar,
  alQuitar,
}: {
  sticker: Sticker;
  alCambiar: (s: Sticker) => void;
  alQuitar: () => void;
}) {
  const deslizador = 'h-10 min-w-0 flex-1 cursor-pointer accent-acento';
  return (
    <section aria-label={`Ajustar ${nombreDe(sticker)}`} className="mx-auto mt-2 w-full max-w-xs border-t border-borde pt-3">
      <label className="flex items-center gap-3">
        <span className="w-20 shrink-0">Tamaño</span>
        <input
          type="range"
          min={0.12}
          max={0.7}
          step={0.01}
          value={sticker.tamano}
          aria-valuetext={`${Math.round(sticker.tamano * 100)}% del ancho`}
          onChange={(e) => alCambiar(acomodar({ ...sticker, tamano: Number(e.target.value) }))}
          className={deslizador}
        />
      </label>
      <label className="flex items-center gap-3">
        <span className="w-20 shrink-0 tabular-nums">Dura {sticker.dura.toLocaleString('es-AR')} s</span>
        <input
          type="range"
          min={0.5}
          max={10}
          step={0.5}
          value={sticker.dura}
          aria-valuetext={`${sticker.dura} segundos`}
          onChange={(e) => alCambiar({ ...sticker, dura: Number(e.target.value) })}
          className={deslizador}
        />
      </label>
      <button type="button" onClick={alQuitar} className={BOTON_TEXTO}>
        Quitar {nombreDe(sticker)}
      </button>
    </section>
  );
}
