import {
  BufferGeometry,
  CapsuleGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from 'three';

/**
 * Bustos modelados por código. La cabeza es una esfera deformada; el pelo y la barba son la
 * misma forma, más gruesa donde hay pelo y hundida dentro de la cabeza donde no.
 */

export const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Punto de la superficie de la cabeza en la dirección unitaria d. */
export function cabeza(d: Vector3): Vector3 {
  const abajo = suave(0.1, -1, d.y);
  const frente = suave(0.1, 0.9, d.y);
  return new Vector3(
    d.x * (0.82 - 0.2 * abajo + 0.03 * frente),
    d.y * (1.08 - 0.06 * abajo),
    d.z * (0.92 - 0.1 * abajo) + 0.05 * frente * Math.max(0, d.z),
  );
}

export function deformar(geo: BufferGeometry, f: (d: Vector3) => Vector3) {
  const pos = geo.getAttribute('position');
  const d = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    d.fromBufferAttribute(pos, i).normalize();
    const p = f(d);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Mechones: surcos que siguen la caída del pelo. */
export const mechones = (d: Vector3, cantidad: number) => {
  const a = Math.atan2(d.x, d.z);
  return Math.sin(a * cantidad + d.y * 5) * 0.6 + Math.sin(a * cantidad * 2.3 - d.y * 8) * 0.4;
};

function geometriaPelo() {
  return deformar(new SphereGeometry(1, 128, 96), (d) => {
    // Entradas marcadas: arriba el pelo empieza más atrás que en los costados.
    const limite = 0.3 - 0.42 * suave(0.35, 0.8, d.y) + 0.34 * suave(0.75, 1, d.y);
    const m = suave(limite + 0.1, limite - 0.1, d.z) * suave(-0.5, -0.25, d.y);
    const volumen = 0.09 + 0.06 * suave(0.5, 0, Math.abs(d.y - 0.1));
    return cabeza(d).multiplyScalar(0.93 + m * (0.07 + volumen + 0.014 * mechones(d, 16)));
  });
}

function geometriaBarba() {
  return deformar(new SphereGeometry(1, 128, 96), (d) => {
    const costado = suave(0.55, 0.95, Math.abs(d.x));
    const borde = -0.3 + 0.42 * costado;
    const m = suave(borde + 0.08, borde - 0.12, d.y) * suave(-0.25, 0.1, d.z);
    const p = cabeza(d).multiplyScalar(0.93 + m * (0.15 + 0.02 * mechones(d, 13)));
    const menton = m * suave(-0.35, -0.95, d.y) * suave(-0.1, 0.4, d.z);
    p.y -= 0.13 * menton;
    p.z += 0.15 * menton;
    p.x *= 1 + 0.12 * menton;
    return p;
  });
}

/** Tubo que se afina hacia las puntas: bigote y cejas. */
export function mechon(puntos: [number, number, number][], radio: number, puntaInicio: number, puntaFin: number) {
  const curva = new CatmullRomCurve3(puntos.map((p) => new Vector3(...p)));
  const tramos = 28;
  const lados = 14;
  const geo = new TubeGeometry(curva, tramos, radio, lados);
  const pos = geo.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i <= tramos; i++) {
    const t = i / tramos;
    const centro = curva.getPointAt(t);
    const escala = Math.min(1, puntaInicio + t * 5) * (puntaFin + (1 - puntaFin) * suave(1, 0.35, t));
    for (let j = 0; j <= lados; j++) {
      const k = i * (lados + 1) + j;
      v.fromBufferAttribute(pos, k).sub(centro).multiplyScalar(escala).add(centro);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function solapa(lado: 1 | -1) {
  const s = new Shape();
  s.moveTo(0.02 * lado, -1.1);
  s.lineTo(0.3 * lado, 0.14);
  s.lineTo(0.5 * lado, 0.02);
  s.lineTo(0.6 * lado, -0.22);
  s.lineTo(0.46 * lado, -0.27);
  s.lineTo(0.52 * lado, -0.38);
  s.closePath();
  return new ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
}

export interface Personaje {
  raiz: Group;
  /** abierta: 0 a 1. */
  boca(abierta: number): void;
  /** cerrados: 0 a 1. */
  ojos(cerrados: number): void;
  /** Giro de la cabeza en radianes. */
  mirar(x: number, y: number): void;
  liberar(): void;
}

type Pieza = (geo: BufferGeometry, m: MeshStandardMaterial, padre: Group, x?: number, y?: number, z?: number) => Mesh;

interface Rasgos {
  colores: { pelo: string; barba: string; ceja: string; saco: string; solapa: string; corbata: string };
  /** apertura: cuánto se abre al hablar. */
  boca: { y: number; z: number; ancho: number; apertura: number };
  /** Lo que lo hace reconocible. Lo que va en la mandíbula baja al hablar. */
  propio(partes: { testa: Group; mandibula: Group; pieza: Pieza; M: Record<'piel' | 'nariz' | 'pelo' | 'barba' | 'ceja' | 'tinta', MeshStandardMaterial> }): void;
}

export const crearFreud = () =>
  crearPersonaje({
    colores: { pelo: '#c3c8dc', barba: '#dfe2f0', ceja: '#a9afc8', saco: '#372c74', solapa: '#463a90', corbata: '#a97bf0' },
    // Queda entre el bigote y la barba.
    boca: { y: -0.475, z: 0.86, ancho: 0.17, apertura: 0.085 },
    propio({ testa, mandibula, pieza, M }) {
      pieza(geometriaPelo(), M.pelo, testa);
      pieza(geometriaBarba(), M.barba, mandibula);
      for (const l of [1, -1] as const) {
        pieza(mechon([[0.1 * l, 0.3, 0.98], [0.28 * l, 0.375, 0.95], [0.48 * l, 0.3, 0.83]], 0.052, 0.55, 0.35), M.ceja, testa);
        pieza(
          mechon([[0.0, -0.31, 1.0], [0.17 * l, -0.35, 1.0], [0.36 * l, -0.45, 0.88], [0.49 * l, -0.6, 0.7]], 0.115, 0.85, 0.2),
          M.barba, testa,
        );
      }
    },
  });

export function crearPersonaje({ colores, boca: b, propio }: Rasgos): Personaje {
  const mat = (color: string, roughness = 0.75) => new MeshStandardMaterial({ color: new Color(color), roughness });
  const M = {
    piel: mat('#eeb994', 0.62),
    nariz: mat('#e8a883', 0.6),
    pelo: mat(colores.pelo, 0.9),
    barba: mat(colores.barba, 0.9),
    ceja: mat(colores.ceja, 0.9),
    tinta: mat('#221850', 0.35),
    ojo: mat('#1a1d33', 0.15),
    brillo: new MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.9 }),
    boca: mat('#7c2638', 0.7),
    saco: mat(colores.saco, 0.9),
    solapa: mat(colores.solapa, 0.85),
    camisa: mat('#ffffff', 0.8),
    corbata: mat(colores.corbata, 0.6),
  };
  const pieza: Pieza = (geo, m, padre, x = 0, y = 0, z = 0) => {
    const o = new Mesh(geo, m);
    o.position.set(x, y, z);
    padre.add(o);
    return o;
  };

  const raiz = new Group();
  const testa = new Group();
  raiz.add(testa);

  pieza(deformar(new SphereGeometry(1, 96, 72), cabeza), M.piel, testa);
  const mandibula = new Group();
  testa.add(mandibula);
  propio({ testa, mandibula, pieza, M });

  const boca = pieza(new SphereGeometry(1, 32, 20), M.boca, testa, 0, b.y, b.z);
  boca.scale.set(b.ancho, 0.02, 0.1);

  // Nariz
  const puente = pieza(new CapsuleGeometry(0.075, 0.3, 8, 20), M.piel, testa, 0, 0.0, 0.94);
  puente.rotation.x = -0.28;
  pieza(new SphereGeometry(0.125, 28, 20), M.nariz, testa, 0, -0.17, 1.02).scale.set(1, 0.88, 0.95);

  const parpados: Mesh[] = [];
  for (const l of [1, -1] as const) {
    pieza(new SphereGeometry(0.075, 24, 16), M.nariz, testa, 0.095 * l, -0.19, 0.95);

    // Ojo con su brillo
    const ojo = new Group();
    ojo.position.set(0.29 * l, 0.1, 0.85);
    testa.add(ojo);
    pieza(new SphereGeometry(0.075, 28, 20), M.ojo, ojo).scale.set(0.9, 1.15, 0.6);
    pieza(new SphereGeometry(0.021, 12, 10), M.brillo, ojo, 0.025, 0.035, 0.042);
    const parpado = pieza(new SphereGeometry(0.1, 28, 20), M.piel, ojo, 0, 0, -0.01);
    parpado.visible = false;
    parpados.push(parpado);

    // Anteojos redondos
    pieza(new TorusGeometry(0.205, 0.022, 14, 56), M.tinta, testa, 0.29 * l, 0.08, 0.98).rotation.y = 0.12 * l;
    pieza(
      new TubeGeometry(
        new CatmullRomCurve3([new Vector3(0.49 * l, 0.1, 0.95), new Vector3(0.78 * l, 0.12, 0.6), new Vector3(0.88 * l, 0.1, 0.05)]),
        20, 0.017, 10,
      ),
      M.tinta, testa,
    );

    // Oreja
    const oreja = pieza(new SphereGeometry(0.17, 28, 20), M.piel, testa, 0.84 * l, -0.02, 0.08);
    oreja.scale.set(0.42, 1.12, 0.72);
    oreja.rotation.y = -0.35 * l;
  }
  // Puente de los anteojos
  pieza(
    new TubeGeometry(new CatmullRomCurve3([new Vector3(-0.09, 0.1, 1.0), new Vector3(0, 0.14, 1.05), new Vector3(0.09, 0.1, 1.0)]), 16, 0.02, 10),
    M.tinta, testa,
  );

  // Torso
  const torso = new Group();
  torso.position.y = -1.42;
  raiz.add(torso);
  pieza(new CylinderGeometry(0.4, 0.46, 0.7, 40), M.piel, torso, 0, 0.35, -0.05);
  pieza(
    deformar(new SphereGeometry(1, 96, 64), (d) => {
      const hombro = suave(0.95, 0.2, Math.abs(d.x)) * 0.1;
      return new Vector3(
        Math.sign(d.x) * Math.abs(d.x) ** 0.82 * 1.5,
        d.y > 0 ? d.y * (0.52 + hombro) : d.y * 1.7,
        d.z * 0.74,
      );
    }),
    M.saco, torso, 0, -0.42, -0.05,
  );
  // Pechera, cuello, corbata y solapas, inclinadas con el pecho
  const pecho = new Group();
  pecho.position.set(0, 0.02, 0.44);
  pecho.rotation.x = -0.3;
  torso.add(pecho);
  const v = new Shape();
  v.moveTo(-0.36, 0.14);
  v.lineTo(0.36, 0.14);
  v.lineTo(0, -1.15);
  v.closePath();
  pieza(new ExtrudeGeometry(v, { depth: 0.05, bevelEnabled: false }), M.camisa, pecho, 0, 0, -0.01);
  const corbata = new Shape();
  corbata.moveTo(-0.055, -0.08);
  corbata.lineTo(0.055, -0.08);
  corbata.lineTo(0.12, -0.8);
  corbata.lineTo(0, -0.98);
  corbata.lineTo(-0.12, -0.8);
  corbata.closePath();
  pieza(new ExtrudeGeometry(corbata, { depth: 0.03, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012 }), M.corbata, pecho, 0, 0, 0.05);
  pieza(new SphereGeometry(0.1, 24, 16), M.corbata, pecho, 0, -0.04, 0.08).scale.set(1, 0.85, 0.6);
  for (const l of [1, -1] as const) {
    pieza(solapa(l), M.solapa, pecho, 0, 0, 0.06);
    const cuello = pieza(new CapsuleGeometry(0.075, 0.26, 6, 16), M.camisa, pecho, 0.19 * l, 0.1, 0.05);
    cuello.rotation.z = 0.85 * l;
    cuello.scale.z = 0.5;
  }

  return {
    raiz,
    boca(abierta) {
      boca.scale.y = 0.02 + b.apertura * abierta;
      boca.position.y = b.y - 0.04 * abierta;
      mandibula.position.y = -1.06 * b.apertura * abierta;
    },
    ojos(cerrados) {
      for (const p of parpados) {
        p.visible = cerrados > 0.05;
        p.scale.set(1.05, 1.25 * cerrados, 0.72);
      }
    },
    mirar(x, y) {
      testa.rotation.y = x;
      testa.rotation.x = y;
      testa.rotation.z = -x * 0.12;
    },
    liberar() {
      raiz.traverse((o) => o instanceof Mesh && o.geometry.dispose());
      Object.values(M).forEach((m) => m.dispose());
    },
  };
}
