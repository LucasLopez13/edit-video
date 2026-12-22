import { useCallback, useEffect, useState } from 'react';
import { leer } from './api';

/** Trae algo del backend y, mientras `seguir` lo pida, lo vuelve a traer cada 2,5 segundos. */
export function useDatos<T>(url: string, seguir?: (datos: T) => boolean) {
  const [datos, setDatos] = useState<T | null>(null);
  const [fallo, setFallo] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  const recargar = useCallback(() => setVuelta((v) => v + 1), []);

  useEffect(() => {
    const control = new AbortController();
    leer<T>(url, control.signal)
      .then((d) => {
        setDatos(d);
        setFallo(false);
      })
      .catch(() => {
        if (!control.signal.aborted) setFallo(true);
      });
    return () => control.abort();
  }, [url, vuelta]);

  const activo = datos !== null && !!seguir?.(datos);
  useEffect(() => {
    if (!activo) return;
    const reloj = setInterval(recargar, 2500);
    return () => clearInterval(reloj);
  }, [activo, recargar]);

  return { datos, setDatos, fallo, recargar };
}
