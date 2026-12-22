import { useEffect, useState } from 'react';

interface Sistema {
  espacioLibre: number;
  pocoEspacio: boolean;
  copiaFallo: boolean;
}

/** Avisa si a la computadora le queda poco lugar o si no se pudo guardar la copia de seguridad. */
export function AvisoSistema() {
  const [sistema, setSistema] = useState<Sistema | null>(null);

  useEffect(() => {
    const control = new AbortController();
    fetch('/api/sistema', { signal: control.signal })
      .then(async (r) => r.ok && setSistema(await r.json()))
      .catch(() => {
        // Es un aviso extra: si no se puede consultar, la pantalla sigue igual.
      });
    return () => control.abort();
  }, []);

  if (!sistema?.pocoEspacio && !sistema?.copiaFallo) return null;
  return (
    <div role="status" className="mb-7 max-w-2xl space-y-3 border-l-4 border-corrector pl-4 text-lg leading-relaxed">
      {sistema.pocoEspacio && (
        <p>
          <strong className="font-bold">Queda poco espacio en la computadora</strong> (
          {Math.floor(sistema.espacioLibre / 1024 ** 3)} GB). Borrá los videos que ya publicaste.
        </p>
      )}
      {sistema.copiaFallo && (
        <p>
          <strong className="font-bold">No se pudo guardar la copia de seguridad.</strong> Revisá en la computadora que la
          carpeta de copias exista y tenga lugar.
        </p>
      )}
    </div>
  );
}
