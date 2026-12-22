import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../App';

vi.mock('../freud/EscenaFreud', () => ({ default: () => null }));
vi.mock('../freud/EscenaPiaget', () => ({ default: () => null }));
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;

const abrir = (ruta: string) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );
const responder = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status });

/** Backend simulado: responde según método y ruta, y anota lo que se le manda. */
function servidor(rutas: Record<string, () => Response>) {
  const enviados: [string, unknown][] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, o?: RequestInit) => {
      const clave = `${o?.method ?? 'GET'} ${url}`;
      if (o?.method) enviados.push([clave, typeof o.body === 'string' ? JSON.parse(o.body) : (o.body ?? null)]);
      return (rutas[clave] ?? (() => new Response(null, { status: 404 })))();
    }),
  );
  return enviados;
}

const materia = { id: 1, nombre: 'Evolutiva', periodo: null, enfoque: null, materiales: 1, porRevisar: 2 };
const material = (extra: object) => ({ id: 5, materiaId: 1, titulo: 'Programa', tipo: 'PROGRAMA', paginas: 3, error: null, ...extra });
const idea = { id: 7, materiaId: 1, materia: 'Evolutiva', titulo: 'El osito', angulo: 'MITO', descripcion: 'Qué es.', unidad: 'Unidad 2', estado: 'SUGERIDA' };
const detalle = (extra: object = {}) => ({ materia, materiales: [], ideas: [], terminos: [], ...extra });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('sin materias invita a crear la primera y la abre', async () => {
  const enviados = servidor({
    'GET /api/materias': () => responder([]),
    'GET /api/gasto': () => responder({ mes: 0, tope: 8 }),
    'POST /api/materias': () => responder(materia, 201),
    'GET /api/materias/1': () => responder(detalle()),
  });
  abrir('/cursada');
  expect(await screen.findByText('Todavía no hay materias')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Materia'), { target: { value: ' Evolutiva ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Crear materia' }));
  expect(await screen.findByRole('heading', { name: 'Evolutiva' })).toBeTruthy();
  expect(enviados).toEqual([['POST /api/materias', { nombre: 'Evolutiva', periodo: '', enfoque: '' }]]);
  expect((screen.getByRole('radio', { name: 'Programa' }) as HTMLInputElement).checked).toBe(true);
});

test('espera a que la IA termine de leer y muestra qué encontró', async () => {
  let m = material({ estado: 'LEYENDO' });
  let pedidos = 0;
  servidor({
    'GET /api/materias/1': () => {
      pedidos++;
      return responder(detalle({ materiales: [m] }));
    },
  });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  abrir('/cursada/1');
  expect(await screen.findByText(/lo está leyendo/)).toBeTruthy();
  m = material({ estado: 'LISTO', unidades: 6, ideas: 7, terminos: 1 });
  await act(() => vi.advanceTimersByTimeAsync(2600));
  expect(screen.getByText('Programa, 3 páginas. Encontré 6 unidades, 7 ideas y 1 término.')).toBeTruthy();
  const hasta = pedidos;
  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(pedidos).toBe(hasta);
});

test('guarda una idea y resuelve los términos de a uno o todos', async () => {
  const enviados = servidor({
    'GET /api/materias/1': () =>
      responder(detalle({ materiales: [material({ estado: 'LISTO' })], ideas: [idea], terminos: [{ id: 1, termino: 'holding' }, { id: 2, termino: 'Spitz' }, { id: 3, termino: 'handling' }] })),
    'PATCH /api/ideas/7': () => responder({ ...idea, estado: 'GUARDADA' }),
    'POST /api/glosario/1/rechazar': () => new Response(null, { status: 204 }),
    'POST /api/glosario/2/aprobar': () => new Response(null, { status: 204 }),
    'POST /api/glosario/3/aprobar': () => new Response(null, { status: 204 }),
  });
  abrir('/cursada/1');
  fireEvent.click(await screen.findByRole('button', { name: 'Guardar' }));
  await vi.waitFor(() => expect(screen.queryByText('El osito')).toBeNull());
  expect(screen.getByText('Idea guardada')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: /^Palabras/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Descartar holding' }));
  await vi.waitFor(() => expect(screen.queryByText('holding')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Sumar todas' }));
  await vi.waitFor(() => expect(screen.getByText('No hay palabras nuevas')).toBeTruthy());
  expect(enviados.map(([r]) => r)).toEqual([
    'PATCH /api/ideas/7',
    'POST /api/glosario/1/rechazar',
    'POST /api/glosario/2/aprobar',
    'POST /api/glosario/3/aprobar',
  ]);
});

test('sube un PDF y, si está escaneado, muestra la explicación', async () => {
  const enviados = servidor({
    'GET /api/materias/1': () => responder(detalle()),
    'POST /api/materias/1/materiales': () => responder({ mensaje: 'Este PDF está escaneado.' }, 422),
  });
  abrir('/cursada/1');
  const pdf = new File(['x'], 'apunte.pdf', { type: 'application/pdf' });
  fireEvent.click(await screen.findByRole('radio', { name: 'Apunte' }));
  fireEvent.change(screen.getByLabelText('Subir un PDF'), { target: { files: [pdf] } });
  expect((await screen.findByRole('alert')).textContent).toBe('Este PDF está escaneado.');
  expect((enviados[0]![1] as FormData).get('tipo')).toBe('APUNTE');
  expect(screen.getByLabelText('Subir un PDF'), 'se puede elegir otro').toBeTruthy();
});

test('en el banco se anota, se marca como grabada y se borra', async () => {
  const propia = { ...idea, id: 9, materia: null, unidad: null, titulo: 'Mi idea', descripcion: '', estado: 'GUARDADA' };
  const enviados = servidor({
    'GET /api/ideas': () => responder([]),
    'POST /api/ideas': () => responder(propia, 201),
    'PATCH /api/ideas/9': () => responder({ ...propia, estado: 'GRABADA' }),
    'DELETE /api/ideas/9': () => new Response(null, { status: 204 }),
  });
  abrir('/cursada/ideas');
  fireEvent.click(await screen.findByRole('button', { name: 'Anotar una idea' }));
  fireEvent.change(screen.getByLabelText('Idea'), { target: { value: 'Mi idea' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar idea' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Marcar como grabada' }));
  expect(await screen.findByText('ya grabada')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
  await vi.waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByText('Mi idea'), 'al cancelar no se borra').toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Borrar' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Borrar idea' }));
  await vi.waitFor(() => expect(screen.queryByText('Mi idea')).toBeNull());
  expect(enviados.filter(([r]) => r.startsWith('DELETE'))).toHaveLength(1);
});

test('las materias son cuadernos que avisan si hay ideas nuevas', async () => {
  servidor({ 'GET /api/materias': () => responder([materia]), 'GET /api/metricas': () => responder({ porGrabar: 3 }) });
  abrir('/cursada');
  expect(screen.getByText('Cargando tus materias…')).toBeTruthy();
  const cuaderno = await screen.findByRole('link', { name: /Evolutiva/ });
  expect(cuaderno.textContent).toContain('2 ideas nuevas');
  expect(await screen.findByText('Tenés 3 para grabar')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Agregar materia' }));
  expect(screen.getByRole('dialog', { name: 'Nueva materia' })).toBeTruthy();
});
