import { useDatos } from '../cursada/useDatos';

/** Adónde va lo que ella carga o escribe. Depende de la IA que esté configurada. */
export function AvisoDatos({ que }: { que: string }) {
  const { datos } = useDatos<{ empresa: string; compartida: boolean }>('/api/ia');
  return (
    <p className="max-w-[55ch] text-tinta-suave">
      {que} se envía a {datos?.empresa ?? 'una empresa de IA'}
      {datos?.compartida && ', que puede usarlo para mejorar sus productos y hacer que lo lea una persona'}. No pongas datos
      personales, casos clínicos ni datos de pacientes.
    </p>
  );
}
