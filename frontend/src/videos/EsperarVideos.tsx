import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { listarVideos } from './api';
import { useTerminadas } from './subida';
import { observar, reiniciar, useTrabajando } from './vigia';

const CADA = 5000;

/** Mientras ella está en Cursada o en Chat, mira si terminó algún video. En Videos ya lo hace la propia pantalla. */
export function EsperarVideos() {
  const enVideos = /^\/(videos.*)?$/.test(useLocation().pathname);
  const trabajando = useTrabajando();
  const terminadas = useTerminadas();

  useEffect(() => reiniciar, []);

  useEffect(() => {
    if (enVideos) return;
    const control = new AbortController();
    const mirar = () =>
      listarVideos(control.signal)
        .then((l) => observar(l))
        .catch(() => {}); // Sin conexión: se vuelve a mirar en la próxima.
    void mirar();
    const reloj = trabajando ? setInterval(() => void mirar(), CADA) : undefined;
    return () => {
      clearInterval(reloj);
      control.abort();
    };
  }, [enVideos, trabajando, terminadas]);

  return null;
}
