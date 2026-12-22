import { type Animo, Escena } from './Escena';
import { crearPiaget } from './piaget';

export default function EscenaPiaget(animo: Animo) {
  return <Escena crear={crearPiaget} cerca {...animo} />;
}
