import { Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';

type Tema = 'claro' | 'oscuro';
const CLAVE = 'tema';

const sistema = () => matchMedia('(prefers-color-scheme: dark)');
const temaSistema = (): Tema => (sistema().matches ? 'oscuro' : 'claro');
// El script de index.html ya lo aplicó antes de dibujar, para que no parpadee.
const temaActual = (): Tema => (document.documentElement.dataset.tema === 'oscuro' ? 'oscuro' : 'claro');

function aplicar(tema: Tema) {
  document.documentElement.dataset.tema = tema;
  const papel = getComputedStyle(document.documentElement).getPropertyValue('--color-papel').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', papel);
}

/** Sigue el modo del dispositivo hasta que ella elige otro; si vuelve al mismo, lo sigue de nuevo. */
export function BotonTema() {
  const [tema, setTema] = useState(temaActual);

  useEffect(() => aplicar(tema), [tema]);

  useEffect(() => {
    const s = sistema();
    const alCambiar = () => {
      if (!localStorage.getItem(CLAVE)) setTema(temaSistema());
    };
    s.addEventListener('change', alCambiar);
    return () => s.removeEventListener('change', alCambiar);
  }, []);

  const otro: Tema = tema === 'oscuro' ? 'claro' : 'oscuro';
  const Icono = tema === 'oscuro' ? Sun : Moon;
  return (
    <button
      type="button"
      aria-label={`Usar modo ${otro}`}
      title={`Usar modo ${otro}`}
      onClick={() => {
        if (otro === temaSistema()) localStorage.removeItem(CLAVE);
        else localStorage.setItem(CLAVE, otro);
        setTema(otro);
      }}
      className="grid size-12 cursor-pointer place-items-center rounded-full text-acento hover:bg-hoja active:bg-hoja"
    >
      <Icono aria-hidden size={24} strokeWidth={2.2} />
    </button>
  );
}
