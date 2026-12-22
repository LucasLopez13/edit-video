import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../App';
import { tiempo } from './Metricas';
import { acomodar, CARTELES, DIBUJOS, nuevo } from './stickers';
import { aFinal, aOriginal, enParrafos, reloj, saltar } from './tiempos';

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
const video = (extra: object) => ({ id: 'v1', titulo: 'Apego', creadoEn: '2026-12-22T15:00:00Z', ...extra });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('mientras se procesa actualiza el avance solo, y para al terminar', async () => {
  vi.useFakeTimers();
  const pedir = vi
    .fn()
    .mockResolvedValueOnce(responder([video({ estado: 'PREPARANDO', progreso: 40 })]))
    .mockRejectedValueOnce(new TypeError('sin red'))
    .mockResolvedValue(responder([video({ estado: 'LISTO_PARA_REVISAR' })]));
  vi.stubGlobal('fetch', (url: string) => (url === '/api/videos' ? pedir(url) : Promise.resolve(responder({}, 500))));
  abrir('/videos');
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('40');

  await act(() => vi.advanceTimersByTimeAsync(2500));
  expect(screen.getByRole('progressbar'), 'un corte no borra la lista').toBeTruthy();

  await act(() => vi.advanceTimersByTimeAsync(2500));
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.getByRole('link', { name: 'Apego' }).getAttribute('href')).toBe('/videos/v1');

  await act(() => vi.advanceTimersByTimeAsync(10_000));
  expect(pedir).toHaveBeenCalledTimes(3);
});

test('si falla muestra el motivo y se puede reintentar', async () => {
  let reintentado = false;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, opciones?: RequestInit) => {
      if (opciones?.method === 'POST') {
        expect(url).toBe('/api/videos/v1/reintentar');
        reintentado = true;
        return new Response(null, { status: 202 });
      }
      return responder([video(reintentado ? { estado: 'SUBIDO' } : { estado: 'ERROR', error: 'El video no tiene sonido.' })]);
    }),
  );
  abrir('/videos');
  expect(await screen.findByText('El video no tiene sonido.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByText(/^En espera/)).toBeTruthy();
});

const palabras = [
  { id: 0, texto: 'Hola,', inicio: 0.5, fin: 0.9, confianza: 0.99 },
  { id: 1, texto: 'Froid.', inicio: 62.5, fin: 63, confianza: 0.4 },
];
const revision = (extra: object = {}) => ({
  palabras,
  edicion: { ritmo: 'NORMAL', estilo: 'COLOR', color: '#ffe500', stickers: [] },
  tramos: [[0.4, 1.1], [62.4, 63.2]],
  grupos: [
    { ini: 0.5, fin: 1.05, escala: 1, partes: [{ ini: 0.5, texto: 'Hola,' }] },
    { ini: 62.5, fin: 63.15, escala: 1, partes: [{ ini: 62.5, texto: 'Froid.' }] },
  ],
  duracionFinal: 1.5,
  ...extra,
});

/** Backend simulado: responde según método y ruta, y anota lo que se le manda. */
function servidor(rutas: Record<string, () => Response>) {
  const enviados: [string, unknown][] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, o?: RequestInit) => {
      const clave = `${o?.method ?? 'GET'} ${url.replace('/api/videos/v1', '')}`;
      if (o?.method) enviados.push([clave, o.body ? JSON.parse(String(o.body)) : null]);
      return rutas[clave]!();
    }),
  );
  return enviados;
}

