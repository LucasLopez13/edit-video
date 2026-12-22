const BOTON =
  'inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-6 font-titulo text-lg font-semibold';
export const BOTON_LLENO = `${BOTON} bg-acento text-sobre-acento active:bg-tinta`;
export const BOTON_BORDE = `${BOTON} border-2 border-acento text-acento active:bg-hoja`;
/** Acción secundaria al lado de un texto. */
export const BOTON_TEXTO = 'inline-flex min-h-12 cursor-pointer items-center text-acento underline underline-offset-4';
/** Solo un ícono. */
export const BOTON_REDONDO =
  'grid size-12 shrink-0 cursor-pointer place-items-center rounded-full text-tinta-suave hover:bg-papel hover:text-acento active:bg-papel';
export const CAMPO =
  'min-h-12 w-full min-w-0 rounded-3xl border-2 border-borde bg-hoja px-5 py-2 text-lg placeholder:text-tinta-suave';
