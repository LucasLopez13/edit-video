import { CapsuleGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { cabeza, crearPersonaje, deformar, mechon, mechones, suave } from './modelo';

/** Piaget: boina, pelo blanco a los costados y la cara afeitada. */
export const crearPiaget = () =>
  crearPersonaje({
    colores: { pelo: '#f1f2fb', barba: '#ffffff', ceja: '#e4e6f4', saco: '#5a3fae', solapa: '#6d50c6', corbata: '#92d8fb' },
    // Se ve chiquito: abre mucho la boca para que se note.
    boca: { y: -0.5, z: 0.76, ancho: 0.2, apertura: 0.17 },
    propio({ testa, mandibula, pieza, M }) {
      pieza(geometriaMelena(), M.pelo, testa);

      // Boina caída hacia un costado, con su borde y su rabito.
      const boina = pieza(
        deformar(new SphereGeometry(1, 64, 48), (d) => {
          const arriba = d.y > 0;
          return new Vector3(d.x * 1.04, d.y * (arriba ? 0.42 : 0.2) - 0.09 * d.x, d.z * 1.04);
        }),
        M.tinta, testa, 0.08, 0.76, -0.1,
      );
      boina.rotation.set(-0.16, 0, -0.1);
      const borde = pieza(new TorusGeometry(0.8, 0.07, 16, 64), M.tinta, testa, 0, 0.6, -0.02);
      borde.rotation.x = Math.PI / 2 - 0.16;
      borde.scale.y = 1.06;
      pieza(new CapsuleGeometry(0.035, 0.09, 6, 12), M.tinta, testa, 0.06, 1.2, -0.16);

      // Mentón y labio: bajan cuando habla.
      pieza(new SphereGeometry(0.2, 32, 24), M.piel, mandibula, 0, -0.79, 0.44).scale.set(1.35, 0.95, 0.8);
      const labio = pieza(new CapsuleGeometry(0.035, 0.2, 8, 16), M.nariz, mandibula, 0, -0.55, 0.755);
      labio.rotation.z = Math.PI / 2;
      for (const l of [1, -1] as const) {
        pieza(mechon([[0.12 * l, 0.37, 0.97], [0.3 * l, 0.43, 0.94], [0.52 * l, 0.31, 0.83]], 0.07, 0.6, 0.35), M.ceja, testa);
        // Sonrisa: pómulos, pliegues y labio de arriba.
        pieza(new SphereGeometry(0.2, 32, 24), M.piel, testa, 0.44 * l, -0.22, 0.51).scale.set(1.15, 0.85, 1);
        pieza(mechon([[0.18 * l, -0.25, 0.87], [0.33 * l, -0.38, 0.735], [0.34 * l, -0.52, 0.64]], 0.02, 0.4, 0.3), M.nariz, testa);
        pieza(mechon([[0, -0.48, 0.795], [0.15 * l, -0.455, 0.765], [0.29 * l, -0.37, 0.715]], 0.028, 1, 0.3), M.nariz, testa);
      }
    },
  });

function geometriaMelena() {
  return deformar(new SphereGeometry(1, 128, 96), (d) => {
    const m = suave(0.42, 0.18, d.z) * suave(-0.62, -0.3, d.y);
    const volumen = 0.13 + 0.09 * suave(0.55, 0, Math.abs(d.y + 0.05));
    return cabeza(d).multiplyScalar(0.93 + m * (0.07 + volumen + 0.02 * mechones(d, 12)));
  });
}
