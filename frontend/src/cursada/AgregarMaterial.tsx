import { FileText } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { AvisoDatos } from '../comun/AvisoDatos';
import { BOTON_BORDE, BOTON_LLENO, BOTON_TEXTO, CAMPO } from '../comun/botones';
import { Hueso } from '../comun/Esqueleto';
import { enPalabras, pegarTexto, subirPdf, type Tipo, TIPOS } from './api';

const MAXIMO = 50 * 1024 * 1024;

export function AgregarMaterial({ materia, tipoInicial, alAgregar }: { materia: number; tipoInicial: Tipo; alAgregar: () => void }) {
  const [tipo, setTipo] = useState<Tipo>(tipoInicial);
  const [pegando, setPegando] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState('');

  const enviar = async (accion: () => Promise<unknown>) => {
    setEnviando(true);
    setFallo('');
    try {
      await accion();
      setPegando(false);
      setTitulo('');
      setTexto('');
      alAgregar();
    } catch (e) {
      setFallo(enPalabras(e, 'No se pudo subir. Revisá la conexión y probá de nuevo.'));
    } finally {
      setEnviando(false);
    }
  };

  const elegir = (archivo?: File) => {
    if (!archivo) return;
    if (archivo.size > MAXIMO) setFallo('El archivo pesa más de 50 MB. Subilo en partes.');
    else void enviar(() => subirPdf(materia, tipo, archivo));
  };

  const pegar = (e: FormEvent) => {
    e.preventDefault();
    if (titulo.trim() && texto.trim()) void enviar(() => pegarTexto(materia, titulo.trim(), tipo, texto));
  };

  return (
    <div className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2">Qué vas a cargar</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(TIPOS).map(([clave, nombre]) => (
            <label key={clave} className="flex min-h-12 cursor-pointer items-center rounded-full border-2 border-borde bg-hoja px-5 text-lg has-checked:border-acento has-checked:bg-marca has-checked:text-trazo has-focus-visible:outline-3 has-focus-visible:outline-acento">
              <input type="radio" name="tipo" className="sr-only" checked={tipo === clave} onChange={() => setTipo(clave as Tipo)} />
              {nombre}
            </label>
          ))}
        </div>
      </fieldset>
      {enviando ? (
        <div role="status">
          <p className="mb-3 text-lg">Subiendo…</p>
          <Hueso className="h-3 rounded-full!" />
        </div>
      ) : pegando ? (
        <form onSubmit={pegar} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5">
            Título
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={150} required autoComplete="off" placeholder="Por ejemplo, Teórico 3: el juego" className={CAMPO} />
          </label>
          <label className="flex flex-col gap-1.5">
            Texto
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} required rows={8} className={CAMPO} />
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="submit" className={BOTON_LLENO}>Guardar texto</button>
            <button type="button" onClick={() => setPegando(false)} className={BOTON_BORDE}>Cancelar</button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <label className={`${BOTON_LLENO} has-focus-visible:outline-3 has-focus-visible:outline-offset-3 has-focus-visible:outline-acento`}>
            <FileText aria-hidden size={22} />
            Subir un PDF
            <input
              type="file"
              accept="application/pdf,.pdf"
              className="sr-only"
              onChange={(e) => {
                const archivo = e.target.files?.[0];
                e.target.value = '';
                elegir(archivo);
              }}
            />
          </label>
          <button type="button" onClick={() => setPegando(true)} className={`${BOTON_TEXTO} text-lg`}>Pegar texto</button>
        </div>
      )}
      {fallo && <p role="alert" className="text-lg text-corrector">{fallo}</p>}
      <AvisoDatos que="El texto" />
    </div>
  );
}
