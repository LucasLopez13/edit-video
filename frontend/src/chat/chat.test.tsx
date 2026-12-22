import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { App } from '../App';
import { Texto } from './Texto';

vi.mock('../freud/EscenaFreud', () => ({ default: () => null }));
vi.mock('../freud/EscenaPiaget', () => ({
  default: (a: { hablando: boolean; pensando: boolean }) => <i data-testid="piaget">{a.hablando ? 'habla' : a.pensando ? 'piensa' : 'espera'}</i>,
}));
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList;

const abrir = (ruta: string | { pathname: string; state: unknown }) =>
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <App />
    </MemoryRouter>,
  );
const responder = (cuerpo: unknown) => new Response(JSON.stringify(cuerpo));
const evento = (tipo: string, datos: unknown) => `event:${tipo}\ndata:${JSON.stringify(datos)}\n\n`;

/** Una respuesta que se va mandando de a poco. */
function enVivo() {
  let canal!: ReadableStreamDefaultController<Uint8Array>;
  const cuerpo = new ReadableStream<Uint8Array>({ start: (c) => void (canal = c) });
  const mandar = (bytes: Uint8Array) =>
    act(async () => {
      canal.enqueue(bytes);
      await new Promise((r) => setTimeout(r, 5));
    });
  return {
    respuesta: () => new Response(cuerpo),
    mandar: (t: string) => mandar(new TextEncoder().encode(t)),
    mandar1x1: async (t: string) => {
      for (const b of new TextEncoder().encode(t)) canal.enqueue(new Uint8Array([b]));
      await act(() => new Promise((r) => setTimeout(r, 20)));
    },
    cerrar: () => act(async () => canal.close()),
  };
}

function servidor(rutas: Record<string, () => Response>) {
  const enviados: [string, unknown][] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, o?: RequestInit) => {
      const clave = `${o?.method ?? 'GET'} ${url}`;
      if (o?.method) enviados.push([clave, o.body ? JSON.parse(o.body as string) : null]);
      const r = rutas[clave];
      if (!r) return new Response(null, { status: 404 });
      return r();
    }),
  );
  return enviados;
}

const fuente = { seccionId: 12, materialId: 5, materia: 'Evolutiva', material: 'Teórico 3', seccion: 'Holding', pagina: 4 };
const mensaje = (extra: object) => ({ id: 2, rol: 'IA', contenido: '', fuentes: [], estado: 'LISTO', error: null, ...extra });
const ella = mensaje({ id: 1, rol: 'ELLA', contenido: 'Hola' });
const VACIO = { 'GET /api/conversaciones': () => responder([]), 'GET /api/materias': () => responder([]) };

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('si la respuesta se corta, borra lo escrito y sigue con la nueva', async () => {
  const canal = enVivo();
  servidor({ ...VACIO, 'POST /api/conversaciones': canal.respuesta });
  abrir('/chat');
  fireEvent.click(await screen.findByRole('button', { name: 'Dame 3 ideas para empezar a publicar' }));
  await canal.mandar(evento('inicio', { conversacionId: 3 }) + evento('texto', { texto: 'Uno' }));
  expect(await screen.findByText('Uno')).toBeTruthy();
  await canal.mandar(evento('corregir', { texto: '' }));
  expect(await screen.findByText('Se cortó, empiezo de nuevo…')).toBeTruthy();
  expect(screen.queryByText('Uno')).toBeNull();
  await canal.mandar(evento('texto', { texto: 'Dos' }) + evento('fin', mensaje({ contenido: 'Dos' })));
  expect(await screen.findByText('Dos')).toBeTruthy();
  await canal.cerrar();
});

test('sin materias ofrece ideas generales y muestra la respuesta mientras se escribe', async () => {
  const canal = enVivo();
  const enviados = servidor({ ...VACIO, 'POST /api/conversaciones': canal.respuesta });
  abrir('/chat');
  fireEvent.click(await screen.findByRole('button', { name: 'Dame 3 ideas para empezar a publicar' }));
  expect(await screen.findByText('Pensando…')).toBeTruthy();
  expect((await screen.findByTestId('piaget')).textContent).toBe('piensa');
  await canal.mandar(evento('inicio', { conversacionId: 3 }) + evento('paso', { texto: 'Buscando en tus apuntes' }));
  expect(screen.getByText('Buscando en tus apuntes…')).toBeTruthy();
  // Cortado en cualquier lado, incluso en el medio de una letra con tilde.
  await canal.mandar1x1(evento('texto', { texto: 'El sostén [s1' }));
  expect(await screen.findByText('El sostén')).toBeTruthy();
  expect(screen.getByTestId('piaget').textContent).toBe('habla');
  await canal.mandar(evento('fin', mensaje({ contenido: 'El sostén [s12].', fuentes: [fuente] })));
  await canal.cerrar();
  expect((await screen.findByRole('link', { name: 'Teórico 3' })).getAttribute('href')).toBe('/cursada/material/5');
  expect(screen.getByTestId('piaget').textContent).toBe('espera');
  expect(screen.getByText('1').tagName).toBe('SUP');
  expect(enviados).toEqual([['POST /api/conversaciones', { texto: 'Dame 3 ideas para empezar a publicar' }]]);
});

