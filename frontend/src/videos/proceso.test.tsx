import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../App';
import { enParrafos, reloj } from './PantallaTranscripcion';

vi.mock('../freud/EscenaFreud', () => ({ default: () => null }));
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
  vi.stubGlobal('fetch', pedir);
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

test('muestra las palabras y al tocar una va a ese momento', async () => {
  const palabras = [
    { id: 0, texto: 'Hola,', inicio: 0.5, fin: 0.9, confianza: 0.99 },
    { id: 1, texto: 'Winnicott.', inicio: 62.5, fin: 63, confianza: 0.4 },
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => responder(url.endsWith('/transcripcion') ? palabras : video({ estado: 'LISTO_PARA_REVISAR' }))),
  );
  const { container } = abrir('/videos/v1');
  fireEvent.click(await screen.findByRole('button', { name: 'Winnicott.' }));
  expect(container.querySelector('video')!.currentTime).toBe(62.5);
  fireEvent.seeked(container.querySelector('video')!);
  expect(screen.getByRole('button', { name: 'Winnicott.' }).className).toContain('resaltado');
  expect(screen.getByText('1:02')).toBeTruthy();
  expect(screen.getByText(/subrayadas/)).toBeTruthy();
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
  vi.stubGlobal('fetch', vi.fn(async (_: string, o?: RequestInit) => respuestas[o?.method ?? 'GET']!()));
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