test('al tocar una palabra va a ese momento, la corrige y ofrece sumarla al glosario', async () => {
  const corregida = palabras.map((p) => (p.id === 1 ? { ...p, texto: 'Freud.', confianza: 1 } : p));
  const enviados = servidor({
    'GET ': () => responder(video({ estado: 'LISTO_PARA_REVISAR', duracion: 64 })),
    'GET /revision': () => responder(revision()),
    'PUT /transcripcion/1': () => responder(revision({ palabras: corregida })),
    'POST /api/glosario': () => responder({}, 201),
  });
  const { container } = abrir('/videos/v1');
  expect(await screen.findByText(/subrayadas/)).toBeTruthy();
  expect(screen.getByText('Sin los silencios, pasa de 1:04 a 0:01.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Froid.' }));
  expect(container.querySelector('video')!.currentTime).toBe(62.5);
  const campo = screen.getByLabelText('Corregir Froid.');
  fireEvent.change(campo, { target: { value: ' Freud. ' } });
  fireEvent.keyDown(campo, { key: 'Enter' });
  expect(await screen.findByRole('button', { name: 'Freud.' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Sumar' }));
  await vi.waitFor(() =>
    expect(enviados).toEqual([
      ['PUT /transcripcion/1', { texto: 'Freud.' }],
      ['POST /api/glosario', { termino: 'Freud' }],
    ]),
  );
});

test('Escape no cambia nada', async () => {
  const enviados = servidor({
    'GET ': () => responder(video({ estado: 'LISTO_PARA_REVISAR', duracion: 64 })),
    'GET /revision': () => responder(revision()),
  });
  abrir('/videos/v1');
  fireEvent.click(await screen.findByRole('button', { name: 'Hola,' }));
  const campo = screen.getByLabelText('Corregir Hola,');
  fireEvent.change(campo, { target: { value: 'x' } });
  fireEvent.keyDown(campo, { key: 'Escape' });
  expect(screen.getByRole('button', { name: 'Hola,' })).toBeTruthy();
  expect(enviados).toEqual([]);
});

test('guarda el ritmo antes de armar, muestra el avance y al terminar deja descargar', async () => {
  let estado: object = { estado: 'LISTO_PARA_REVISAR', duracion: 64 };
  const enviados = servidor({
    'GET ': () => responder(video(estado)),
    'GET /revision': () => responder(revision()),
    'PUT /edicion': () => responder(revision({ edicion: { ritmo: 'AGIL', estilo: 'COLOR', color: '#ffe500', stickers: [] } })),
    'POST /render': () => new Response(null, { status: 202 }),
  });
  vi.useFakeTimers({ shouldAdvanceTime: true });
  abrir('/videos/v1');
  fireEvent.click(await screen.findByRole('radio', { name: 'Ágil' }));
  fireEvent.click(screen.getByRole('button', { name: 'Armar el video' }));
  expect(await screen.findByText('Armando el video final')).toBeTruthy();
  expect(enviados.map(([r]) => r)).toEqual(['PUT /edicion', 'POST /render']);

  estado = { estado: 'RENDERIZANDO', progreso: 55 };
  await act(() => vi.advanceTimersByTimeAsync(2600));
  expect(screen.getByText('55%')).toBeTruthy();
  estado = { estado: 'TERMINADO' };
  await act(() => vi.advanceTimersByTimeAsync(2600));
  expect(screen.getByRole('link', { name: 'Descargar' }).getAttribute('download')).toBe('Apego.mp4');
});

test('pone un sticker, lo cambia y se guarda antes de armar', async () => {
  const enviados = servidor({
    'GET ': () => responder(video({ estado: 'LISTO_PARA_REVISAR', duracion: 64 })),
    'GET /revision': () => responder(revision()),
    'PUT /edicion': () => responder(revision()),
    'POST /render': () => new Response(null, { status: 202 }),
  });
  abrir('/videos/v1');
  fireEvent.click(await screen.findByRole('button', { name: 'Poner Cerebro' }));
  expect(screen.getByRole('button', { name: 'Mover Cerebro' })).toBeTruthy();
  fireEvent.change(screen.getByLabelText(/^Dura/), { target: { value: '4' } });
  fireEvent.keyDown(screen.getByRole('button', { name: 'Mover Cerebro' }), { key: 'ArrowLeft' });
  fireEvent.click(screen.getByRole('button', { name: 'Armar el video' }));
  expect(await screen.findByText('Armando el video final')).toBeTruthy();
  expect(enviados.map(([r]) => r)).toEqual(['PUT /edicion', 'POST /render']);
  const [s] = (enviados[0]![1] as { stickers: { x: number }[] }).stickers;
  expect(s).toMatchObject({ nombre: 'cerebro', ini: 0.4, dura: 4, tamano: 0.22 });
  expect(s!.x).toBeCloseTo(0.48);
});

test('pone stickers automáticos sin tocar los propios, y se puede deshacer', async () => {
  const propio = { nombre: 'mito', ini: 0.4, dura: 2, x: 0.5, y: 0.2, tamano: 0.5 };
  const dichas = [
    { id: 0, texto: 'Hola,', inicio: 0.5, fin: 0.9, confianza: 1 },
    { id: 1, texto: 'cerebro.', inicio: 6, fin: 6.5, confianza: 1 },
  ];
  const enviados = servidor({
    'GET ': () => responder(video({ estado: 'LISTO_PARA_REVISAR', duracion: 9 })),
    'GET /revision': () =>
      responder(revision({ palabras: dichas, tramos: [[0, 9]], duracionFinal: 9, edicion: { ritmo: 'NORMAL', estilo: 'COLOR', color: '#ffe500', stickers: [propio] } })),
    'PUT /edicion': () => responder(revision()),
  });
  abrir('/videos/v1');
  fireEvent.click(await screen.findByRole('button', { name: 'Poner automáticos' }));
  expect(screen.getByText('Puse 1 sticker')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Cerebro, en 0:06' })).toBeTruthy();
  await vi.waitFor(() => expect(enviados).toMatchObject([['PUT /edicion', { stickers: [{ nombre: 'mito' }, { nombre: 'cerebro' }] }]]));
  fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
  await vi.waitFor(() => expect(enviados[1]).toMatchObject(['PUT /edicion', { stickers: [propio] }]));
});

test('avisa al descargar, y desde otra pantalla cuando un video queda listo', async () => {
  servidor({ 'GET ': () => responder(video({ estado: 'TERMINADO' })) });
  abrir('/videos/v1');
  const enlace = await screen.findByRole('link', { name: 'Descargar' });
  enlace.addEventListener('click', (e) => e.preventDefault()); // jsdom no descarga.
  fireEvent.click(enlace);
  expect(screen.getByText('Descargando "Apego"')).toBeTruthy();
  cleanup();

  let estado = 'RENDERIZANDO';
  vi.stubGlobal('fetch', vi.fn(async (url: string) => responder(url === '/api/videos' ? [video({ estado })] : [])));
  vi.useFakeTimers({ shouldAdvanceTime: true });
  abrir('/cursada');
  await act(() => vi.advanceTimersByTimeAsync(100));
  expect(screen.queryByText('Descargando "Apego"'), 'no quedan avisos viejos').toBeNull();
  estado = 'TERMINADO';
  await act(() => vi.advanceTimersByTimeAsync(5100));
  expect(screen.getByText('"Apego" está listo')).toBeTruthy();
  await act(() => vi.advanceTimersByTimeAsync(11_000));
  expect(screen.queryByText('"Apego" está listo'), 'se va solo').toBeNull();
});

test('quita un sticker', async () => {
  const s = { nombre: 'mito', ini: 0.4, dura: 2, x: 0.5, y: 0.2, tamano: 0.5 };
  const enviados = servidor({
    'GET ': () => responder(video({ estado: 'LISTO_PARA_REVISAR', duracion: 64 })),
    'GET /revision': () => responder(revision({ edicion: { ritmo: 'NORMAL', estilo: 'COLOR', color: '#ffe500', stickers: [s] } })),
    'PUT /edicion': () => responder(revision()),
  });
  abrir('/videos/v1');
  fireEvent.click(await screen.findByRole('button', { name: 'Mito, en 0:00' }));
  fireEvent.click(screen.getByRole('button', { name: 'Quitar Mito' }));
  expect(screen.queryByRole('button', { name: 'Mover Mito' })).toBeNull();
  await vi.waitFor(() => expect(enviados).toMatchObject([['PUT /edicion', { stickers: [] }]]));
});

test('los stickers nunca tapan los subtítulos ni los botones', () => {
  const archivos = Object.keys(import.meta.glob('../../../backend/src/main/resources/stickers/*.png'));
  for (const { nombre, proporcion } of [...CARTELES, ...DIBUJOS]) {
    expect(archivos.some((a) => a.endsWith(`/${nombre}.png`)), nombre).toBe(true);
    for (const [x, y] of [[0, 0], [1, 1]] as const) {
      const s = acomodar({ nombre, ini: 0, dura: 2, x, y, tamano: 0.7 });
      const alto = (0.7 * proporcion * 9) / 16;
      expect(s.y - alto / 2).toBeGreaterThanOrEqual(0.109);
      expect(s.y + alto / 2).toBeLessThanOrEqual(0.631);
      expect(s.x + 0.35).toBeLessThanOrEqual(0.891);
    }
  }
  const primero = nuevo('idea', 3, []);
  const segundo = nuevo('ojos', 3, [primero]);
  expect(Math.abs(segundo.x - primero.x), 'uno al lado del otro').toBeGreaterThan(0.21);
});

test('cambia el nombre de un video', async () => {
  const enviados = servidor({
    'GET ': () => responder(video({ estado: 'TERMINADO' })),
    'PATCH ': () => responder(video({ estado: 'TERMINADO', titulo: 'Apego seguro' })),
  });
  abrir('/videos/v1');
  fireEvent.click(await screen.findByRole('button', { name: 'Cambiar el nombre' }));
  fireEvent.change(screen.getByLabelText('Nombre del video'), { target: { value: 'Apego seguro ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
  expect(await screen.findByRole('heading', { name: 'Apego seguro' })).toBeTruthy();
  expect(enviados).toEqual([['PATCH ', { titulo: 'Apego seguro' }]]);
});

test('muestra las métricas y la próxima idea', async () => {
  const metricas = { terminados: 1, duracion: 25.7, silencio: 200, porGrabar: 3, proxima: { titulo: 'El superyó', materia: 'Psicoanálisis' }, apuntes: 2, materias: 1 };
  vi.stubGlobal('fetch', vi.fn(async (url: string) =>
    responder(url === '/api/metricas' ? metricas : url === '/api/videos' ? [video({ estado: 'TERMINADO' })] : {})));
  abrir('/videos');
  expect(await screen.findByText('video terminado')).toBeTruthy();
  expect(screen.getByText('26 s para publicar')).toBeTruthy();
  expect(screen.getByText('3 min 20 s')).toBeTruthy();
  expect(screen.getByText('El superyó')).toBeTruthy();
  expect([59.4, 60, 3900].map(tiempo)).toEqual(['59 s', '1 min', '1 h 5 min']);
});

test('avisa hasta cuándo se puede cambiar un video terminado', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => responder(video({ estado: 'TERMINADO', editableHasta: '2026-12-29T15:00:00Z' }))));
  abrir('/videos/v1');
  expect(await screen.findByText(/hasta el 29 de diciembre/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Cambiar algo' })).toBeTruthy();
  cleanup();

  vi.stubGlobal('fetch', vi.fn(async () => responder(video({ estado: 'TERMINADO', editableHasta: null }))));
  abrir('/videos/v1');
  expect(await screen.findByText(/^La grabación original ya se borró/)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Cambiar algo' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Descargar' })).toBeTruthy();
});

test('avisa si queda poco espacio o falló la copia de seguridad', async () => {
  const sistema = { espacioLibre: 8.6 * 1024 ** 3, pocoEspacio: true, copiaFallo: true };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => responder(url === '/api/sistema' ? sistema : [])));
  abrir('/videos');
  expect((await screen.findByText(/Queda poco espacio/)).parentElement!.textContent).toContain('(8 GB)');
  expect(screen.getByText(/No se pudo guardar la copia/)).toBeTruthy();
});

test('pasa entre el tiempo original y el del video cortado', () => {
  const tramos: [number, number][] = [[1, 2], [4, 5]];
  expect([0, 1.5, 3, 4.5, 9].map((t) => aFinal(t, tramos))).toEqual([0, 0.5, 1, 1.5, 2]);
  expect([0, 0.5, 1, 1.5, 9].map((t) => aOriginal(t, tramos))).toEqual([1, 1.5, 4, 4.5, 5]);
  expect([0, 1.5, 2, 5].map((t) => saltar(t, tramos))).toEqual([1, 1.5, 4, null]);
});

test('separa párrafos en las pausas', () => {
  const p = (id: number, inicio: number, fin: number) => ({ id, texto: 'a', inicio, fin, confianza: 1 });
  expect(enParrafos([p(0, 0, 1), p(1, 1.2, 2), p(2, 2.8, 3)]).map((x) => x.length)).toEqual([2, 1]);
  expect(enParrafos([])).toEqual([]);
  expect(reloj(605.9)).toBe('10:05');
});

test('agrega y quita palabras del glosario', async () => {
  const respuestas: Record<string, () => Response> = {
    GET: () => responder([{ id: 1, termino: 'Lacan' }]),
    POST: () => responder({ id: 2, termino: 'apego' }, 201),
    DELETE: () => new Response(null, { status: 204 }),
  };
  vi.stubGlobal('fetch', vi.fn(async (url: string, o?: RequestInit) => url.endsWith('/sugeridos') ? responder([]) : respuestas[o?.method ?? 'GET']!()));
  abrir('/videos/glosario');
  await screen.findByText('Lacan');
  fireEvent.change(screen.getByLabelText('Palabra nueva'), { target: { value: ' apego ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
  expect(await screen.findByText('apego')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Quitar Lacan' }));
  await vi.waitFor(() => expect(screen.queryByText('Lacan')).toBeNull());

  respuestas.POST = () => new Response(null, { status: 409 });
  fireEvent.change(screen.getByLabelText('Palabra nueva'), { target: { value: 'apego' } });
  fireEvent.click(screen.getByRole('button', { name: 'Agregar' }));
  expect(await screen.findByText('"apego" ya estaba en el glosario.')).toBeTruthy();
});
