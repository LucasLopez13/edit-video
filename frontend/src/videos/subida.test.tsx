import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DetailedError } from 'tus-js-client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

// Reemplaza la red: cada test decide qué le pasa a la subida.
const falsa = vi.hoisted(() => ({ ultima: null as any, previas: [] as unknown[] }));
vi.mock('tus-js-client', () => {
  class DetailedError extends Error {
    originalResponse;
    constructor(mensaje: string, estado?: number, cuerpo = '') {
      super(mensaje);
      this.originalResponse = estado ? { getStatus: () => estado, getBody: () => cuerpo } : null;
    }
  }
  class Upload {
    url: string | null = null;
    start = vi.fn();
    abort = vi.fn(async () => {});
    resumeFromPreviousUpload = vi.fn();
    findPreviousUploads = async () => falsa.previas;
    constructor(
      public file: File,
      public options: any,
    ) {
      falsa.ultima = this;
    }
  }
  return { Upload, DetailedError };
});
const error = (estado?: number, cuerpo?: string) => new (DetailedError as any)('falló', estado, cuerpo) as Error;

let duracion = 60;
beforeEach(() => {
  duracion = 60;
  falsa.ultima = null;
  falsa.previas = [];
  URL.createObjectURL = () => 'blob:x';
  URL.revokeObjectURL = () => {};
  // jsdom no lee videos: responde con la duración de cada test.
  Object.defineProperty(HTMLMediaElement.prototype, 'src', {
    configurable: true,
    set(this: HTMLMediaElement) {
      Object.defineProperty(this, 'duration', { value: duracion });
      queueMicrotask(() => this.onloadedmetadata?.(new Event('loadedmetadata')));
    },
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const video = (nombre = 'Apego.mov', bytes = 100, type = 'video/quicktime') => {
  const f = new File(['x'], nombre, { type });
  Object.defineProperty(f, 'size', { value: bytes });
  return f;
};

/** Módulo nuevo por test: la subida en curso es global. */
async function abrirPanel() {
  vi.resetModules();
  const { PanelSubida } = await import('./PanelSubida');
  const vista = render(<PanelSubida />);
  /** Elige el archivo y, si se lo pide, le pone nombre. null: se queda en ese paso. */
  const elegir = async (f: File, nombre: string | null = '') => {
    fireEvent.change(vista.container.querySelector('input')!, { target: { files: [f] } });
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
    const campo = screen.queryByLabelText('¿Qué nombre le ponés?');
    if (!campo || nombre === null) return;
    fireEvent.change(campo, { target: { value: nombre } });
    fireEvent.click(screen.getByRole('button', { name: 'Subir' }));
  };
  return { elegir };
}

test('sube, muestra el avance y al terminar permite subir otro', async () => {
  const { elegir } = await abrirPanel();
  await elegir(video());
  expect(falsa.ultima.start).toHaveBeenCalledOnce();
  act(() => falsa.ultima.options.onProgress(43, 100));
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('43');
  act(() => falsa.ultima.options.onSuccess());
  expect(screen.getByText('Subir un video')).toBeTruthy();
});

test.each([
  ['un archivo que no es video', video('apunte.pdf', 10, 'application/pdf'), 60, /no es un video/],
  ['más de 2 GB', video('largo.mov', 3 * 1024 ** 3), 60, /pesa 3 GB/],
  ['más de 10 minutos', video(), 11.5 * 60, /dura 12 minutos/],
])('rechaza %s antes de subir', async (_, archivo, segundos, mensaje) => {
  duracion = segundos;
  const { elegir } = await abrirPanel();
  await elegir(archivo);
  expect(screen.getByRole('alert').textContent).toMatch(mensaje);
  expect(falsa.ultima).toBeNull();
});

test('si quedó una subida a medias del mismo video, sigue esa', async () => {
  falsa.previas = [{ uploadUrl: '/api/uploads/abc' }];
  const { elegir } = await abrirPanel();
  await elegir(video());
  expect(screen.queryByLabelText('¿Qué nombre le ponés?'), 'ya tenía nombre').toBeNull();
  expect(falsa.ultima.resumeFromPreviousUpload).toHaveBeenCalledWith(falsa.previas[0]);
  expect(falsa.ultima.start).toHaveBeenCalledOnce();
});

test('pide el nombre antes de subir y lo manda', async () => {
  const { elegir } = await abrirPanel();
  await elegir(video('IMG_1234.MOV'), null);
  expect(falsa.ultima.start).not.toHaveBeenCalled();
  expect(screen.getByText(/queda "IMG_1234"/)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.getByText('Subir un video')).toBeTruthy();

  await elegir(video('IMG_1234.MOV'), ' Qué es el apego ');
  expect(falsa.ultima.start).toHaveBeenCalledOnce();
  expect(falsa.ultima.options.metadata).toMatchObject({ filename: 'IMG_1234.MOV', titulo: 'Qué es el apego' });
  expect(screen.getByRole('heading', { name: 'Qué es el apego' })).toBeTruthy();
});

test('sin conexión conserva el avance y sigue sola al volver', async () => {
  const { elegir } = await abrirPanel();
  await elegir(video());
  act(() => falsa.ultima.options.onProgress(43, 100));
  act(() => falsa.ultima.options.onError(error()));
  expect(screen.getByRole('status').textContent).toMatch(/Se cortó la conexión/);
  expect(screen.getByText('43%')).toBeTruthy();
  act(() => void window.dispatchEvent(new Event('online')));
  expect(falsa.ultima.start).toHaveBeenCalledTimes(2);
});

test('sin conexión también reintenta por tiempo, salvo que esté en pausa', async () => {
  const { elegir } = await abrirPanel();
  await elegir(video());
  vi.useFakeTimers();
  act(() => falsa.ultima.options.onError(error()));
  act(() => void vi.advanceTimersByTime(5000));
  expect(falsa.ultima.start).toHaveBeenCalledTimes(2);
  act(() => falsa.ultima.options.onError(error()));
  fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
  act(() => void vi.advanceTimersByTime(60_000));
  expect(falsa.ultima.start).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'Seguir' }));
  expect(falsa.ultima.start).toHaveBeenCalledTimes(3);
});

test('un rechazo del servidor muestra su mensaje y no reintenta', async () => {
  const { elegir } = await abrirPanel();
  await elegir(video());
  const sinEspacio = error(507, 'No hay espacio suficiente en la computadora.');
  expect(falsa.ultima.options.onShouldRetry(sinEspacio)).toBe(false);
  expect(falsa.ultima.options.onShouldRetry(error(423))).toBe(true);
  act(() => falsa.ultima.options.onError(sinEspacio));
  expect(screen.getByRole('alert').textContent).toMatch(/No hay espacio/);
});

test('cancelar borra lo que ya había subido y deja elegir otro', async () => {
  const pedir = vi.fn(async (_url: string, _opciones?: RequestInit) => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', pedir);
  const { elegir } = await abrirPanel();
  await elegir(video());
  falsa.ultima.url = '/api/uploads/abc';
  act(() => falsa.ultima.options.onUploadUrlAvailable());
  fireEvent.click(screen.getByRole('button', { name: 'Pausar' }));
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(await screen.findByText('Subir un video')).toBeTruthy();
  expect(pedir).toHaveBeenCalledWith('/api/videos/abc', { method: 'DELETE' });
  vi.unstubAllGlobals();
});
