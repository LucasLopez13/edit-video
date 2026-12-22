import { Pantalla, Vacio } from '../comun/Pantalla';

export function PantallaCursada() {
  return (
    <Pantalla titulo="Mi cursada">
      <Vacio titulo="Todavía no hay materias">
        Acá vas a guardar tus materias con sus programas y apuntes. De ahí salen los temas para tus videos.
      </Vacio>
    </Pantalla>
  );
}
