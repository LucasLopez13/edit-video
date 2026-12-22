import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from './App';

const abrir = (ruta: string) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );
const responder = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('sin videos muestra el estado vacío', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => responder([])));
  abrir('/');
  expect(await screen.findByText('Todavía no hay videos')).toBeTruthy();
});

test('lista los videos con su estado en palabras', async () => {
  const video = { id: '1', titulo: 'Transferencia', estado: 'LISTO_PARA_REVISAR', creadoEn: '2026-12-22T15:00:00Z' };
  vi.stubGlobal('fetch', vi.fn(async () => responder([video])));
  abrir('/videos');
  expect(await screen.findByText('Transferencia')).toBeTruthy();
  expect(screen.getByText(/^Listo para revisar, 22 de diciembre$/)).toBeTruthy();
});

test('si falla la conexión explica qué hacer y permite reintentar', async () => {
  const pedir = vi.fn().mockRejectedValueOnce(new TypeError('sin red')).mockResolvedValue(responder([]));
  vi.stubGlobal('fetch', pedir);
  abrir('/videos');
  fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));
  expect(await screen.findByText('Todavía no hay videos')).toBeTruthy();
});

test('la navegación cambia de sección y marca la activa', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => responder([])));
  abrir('/videos');
  fireEvent.click(screen.getByRole('link', { name: 'Cursada' }));
  expect(screen.getByRole('heading', { name: 'Mi cursada' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Cursada' }).getAttribute('aria-current')).toBe('page');
});