test('con materias cargadas propone preguntas sobre ellas', async () => {
  servidor({ ...VACIO, 'GET /api/materias': () => responder([{ id: 1, nombre: 'Evolutiva', materiales: 2 }]) });
  abrir('/chat');
  expect(await screen.findByRole('button', { name: /^¿Qué temas de Evolutiva/ })).toBeTruthy();
});

test('avisa adónde va lo que escribe, según la IA configurada', async () => {
  servidor({ ...VACIO, 'GET /api/ia': () => responder({ empresa: 'Google', compartida: true }) });
  abrir('/chat');
  expect(await screen.findByText(/se envía a Google, que puede usarlo.*No pongas datos personales/)).toBeTruthy();
  cleanup();
  servidor({ ...VACIO, 'GET /api/ia': () => responder({ empresa: 'Anthropic', compartida: false }) });
  abrir('/chat');
  expect(await screen.findByText(/se envía a Anthropic\. No pongas/)).toBeTruthy();
});

test('si no se pudo enviar, no pierde lo que escribió', async () => {
  servidor(VACIO);
  abrir({ pathname: '/chat', state: { pedido: 'Armame el guion' } });
  await screen.findByText('¿Qué querés contar hoy?');
  fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
  expect(await screen.findByText(/^No se pudo enviar/)).toBeTruthy();
  expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe('Armame el guion');
});

test('si se corta a la mitad, espera la respuesta que quedó guardándose', async () => {
  const canal = enVivo();
  let respuesta = mensaje({ estado: 'ESCRIBIENDO' });
  let primera = true;
  servidor({
    'GET /api/conversaciones/3': () => {
      const m = primera ? [] : [ella, respuesta];
      primera = false;
      return responder({ id: 3, titulo: 'x', mensajes: m });
    },
    'POST /api/conversaciones/3/mensajes': canal.respuesta,
  });
  abrir('/chat/3');
  fireEvent.change(await screen.findByLabelText('Tu mensaje'), { target: { value: 'Hola' } });
  fireEvent.keyDown(screen.getByLabelText('Tu mensaje'), { key: 'Enter' });
  await canal.mandar(evento('inicio', { conversacionId: 3 }) + evento('texto', { texto: 'A medio' }));
  vi.useFakeTimers({ shouldAdvanceTime: true });
  await canal.cerrar();
  await vi.waitFor(() => expect(screen.getByText('Escribiendo…')).toBeTruthy());
  respuesta = mensaje({ contenido: 'Entera' });
  await act(() => vi.advanceTimersByTimeAsync(2100));
  expect(screen.getByText('Entera')).toBeTruthy();
});

test('una respuesta que falló explica por qué y se puede reintentar', async () => {
  const canal = enVivo();
  const enviados = servidor({
    'GET /api/conversaciones/3': () =>
      responder({ id: 3, titulo: 'x', mensajes: [ella, mensaje({ estado: 'ERROR', error: 'Falta la clave.' })] }),
    'POST /api/conversaciones/3/reintentar': canal.respuesta,
  });
  abrir('/chat/3');
  expect(await screen.findByText('Falta la clave.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await canal.mandar(evento('fin', mensaje({ contenido: 'Ahora sí' })));
  await canal.cerrar();
  expect(screen.getByText('Ahora sí')).toBeTruthy();
  expect(screen.queryByText('Falta la clave.')).toBeNull();
  expect(enviados).toEqual([['POST /api/conversaciones/3/reintentar', null]]);
});

test('da formato a la respuesta sin ejecutar nada de lo que diga', () => {
  const { container } = render(
    <Texto texto={'### Guion\n**Hook:** hola\nsigue\n\n1. uno\n\n2. *dos*\n- tres\n<img src=x onerror=alert(1)> [s99]'} fuentes={[]} />,
  );
  expect(container.querySelector('h2')!.textContent).toBe('Guion');
  expect(container.querySelector('strong')!.textContent).toBe('Hook:');
  expect(container.querySelectorAll('ol > li').length).toBe(2);
  expect(container.querySelectorAll('ul > li').length).toBe(1);
  expect(container.querySelector('img')).toBeNull();
  expect(container.textContent).toContain('<img src=x');
  expect(container.textContent).not.toContain('[s99]');
});
