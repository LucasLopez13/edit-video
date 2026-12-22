import { Pantalla, Vacio } from '../comun/Pantalla';

export function PantallaChat() {
  return (
    <Pantalla titulo="Chat">
      <Vacio titulo="Todavía no hay conversaciones">
        Acá vas a poder pedir ideas, guiones y explicaciones de psicología, con o sin apuntes cargados.
      </Vacio>
    </Pantalla>
  );
}
