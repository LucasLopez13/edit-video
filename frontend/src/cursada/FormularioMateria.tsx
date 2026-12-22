import { type FormEvent, useState } from 'react';
import { BOTON_BORDE, BOTON_LLENO, CAMPO } from '../comun/botones';
import type { DatosMateria } from './api';

export function FormularioMateria({
  inicial,
  accion,
  alGuardar,
  alCancelar,
}: {
  inicial?: DatosMateria;
  accion: string;
  alGuardar: (d: DatosMateria) => Promise<void>;
  alCancelar?: () => void;
}) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? '');
  const [periodo, setPeriodo] = useState(inicial?.periodo ?? '');
  const [enfoque, setEnfoque] = useState(inicial?.enfoque ?? '');
  const [fallo, setFallo] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (!nombre.trim()) return;
    setFallo(false);
    try {
      await alGuardar({ nombre: nombre.trim(), periodo: periodo.trim(), enfoque: enfoque.trim() });
    } catch {
      setFallo(true);
    }
  };

  return (
    <form onSubmit={enviar} className="flex max-w-md flex-col gap-4">
      <label className="flex flex-col gap-1.5">
        Materia
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={100} required placeholder="Por ejemplo, Psicología evolutiva" autoComplete="off" className={CAMPO} />
      </label>
      <label className="flex flex-col gap-1.5">
        Cuándo la cursás (opcional)
        <input value={periodo} onChange={(e) => setPeriodo(e.target.value)} maxLength={60} placeholder="Por ejemplo, 1.er cuatrimestre 2027" autoComplete="off" className={CAMPO} />
      </label>
      <label className="flex flex-col gap-1.5">
        Enfoque de la cátedra (opcional)
        <input value={enfoque} onChange={(e) => setEnfoque(e.target.value)} maxLength={200} placeholder="Por ejemplo, psicoanálisis" autoComplete="off" className={CAMPO} />
      </label>
      {fallo && <p role="alert" className="text-corrector">No se pudo guardar. Probá de nuevo.</p>}
      <div className="flex flex-wrap gap-3">
        <button type="submit" className={BOTON_LLENO}>{accion}</button>
        {alCancelar && (
          <button type="button" onClick={alCancelar} className={BOTON_BORDE}>Cancelar</button>
        )}
      </div>
    </form>
  );
}
