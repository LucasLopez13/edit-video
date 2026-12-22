import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';

/** Ventana sobre la pantalla. En el celular sube desde abajo. */
export function Dialogo({
  titulo,
  alCerrar,
  conCruz = true,
  children,
}: {
  titulo: string;
  alCerrar: () => void;
  /** Sin cruz también se cierra al tocar afuera. Con un formulario adentro no, para no perder lo escrito. */
  conCruz?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const d = ref.current;
    // jsdom no tiene showModal.
    if (d?.showModal) d.showModal();
    else d?.setAttribute('open', '');
    return () => d?.close?.();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        if (e.target !== ref.current) return; // El selector de archivos también avisa que se canceló.
        e.preventDefault();
        alCerrar();
      }}
      // Si se volvió a abrir enseguida, es el aviso atrasado del cierre anterior.
      onClose={() => !ref.current?.open && alCerrar()}
      onClick={(e) => !conCruz && e.target === ref.current && alCerrar()}
      className="ventana m-auto mb-0 max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-[2rem] bg-papel text-tinta backdrop:bg-trazo/60 md:mb-auto md:max-w-xl md:rounded-[2rem]"
    >
      <div className="px-6 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-8 md:pt-7 md:pb-8">
        <div className="mb-5 flex items-start justify-between gap-3">
          <h2 id={id} className="font-titulo text-2xl leading-tight font-bold wrap-anywhere md:text-3xl">{titulo}</h2>
          {conCruz && (
            <button
              type="button"
              aria-label="Cerrar"
              title="Cerrar"
              onClick={alCerrar}
              className="-mt-2 -mr-3 grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-tinta-suave hover:bg-hoja hover:text-tinta"
            >
              <X aria-hidden size={24} />
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  );
}
