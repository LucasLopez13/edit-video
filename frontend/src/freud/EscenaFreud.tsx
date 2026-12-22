import { type Animo, Escena } from './Escena';
import { crearFreud } from './modelo';

export default function EscenaFreud(animo: Animo) {
  return <Escena crear={crearFreud} {...animo} />;
}
