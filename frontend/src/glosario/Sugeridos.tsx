import { Check, X } from 'lucide-react';
import { BOTON_BORDE } from '../comun/botones';
import type { Termino } from '../cursada/api';

/** Términos que propuso la IA, para que ella los sume al glosario o los descarte. */
export function Sugeridos({
  terminos,
  alResolver,
}: {
  terminos: Termino[];
  alResolver: (lista: Termino[], aprobar: boolean) => void;
}) {
  return (
    <>
      <ul className="mb-4 flex flex-wrap gap-2">
        {terminos.map((t) => (
          <li key={t.id} className="flex items-center rounded-full border-2 border-borde bg-hoja pl-4 text-lg">
            {t.termino}
            <button type="button" aria-label={`Sumar ${t.termino}`} title="Sumar" onClick={() => alResolver([t], true)} className="ml-1 grid size-11 cursor-pointer place-items-center rounded-full text-acento">
              <Check aria-hidden size={20} strokeWidth={2.6} />
            </button>
            <button type="button" aria-label={`Descartar ${t.termino}`} title="Descartar" onClick={() => alResolver([t], false)} className="grid size-11 cursor-pointer place-items-center rounded-full text-tinta-suave hover:text-corrector">
              <X aria-hidden size={18} />
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => alResolver(terminos, true)} className={BOTON_BORDE}>Sumar todas</button>
    </>
  );
}
